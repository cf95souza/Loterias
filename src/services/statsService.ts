import { supabase } from '../lib/supabase';
import type { LotteryType } from '../domain/lotteries';
import type { DrawPatternsSummary, NumberStatRow } from '../domain/stats';
import type { LoteriasDraw } from '../types/database';

export async function fetchNumberStats(
  lottery: LotteryType,
  lastN: number | null
): Promise<NumberStatRow[]> {
  const { data, error } = await supabase.rpc('loterias_get_number_stats', {
    p_lottery: lottery,
    p_last_n: lastN,
  });

  if (error) throw new Error(error.message);

  const rows = (data ?? []) as Array<{
    number_val: number;
    frequency: number | string;
    frequency_pct: number | string;
    last_contest: number | null;
    current_delay: number;
    total_draws: number;
  }>;

  return rows.map((r) => ({
    number_val: Number(r.number_val),
    frequency: Number(r.frequency),
    frequency_pct: Number(r.frequency_pct),
    last_contest: r.last_contest !== null ? Number(r.last_contest) : null,
    current_delay: Number(r.current_delay),
    total_draws: Number(r.total_draws),
  }));
}

export async function fetchDrawPatterns(
  lottery: LotteryType,
  lastN: number | null
): Promise<DrawPatternsSummary> {
  const { data, error } = await supabase.rpc('loterias_get_draw_patterns', {
    p_lottery: lottery,
    p_last_n: lastN,
  });

  if (error) throw new Error(error.message);

  const raw = (data ?? {}) as Partial<DrawPatternsSummary>;
  return {
    total_draws: Number(raw.total_draws ?? 0),
    latest_contest: raw.latest_contest != null ? Number(raw.latest_contest) : null,
    avg_sum: raw.avg_sum != null ? Number(raw.avg_sum) : null,
    min_sum: raw.min_sum != null ? Number(raw.min_sum) : null,
    max_sum: raw.max_sum != null ? Number(raw.max_sum) : null,
    avg_even: raw.avg_even != null ? Number(raw.avg_even) : null,
    avg_primes: raw.avg_primes != null ? Number(raw.avg_primes) : null,
    avg_fibonacci: raw.avg_fibonacci != null ? Number(raw.avg_fibonacci) : null,
    avg_repeated_from_prev:
      raw.avg_repeated_from_prev != null ? Number(raw.avg_repeated_from_prev) : null,
    even_distribution: raw.even_distribution ?? {},
    repeat_distribution: raw.repeat_distribution ?? {},
  };
}

export interface DrawsQueryParams {
  lottery: LotteryType;
  page: number;
  pageSize: number;
  contestSearch?: number | null;
  filterNumber?: number | null;
}

export interface DrawsPageResult {
  rows: LoteriasDraw[];
  total: number;
}

export async function fetchPaginatedDraws({
  lottery,
  page,
  pageSize,
  contestSearch,
  filterNumber,
}: DrawsQueryParams): Promise<DrawsPageResult> {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('loterias_draws')
    .select('*', { count: 'exact' })
    .eq('lottery', lottery)
    .order('contest_number', { ascending: false });

  if (contestSearch && contestSearch > 0) {
    query = query.eq('contest_number', contestSearch);
  }
  if (filterNumber && filterNumber > 0) {
    query = query.contains('numbers', [filterNumber]);
  }

  const { data, count, error } = await query.range(from, to);
  if (error) throw new Error(error.message);

  return {
    rows: (data ?? []) as LoteriasDraw[],
    total: count ?? 0,
  };
}
