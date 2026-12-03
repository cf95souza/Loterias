import { LOTTERIES, type LotteryType } from './lotteries';

export interface NumberStatRow {
  number_val: number;
  frequency: number;
  frequency_pct: number;
  last_contest: number | null;
  current_delay: number;
  total_draws: number;
}

export interface DrawPatternsSummary {
  total_draws: number;
  latest_contest: number | null;
  avg_sum: number | null;
  min_sum: number | null;
  max_sum: number | null;
  avg_even: number | null;
  avg_primes: number | null;
  avg_fibonacci: number | null;
  avg_repeated_from_prev: number | null;
  even_distribution: Record<string, number>;
  repeat_distribution: Record<string, number>;
}

export interface DistributionBarPoint {
  key: number;
  label: string;
  count: number;
  pct: number;
}

/**
 * Probabilidade teórica (em %) de qualquer dezena individual sair em um único sorteio.
 * Mega-Sena: 6 / 60 = 10% | Lotofácil: 15 / 25 = 60%
 */
export function getTheoreticalExpectedPct(lottery: LotteryType): number {
  const cfg = LOTTERIES[lottery];
  return Number(((cfg.drawSize / cfg.maxNumber) * 100).toFixed(2));
}

/**
 * Normaliza valores em uma escala [0, 1] para coloração de mapa de calor.
 */
export function normalizeHeatMap(
  stats: NumberStatRow[],
  metric: 'frequency' | 'delay'
): Map<number, number> {
  const values = stats.map((s) => (metric === 'frequency' ? s.frequency : s.current_delay));
  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 0;
  const span = maxVal - minVal;

  const map = new Map<number, number>();
  for (const row of stats) {
    const raw = metric === 'frequency' ? row.frequency : row.current_delay;
    const ratio = span > 0 ? (raw - minVal) / span : 0.5;
    map.set(row.number_val, ratio);
  }
  return map;
}

export function getTopHotNumbers(stats: NumberStatRow[], limit = 10): NumberStatRow[] {
  return [...stats]
    .sort((a, b) => b.frequency - a.frequency || a.number_val - b.number_val)
    .slice(0, limit);
}

export function getTopColdNumbers(stats: NumberStatRow[], limit = 10): NumberStatRow[] {
  return [...stats]
    .sort((a, b) => a.frequency - b.frequency || a.number_val - b.number_val)
    .slice(0, limit);
}

export function getTopDelayedNumbers(stats: NumberStatRow[], limit = 10): NumberStatRow[] {
  return [...stats]
    .sort((a, b) => b.current_delay - a.current_delay || a.number_val - b.number_val)
    .slice(0, limit);
}

export function buildEvenDistributionSeries(
  lottery: LotteryType,
  dist: Record<string, number>,
  totalDraws: number
): DistributionBarPoint[] {
  const drawSize = LOTTERIES[lottery].drawSize;
  return Object.entries(dist)
    .map(([k, count]) => {
      const even = Number(k);
      const odd = drawSize - even;
      const pct = totalDraws > 0 ? Number(((count / totalDraws) * 100).toFixed(1)) : 0;
      return {
        key: even,
        label: `${even}P / ${odd}I`,
        count,
        pct,
      };
    })
    .sort((a, b) => a.key - b.key);
}

export function buildRepeatDistributionSeries(
  dist: Record<string, number>
): DistributionBarPoint[] {
  const entries = Object.entries(dist).map(([k, count]) => ({
    key: Number(k),
    count,
  }));
  const total = entries.reduce((acc, item) => acc + item.count, 0);

  return entries
    .map((item) => ({
      key: item.key,
      label: `${item.key} rep.`,
      count: item.count,
      pct: total > 0 ? Number(((item.count / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => a.key - b.key);
}
