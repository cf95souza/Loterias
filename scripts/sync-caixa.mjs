// Script local (IP residencial) para sincronizar Mega-Sena e Lotofácil direto da API oficial da Caixa
// Uso: npm run sync
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { createClient } from '@supabase/supabase-js';

const CAIXA_BASE = 'https://servicebus2.caixa.gov.br/portaldeloterias/api';
const LOTTERIES = ['megasena', 'lotofacil'];
const MAX_BACKFILL = 15;

function loadEnvFile() {
  const envPath = path.resolve('.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseBrDate(brDate) {
  if (!brDate) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(brDate).trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

async function fetchCaixa(lottery, contestNumber) {
  const url = contestNumber
    ? `${CAIXA_BASE}/${lottery}/${contestNumber}`
    : `${CAIXA_BASE}/${lottery}`;

  const res = await fetch(url, {
    headers: {
      Accept: 'application/json, text/plain, */*',
      Origin: 'https://loterias.caixa.gov.br',
      Referer: 'https://loterias.caixa.gov.br/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
  });

  if (!res.ok) {
    throw new Error(`Caixa retornou HTTP ${res.status} em ${url}`);
  }
  return res.json();
}

function mapPayload(data) {
  return {
    contest_number: Number(data.numero),
    draw_date: parseBrDate(data.dataApuracao),
    numbers: (data.listaDezenas ?? []).map((n) => Number.parseInt(n, 10)).sort((a, b) => a - b),
    numbers_draw_order: Array.isArray(data.dezenasSorteadasOrdemSorteio)
      ? data.dezenasSorteadasOrdemSorteio.map((n) => Number.parseInt(n, 10))
      : undefined,
    accumulated: Boolean(data.acumulado),
    prizes: Array.isArray(data.listaRateioPremio)
      ? data.listaRateioPremio.map((r) => ({
          faixa: r.faixa ?? 0,
          descricao: r.descricaoFaixa ?? '',
          ganhadores: r.numeroDeGanhadores ?? 0,
          valorPremio: r.valorPremio ?? 0,
        }))
      : [],
    next_contest_number: data.numeroConcursoProximo ?? null,
    next_contest_date: parseBrDate(data.dataProximoConcurso),
    estimated_next_prize: data.valorEstimadoProximoConcurso ?? null,
  };
}

async function main() {
  loadEnvFile();

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Erro: VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY devem estar no .env');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let email = process.env.LOTERIAS_EMAIL;
  let password = process.env.LOTERIAS_PASSWORD;

  if (!email || !password) {
    const rl = readline.createInterface({ input, output });
    email = await rl.question('E-mail admin do Loterias Analytics: ');
    password = await rl.question('Senha: ');
    rl.close();
  }

  const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (authErr || !authData.user) {
    console.error('Falha no login Supabase:', authErr?.message ?? 'credenciais inválidas');
    process.exit(1);
  }

  console.log(`\nAutenticado como ${authData.user.email}. Consultando API oficial da Caixa...\n`);

  for (const lottery of LOTTERIES) {
    try {
      const { data: latestRow } = await supabase
        .from('loterias_draws')
        .select('contest_number')
        .eq('lottery', lottery)
        .order('contest_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      const localLatest = latestRow?.contest_number ? Number(latestRow.contest_number) : 0;
      const remoteData = await fetchCaixa(lottery);
      const remoteLatest = Number(remoteData.numero ?? 0);

      if (localLatest >= remoteLatest) {
        console.log(`[${lottery}] Já atualizado até #${localLatest}.`);
        continue;
      }

      const batch = [mapPayload(remoteData)];
      if (localLatest > 0 && remoteLatest - localLatest > 1) {
        const start = Math.max(localLatest + 1, remoteLatest - MAX_BACKFILL + 1);
        for (let c = start; c < remoteLatest; c += 1) {
          batch.push(mapPayload(await fetchCaixa(lottery, c)));
        }
      }
      batch.sort((a, b) => a.contest_number - b.contest_number);

      const { data: upsertRes, error: upsertErr } = await supabase.rpc(
        'loterias_upsert_draws_batch',
        {
          p_lottery: lottery,
          p_source: 'caixa_api',
          p_draws: batch,
        }
      );

      if (upsertErr) throw new Error(upsertErr.message);

      // Conferir jogos elegíveis
      const contests = batch.map((d) => d.contest_number);
      const { data: savedDraws } = await supabase
        .from('loterias_draws')
        .select('id')
        .eq('lottery', lottery)
        .in('contest_number', contests);

      let checkedTotal = 0;
      for (const sd of savedDraws ?? []) {
        const { data: checked } = await supabase.rpc('loterias_check_all_games_for_draw', {
          p_draw_id: sd.id,
        });
        checkedTotal += Number(checked ?? 0);
      }

      console.log(
        `[${lottery}] Sincronizado! +${upsertRes.inserted} novos até #${upsertRes.latest_contest} (${checkedTotal} jogo(s) conferido(s)).`
      );
    } catch (err) {
      console.error(`[${lottery}] Erro:`, err instanceof Error ? err.message : err);
    }
  }
}

main();
