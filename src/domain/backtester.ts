import { countMatches, LOTTERIES, type LotteryType } from './lotteries';
import {
  calculateBetCost,
  defaultGeneratorConfig,
  generateGames,
  numbersSignature,
  type GeneratorConfig,
} from './generator';
import type { NumberStatRow } from './stats';
import type { LoteriasDraw } from '../types/database';

export interface BacktestMetrics {
  totalBets: number;
  winningBets: number;
  totalCost: number;
  totalReturn: number;
  netProfit: number;
  roiPercent: number;
  bestHit: number;
  hitsDistribution: Record<string, number>;
}

export interface BacktestCurvePoint {
  contest: number;
  strategyBalance: number;
  randomBalance: number;
}

export interface BacktestSimulationResult {
  lottery: LotteryType;
  fromContest: number;
  toContest: number;
  contestsSimulated: number;
  gamesPerContest: number;
  strategy: BacktestMetrics;
  randomBenchmark: BacktestMetrics;
  curve: BacktestCurvePoint[];
}

// Valores médios de referência apenas quando o sorteio histórico não traz rateio no JSONB
const FALLBACK_PRIZES: Record<LotteryType, Record<number, number>> = {
  megasena: {
    4: 950,
    5: 45000,
    6: 35000000,
  },
  lotofacil: {
    11: 6,
    12: 12,
    13: 30,
    14: 1500,
    15: 1500000,
  },
};

function resolvePrizeForHits(lottery: LotteryType, draw: LoteriasDraw, hits: number): number {
  const minWin = LOTTERIES[lottery].minWinningHits;
  if (hits < minWin) return 0;

  if (Array.isArray(draw.prizes) && draw.prizes.length > 0) {
    const tierTarget = `${hits} acertos`;
    const matched = draw.prizes.find(
      (p) =>
        (p.descricao && p.descricao.toLowerCase().includes(tierTarget)) ||
        (lottery === 'megasena' && p.faixa === 7 - hits) ||
        (lottery === 'lotofacil' && p.faixa === 16 - hits)
    );
    if (matched && typeof matched.valorPremio === 'number' && matched.valorPremio > 0) {
      return matched.valorPremio;
    }
  }

  return FALLBACK_PRIZES[lottery][hits] ?? 0;
}

/**
 * PRNG determinístico simples (Mulberry32) para tornar testes reproduzíveis quando uma seed for informada.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Calcula estatísticas incrementais sem vazamento de futuro (somente sorteios anteriores ao índice atual).
 */
function buildStatsFromCounters(
  lottery: LotteryType,
  freq: Int32Array,
  lastSeenIndex: Int32Array,
  drawsCountSoFar: number
): NumberStatRow[] {
  const cfg = LOTTERIES[lottery];
  const rows: NumberStatRow[] = [];
  for (let n = cfg.minNumber; n <= cfg.maxNumber; n += 1) {
    const f = freq[n] ?? 0;
    const seenIdx = lastSeenIndex[n] ?? -1;
    const delay = seenIdx >= 0 ? drawsCountSoFar - 1 - seenIdx : drawsCountSoFar;
    rows.push({
      number_val: n,
      frequency: f,
      frequency_pct: drawsCountSoFar > 0 ? Number(((f / drawsCountSoFar) * 100).toFixed(2)) : 0,
      last_contest: null,
      current_delay: delay,
      total_draws: drawsCountSoFar,
    });
  }
  return rows;
}

export interface RunBacktestParams {
  lottery: LotteryType;
  drawsAscending: LoteriasDraw[];
  strategyConfig: GeneratorConfig;
  lastNContests: number;
  gamesPerContest: number;
  seed?: number;
}

export function runHistoricalBacktest({
  lottery,
  drawsAscending,
  strategyConfig,
  lastNContests,
  gamesPerContest,
  seed,
}: RunBacktestParams): BacktestSimulationResult {
  const cfg = LOTTERIES[lottery];
  const totalAvailable = drawsAscending.length;

  if (totalAvailable < 5) {
    throw new Error('É necessário ter ao menos 5 concursos históricos importados para rodar o backtest.');
  }

  const safeWindow = Math.min(Math.max(lastNContests, 5), totalAvailable - 1);
  const startIndex = totalAvailable - safeWindow;
  const safeGamesPerContest = Math.min(Math.max(gamesPerContest, 1), 20);
  const rngStrategy = seed != null ? createSeededRng(seed) : Math.random;
  const rngRandom = seed != null ? createSeededRng(seed + 7919) : Math.random;

  // Contadores incrementais do passado anterior ao startIndex (zero look-ahead)
  const freq = new Int32Array(cfg.maxNumber + 1);
  const lastSeenIndex = new Int32Array(cfg.maxNumber + 1).fill(-1);
  const pastSignatures = new Set<string>();

  for (let i = 0; i < startIndex; i += 1) {
    const d = drawsAscending[i]!;
    for (const num of d.numbers) {
      freq[num] = (freq[num] ?? 0) + 1;
      lastSeenIndex[num] = i;
    }
    pastSignatures.add(numbersSignature(d.numbers));
  }

  const betCost = calculateBetCost(lottery, strategyConfig.betSize);
  const uniformConfig: GeneratorConfig = {
    ...defaultGeneratorConfig(lottery),
    betSize: strategyConfig.betSize,
    gamesCount: safeGamesPerContest,
    weightMode: 'uniform',
    evenMin: 0,
    evenMax: strategyConfig.betSize,
    sumMin: 0,
    sumMax: 10000,
    repeatPrevMin: null,
    repeatPrevMax: null,
    fixedNumbers: [],
    excludedNumbers: [],
    avoidPopularPatterns: false,
    avoidPastDraws: false,
  };

  const stratDist: Record<string, number> = {};
  const randDist: Record<string, number> = {};
  let stratBets = 0;
  let stratWins = 0;
  let stratCost = 0;
  let stratReturn = 0;
  let stratBest = 0;

  let randBets = 0;
  let randWins = 0;
  let randCost = 0;
  let randReturn = 0;
  let randBest = 0;

  const curve: BacktestCurvePoint[] = [];

  for (let i = startIndex; i < totalAvailable; i += 1) {
    const draw = drawsAscending[i]!;
    const prevDraw = i > 0 ? drawsAscending[i - 1]! : null;
    const statsBeforeDraw = buildStatsFromCounters(lottery, freq, lastSeenIndex, i);

    // 1. Jogos da Estratégia do Usuário (só enxerga concursos < i)
    const stratGen = generateGames({
      lottery,
      config: { ...strategyConfig, gamesCount: safeGamesPerContest },
      stats: statsBeforeDraw,
      lastDrawNumbers: prevDraw?.numbers ?? null,
      pastDrawSignatures: pastSignatures,
      rng: rngStrategy,
    });

    for (const g of stratGen.games) {
      const hits = countMatches(g.numbers, draw.numbers).length;
      const prize = resolvePrizeForHits(lottery, draw, hits);
      stratBets += 1;
      stratCost += betCost;
      stratReturn += prize;
      if (hits >= cfg.minWinningHits) stratWins += 1;
      if (hits > stratBest) stratBest = hits;
      const key = String(hits);
      stratDist[key] = (stratDist[key] ?? 0) + 1;
    }

    // 2. Jogos Benchmark 100% Aleatórios
    const randGen = generateGames({
      lottery,
      config: uniformConfig,
      rng: rngRandom,
    });

    for (const g of randGen.games) {
      const hits = countMatches(g.numbers, draw.numbers).length;
      const prize = resolvePrizeForHits(lottery, draw, hits);
      randBets += 1;
      randCost += betCost;
      randReturn += prize;
      if (hits >= cfg.minWinningHits) randWins += 1;
      if (hits > randBest) randBest = hits;
      const key = String(hits);
      randDist[key] = (randDist[key] ?? 0) + 1;
    }

    curve.push({
      contest: draw.contest_number,
      strategyBalance: Number((stratReturn - stratCost).toFixed(2)),
      randomBalance: Number((randReturn - randCost).toFixed(2)),
    });

    // Atualiza contadores com o sorteio recém-ocorrido para o próximo passo
    for (const num of draw.numbers) {
      freq[num] = (freq[num] ?? 0) + 1;
      lastSeenIndex[num] = i;
    }
    pastSignatures.add(numbersSignature(draw.numbers));
  }

  const buildMetrics = (
    bets: number,
    wins: number,
    cost: number,
    ret: number,
    best: number,
    dist: Record<string, number>
  ): BacktestMetrics => ({
    totalBets: bets,
    winningBets: wins,
    totalCost: Number(cost.toFixed(2)),
    totalReturn: Number(ret.toFixed(2)),
    netProfit: Number((ret - cost).toFixed(2)),
    roiPercent: cost > 0 ? Number((((ret - cost) / cost) * 100).toFixed(2)) : 0,
    bestHit: best,
    hitsDistribution: dist,
  });

  return {
    lottery,
    fromContest: drawsAscending[startIndex]!.contest_number,
    toContest: drawsAscending[totalAvailable - 1]!.contest_number,
    contestsSimulated: safeWindow,
    gamesPerContest: safeGamesPerContest,
    strategy: buildMetrics(stratBets, stratWins, stratCost, stratReturn, stratBest, stratDist),
    randomBenchmark: buildMetrics(randBets, randWins, randCost, randReturn, randBest, randDist),
    curve,
  };
}
