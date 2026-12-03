import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Hash,
  Repeat,
  Search,
  Sigma,
  Snowflake,
  Sparkles,
  X,
} from 'lucide-react';
import { useLottery } from '../contexts/LotteryContext';
import { useTheme } from '../contexts/ThemeContext';
import { formatBallNumber, formatDateBR } from '../domain/lotteries';
import {
  buildEvenDistributionSeries,
  buildRepeatDistributionSeries,
  getTheoreticalExpectedPct,
  getTopColdNumbers,
  getTopDelayedNumbers,
  getTopHotNumbers,
  type DrawPatternsSummary,
  type NumberStatRow,
} from '../domain/stats';
import {
  fetchDrawPatterns,
  fetchNumberStats,
  fetchPaginatedDraws,
} from '../services/statsService';
import type { LoteriasDraw } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { NumberBall } from '../components/ui/NumberBall';
import { HeatmapBoard, type HeatmapMetric } from '../components/stats/HeatmapBoard';

const WINDOW_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Todos', value: null },
  { label: '500', value: 500 },
  { label: '300', value: 300 },
  { label: '100', value: 100 },
  { label: '50', value: 50 },
];

type RankingTab = 'hot' | 'delayed' | 'cold';
const PAGE_SIZE = 15;

export function StatsPage() {
  const { lottery, config } = useLottery();
  const { isDark } = useTheme();
  const [windowSize, setWindowSize] = useState<number | null>(null);
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetric>('frequency');
  const [rankingTab, setRankingTab] = useState<RankingTab>('hot');
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);

  const [stats, setStats] = useState<NumberStatRow[]>([]);
  const [patterns, setPatterns] = useState<DrawPatternsSummary | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [contestQuery, setContestQuery] = useState('');
  const [page, setPage] = useState(1);
  const [drawsRows, setDrawsRows] = useState<LoteriasDraw[]>([]);
  const [drawsTotal, setDrawsTotal] = useState(0);
  const [loadingDraws, setLoadingDraws] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      const [numStats, drawPatterns] = await Promise.all([
        fetchNumberStats(lottery, windowSize),
        fetchDrawPatterns(lottery, windowSize),
      ]);
      setStats(numStats);
      setPatterns(drawPatterns);
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'Erro ao carregar estatísticas.');
    } finally {
      setLoadingStats(false);
    }
  }, [lottery, windowSize]);

  const loadDrawsTable = useCallback(async () => {
    setLoadingDraws(true);
    try {
      const parsedContest = contestQuery.trim()
        ? Number.parseInt(contestQuery.trim(), 10)
        : null;
      const res = await fetchPaginatedDraws({
        lottery,
        page,
        pageSize: PAGE_SIZE,
        contestSearch: parsedContest && parsedContest > 0 ? parsedContest : null,
        filterNumber: selectedNumber,
      });
      setDrawsRows(res.rows);
      setDrawsTotal(res.total);
    } catch {
      setDrawsRows([]);
      setDrawsTotal(0);
    } finally {
      setLoadingDraws(false);
    }
  }, [lottery, page, contestQuery, selectedNumber]);

  useEffect(() => {
    setSelectedNumber(null);
    setContestQuery('');
    setPage(1);
  }, [lottery]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    setPage(1);
  }, [contestQuery, selectedNumber]);

  useEffect(() => {
    void loadDrawsTable();
  }, [loadDrawsTable]);

  const expectedPct = getTheoreticalExpectedPct(lottery);
  const selectedStat = useMemo(
    () => stats.find((s) => s.number_val === selectedNumber) ?? null,
    [stats, selectedNumber]
  );

  const rankingRows = useMemo(() => {
    if (rankingTab === 'hot') return getTopHotNumbers(stats, 10);
    if (rankingTab === 'cold') return getTopColdNumbers(stats, 10);
    return getTopDelayedNumbers(stats, 10);
  }, [stats, rankingTab]);

  const maxRankingValue = useMemo(() => {
    if (rankingRows.length === 0) return 1;
    return Math.max(
      1,
      ...rankingRows.map((r) => (rankingTab === 'delayed' ? r.current_delay : r.frequency))
    );
  }, [rankingRows, rankingTab]);

  const freqChartData = useMemo(
    () =>
      stats.map((s) => ({
        name: formatBallNumber(s.number_val),
        pct: s.frequency_pct,
        freq: s.frequency,
        delay: s.current_delay,
      })),
    [stats]
  );

  const evenSeries = useMemo(
    () =>
      patterns
        ? buildEvenDistributionSeries(lottery, patterns.even_distribution, patterns.total_draws)
        : [],
    [lottery, patterns]
  );

  const repeatSeries = useMemo(
    () => (patterns ? buildRepeatDistributionSeries(patterns.repeat_distribution) : []),
    [patterns]
  );

  const totalPages = Math.max(1, Math.ceil(drawsTotal / PAGE_SIZE));
  const avgOdd =
    patterns?.avg_even != null ? Number((config.drawSize - patterns.avg_even).toFixed(2)) : null;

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
        title="Estatísticas"
        subtitle={`Frequência, atrasos e padrões históricos da ${config.name}.`}
        badgeText={
          patterns && patterns.total_draws > 0
            ? `${patterns.total_draws.toLocaleString('pt-BR')} concursos analisados`
            : 'Sem dados'
        }
        action={
          <div className="grid grid-cols-5 gap-1 rounded-[12px] bg-black/[0.06] p-[3px] dark:bg-white/[0.1]">
            {WINDOW_OPTIONS.map((opt) => {
              const active = windowSize === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setWindowSize(opt.value)}
                  className={`min-h-[34px] cursor-pointer rounded-[9px] px-2.5 py-1 text-xs font-semibold transition-all ${
                    active
                      ? 'bg-white text-[#1C1C1E] shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                      : 'text-ios-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        }
      />

      {statsError && (
        <div className="mb-5 rounded-2xl border border-[#FF3B30]/35 bg-[#FF3B30]/10 p-4 text-xs text-[#D70015] dark:text-[#FF6961]">
          {statsError}
        </div>
      )}

      {!loadingStats && patterns && patterns.total_draws === 0 ? (
        <div className="ios-card rounded-[22px] p-10 text-center">
          <p className="text-base font-semibold text-ios-label">
            Nenhum concurso da {config.name} importado.
          </p>
          <p className="mt-1 text-xs text-ios-secondary">
            Toque no ícone de nuvem no topo para importar a planilha oficial da Caixa.
          </p>
        </div>
      ) : (
        <>
          {/* KPIs 2 cols no iPhone, 4 no Desktop */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard
              label="Soma Média"
              value={loadingStats ? '...' : (patterns?.avg_sum ?? '—')}
              subtitle={
                patterns?.min_sum != null && patterns?.max_sum != null
                  ? `Faixa: ${patterns.min_sum} a ${patterns.max_sum}`
                  : 'Soma das dezenas'
              }
              icon={<Sigma className="h-3.5 w-3.5" />}
            />
            <StatCard
              label="Pares / Ímpares"
              value={
                loadingStats
                  ? '...'
                  : patterns?.avg_even != null && avgOdd != null
                    ? `${patterns.avg_even}P / ${avgOdd}I`
                    : '—'
              }
              subtitle={`Em ${config.drawSize} dezenas`}
              icon={<Hash className="h-3.5 w-3.5" />}
            />
            <StatCard
              label="Repetidas Ant."
              value={loadingStats ? '...' : (patterns?.avg_repeated_from_prev ?? '—')}
              subtitle="Média que volta no seguinte"
              icon={<Repeat className="h-3.5 w-3.5" />}
            />
            <StatCard
              label="Primos / Fibo"
              value={
                loadingStats
                  ? '...'
                  : patterns?.avg_primes != null && patterns?.avg_fibonacci != null
                    ? `${patterns.avg_primes} / ${patterns.avg_fibonacci}`
                    : '—'
              }
              subtitle="Média por concurso"
              icon={<Sparkles className="h-3.5 w-3.5" />}
            />
          </div>

          {/* Mapa de Calor + Ranking */}
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-7">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-ios-label">
                    Mapa de Calor
                  </h2>
                  <p className="text-xs text-ios-secondary">
                    {heatmapMetric === 'frequency'
                      ? 'Intensidade por frequência de sorteios'
                      : 'Intensidade por atraso atual'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-[11px] bg-black/[0.06] p-[3px] dark:bg-white/[0.1]">
                  <button
                    type="button"
                    onClick={() => setHeatmapMetric('frequency')}
                    className={`min-h-[34px] cursor-pointer rounded-[8px] px-3 py-1 text-xs font-semibold transition-all ${
                      heatmapMetric === 'frequency'
                        ? 'bg-white text-[#1C1C1E] shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                        : 'text-ios-secondary'
                    }`}
                  >
                    Frequência
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeatmapMetric('delay')}
                    className={`min-h-[34px] cursor-pointer rounded-[8px] px-3 py-1 text-xs font-semibold transition-all ${
                      heatmapMetric === 'delay'
                        ? 'bg-[#FF9500] text-white shadow-sm'
                        : 'text-ios-secondary'
                    }`}
                  >
                    Atraso
                  </button>
                </div>
              </div>

              {loadingStats ? (
                <div className="h-64 animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.07]" />
              ) : (
                <HeatmapBoard
                  lottery={lottery}
                  stats={stats}
                  metric={heatmapMetric}
                  selectedNumber={selectedNumber}
                  onSelectNumber={setSelectedNumber}
                />
              )}

              {selectedStat && (
                <div className="ios-subcard mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
                  <div className="flex items-center gap-3">
                    <NumberBall
                      value={selectedStat.number_val}
                      lottery={lottery}
                      variant="selected"
                      size="lg"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-ios-label">
                        Dezena {formatBallNumber(selectedStat.number_val)}
                      </div>
                      <div className="mt-0.5 font-mono-num text-ios-secondary">
                        <strong>{selectedStat.frequency}x</strong> ({selectedStat.frequency_pct}% •
                        teórico {expectedPct}%) • Atraso:{' '}
                        <strong className="text-[#C96B00] dark:text-[#FF9F0A]">
                          {selectedStat.current_delay}c
                        </strong>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNumber(null)}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full bg-black/[0.06] px-3 py-1 text-xs font-semibold text-ios-label dark:bg-white/[0.1]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                </div>
              )}
            </section>

            {/* Ranking Top 10 */}
            <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-5">
              <h2 className="text-base font-bold tracking-tight text-ios-label">
                Ranking Top 10
              </h2>
              <p className="mt-0.5 text-xs text-ios-secondary">
                Toque em uma linha para filtrar o histórico
              </p>

              <div className="mt-4 grid grid-cols-3 gap-1 rounded-[11px] bg-black/[0.06] p-[3px] dark:bg-white/[0.1]">
                {(
                  [
                    { id: 'hot', label: 'Quentes', icon: Flame, color: 'text-[#FF9500]' },
                    { id: 'delayed', label: 'Atraso', icon: Clock, color: 'text-[#FF9500]' },
                    { id: 'cold', label: 'Frias', icon: Snowflake, color: 'text-[#007AFF]' },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = rankingTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRankingTab(tab.id)}
                      className={`flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-[8px] text-xs font-semibold transition-all ${
                        active
                          ? 'bg-white text-[#1C1C1E] shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                          : 'text-ios-secondary'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${tab.color}`} />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 space-y-2">
                {rankingRows.map((row) => {
                  const val = rankingTab === 'delayed' ? row.current_delay : row.frequency;
                  const pctBar = Math.max(8, Math.round((val / maxRankingValue) * 100));
                  const isActive = selectedNumber === row.number_val;

                  return (
                    <button
                      key={row.number_val}
                      type="button"
                      onClick={() => setSelectedNumber(isActive ? null : row.number_val)}
                      className={`ios-subcard flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-left transition-all active:scale-[0.98] ${
                        isActive ? 'ring-2 ring-[#007AFF]' : ''
                      }`}
                    >
                      <NumberBall
                        value={row.number_val}
                        lottery={lottery}
                        variant={
                          rankingTab === 'delayed'
                            ? 'hot'
                            : rankingTab === 'cold'
                              ? 'cold'
                              : 'selected'
                        }
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between font-mono-num text-xs">
                          <span className="font-semibold text-ios-label">
                            {rankingTab === 'delayed'
                              ? `${row.current_delay} sem sair`
                              : `${row.frequency}x (${row.frequency_pct}%)`}
                          </span>
                          <span className="text-[11px] text-ios-tertiary">
                            {rankingTab === 'delayed'
                              ? row.last_contest
                                ? `#${row.last_contest}`
                                : '—'
                              : `Atraso ${row.current_delay}`}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pctBar}%`,
                              backgroundColor:
                                rankingTab === 'delayed'
                                  ? '#FF9500'
                                  : rankingTab === 'cold'
                                    ? '#007AFF'
                                    : config.accentHex,
                            }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Gráfico Frequência vs. Teórico */}
          <section className="ios-card mt-5 rounded-[22px] p-5 sm:p-6">
            <h2 className="text-base font-bold tracking-tight text-ios-label">
              Frequência por Dezena (%) vs. Expectativa Teórica
            </h2>
            <p className="mb-4 text-xs text-ios-secondary">
              Linha tracejada em{' '}
              <strong className="font-mono-num text-ios-label">{expectedPct}%</strong> indica a
              frequência esperada teórica.
            </p>

            <div className="h-64 w-full sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={freqChartData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke={chartAxisColor}
                    tick={{ fill: chartAxisColor, fontSize: 10 }}
                    interval={lottery === 'megasena' ? 2 : 0}
                  />
                  <YAxis
                    stroke={chartAxisColor}
                    tick={{ fill: chartAxisColor, fontSize: 11 }}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    formatter={(value) => [`${value ?? 0}%`, 'Frequência']}
                    labelFormatter={(label) => `Dezena ${label}`}
                  />
                  <ReferenceLine
                    y={expectedPct}
                    stroke="#FF9500"
                    strokeDasharray="4 4"
                    label={{
                      value: `Teórico ${expectedPct}%`,
                      position: 'insideTopRight',
                      fill: '#FF9500',
                      fontSize: 11,
                    }}
                  />
                  <Bar dataKey="pct" fill={config.accentHex} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Pares/Ímpares e Repetidas */}
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="ios-card rounded-[22px] p-5 sm:p-6">
              <h2 className="text-base font-bold tracking-tight text-ios-label">
                Distribuição Pares / Ímpares
              </h2>
              <p className="mb-4 text-xs text-ios-secondary">
                Percentual histórico na {config.name}
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={evenSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke={chartAxisColor}
                      tick={{ fill: chartAxisColor, fontSize: 11 }}
                    />
                    <YAxis
                      stroke={chartAxisColor}
                      tick={{ fill: chartAxisColor, fontSize: 11 }}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(value, _name, item) => [
                        `${value ?? 0}% (${(item.payload as { count?: number } | undefined)?.count ?? 0} concursos)`,
                        'Ocorrência',
                      ]}
                    />
                    <Bar dataKey="pct" fill={config.accentHex} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="ios-card rounded-[22px] p-5 sm:p-6">
              <h2 className="text-base font-bold tracking-tight text-ios-label">
                Repetidas do Anterior
              </h2>
              <p className="mb-4 text-xs text-ios-secondary">
                Dezenas que voltaram no concurso seguinte
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={repeatSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke={chartAxisColor}
                      tick={{ fill: chartAxisColor, fontSize: 11 }}
                    />
                    <YAxis
                      stroke={chartAxisColor}
                      tick={{ fill: chartAxisColor, fontSize: 11 }}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(value, _name, item) => [
                        `${value ?? 0}% (${(item.payload as { count?: number } | undefined)?.count ?? 0} concursos)`,
                        'Ocorrência',
                      ]}
                    />
                    <Bar dataKey="pct" fill="#007AFF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Explorador Histórico */}
          <section className="ios-card mt-5 rounded-[22px] p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold tracking-tight text-ios-label">
                  Explorador Histórico
                </h2>
                <p className="text-xs text-ios-secondary">
                  {drawsTotal.toLocaleString('pt-BR')} concurso(s)
                  {selectedNumber != null
                    ? ` com a dezena ${formatBallNumber(selectedNumber)}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedNumber != null && (
                  <button
                    type="button"
                    onClick={() => setSelectedNumber(null)}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#007AFF]/12 px-3 py-1.5 text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]"
                  >
                    Dezena {formatBallNumber(selectedNumber)}
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ios-tertiary" />
                  <input
                    type="number"
                    min={1}
                    value={contestQuery}
                    onChange={(e) => setContestQuery(e.target.value)}
                    placeholder="Concurso #"
                    className="ios-input min-h-[40px] w-full rounded-full py-1.5 pr-3.5 pl-9 font-mono-num text-base sm:w-44 sm:text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="ios-scroll mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead>
                  <tr className="ios-divider border-b text-[11px] font-semibold uppercase tracking-wide text-ios-tertiary">
                    <th className="py-2.5 pr-3">Concurso</th>
                    <th className="py-2.5 pr-3">Data</th>
                    <th className="py-2.5 pr-3">Dezenas</th>
                    <th className="py-2.5 pr-3">P/I</th>
                    <th className="py-2.5 pr-3">Soma</th>
                    <th className="py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="ios-divider divide-y">
                  {loadingDraws ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-ios-secondary">
                        Carregando concursos...
                      </td>
                    </tr>
                  ) : drawsRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-ios-secondary">
                        Nenhum concurso encontrado.
                      </td>
                    </tr>
                  ) : (
                    drawsRows.map((draw) => (
                      <tr key={draw.id}>
                        <td className="py-3 pr-3 font-mono-num font-bold text-ios-label">
                          #{draw.contest_number}
                        </td>
                        <td className="py-3 pr-3 font-mono-num text-ios-secondary">
                          {formatDateBR(draw.draw_date)}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {draw.numbers.map((n) => (
                              <span
                                key={n}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono-num text-[11px] font-semibold ${
                                  selectedNumber === n
                                    ? lottery === 'megasena'
                                      ? 'bg-[#34C759] text-white'
                                      : 'bg-[#AF52DE] text-white'
                                    : 'bg-black/[0.06] text-ios-label dark:bg-white/[0.1]'
                                }`}
                              >
                                {formatBallNumber(n)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono-num text-ios-secondary">
                          {draw.even_count}P/{draw.odd_count}I
                        </td>
                        <td className="py-3 pr-3 font-mono-num text-ios-secondary">
                          {draw.sum_numbers}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              draw.accumulated
                                ? 'bg-[#FF9500]/15 text-[#C96B00] dark:text-[#FF9F0A]'
                                : 'bg-[#34C759]/15 text-[#1E8E3E] dark:text-[#30D158]'
                            }`}
                          >
                            {draw.accumulated ? 'Acumulou' : 'Premiou'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="ios-divider mt-4 flex items-center justify-between border-t pt-4 text-xs text-ios-secondary">
              <span className="font-mono-num">
                Página {page} de {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="ios-subcard inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-3.5 py-1.5 font-semibold text-ios-label disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="ios-subcard inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-3.5 py-1.5 font-semibold text-ios-label disabled:opacity-40"
                >
                  Próxima
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
