import {
  computeMetrics,
  countMatches,
  LOTTERIES,
  type LotteryType,
} from './lotteries';
import type { NumberStatRow } from './stats';

export type WeightMode = 'uniform' | 'hot' | 'cold' | 'delayed' | 'balanced';

export interface GeneratorConfig {
  betSize: number;
  gamesCount: number;
  weightMode: WeightMode;
  evenMin: number;
  evenMax: number;
  sumMin: number;
  sumMax: number;
  repeatPrevMin: number | null;
  repeatPrevMax: number | null;
  fixedNumbers: number[];
  excludedNumbers: number[];
  avoidPopularPatterns: boolean;
  avoidPastDraws: boolean;
}

export interface GeneratedGameCandidate {
  numbers: number[];
  evenCount: number;
  oddCount: number;
  sum: number;
  primeCount: number;
  fibonacciCount: number;
  repeatedFromPrev: number | null;
  cost: number;
}

export interface GenerationResult {
  games: GeneratedGameCandidate[];
  attempts: number;
  warning?: string;
}

export function defaultGeneratorConfig(lottery: LotteryType): GeneratorConfig {
  if (lottery === 'megasena') {
    return {
      betSize: 6,
      gamesCount: 5,
      weightMode: 'balanced',
      evenMin: 2,
      evenMax: 4,
      sumMin: 120,
      sumMax: 245,
      repeatPrevMin: 0,
      repeatPrevMax: 2,
      fixedNumbers: [],
      excludedNumbers: [],
      avoidPopularPatterns: true,
      avoidPastDraws: true,
    };
  }

  return {
    betSize: 15,
    gamesCount: 5,
    weightMode: 'balanced',
    evenMin: 6,
    evenMax: 9,
    sumMin: 165,
    sumMax: 225,
    repeatPrevMin: 7,
    repeatPrevMax: 11,
    fixedNumbers: [],
    excludedNumbers: [],
    avoidPopularPatterns: true,
    avoidPastDraws: true,
  };
}

/**
 * Calcula coeficiente binomial C(n, k) de forma exata para inteiros pequenos.
 */
export function combinations(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  const r = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= r; i += 1) {
    result = (result * (n - r + i)) / i;
  }
  return Math.round(result);
}

/**
 * Custo estimado da aposta proporcional ao número de combinações simples contidas.
 */
export function calculateBetCost(lottery: LotteryType, betSize: number): number {
  const cfg = LOTTERIES[lottery];
  const simpleBets = combinations(betSize, cfg.drawSize);
  return Number((simpleBets * cfg.baseBetCost).toFixed(2));
}

export function numbersSignature(numbers: number[]): string {
  return [...numbers].sort((a, b) => a - b).join('-');
}

/**
 * Detecta padrões humanos muito populares que tendem a dividir prêmios na Mega-Sena
 * (datas de aniversário <= 31, sequências consecutivas longas, múltiplos exatos).
 */
export function isPopularPattern(lottery: LotteryType, sortedNumbers: number[]): boolean {
  let maxConsecutive = 1;
  let currentRun = 1;
  for (let i = 1; i < sortedNumbers.length; i += 1) {
    if (sortedNumbers[i] === (sortedNumbers[i - 1] ?? -99) + 1) {
      currentRun += 1;
      if (currentRun > maxConsecutive) maxConsecutive = currentRun;
    } else {
      currentRun = 1;
    }
  }

  if (lottery === 'megasena') {
    // 4 ou mais consecutivas seguidas
    if (maxConsecutive >= 4) return true;
    // Todas as dezenas <= 31 (padrão de datas de aniversário muito jogado)
    if (sortedNumbers.every((n) => n <= 31)) return true;
    // Todas terminando no mesmo dígito (ex: 05, 15, 25, 35, 45, 55)
    const lastDigits = new Set(sortedNumbers.map((n) => n % 10));
    if (lastDigits.size <= 2) return true;
  } else {
    // Na Lotofácil (15 de 25), até 5 consecutivas são comuns; evitar apenas corridas extremas (>= 9 seguidas)
    if (maxConsecutive >= 9) return true;
  }

  return false;
}

export function buildNumberWeights(
  lottery: LotteryType,
  mode: WeightMode,
  stats: NumberStatRow[]
): Map<number, number> {
  const cfg = LOTTERIES[lottery];
  const weights = new Map<number, number>();
  const statsByNum = new Map<number, NumberStatRow>(stats.map((s) => [s.number_val, s]));

  if (mode === 'uniform' || stats.length === 0) {
    for (let n = cfg.minNumber; n <= cfg.maxNumber; n += 1) {
      weights.set(n, 1);
    }
    return weights;
  }

  const maxFreq = Math.max(1, ...stats.map((s) => s.frequency));
  const minFreq = Math.min(...stats.map((s) => s.frequency));
  const freqSpan = Math.max(1, maxFreq - minFreq);

  const maxDelay = Math.max(1, ...stats.map((s) => s.current_delay));

  for (let n = cfg.minNumber; n <= cfg.maxNumber; n += 1) {
    const row = statsByNum.get(n);
    const freqNorm = row ? (row.frequency - minFreq) / freqSpan : 0.5;
    const delayNorm = row ? row.current_delay / maxDelay : 0.5;

    let w = 1;
    if (mode === 'hot') {
      w = 1 + freqNorm * 3;
    } else if (mode === 'cold') {
      w = 1 + (1 - freqNorm) * 3;
    } else if (mode === 'delayed') {
      w = 1 + delayNorm * 3.5;
    } else if (mode === 'balanced') {
      // Mistura leve de frequência + atraso sem excluir nenhuma dezena
      w = 1 + freqNorm * 1.2 + delayNorm * 1.2;
    }
    weights.set(n, Math.max(0.25, w));
  }

  return weights;
}

function weightedSampleWithoutReplacement(
  pool: number[],
  weights: Map<number, number>,
  count: number,
  rng: () => number
): number[] {
  const remaining = [...pool];
  const chosen: number[] = [];

  for (let k = 0; k < count && remaining.length > 0; k += 1) {
    let totalWeight = 0;
    for (const num of remaining) {
      totalWeight += weights.get(num) ?? 1;
    }

    let threshold = rng() * totalWeight;
    let pickedIdx = remaining.length - 1;
    for (let i = 0; i < remaining.length; i += 1) {
      threshold -= weights.get(remaining[i]!) ?? 1;
      if (threshold <= 0) {
        pickedIdx = i;
        break;
      }
    }

    chosen.push(remaining[pickedIdx]!);
    remaining.splice(pickedIdx, 1);
  }

  return chosen;
}

export interface GenerateGamesParams {
  lottery: LotteryType;
  config: GeneratorConfig;
  stats?: NumberStatRow[];
  lastDrawNumbers?: number[] | null;
  pastDrawSignatures?: Set<string>;
  rng?: () => number;
}

export function generateGames({
  lottery,
  config,
  stats = [],
  lastDrawNumbers = null,
  pastDrawSignatures,
  rng = Math.random,
}: GenerateGamesParams): GenerationResult {
  const cfg = LOTTERIES[lottery];
  const betSize = Math.min(Math.max(config.betSize, cfg.minBetSize), cfg.maxBetSize);
  const targetCount = Math.min(Math.max(config.gamesCount, 1), 100);

  const fixedSet = new Set(
    config.fixedNumbers.filter((n) => n >= cfg.minNumber && n <= cfg.maxNumber)
  );
  const excludedSet = new Set(
    config.excludedNumbers.filter(
      (n) => n >= cfg.minNumber && n <= cfg.maxNumber && !fixedSet.has(n)
    )
  );

  if (fixedSet.size > betSize) {
    return {
      games: [],
      attempts: 0,
      warning: `Você selecionou ${fixedSet.size} dezenas fixas, mas o jogo tem tamanho ${betSize}.`,
    };
  }

  const availablePool: number[] = [];
  for (let n = cfg.minNumber; n <= cfg.maxNumber; n += 1) {
    if (!fixedSet.has(n) && !excludedSet.has(n)) {
      availablePool.push(n);
    }
  }

  const neededFromPool = betSize - fixedSet.size;
  if (availablePool.length < neededFromPool) {
    return {
      games: [],
      attempts: 0,
      warning: 'Muitas dezenas excluídas: não há números suficientes disponíveis para montar o jogo.',
    };
  }

  const weights = buildNumberWeights(lottery, config.weightMode, stats);
  const generatedSignatures = new Set<string>();
  const games: GeneratedGameCandidate[] = [];
  const cost = calculateBetCost(lottery, betSize);
  const maxAttempts = Math.max(4000, targetCount * 600);
  let attempts = 0;

  while (games.length < targetCount && attempts < maxAttempts) {
    attempts += 1;

    const picked = weightedSampleWithoutReplacement(availablePool, weights, neededFromPool, rng);
    const numbers = [...fixedSet, ...picked].sort((a, b) => a - b);
    const sig = numbersSignature(numbers);

    if (generatedSignatures.has(sig)) continue;
    if (config.avoidPastDraws && pastDrawSignatures?.has(sig)) continue;
    if (config.avoidPopularPatterns && isPopularPattern(lottery, numbers)) continue;

    const metrics = computeMetrics(numbers);
    if (metrics.evenCount < config.evenMin || metrics.evenCount > config.evenMax) continue;
    if (metrics.sum < config.sumMin || metrics.sum > config.sumMax) continue;

    let repeatedFromPrev: number | null = null;
    if (lastDrawNumbers && lastDrawNumbers.length > 0) {
      repeatedFromPrev = countMatches(numbers, lastDrawNumbers).length;
      if (config.repeatPrevMin != null && repeatedFromPrev < config.repeatPrevMin) continue;
      if (config.repeatPrevMax != null && repeatedFromPrev > config.repeatPrevMax) continue;
    }

    generatedSignatures.add(sig);
    games.push({
      numbers,
      evenCount: metrics.evenCount,
      oddCount: metrics.oddCount,
      sum: metrics.sum,
      primeCount: metrics.primeCount,
      fibonacciCount: metrics.fibonacciCount,
      repeatedFromPrev,
      cost,
    });
  }

  const warning =
    games.length < targetCount
      ? `Foram gerados ${games.length} de ${targetCount} jogos após ${attempts.toLocaleString('pt-BR')} tentativas. Tente relaxar um pouco os filtros de soma, pares ou repetidas.`
      : undefined;

  return { games, attempts, warning };
}
