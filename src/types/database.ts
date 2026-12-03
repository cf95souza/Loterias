import type { LotteryType } from '../domain/lotteries';

export type DrawSource = 'excel' | 'caixa_api' | 'manual';
export type UserRole = 'user' | 'admin';

export interface LoteriasProfile {
  id: string;
  email: string | null;
  display_name: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface DrawPrizeTier {
  descricao?: string;
  faixa?: number;
  ganhadores?: number;
  valorPremio?: number;
}

export interface LoteriasDraw {
  id: number;
  lottery: LotteryType;
  contest_number: number;
  draw_date: string;
  numbers: number[];
  numbers_draw_order: number[] | null;
  even_count: number;
  odd_count: number;
  sum_numbers: number;
  prime_count: number;
  fibonacci_count: number;
  accumulated: boolean;
  prizes: DrawPrizeTier[];
  next_contest_number: number | null;
  next_contest_date: string | null;
  estimated_next_prize: number | null;
  source: DrawSource;
  created_at: string;
  updated_at: string;
}

export interface LoteriasSyncLog {
  id: number;
  lottery: LotteryType;
  source: DrawSource;
  status: 'success' | 'partial' | 'error';
  inserted_count: number;
  updated_count: number;
  latest_contest: number | null;
  error_message: string | null;
  executed_by: string | null;
  created_at: string;
}

export interface OverviewSummary {
  totalDraws: number;
  latestDraw: LoteriasDraw | null;
  lastSync: LoteriasSyncLog | null;
  totalSavedGames: number;
  schemaMissing?: boolean;
}

export interface LoteriasStrategy {
  id: string;
  user_id: string;
  lottery: LotteryType;
  name: string;
  description: string | null;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface LoteriasGameCheck {
  id: number;
  user_id: string;
  game_id: string;
  draw_id: number;
  hits: number;
  matched_numbers: number[];
  is_winner: boolean;
  prize_tier: string | null;
  prize_value: number;
  checked_at: string;
  loterias_draws?: {
    contest_number: number;
    draw_date: string;
    numbers: number[];
  } | null;
}

export interface LoteriasGeneratedGame {
  id: string;
  user_id: string;
  lottery: LotteryType;
  strategy_id: string | null;
  target_contest: number | null;
  numbers: number[];
  even_count: number;
  odd_count: number;
  sum_numbers: number;
  is_played: boolean;
  bet_cost: number;
  notes: string | null;
  created_at: string;
  loterias_game_checks?: LoteriasGameCheck[];
}

export interface LoteriasBacktestRun {
  id: string;
  user_id: string;
  lottery: LotteryType;
  strategy_id: string | null;
  strategy_name: string;
  strategy_snapshot: Record<string, unknown>;
  from_contest: number;
  to_contest: number;
  games_per_contest: number;
  total_bets: number;
  total_cost: number;
  total_return: number;
  roi_percent: number;
  hits_distribution: Record<string, number>;
  random_benchmark: Record<string, unknown>;
  created_at: string;
}
