// Supabase Edge Function: sync-caixa
// Consulta o endpoint oficial da Caixa (Mega-Sena e Lotofácil), grava concursos novos
// via RPC loterias_upsert_draws_batch e dispara conferência automática dos jogos elegíveis.
//
// Secrets esperados no Supabase Dashboard (Edge Functions -> Secrets):
// - SUPABASE_URL (injetado automaticamente)
// - SUPABASE_SERVICE_ROLE_KEY (injetado automaticamente)
// - CRON_SECRET (opcional, obrigatório para chamadas agendadas via pg_cron)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

type LotteryType = 'megasena' | 'lotofacil';

interface CaixaRateio {
  descricaoFaixa?: string;
  faixa?: number;
  numeroDeGanhadores?: number;
  valorPremio?: number;
}

interface CaixaApiResponse {
  numero?: number;
  dataApuracao?: string;
  listaDezenas?: string[];
  dezenasSorteadasOrdemSorteio?: string[];
  acumulado?: boolean;
  listaRateioPremio?: CaixaRateio[];
  numeroConcursoProximo?: number;
  dataProximoConcurso?: string;
  valorEstimadoProximoConcurso?: number;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const CAIXA_BASE_URL = 'https://servicebus2.caixa.gov.br/portaldeloterias/api';
const FALLBACK_API_BASE_URL = 'https://api.guidi.dev.br/loteria';
const MAX_BACKFILL_PER_RUN = 10;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function parseBrDateToIso(brDate?: string | null): string | null {
  if (!brDate) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(brDate.trim());
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string>
): Promise<{ ok: boolean; status: number; data?: CaixaApiResponse }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers,
    });
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const data = (await res.json()) as CaixaApiResponse;
    return { ok: true, status: res.status, data };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchCaixaContest(
  lottery: LotteryType,
  contestNumber?: number
): Promise<{ data: CaixaApiResponse; provider: 'caixa' | 'fallback' }> {
  const caixaUrl = contestNumber
    ? `${CAIXA_BASE_URL}/${lottery}/${contestNumber}`
    : `${CAIXA_BASE_URL}/${lottery}`;

  const caixaHeaders = {
    Accept: 'application/json, text/plain, */*',
    Origin: 'https://loterias.caixa.gov.br',
    Referer: 'https://loterias.caixa.gov.br/',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };

  const primary = await fetchJsonWithTimeout(caixaUrl, caixaHeaders);
  if (primary.ok && primary.data) {
    return { data: primary.data, provider: 'caixa' };
  }

  // Fallback automático quando o WAF da Caixa bloqueia IP de datacenter (HTTP 403)
  const fallbackUrl = contestNumber
    ? `${FALLBACK_API_BASE_URL}/${lottery}/${contestNumber}`
    : `${FALLBACK_API_BASE_URL}/${lottery}/ultimo`;

  const fallback = await fetchJsonWithTimeout(fallbackUrl, {
    Accept: 'application/json',
  });
  if (fallback.ok && fallback.data) {
    return { data: fallback.data, provider: 'fallback' };
  }

  throw new Error(
    `Caixa retornou HTTP ${primary.status} e fallback retornou HTTP ${fallback.status}.`
  );
}

function mapCaixaResponseToDraw(data: CaixaApiResponse) {
  const contestNumber = Number(data.numero);
  const drawDate = parseBrDateToIso(data.dataApuracao);
  if (!contestNumber || !drawDate || !Array.isArray(data.listaDezenas)) {
    throw new Error('Payload da Caixa incompleto ou fora do formato esperado.');
  }

  const numbers = data.listaDezenas
    .map((d) => Number.parseInt(d, 10))
    .filter((n) => Number.isInteger(n))
    .sort((a, b) => a - b);

  const numbersDrawOrder = Array.isArray(data.dezenasSorteadasOrdemSorteio)
    ? data.dezenasSorteadasOrdemSorteio
        .map((d) => Number.parseInt(d, 10))
        .filter((n) => Number.isInteger(n))
    : undefined;

  const prizes = Array.isArray(data.listaRateioPremio)
    ? data.listaRateioPremio.map((r) => ({
        faixa: r.faixa ?? 0,
        descricao: r.descricaoFaixa ?? '',
        ganhadores: r.numeroDeGanhadores ?? 0,
        valorPremio: r.valorPremio ?? 0,
      }))
    : [];

  return {
    contest_number: contestNumber,
    draw_date: drawDate,
    numbers,
    numbers_draw_order: numbersDrawOrder,
    accumulated: Boolean(data.acumulado),
    prizes,
    next_contest_number: data.numeroConcursoProximo ?? null,
    next_contest_date: parseBrDateToIso(data.dataProximoConcurso),
    estimated_next_prize: data.valorEstimadoProximoConcurso ?? null,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido. Use POST.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Ambiente Supabase não configurado na Edge Function.' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Autorização: aceita (1) x-cron-secret válido OU (2) JWT de usuário admin
  let authorized = false;
  const incomingCronSecret = req.headers.get('x-cron-secret') ?? '';
  if (cronSecret && incomingCronSecret && constantTimeEquals(cronSecret, incomingCronSecret)) {
    authorized = true;
  } else {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token) {
      const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
      if (!userErr && userData.user) {
        const { data: prof } = await adminClient
          .from('loterias_profiles')
          .select('role')
          .eq('id', userData.user.id)
          .maybeSingle();
        if (prof?.role === 'admin') {
          authorized = true;
        }
      }
    }
  }

  if (!authorized) {
    return jsonResponse(
      { error: 'Acesso negado. Apenas administradores ou pg_cron autorizado.' },
      403
    );
  }

  let requestedLotteries: LotteryType[] = ['megasena', 'lotofacil'];
  try {
    const body = (await req.json().catch(() => ({}))) as { lottery?: LotteryType };
    if (body.lottery === 'megasena' || body.lottery === 'lotofacil') {
      requestedLotteries = [body.lottery];
    }
  } catch {
    // Corpo vazio -> sincroniza ambas
  }

  const summary: Record<string, unknown> = {};

  for (const lottery of requestedLotteries) {
    try {
      const { data: latestRow } = await adminClient
        .from('loterias_draws')
        .select('contest_number')
        .eq('lottery', lottery)
        .order('contest_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      const localLatest = latestRow?.contest_number ? Number(latestRow.contest_number) : 0;
      const { data: caixaLatest, provider } = await fetchCaixaContest(lottery);
      const remoteLatest = Number(caixaLatest.numero ?? 0);

      if (!remoteLatest) {
        throw new Error('Não foi possível identificar o número do último concurso na Caixa.');
      }

      if (localLatest > remoteLatest) {
        summary[lottery] = {
          status: 'source_outdated',
          provider,
          latest_contest: localLatest,
          remote_latest: remoteLatest,
          inserted: 0,
          updated: 0,
          games_checked: 0,
        };
        continue;
      }

      if (localLatest === remoteLatest) {
        summary[lottery] = {
          status: 'up_to_date',
          provider,
          latest_contest: localLatest,
          remote_latest: remoteLatest,
          inserted: 0,
          updated: 0,
          games_checked: 0,
        };
        continue;
      }

      const drawsToUpsert = [mapCaixaResponseToDraw(caixaLatest)];

      // Busca concursos intermediários caso tenha ficado mais de 1 sorteio sem sincronizar
      if (localLatest > 0 && remoteLatest - localLatest > 1) {
        const startMissing = Math.max(localLatest + 1, remoteLatest - MAX_BACKFILL_PER_RUN + 1);
        for (let c = startMissing; c < remoteLatest; c += 1) {
          const { data: pastPayload } = await fetchCaixaContest(lottery, c);
          drawsToUpsert.push(mapCaixaResponseToDraw(pastPayload));
        }
      }

      drawsToUpsert.sort((a, b) => a.contest_number - b.contest_number);

      const { data: upsertRes, error: upsertErr } = await adminClient.rpc(
        'loterias_upsert_draws_batch',
        {
          p_lottery: lottery,
          p_source: 'caixa_api',
          p_draws: drawsToUpsert,
        }
      );

      if (upsertErr) {
        throw new Error(upsertErr.message);
      }

      // Dispara conferência automática dos jogos elegíveis para cada concurso recém-importado
      let totalGamesChecked = 0;
      const importedContests = drawsToUpsert.map((d) => d.contest_number);
      const { data: savedDraws } = await adminClient
        .from('loterias_draws')
        .select('id')
        .eq('lottery', lottery)
        .in('contest_number', importedContests);

      for (const sd of savedDraws ?? []) {
        const { data: checked } = await adminClient.rpc('loterias_check_all_games_for_draw', {
          p_draw_id: sd.id,
        });
        totalGamesChecked += Number(checked ?? 0);
      }

      summary[lottery] = {
        status: 'synced',
        ...(upsertRes as Record<string, unknown>),
        games_checked: totalGamesChecked,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro desconhecido ao consultar Caixa.';
      await adminClient.from('loterias_sync_logs').insert({
        lottery,
        source: 'caixa_api',
        status: 'error',
        inserted_count: 0,
        updated_count: 0,
        error_message: message,
      });

      summary[lottery] = {
        status: 'error',
        error: message,
      };
    }
  }

  return jsonResponse({ ok: true, results: summary }, 200);
});
