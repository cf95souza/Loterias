import { supabase } from '../lib/supabase';
import type { LotteryType } from '../domain/lotteries';
import type { LoteriasDraw, LoteriasSyncLog, OverviewSummary } from '../types/database';

function isMissingRelationError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true;
  return Boolean(message && message.toLowerCase().includes('loterias_draws'));
}

export async function fetchOverviewSummary(lottery: LotteryType): Promise<OverviewSummary> {
  const [drawsCountRes, latestDrawRes, lastSyncRes, gamesCountRes] = await Promise.all([
    supabase
      .from('loterias_draws')
      .select('id', { count: 'exact', head: true })
      .eq('lottery', lottery),
    supabase
      .from('loterias_draws')
      .select('*')
      .eq('lottery', lottery)
      .order('contest_number', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('loterias_sync_logs')
      .select('*')
      .eq('lottery', lottery)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('loterias_generated_games')
      .select('id', { count: 'exact', head: true })
      .eq('lottery', lottery),
  ]);

  if (drawsCountRes.error) {
    if (isMissingRelationError(drawsCountRes.error.code, drawsCountRes.error.message)) {
      return {
        totalDraws: 0,
        latestDraw: null,
        lastSync: null,
        totalSavedGames: 0,
        schemaMissing: true,
      };
    }
    throw new Error(drawsCountRes.error.message);
  }

  return {
    totalDraws: drawsCountRes.count ?? 0,
    latestDraw: (latestDrawRes.data as LoteriasDraw | null) ?? null,
    lastSync: (lastSyncRes.data as LoteriasSyncLog | null) ?? null,
    totalSavedGames: gamesCountRes.count ?? 0,
    schemaMissing: false,
  };
}
