import { supabase } from '../lib/supabase';
import type { LotteryType } from '../domain/lotteries';
import type { GeneratorConfig } from '../domain/generator';
import type { BacktestSimulationResult } from '../domain/backtester';
import type {
  LoteriasBacktestRun,
  LoteriasDraw,
  LoteriasGeneratedGame,
  LoteriasStrategy,
} from '../types/database';

/**
 * Busca 100% dos concursos de uma modalidade em ordem crescente (paginando de 1000 em 1000
 * para não truncar no limite padrão do PostgREST).
 */
export async function fetchAllDrawsAscending(lottery: LotteryType): Promise<LoteriasDraw[]> {
  const pageSize = 1000;
  let offset = 0;
  const all: LoteriasDraw[] = [];

  while (true) {
    const { data, error } = await supabase
      .from('loterias_draws')
      .select('*')
      .eq('lottery', lottery)
      .order('contest_number', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);
    const batch = (data ?? []) as LoteriasDraw[];
    all.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  return all;
}

// ----------------------------------------------------------------------------
// ESTRATÉGIAS
// ----------------------------------------------------------------------------
export async function fetchStrategies(lottery: LotteryType): Promise<LoteriasStrategy[]> {
  const { data, error } = await supabase
    .from('loterias_strategies')
    .select('*')
    .eq('lottery', lottery)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as LoteriasStrategy[];
}

export async function saveStrategy(params: {
  lottery: LotteryType;
  name: string;
  description?: string;
  config: GeneratorConfig;
}): Promise<LoteriasStrategy> {
  const { data, error } = await supabase
    .from('loterias_strategies')
    .insert({
      lottery: params.lottery,
      name: params.name.trim(),
      description: params.description?.trim() || null,
      config: params.config,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as LoteriasStrategy;
}

export async function deleteStrategy(id: string): Promise<void> {
  const { error } = await supabase.from('loterias_strategies').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ----------------------------------------------------------------------------
// JOGOS GERADOS & CONFERÊNCIA
// ----------------------------------------------------------------------------
export async function saveGeneratedGamesBatch(params: {
  lottery: LotteryType;
  strategyId?: string | null;
  targetContest?: number | null;
  isPlayed: boolean;
  notes?: string;
  games: { numbers: number[]; cost: number }[];
}): Promise<number> {
  if (params.games.length === 0) return 0;

  const payload = params.games.map((g) => ({
    lottery: params.lottery,
    strategy_id: params.strategyId ?? null,
    target_contest: params.targetContest ?? null,
    numbers: g.numbers,
    is_played: params.isPlayed,
    bet_cost: g.cost,
    notes: params.notes?.trim() || null,
  }));

  const { error } = await supabase.from('loterias_generated_games').insert(payload);
  if (error) throw new Error(error.message);
  return payload.length;
}

export async function fetchSavedGamesWithChecks(
  lottery: LotteryType
): Promise<LoteriasGeneratedGame[]> {
  const { data, error } = await supabase
    .from('loterias_generated_games')
    .select(
      `
      *,
      loterias_game_checks (
        id,
        user_id,
        game_id,
        draw_id,
        hits,
        matched_numbers,
        is_winner,
        prize_tier,
        prize_value,
        checked_at,
        loterias_draws (
          contest_number,
          draw_date,
          numbers
        )
      )
    `
    )
    .eq('lottery', lottery)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) throw new Error(error.message);
  return (data ?? []) as LoteriasGeneratedGame[];
}

export async function toggleGamePlayed(gameId: string, isPlayed: boolean): Promise<void> {
  const { error } = await supabase
    .from('loterias_generated_games')
    .update({ is_played: isPlayed })
    .eq('id', gameId);

  if (error) throw new Error(error.message);
}

export async function deleteGeneratedGame(gameId: string): Promise<void> {
  const { error } = await supabase
    .from('loterias_generated_games')
    .delete()
    .eq('id', gameId);

  if (error) throw new Error(error.message);
}

export async function checkMyGamesAgainstDraw(drawId: number): Promise<number> {
  const { data, error } = await supabase.rpc('loterias_check_my_games_against_draw', {
    p_draw_id: drawId,
  });

  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

// ----------------------------------------------------------------------------
// BACKTEST RUNS
// ----------------------------------------------------------------------------
export async function fetchBacktestRuns(lottery: LotteryType): Promise<LoteriasBacktestRun[]> {
  const { data, error } = await supabase
    .from('loterias_backtest_runs')
    .select('*')
    .eq('lottery', lottery)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error) throw new Error(error.message);
  return (data ?? []) as LoteriasBacktestRun[];
}

export async function saveBacktestRun(params: {
  lottery: LotteryType;
  strategyId?: string | null;
  strategyName: string;
  strategyConfig: GeneratorConfig;
  result: BacktestSimulationResult;
}): Promise<LoteriasBacktestRun> {
  const { data, error } = await supabase
    .from('loterias_backtest_runs')
    .insert({
      lottery: params.lottery,
      strategy_id: params.strategyId ?? null,
      strategy_name: params.strategyName.trim(),
      strategy_snapshot: params.strategyConfig,
      from_contest: params.result.fromContest,
      to_contest: params.result.toContest,
      games_per_contest: params.result.gamesPerContest,
      total_bets: params.result.strategy.totalBets,
      total_cost: params.result.strategy.totalCost,
      total_return: params.result.strategy.totalReturn,
      roi_percent: params.result.strategy.roiPercent,
      hits_distribution: params.result.strategy.hitsDistribution,
      random_benchmark: {
        totalCost: params.result.randomBenchmark.totalCost,
        totalReturn: params.result.randomBenchmark.totalReturn,
        roiPercent: params.result.randomBenchmark.roiPercent,
        winningBets: params.result.randomBenchmark.winningBets,
        bestHit: params.result.randomBenchmark.bestHit,
        hitsDistribution: params.result.randomBenchmark.hitsDistribution,
      },
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as LoteriasBacktestRun;
}

export async function deleteBacktestRun(id: string): Promise<void> {
  const { error } = await supabase.from('loterias_backtest_runs').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
