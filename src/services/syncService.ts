import { supabase } from '../lib/supabase';
import type { LotteryType } from '../domain/lotteries';
import type { ParsedDrawInput } from '../domain/caixaExcelParser';
import type { DrawSource, LoteriasDraw, LoteriasSyncLog } from '../types/database';

export interface BatchImportProgress {
  currentBatch: number;
  totalBatches: number;
  processedDraws: number;
  totalDraws: number;
}

export interface BatchImportResult {
  inserted: number;
  updated: number;
  latestContest: number | null;
}

const DEFAULT_CHUNK_SIZE = 400;

export async function importDrawsInBatches(
  lottery: LotteryType,
  source: DrawSource,
  draws: ParsedDrawInput[],
  onProgress?: (progress: BatchImportProgress) => void
): Promise<BatchImportResult> {
  if (draws.length === 0) {
    return { inserted: 0, updated: 0, latestContest: null };
  }

  const totalBatches = Math.ceil(draws.length / DEFAULT_CHUNK_SIZE);
  let totalInserted = 0;
  let totalUpdated = 0;
  let latestContest: number | null = null;

  for (let i = 0; i < totalBatches; i += 1) {
    const start = i * DEFAULT_CHUNK_SIZE;
    const chunk = draws.slice(start, start + DEFAULT_CHUNK_SIZE);

    onProgress?.({
      currentBatch: i + 1,
      totalBatches,
      processedDraws: start,
      totalDraws: draws.length,
    });

    const { data, error } = await supabase.rpc('loterias_upsert_draws_batch', {
      p_lottery: lottery,
      p_source: source,
      p_draws: chunk,
    });

    if (error) {
      throw new Error(`Erro no lote ${i + 1}/${totalBatches}: ${error.message}`);
    }

    const res = data as { inserted?: number; updated?: number; latest_contest?: number | null };
    totalInserted += res?.inserted ?? 0;
    totalUpdated += res?.updated ?? 0;
    if (res?.latest_contest && (!latestContest || res.latest_contest > latestContest)) {
      latestContest = res.latest_contest;
    }

    onProgress?.({
      currentBatch: i + 1,
      totalBatches,
      processedDraws: Math.min(start + chunk.length, draws.length),
      totalDraws: draws.length,
    });
  }

  return {
    inserted: totalInserted,
    updated: totalUpdated,
    latestContest,
  };
}

export async function fetchSyncLogs(
  lottery: LotteryType,
  limit = 15
): Promise<LoteriasSyncLog[]> {
  const { data, error } = await supabase
    .from('loterias_sync_logs')
    .select('*')
    .eq('lottery', lottery)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as LoteriasSyncLog[];
}

export async function fetchRecentDraws(
  lottery: LotteryType,
  limit = 10
): Promise<LoteriasDraw[]> {
  const { data, error } = await supabase
    .from('loterias_draws')
    .select('*')
    .eq('lottery', lottery)
    .order('contest_number', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as LoteriasDraw[];
}

export interface CaixaSyncOutcome {
  status: 'up_to_date' | 'synced' | 'source_outdated' | 'error';
  provider?: 'caixa' | 'fallback';
  inserted?: number;
  updated?: number;
  latest_contest?: number;
  remote_latest?: number;
  games_checked?: number;
  error?: string;
}

export async function triggerCaixaApiSync(lottery: LotteryType): Promise<CaixaSyncOutcome> {
  const { data, error } = await supabase.functions.invoke('sync-caixa', {
    body: { lottery },
  });

  if (error) {
    throw new Error(
      `Edge Function sync-caixa indisponível (${error.message}). Verifique se ela já foi publicada via Supabase CLI (instruções na Seção 4 de database.md).`
    );
  }

  const payload = data as { results?: Record<string, CaixaSyncOutcome>; error?: string } | null;
  if (payload?.error) {
    throw new Error(payload.error);
  }

  const outcome = payload?.results?.[lottery];
  if (!outcome) {
    throw new Error('Resposta inesperada da Edge Function sync-caixa.');
  }

  return outcome;
}
