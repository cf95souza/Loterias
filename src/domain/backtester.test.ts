import { describe, expect, it } from 'vitest';
import { runHistoricalBacktest } from './backtester';
import { defaultGeneratorConfig } from './generator';
import type { LoteriasDraw } from '../types/database';

function makeMockDraws(count: number): LoteriasDraw[] {
  return Array.from({ length: count }, (_, idx) => {
    const c = idx + 1;
    const base = (idx * 3) % 50;
    const numbers = [base + 1, base + 2, base + 4, base + 7, base + 9, base + 11].sort(
      (a, b) => a - b
    );
    return {
      id: c,
      lottery: 'megasena',
      contest_number: c,
      draw_date: '2025-01-01',
      numbers,
      numbers_draw_order: numbers,
      even_count: numbers.filter((n) => n % 2 === 0).length,
      odd_count: numbers.filter((n) => n % 2 !== 0).length,
      sum_numbers: numbers.reduce((a, b) => a + b, 0),
      prime_count: 1,
      fibonacci_count: 1,
      accumulated: true,
      prizes: [
        { faixa: 1, descricao: '6 acertos', ganhadores: 0, valorPremio: 0 },
        { faixa: 2, descricao: '5 acertos', ganhadores: 20, valorPremio: 40000 },
        { faixa: 3, descricao: '4 acertos', ganhadores: 1500, valorPremio: 900 },
      ],
      next_contest_number: c + 1,
      next_contest_date: null,
      estimated_next_prize: null,
      source: 'excel',
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
    };
  });
}

describe('domain/backtester', () => {
  it('executa simulação cronológica sem vazamento de futuro comparando com aleatório', () => {
    const draws = makeMockDraws(30);
    const result = runHistoricalBacktest({
      lottery: 'megasena',
      drawsAscending: draws,
      strategyConfig: defaultGeneratorConfig('megasena'),
      lastNContests: 15,
      gamesPerContest: 3,
      seed: 12345,
    });

    expect(result.contestsSimulated).toBe(15);
    expect(result.fromContest).toBe(16);
    expect(result.toContest).toBe(30);
    expect(result.strategy.totalBets).toBe(45);
    expect(result.randomBenchmark.totalBets).toBe(45);
    expect(result.strategy.totalCost).toBe(225);
    expect(result.curve).toHaveLength(15);
  });
});
