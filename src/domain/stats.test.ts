import { describe, expect, it } from 'vitest';
import {
  buildEvenDistributionSeries,
  buildRepeatDistributionSeries,
  getTheoreticalExpectedPct,
  getTopDelayedNumbers,
  getTopHotNumbers,
  normalizeHeatMap,
  type NumberStatRow,
} from './stats';

const SAMPLE_STATS: NumberStatRow[] = [
  { number_val: 1, frequency: 10, frequency_pct: 10, last_contest: 95, current_delay: 5, total_draws: 100 },
  { number_val: 2, frequency: 20, frequency_pct: 20, last_contest: 100, current_delay: 0, total_draws: 100 },
  { number_val: 3, frequency: 15, frequency_pct: 15, last_contest: 80, current_delay: 20, total_draws: 100 },
];

describe('domain/stats', () => {
  it('calcula probabilidade teórica correta por modalidade', () => {
    expect(getTheoreticalExpectedPct('megasena')).toBe(10);
    expect(getTheoreticalExpectedPct('lotofacil')).toBe(60);
  });

  it('normaliza mapa de calor entre 0 e 1', () => {
    const freqHeat = normalizeHeatMap(SAMPLE_STATS, 'frequency');
    expect(freqHeat.get(1)).toBe(0);
    expect(freqHeat.get(3)).toBe(0.5);
    expect(freqHeat.get(2)).toBe(1);

    const delayHeat = normalizeHeatMap(SAMPLE_STATS, 'delay');
    expect(delayHeat.get(2)).toBe(0);
    expect(delayHeat.get(3)).toBe(1);
  });

  it('ordena rankings de quentes e atrasadas corretamente', () => {
    const hot = getTopHotNumbers(SAMPLE_STATS, 2);
    expect(hot.map((s) => s.number_val)).toEqual([2, 3]);

    const delayed = getTopDelayedNumbers(SAMPLE_STATS, 2);
    expect(delayed.map((s) => s.number_val)).toEqual([3, 1]);
  });

  it('gera séries ordenadas de pares/ímpares e repetidas', () => {
    const evenSeries = buildEvenDistributionSeries('megasena', { '4': 30, '2': 20, '3': 50 }, 100);
    expect(evenSeries.map((p) => p.label)).toEqual(['2P / 4I', '3P / 3I', '4P / 2I']);
    expect(evenSeries[1]?.pct).toBe(50);

    const repeatSeries = buildRepeatDistributionSeries({ '1': 30, '0': 70 });
    expect(repeatSeries.map((p) => p.label)).toEqual(['0 rep.', '1 rep.']);
    expect(repeatSeries[0]?.pct).toBe(70);
  });
});
