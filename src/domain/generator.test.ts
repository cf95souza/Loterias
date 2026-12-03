import { describe, expect, it } from 'vitest';
import {
  calculateBetCost,
  defaultGeneratorConfig,
  generateGames,
  isPopularPattern,
  numbersSignature,
} from './generator';
import { createSeededRng } from './backtester';

describe('domain/generator', () => {
  it('calcula corretamente o custo combinatório de apostas simples e múltiplas', () => {
    expect(calculateBetCost('megasena', 6)).toBe(5);
    expect(calculateBetCost('megasena', 7)).toBe(35); // C(7,6) * 5
    expect(calculateBetCost('lotofacil', 15)).toBe(3);
    expect(calculateBetCost('lotofacil', 16)).toBe(48); // C(16,15) * 3
  });

  it('detecta padrões humanos populares na Mega-Sena', () => {
    expect(isPopularPattern('megasena', [1, 2, 3, 4, 20, 45])).toBe(true); // 4 consecutivas
    expect(isPopularPattern('megasena', [3, 8, 12, 19, 25, 31])).toBe(true); // todas <= 31
    expect(isPopularPattern('megasena', [4, 15, 23, 38, 47, 59])).toBe(false);
  });

  it('respeita dezenas fixas, excluídas, pares/ímpares, soma e exclusão de já sorteadas', () => {
    const cfg = {
      ...defaultGeneratorConfig('megasena'),
      gamesCount: 6,
      fixedNumbers: [10, 50],
      excludedNumbers: [1, 2, 3, 4, 5],
      evenMin: 2,
      evenMax: 4,
      sumMin: 130,
      sumMax: 240,
      repeatPrevMin: null,
      repeatPrevMax: null,
      avoidPastDraws: true,
    };

    const past = new Set<string>([numbersSignature([10, 15, 25, 35, 45, 50])]);

    const result = generateGames({
      lottery: 'megasena',
      config: cfg,
      pastDrawSignatures: past,
      rng: createSeededRng(42),
    });

    expect(result.games).toHaveLength(6);
    for (const g of result.games) {
      expect(g.numbers).toHaveLength(6);
      expect(g.numbers).toContain(10);
      expect(g.numbers).toContain(50);
      for (const exc of cfg.excludedNumbers) {
        expect(g.numbers).not.toContain(exc);
      }
      expect(g.evenCount).toBeGreaterThanOrEqual(2);
      expect(g.evenCount).toBeLessThanOrEqual(4);
      expect(g.sum).toBeGreaterThanOrEqual(130);
      expect(g.sum).toBeLessThanOrEqual(240);
      expect(past.has(numbersSignature(g.numbers))).toBe(false);
    }
  });
});
