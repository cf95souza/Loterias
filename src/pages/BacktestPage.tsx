import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FlaskConical,
  History,
  Info,
  Play,
  Save,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useLottery } from '../contexts/LotteryContext';
import { useTheme } from '../contexts/ThemeContext';
import { formatCurrencyBRL } from '../domain/lotteries';
import {
  defaultGeneratorConfig,
  type GeneratorConfig,
  type WeightMode,
} from '../domain/generator';
import {
  runHistoricalBacktest,
  type BacktestSimulationResult,
} from '../domain/backtester';
import {
  deleteBacktestRun,
  fetchAllDrawsAscending,
  fetchBacktestRuns,
  fetchStrategies,
  saveBacktestRun,
} from '../services/gamesService';
import type { LoteriasBacktestRun, LoteriasDraw, LoteriasStrategy } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';

const WEIGHT_OPTIONS: { value: WeightMode; label: string }[] = [
  { value: 'balanced', label: 'Equilibrado (Freq. + Atraso)' },
  { value: 'hot', label: 'Mais Sorteadas (Quentes)' },
  { value: 'delayed', label: 'Mais Atrasadas' },
  { value: 'cold', label: 'Menos Sorteadas (Frias)' },
  { value: 'uniform', label: 'Aleatório Puro (com filtros)' },
];

export function BacktestPage() {
  const { lottery, config } = useLottery();
  const { isDark } = useTheme();
  const [draws, setDraws] = useState<LoteriasDraw[]>([]);
  const [strategies, setStrategies] = useState<LoteriasStrategy[]>([]);
  const [savedRuns, setSavedRuns] = useState<LoteriasBacktestRun[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedStrategyId, setSelectedStrategyId] = useState('');
  const [strategyName, setStrategyName] = useState('Estratégia Equilibrada');
  const [simConfig, setSimConfig] = useState<GeneratorConfig>(() =>
    defaultGeneratorConfig(lottery)
  );
  const [lastNContests, setLastNContests] = useState(100);
  const [gamesPerContest, setGamesPerContest] = useState(5);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BacktestSimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingRun, setSavingRun] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const loadContext = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allDraws, savedStrats, runs] = await Promise.all([
        fetchAllDrawsAscending(lottery),
        fetchStrategies(lottery),
        fetchBacktestRuns(lottery),
      ]);
      setDraws(allDraws);
      setStrategies(savedStrats);
      setSavedRuns(runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar histórico.');
    } finally {
      setLoading(false);
    }
  }, [lottery]);

  useEffect(() => {
    setSelectedStrategyId('');
    setStrategyName(`Teste ${config.name}`);
    setSimConfig(defaultGeneratorConfig(lottery));
    setResult(null);
    setSaveMessage(null);
    void loadContext();
  }, [lottery, config.name, loadContext]);

  const handleSelectStrategy = (id: string) => {
    setSelectedStrategyId(id);
    const found = strategies.find((s) => s.id === id);
    if (!found) {
      setSimConfig(defaultGeneratorConfig(lottery));
      setStrategyName(`Teste ${config.name}`);
      return;
    }
    setStrategyName(found.name);
    setSimConfig({
      ...defaultGeneratorConfig(lottery),
      ...(found.config as Partial<GeneratorConfig>),
    });
  };

  const handleRunSimulation = () => {
    setError(null);
    setSaveMessage(null);
    setRunning(true);
    window.setTimeout(() => {
      try {
        const res = runHistoricalBacktest({
          lottery,
          drawsAscending: draws,
          strategyConfig: simConfig,
          lastNContests,
          gamesPerContest,
        });
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao executar backtest.');
      } finally {
        setRunning(false);
      }
    }, 30);
  };

  const handleSaveRun = async () => {
    if (!result) return;
    setSavingRun(true);
    setSaveMessage(null);
    try {
      const saved = await saveBacktestRun({
        lottery,
        strategyId: selectedStrategyId || null,
        strategyName: strategyName.trim() || `Backtest ${config.name}`,
        strategyConfig: simConfig,
        result,
      });
      setSavedRuns((prev) => [saved, ...prev]);
      setSaveMessage('Simulação salva no histórico privado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar simulação.');
    } finally {
      setSavingRun(false);
    }
  };

  const handleDeleteRun = async (id: string) => {
    try {
      await deleteBacktestRun(id);
      setSavedRuns((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir simulação.');
    }
  };

  const hitKeys = useMemo(() => {
    if (!result) return [];
    const keys = new Set<number>();
    for (const k of Object.keys(result.strategy.hitsDistribution)) keys.add(Number(k));
    for (const k of Object.keys(result.randomBenchmark.hitsDistribution)) keys.add(Number(k));
    return Array.from(keys).sort((a, b) => b - a);
  }, [result]);

  const chartGridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(60,60,67,0.1)';
  const chartAxisColor = isDark ? '#8E8E93' : '#636366';
  const chartTooltipStyle = {
    backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
    border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(60,60,67,0.12)',
    borderRadius: '14px',
    color: isDark ? '#FFFFFF' : '#1C1C1E',
    fontSize: '12px',
    boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
  };

  return (
    <div>
      <PageHeader
        title="Laboratório"
        subtitle={`Simule estratégias contra sorteios passados reais da ${config.name} (ROI real vs. aleatório).`}
        badgeText={
          draws.length > 0
            ? `${draws.length.toLocaleString('pt-BR')} concursos na base`
            : 'Sem histórico'
        }
      />

      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-[#007AFF]/25 bg-[#007AFF]/10 p-4 text-xs text-[#0051A8] dark:text-[#64D2FF]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <strong>Zero vazamento de futuro:</strong> em cada concurso simulado, o motor usa
          apenas os sorteios anteriores e compara lado a lado com jogos 100% aleatórios.
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-2xl border border-[#FF3B30]/35 bg-[#FF3B30]/10 p-4 text-xs text-[#D70015] dark:text-[#FF6961]">
          {error}
        </div>
      )}

      <section className="ios-card rounded-[22px] p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-12">
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-ios-secondary">
              Estratégia Salva
            </label>
            <select
              value={selectedStrategyId}
              onChange={(e) => handleSelectStrategy(e.target.value)}
              className="ios-input min-h-[42px] w-full rounded-xl px-3 text-base sm:text-xs"
            >
              <option value="">Configuração rápida...</option>
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-ios-secondary">
              Critério de Peso
            </label>
            <select
              value={simConfig.weightMode}
              onChange={(e) =>
                setSimConfig((p) => ({ ...p, weightMode: e.target.value as WeightMode }))
              }
              className="ios-input min-h-[42px] w-full rounded-xl px-3 text-base sm:text-xs"
            >
              {WEIGHT_OPTIONS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-ios-secondary">
              Concursos
            </label>
            <select
              value={lastNContests}
              onChange={(e) => setLastNContests(Number(e.target.value))}
              className="ios-input min-h-[42px] w-full rounded-xl px-3 font-mono-num text-base sm:text-xs"
            >
              {[30, 50, 100, 200, 300].map((n) => (
                <option key={n} value={n}>
                  Últimos {n}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-ios-secondary">
              Jogos / Sorteio
            </label>
            <select
              value={gamesPerContest}
              onChange={(e) => setGamesPerContest(Number(e.target.value))}
              className="ios-input min-h-[42px] w-full rounded-xl px-3 font-mono-num text-base sm:text-xs"
            >
              {[1, 3, 5, 10, 15].map((n) => (
                <option key={n} value={n}>
                  {n} jogo(s)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end sm:col-span-2 md:col-span-2">
            <button
              type="button"
              disabled={loading || running || draws.length < 5}
              onClick={handleRunSimulation}
              style={{ backgroundColor: config.accentHex }}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Simulando...' : 'Executar'}
            </button>
          </div>
        </div>

        <div className="ios-divider mt-4 flex flex-wrap items-center gap-4 border-t pt-3 text-[11px] text-ios-secondary">
          <span>
            Pares:{' '}
            <strong className="font-mono-num text-ios-label">
              {simConfig.evenMin}–{simConfig.evenMax}
            </strong>
          </span>
          <span>
            Soma:{' '}
            <strong className="font-mono-num text-ios-label">
              {simConfig.sumMin}–{simConfig.sumMax}
            </strong>
          </span>
          <span>
            Total:{' '}
            <strong className="font-mono-num text-ios-label">
              {(Math.min(lastNContests, Math.max(0, draws.length - 1)) * gamesPerContest).toLocaleString('pt-BR')}{' '}
              cartelas
            </strong>
          </span>
        </div>
      </section>

      {result && (
        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard
              label="Investido"
              value={formatCurrencyBRL(result.strategy.totalCost)}
              subtitle={`${result.strategy.totalBets.toLocaleString('pt-BR')} cartelas`}
              icon={<FlaskConical className="h-3.5 w-3.5" />}
            />
            <StatCard
              label="Retorno"
              value={formatCurrencyBRL(result.strategy.totalReturn)}
              subtitle={`Aleat: ${formatCurrencyBRL(result.randomBenchmark.totalReturn)}`}
              accent={result.strategy.netProfit >= 0 ? 'success' : 'danger'}
              icon={
                result.strategy.netProfit >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5 text-[#34C759]" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 text-[#FF3B30]" />
                )
              }
            />
            <StatCard
              label="ROI Estratégia"
              value={`${result.strategy.roiPercent > 0 ? '+' : ''}${result.strategy.roiPercent}%`}
              subtitle={`Aleatório: ${result.randomBenchmark.roiPercent > 0 ? '+' : ''}${result.randomBenchmark.roiPercent}%`}
              accent={result.strategy.roiPercent >= 0 ? 'success' : 'danger'}
            />
            <StatCard
              label="Melhor Acerto"
              value={`${result.strategy.bestHit} pts`}
              subtitle={`Aleatório: ${result.randomBenchmark.bestHit} pts`}
              accent={result.strategy.bestHit >= config.minWinningHits ? 'success' : 'default'}
              icon={<Trophy className="h-3.5 w-3.5" />}
            />
          </div>

          <section className="ios-card rounded-[22px] p-5 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold tracking-tight text-ios-label">
                  Curva de Saldo Acumulado (R$)
                </h2>
                <p className="text-xs text-ios-secondary">
                  Estratégia vs. Aleatório em {result.contestsSimulated} concursos
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={strategyName}
                  onChange={(e) => setStrategyName(e.target.value)}
                  className="ios-input min-h-[38px] flex-1 rounded-xl px-3 text-base sm:w-44 sm:text-xs"
                  placeholder="Nome"
                />
                <button
                  type="button"
                  disabled={savingRun}
                  onClick={() => void handleSaveRun()}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#007AFF] px-4 py-1.5 text-xs font-semibold text-white active:scale-95 dark:bg-[#0A84FF]"
                >
                  <Save className="h-3.5 w-3.5" />
                  Salvar
                </button>
              </div>
            </div>

            {saveMessage && (
              <div className="mb-4 rounded-xl border border-[#34C759]/35 bg-[#34C759]/10 px-3 py-2 text-xs text-[#1E8E3E] dark:text-[#30D158]">
                {saveMessage}
              </div>
            )}

            <div className="h-64 w-full sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.curve} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
                  <XAxis
                    dataKey="contest"
                    stroke={chartAxisColor}
                    tick={{ fill: chartAxisColor, fontSize: 11 }}
                    tickFormatter={(v) => `#${v}`}
                  />
                  <YAxis
                    stroke={chartAxisColor}
                    tick={{ fill: chartAxisColor, fontSize: 11 }}
                    tickFormatter={(v) => `R$${v}`}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    labelFormatter={(label) => `Concurso #${label}`}
                    formatter={(value, name) => [
                      formatCurrencyBRL(Number(value ?? 0)),
                      name === 'strategyBalance' ? 'Estratégia' : 'Aleatório Puro',
                    ]}
                  />
                  <Legend
                    formatter={(value) =>
                      value === 'strategyBalance' ? 'Sua Estratégia' : 'Benchmark Aleatório'
                    }
                  />
                  <ReferenceLine y={0} stroke={chartAxisColor} strokeDasharray="4 4" />
                  <Line
                    type="monotone"
                    dataKey="strategyBalance"
                    stroke={config.accentHex}
                    strokeWidth={2.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="randomBalance"
                    stroke={isDark ? '#8E8E93' : '#636366'}
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="ios-card rounded-[22px] p-5 sm:p-6">
            <h2 className="text-base font-bold tracking-tight text-ios-label">
              Distribuição de Acertos
            </h2>
            <div className="ios-scroll mt-4 overflow-x-auto">
              <table className="w-full min-w-[340px] text-left text-xs">
                <thead>
                  <tr className="ios-divider border-b text-[11px] font-semibold uppercase tracking-wide text-ios-tertiary">
                    <th className="py-2 pr-3">Faixa</th>
                    <th className="py-2 pr-3 text-right">Estratégia</th>
                    <th className="py-2 text-right">Aleatório</th>
                  </tr>
                </thead>
                <tbody className="ios-divider divide-y font-mono-num">
                  {hitKeys.map((hits) => {
                    const isWin = hits >= config.minWinningHits;
                    return (
                      <tr key={hits} className={isWin ? 'bg-[#34C759]/8' : ''}>
                        <td className="py-2.5 pr-3 font-semibold text-ios-label">
                          {hits} acertos{' '}
                          {isWin && (
                            <span className="ml-1 rounded-full bg-[#34C759]/18 px-2 py-0.5 text-[10px] text-[#1E8E3E] dark:text-[#30D158]">
                              Prêmio
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right text-ios-label">
                          {(result.strategy.hitsDistribution[String(hits)] ?? 0).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-2.5 text-right text-ios-secondary">
                          {(result.randomBenchmark.hitsDistribution[String(hits)] ?? 0).toLocaleString('pt-BR')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <section className="ios-card mt-5 rounded-[22px] p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-ios-secondary" />
          <h2 className="text-base font-bold tracking-tight text-ios-label">
            Simulações Salvas ({savedRuns.length})
          </h2>
        </div>

        <div className="ios-scroll mt-4 overflow-x-auto">
          {savedRuns.length === 0 ? (
            <p className="py-6 text-center text-xs text-ios-secondary">
              Nenhuma simulação salva ainda para {config.name}.
            </p>
          ) : (
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="ios-divider border-b text-[11px] font-semibold uppercase tracking-wide text-ios-tertiary">
                  <th className="py-2 pr-3">Estratégia</th>
                  <th className="py-2 pr-3">Faixa</th>
                  <th className="py-2 pr-3 text-right">Custo</th>
                  <th className="py-2 pr-3 text-right">Retorno</th>
                  <th className="py-2 pr-3 text-right">ROI</th>
                  <th className="py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="ios-divider divide-y">
                {savedRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-3 pr-3 font-semibold text-ios-label">{run.strategy_name}</td>
                    <td className="py-3 pr-3 font-mono-num text-ios-secondary">
                      #{run.from_contest}→#{run.to_contest}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num text-ios-secondary">
                      {formatCurrencyBRL(Number(run.total_cost))}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num font-semibold text-[#1E8E3E] dark:text-[#30D158]">
                      {formatCurrencyBRL(Number(run.total_return))}
                    </td>
                    <td
                      className={`py-3 pr-3 text-right font-mono-num font-bold ${
                        Number(run.roi_percent) >= 0
                          ? 'text-[#1E8E3E] dark:text-[#30D158]'
                          : 'text-[#D70015] dark:text-[#FF453A]'
                      }`}
                    >
                      {Number(run.roi_percent) > 0 ? '+' : ''}
                      {run.roi_percent}%
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteRun(run.id)}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ios-tertiary hover:bg-[#FF3B30]/12 hover:text-[#FF3B30]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
