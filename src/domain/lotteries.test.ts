import { describe, expect, it } from 'vitest';
import {
  computeMetrics,
  countMatches,
  formatBallNumber,
  validateNumbers,
} from './lotteries';

describe('domain/lotteries', () => {
  it('formata dezenas com dois dígitos', () => {
    expect(formatBallNumber(1)).toBe('01');
    expect(formatBallNumber(9)).toBe('09');
    expect(formatBallNumber(60)).toBe('60');
  });

  it('valida e ordena dezenas válidas da Mega-Sena', () => {
    const res = validateNumbers('megasena', [60, 4, 21, 13, 6, 28], true);
    expect(res.valid).toBe(true);
    expect(res.normalized).toEqual([4, 6, 13, 21, 28, 60]);
  });

  it('rejeita duplicatas e valores fora do intervalo na Mega-Sena', () => {
    expect(validateNumbers('megasena', [1, 2, 3, 4, 5, 5], true).valid).toBe(false);
    expect(validateNumbers('megasena', [1, 2, 3, 4, 5, 61], true).valid).toBe(false);
    expect(validateNumbers('megasena', [0, 2, 3, 4, 5, 6], true).valid).toBe(false);
  });

  it('valida dezenas da Lotofácil (sorteio oficial e aposta múltipla)', () => {
    const official = Array.from({ length: 15 }, (_, i) => i + 1);
    const bet18 = Array.from({ length: 18 }, (_, i) => i + 1);

    expect(validateNumbers('lotofacil', official, true).valid).toBe(true);
    expect(validateNumbers('lotofacil', bet18, true).valid).toBe(false);
    expect(validateNumbers('lotofacil', bet18, false).valid).toBe(true);
    expect(validateNumbers('lotofacil', [...official.slice(0, 14), 26], true).valid).toBe(false);
  });

  it('calcula métricas corretamente (pares, ímpares, soma, primos e Fibonacci)', () => {
    const metrics = computeMetrics([2, 3, 5, 8, 13, 20]);
    expect(metrics).toEqual({
      evenCount: 3,
      oddCount: 3,
      sum: 51,
      primeCount: 4,
      fibonacciCount: 5,
    });
  });

  it('confere acertos ordenados entre aposta e concurso', () => {
    const hits = countMatches([4, 10, 13, 25, 28, 59], [4, 6, 13, 21, 26, 28]);
    expect(hits).toEqual([4, 13, 28]);
  });
});
