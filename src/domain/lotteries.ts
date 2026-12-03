export type LotteryType = 'megasena' | 'lotofacil';

export interface LotteryConfig {
  id: LotteryType;
  name: string;
  shortName: string;
  minNumber: number;
  maxNumber: number;
  drawSize: number;
  minBetSize: number;
  maxBetSize: number;
  minWinningHits: number;
  baseBetCost: number;
  gridColsDesktop: number;
  gridColsMobile: number;
  accentHex: string;
  badgeClasses: string;
  activeNavClasses: string;
  ballSelectedClasses: string;
}

export const LOTTERIES: Record<LotteryType, LotteryConfig> = {
  megasena: {
    id: 'megasena',
    name: 'Mega-Sena',
    shortName: 'Mega',
    minNumber: 1,
    maxNumber: 60,
    drawSize: 6,
    minBetSize: 6,
    maxBetSize: 20,
    minWinningHits: 4,
    baseBetCost: 5.0,
    gridColsDesktop: 10,
    gridColsMobile: 6,
    accentHex: '#34C759',
    badgeClasses:
      'bg-[#34C759]/12 text-[#1E8E3E] dark:text-[#30D158] border-[#34C759]/25',
    activeNavClasses:
      'bg-[#34C759]/14 text-[#1E8E3E] dark:text-[#30D158] border-[#34C759]/30 font-semibold',
    ballSelectedClasses:
      'bg-gradient-to-b from-[#34C759] to-[#249A43] text-white border-[#28B44D]/60 shadow-[0_2px_8px_rgba(52,199,89,0.35)]',
  },
  lotofacil: {
    id: 'lotofacil',
    name: 'Lotofácil',
    shortName: 'Loto',
    minNumber: 1,
    maxNumber: 25,
    drawSize: 15,
    minBetSize: 15,
    maxBetSize: 20,
    minWinningHits: 11,
    baseBetCost: 3.0,
    gridColsDesktop: 5,
    gridColsMobile: 5,
    accentHex: '#AF52DE',
    badgeClasses:
      'bg-[#AF52DE]/12 text-[#8930B8] dark:text-[#BF5AF2] border-[#AF52DE]/25',
    activeNavClasses:
      'bg-[#AF52DE]/14 text-[#8930B8] dark:text-[#BF5AF2] border-[#AF52DE]/30 font-semibold',
    ballSelectedClasses:
      'bg-gradient-to-b from-[#BF5AF2] to-[#9636C9] text-white border-[#AF52DE]/60 shadow-[0_2px_8px_rgba(175,82,222,0.35)]',
  },
};

const PRIME_SET = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59]);
const FIBONACCI_SET = new Set([1, 2, 3, 5, 8, 13, 21, 34, 55]);

export function formatBallNumber(n: number): string {
  return String(n).padStart(2, '0');
}

export interface NumbersValidationResult {
  valid: boolean;
  normalized: number[];
  error?: string;
}

export function validateNumbers(
  lottery: LotteryType,
  numbers: number[],
  isOfficialDraw = false
): NumbersValidationResult {
  const cfg = LOTTERIES[lottery];

  if (!Array.isArray(numbers) || numbers.length === 0) {
    return { valid: false, normalized: [], error: 'Informe ao menos uma dezena.' };
  }

  const unique = new Set<number>();
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < cfg.minNumber || n > cfg.maxNumber) {
      return {
        valid: false,
        normalized: [],
        error: `Dezena inválida (${n}). Valores permitidos para ${cfg.name}: ${cfg.minNumber} a ${cfg.maxNumber}.`,
      };
    }
    if (unique.has(n)) {
      return {
        valid: false,
        normalized: [],
        error: `Dezena duplicada detectada: ${formatBallNumber(n)}.`,
      };
    }
    unique.add(n);
  }

  const maxAllowed = isOfficialDraw ? cfg.drawSize : cfg.maxBetSize;
  if (unique.size < cfg.minBetSize || unique.size > maxAllowed) {
    return {
      valid: false,
      normalized: [],
      error: isOfficialDraw
        ? `${cfg.name} exige exatamente ${cfg.drawSize} dezenas no sorteio.`
        : `${cfg.name} aceita entre ${cfg.minBetSize} e ${cfg.maxBetSize} dezenas por aposta.`,
    };
  }

  const normalized = Array.from(unique).sort((a, b) => a - b);
  return { valid: true, normalized };
}

export interface NumbersMetrics {
  evenCount: number;
  oddCount: number;
  sum: number;
  primeCount: number;
  fibonacciCount: number;
}

export function computeMetrics(numbers: number[]): NumbersMetrics {
  let evenCount = 0;
  let oddCount = 0;
  let sum = 0;
  let primeCount = 0;
  let fibonacciCount = 0;

  for (const n of numbers) {
    if (n % 2 === 0) evenCount += 1;
    else oddCount += 1;
    sum += n;
    if (PRIME_SET.has(n)) primeCount += 1;
    if (FIBONACCI_SET.has(n)) fibonacciCount += 1;
  }

  return { evenCount, oddCount, sum, primeCount, fibonacciCount };
}

export function countMatches(betNumbers: number[], drawNumbers: number[]): number[] {
  const drawSet = new Set(drawNumbers);
  return betNumbers.filter((n) => drawSet.has(n)).sort((a, b) => a - b);
}

export function formatCurrencyBRL(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatDateBR(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}
