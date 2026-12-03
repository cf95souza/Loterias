import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Copy,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useLottery } from '../contexts/LotteryContext';
import { formatBallNumber, formatCurrencyBRL } from '../domain/lotteries';
import {
  calculateBetCost,
  defaultGeneratorConfig,
  generateGames,
  numbersSignature,
  type GeneratedGameCandidate,
  type GeneratorConfig,
  type WeightMode,
} from '../domain/generator';
import type { NumberStatRow } from '../domain/stats';
import { fetchNumberStats } from '../services/statsService';
import {
  deleteStrategy,
  fetchAllDrawsAscending,
  fetchStrategies,
  saveGeneratedGamesBatch,
  saveStrategy,
} from '../services/gamesService';
import type { LoteriasStrategy } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { NumberBall, type NumberBallVariant } from '../components/ui/NumberBall';
import { LotteryGrid } from '../components/ui/LotteryGrid';

const WEIGHT_MODES: { value: WeightMode; label: string; desc: string }[] = [
  { value: 'balanced', label: 'Equilibrado', desc: 'Freq. + atraso suave' },
  { value: 'uniform', label: 'Aleatório Puro', desc: 'Peso igual para todas' },
  { value: 'hot', label: 'Quentes', desc: 'Favorece mais sorteadas' },
  { value: 'delayed', label: 'Atrasadas', desc: 'Mais tempo sem sair' },
  { value: 'cold', label: 'Frias', desc: 'Favorece menos sorteadas' },
];

export function GeneratorPage() {
  const { lottery, config } = useLottery();
  const [genConfig, setGenConfig] = useState<GeneratorConfig>(() =>
    defaultGeneratorConfig(lottery)
  );

  const [stats, setStats] = useState<NumberStatRow[]>([]);
  const [lastDrawNumbers, setLastDrawNumbers] = useState<number[] | null>(null);
  const [nextSuggestedContest, setNextSuggestedContest] = useState<number | null>(null);
  const [pastSignatures, setPastSignatures] = useState<Set<string>>(new Set());
  const [loadingContext, setLoadingContext] = useState(true);

  const [strategies, setStrategies] = useState<LoteriasStrategy[]>([]);
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>('');
  const [newStrategyName, setNewStrategyName] = useState('');
  const [savingStrategy, setSavingStrategy] = useState(false);

  const [generated, setGenerated] = useState<GeneratedGameCandidate[]>([]);
  const [genWarning, setGenWarning] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const [targetContest, setTargetContest] = useState('');
  const [markAsPlayed, setMarkAsPlayed] = useState(false);
  const [gameNotes, setGameNotes] = useState('');
  const [savingGames, setSavingGames] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadData = useCallback(async () => {
    setLoadingContext(true);
    try {
      const [numStats, allDraws, savedStrategies] = await Promise.all([
        fetchNumberStats(lottery, null),
        fetchAllDrawsAscending(lottery),
        fetchStrategies(lottery),
      ]);
      setStats(numStats);
      setStrategies(savedStrategies);

      const sigs = new Set<string>();
      for (const d of allDraws) {
        sigs.add(numbersSignature(d.numbers));
      }
      setPastSignatures(sigs);

      const latest = allDraws[allDraws.length - 1] ?? null;
      setLastDrawNumbers(latest ? latest.numbers : null);
      if (latest) {
        setNextSuggestedContest(latest.contest_number + 1);
        setTargetContest(String(latest.contest_number + 1));
      } else {
        setNextSuggestedContest(null);
        setTargetContest('');
      }
    } catch {
      // Silencioso
    } finally {
      setLoadingContext(false);
    }
  }, [lottery]);

  useEffect(() => {
    setGenConfig(defaultGeneratorConfig(lottery));
    setGenerated([]);
    setGenWarning(null);
    setFeedback(null);
    setSelectedStrategyId('');
    void loadData();
  }, [lottery, loadData]);

  const handleCycleNumber = (num: number) => {
    setGenConfig((prev) => {
      const isFixed = prev.fixedNumbers.includes(num);
      const isExcluded = prev.excludedNumbers.includes(num);

      if (!isFixed && !isExcluded) {
        if (prev.fixedNumbers.length >= prev.betSize) return prev;
        return {
          ...prev,
          fixedNumbers: [...prev.fixedNumbers, num].sort((a, b) => a - b),
        };
      }

      if (isFixed) {
        return {
          ...prev,
          fixedNumbers: prev.fixedNumbers.filter((n) => n !== num),
          excludedNumbers: [...prev.excludedNumbers, num].sort((a, b) => a - b),
        };
      }

      return {
        ...prev,
        excludedNumbers: prev.excludedNumbers.filter((n) => n !== num),
      };
    });
  };

  const getBallVariant = (num: number): NumberBallVariant => {
    if (genConfig.fixedNumbers.includes(num)) return 'fixed';
    if (genConfig.excludedNumbers.includes(num)) return 'excluded';
    return 'default';
  };

  const handleGenerate = () => {
    setFeedback(null);
    const result = generateGames({
      lottery,
      config: genConfig,
      stats,
      lastDrawNumbers,
      pastDrawSignatures: pastSignatures,
    });
    setGenerated(result.games);
    setGenWarning(result.warning ?? null);
  };

  const handleApplyStrategy = (id: string) => {
    setSelectedStrategyId(id);
    const found = strategies.find((s) => s.id === id);
    if (!found) return;
    setGenConfig({
      ...defaultGeneratorConfig(lottery),
      ...(found.config as Partial<GeneratorConfig>),
    });
  };

  const handleSaveStrategy = async () => {
    if (newStrategyName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Informe ao menos 2 caracteres para o nome.' });
      return;
    }
    setSavingStrategy(true);
    setFeedback(null);
    try {
      const created = await saveStrategy({
        lottery,
        name: newStrategyName,
        config: genConfig,
      });
      setStrategies((prev) => [created, ...prev]);
      setSelectedStrategyId(created.id);
      setNewStrategyName('');
      setFeedback({ type: 'success', text: `Estratégia "${created.name}" salva!` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar estratégia.',
      });
    } finally {
      setSavingStrategy(false);
    }
  };

  const handleDeleteStrategy = async (id: string) => {
    try {
      await deleteStrategy(id);
      setStrategies((prev) => prev.filter((s) => s.id !== id));
      if (selectedStrategyId === id) setSelectedStrategyId('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao excluir estratégia.',
      });
    }
  };

  const handleSaveGames = async (gamesToSave: GeneratedGameCandidate[]) => {
    if (gamesToSave.length === 0) return;
    setSavingGames(true);
    setFeedback(null);
    try {
      const parsedTarget = targetContest.trim() ? Number.parseInt(targetContest.trim(), 10) : null;
      const count = await saveGeneratedGamesBatch({
        lottery,
        strategyId: selectedStrategyId || null,
        targetContest: parsedTarget && parsedTarget > 0 ? parsedTarget : null,
        isPlayed: markAsPlayed,
        notes: gameNotes,
        games: gamesToSave.map((g) => ({ numbers: g.numbers, cost: g.cost })),
      });
      setFeedback({
        type: 'success',
        text: `${count} jogo(s) salvo(s) na aba Jogos!`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar jogos.',
      });
    } finally {
      setSavingGames(false);
    }
  };

  const handleCopyGame = async (numbers: number[], idx: number) => {
    try {
      await navigator.clipboard.writeText(numbers.map(formatBallNumber).join(' - '));
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Clipboard indisponível
    }
  };

  const unitCost = useMemo(
    () => calculateBetCost(lottery, genConfig.betSize),
    [lottery, genConfig.betSize]
  );
  const estimatedBatchCost = Number((unitCost * genConfig.gamesCount).toFixed(2));
  const betSizeOptions =
    lottery === 'megasena' ? [6, 7, 8, 9, 10, 11, 12] : [15, 16, 17, 18];

  return (
    <div>
      <PageHeader
        title="Gerador"
        subtitle={`Monte combinações filtradas e personalizadas para a ${config.name}.`}
        badgeText={
          nextSuggestedContest
            ? `Próx: #${nextSuggestedContest} • ${pastSignatures.size.toLocaleString('pt-BR')} sorteios`
            : 'Sem histórico carregado'
        }
        action={
          <button
            type="button"
            onClick={() => setGenConfig(defaultGeneratorConfig(lottery))}
            className="ios-card inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-ios-label active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Resetar
          </button>
        }
      />

      {feedback && (
        <div
          className={`mb-5 rounded-2xl border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-[#34C759]/35 bg-[#34C759]/10 text-[#1E8E3E] dark:text-[#30D158]'
              : 'border-[#FF3B30]/35 bg-[#FF3B30]/10 text-[#D70015] dark:text-[#FF6961]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Configuração */}
        <section className="ios-card space-y-5 rounded-[22px] p-5 sm:p-6 lg:col-span-5">
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-ios-tertiary">
              Estratégias Salvas
            </label>
            <div className="flex gap-2">
              <select
                value={selectedStrategyId}
                onChange={(e) => handleApplyStrategy(e.target.value)}
                className="ios-input min-h-[42px] flex-1 rounded-xl px-3 text-base sm:text-xs"
              >
                <option value="">Personalizada...</option>
                {strategies.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
              {selectedStrategyId && (
                <button
                  type="button"
                  onClick={() => void handleDeleteStrategy(selectedStrategyId)}
                  className="flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-xl bg-[#FF3B30]/12 text-[#D70015] dark:text-[#FF453A]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={newStrategyName}
                onChange={(e) => setNewStrategyName(e.target.value)}
                placeholder="Nome para salvar estratégia..."
                className="ios-input min-h-[40px] flex-1 rounded-xl px-3 text-base sm:text-xs"
              />
              <button
                type="button"
                disabled={savingStrategy || !newStrategyName.trim()}
                onClick={() => void handleSaveStrategy()}
                className="ios-subcard inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-ios-label disabled:opacity-40"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                Salvar
              </button>
            </div>
          </div>

          <div className="ios-divider grid grid-cols-2 gap-3 border-t pt-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-ios-secondary">
                Dezenas / Jogo
              </label>
              <select
                value={genConfig.betSize}
                onChange={(e) =>
                  setGenConfig((p) => ({ ...p, betSize: Number(e.target.value) }))
                }
                className="ios-input min-h-[42px] w-full rounded-xl px-3 font-mono-num text-base sm:text-xs"
              >
                {betSizeOptions.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz} ({formatCurrencyBRL(calculateBetCost(lottery, sz))})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ios-secondary">
                Qtd. Jogos (1–50)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={genConfig.gamesCount}
                onChange={(e) =>
                  setGenConfig((p) => ({
                    ...p,
                    gamesCount: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                  }))
                }
                className="ios-input min-h-[42px] w-full rounded-xl px-3 font-mono-num text-base sm:text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-ios-secondary">
              Critério de Ponderação
            </label>
            <div className="grid grid-cols-2 gap-2">
              {WEIGHT_MODES.map((m) => {
                const active = genConfig.weightMode === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setGenConfig((p) => ({ ...p, weightMode: m.value }))}
                    className={`cursor-pointer rounded-2xl border p-3 text-left transition-all active:scale-[0.98] ${
                      active ? config.activeNavClasses : 'ios-subcard text-ios-label'
                    }`}
                  >
                    <div className="text-xs font-semibold">{m.label}</div>
                    <div className="mt-0.5 text-[10px] text-ios-tertiary">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="ios-divider space-y-3 border-t pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ios-secondary">
                  Pares (Mín–Máx)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={genConfig.betSize}
                    value={genConfig.evenMin}
                    onChange={(e) =>
                      setGenConfig((p) => ({ ...p, evenMin: Number(e.target.value) || 0 }))
                    }
                    className="ios-input min-h-[38px] w-full rounded-xl px-2.5 font-mono-num text-base sm:text-xs"
                  />
                  <span className="text-ios-tertiary">–</span>
                  <input
                    type="number"
                    min={0}
                    max={genConfig.betSize}
                    value={genConfig.evenMax}
                    onChange={(e) =>
                      setGenConfig((p) => ({ ...p, evenMax: Number(e.target.value) || 0 }))
                    }
                    className="ios-input min-h-[38px] w-full rounded-xl px-2.5 font-mono-num text-base sm:text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ios-secondary">
                  Soma (Mín–Máx)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={genConfig.sumMin}
                    onChange={(e) =>
                      setGenConfig((p) => ({ ...p, sumMin: Number(e.target.value) || 0 }))
                    }
                    className="ios-input min-h-[38px] w-full rounded-xl px-2.5 font-mono-num text-base sm:text-xs"
                  />
                  <span className="text-ios-tertiary">–</span>
                  <input
                    type="number"
                    min={0}
                    value={genConfig.sumMax}
                    onChange={(e) =>
                      setGenConfig((p) => ({ ...p, sumMax: Number(e.target.value) || 0 }))
                    }
                    className="ios-input min-h-[38px] w-full rounded-xl px-2.5 font-mono-num text-base sm:text-xs"
                  />
                </div>
              </div>
            </div>

            {lastDrawNumbers && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ios-secondary">
                  Repetidas do último concurso (opcional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={config.drawSize}
                    value={genConfig.repeatPrevMin ?? ''}
                    onChange={(e) =>
                      setGenConfig((p) => ({
                        ...p,
                        repeatPrevMin: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    placeholder="Mín"
                    className="ios-input min-h-[38px] w-full rounded-xl px-2.5 font-mono-num text-base sm:text-xs"
                  />
                  <span className="text-ios-tertiary">–</span>
                  <input
                    type="number"
                    min={0}
                    max={config.drawSize}
                    value={genConfig.repeatPrevMax ?? ''}
                    onChange={(e) =>
                      setGenConfig((p) => ({
                        ...p,
                        repeatPrevMax: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    placeholder="Máx"
                    className="ios-input min-h-[38px] w-full rounded-xl px-2.5 font-mono-num text-base sm:text-xs"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs text-ios-label">
                <input
                  type="checkbox"
                  checked={genConfig.avoidPastDraws}
                  onChange={(e) =>
                    setGenConfig((p) => ({ ...p, avoidPastDraws: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-[#34C759]"
                />
                <span>Evitar combinações exatas já sorteadas</span>
              </label>
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs text-ios-label">
                <input
                  type="checkbox"
                  checked={genConfig.avoidPopularPatterns}
                  onChange={(e) =>
                    setGenConfig((p) => ({ ...p, avoidPopularPatterns: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-[#34C759]"
                />
                <span>Evitar padrões clichês (datas 01–31 / sequências)</span>
              </label>
            </div>
          </div>

          <div className="ios-divider border-t pt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-ios-label">Fixas &amp; Excluídas</span>
              <span className="font-mono-num text-[11px] text-ios-secondary">
                <span className="font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                  {genConfig.fixedNumbers.length} fixas
                </span>{' '}
                •{' '}
                <span className="font-semibold text-[#D70015] dark:text-[#FF453A]">
                  {genConfig.excludedNumbers.length} excl.
                </span>
              </span>
            </div>
            <p className="mb-2.5 text-[11px] text-ios-tertiary">
              1º toque = Fixa (azul) • 2º toque = Excluída (vermelho) • 3º = Normal
            </p>
            <div className="ios-subcard rounded-2xl p-3">
              <LotteryGrid
                lottery={lottery}
                selectedNumbers={[]}
                getVariant={getBallVariant}
                onToggleNumber={handleCycleNumber}
              />
            </div>
          </div>

          <button
            type="button"
            disabled={loadingContext}
            onClick={handleGenerate}
            style={{ backgroundColor: config.accentHex }}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            Gerar {genConfig.gamesCount} Jogo(s) • {formatCurrencyBRL(estimatedBatchCost)}
          </button>
        </section>

        {/* Jogos Gerados */}
        <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-7">
          <div className="ios-divider flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ios-label">
                Jogos Gerados ({generated.length})
              </h2>
              <p className="text-xs text-ios-secondary">
                Salve para acompanhar e conferir automaticamente
              </p>
            </div>
            {generated.length > 0 && (
              <span className="ios-subcard rounded-full px-3 py-1 font-mono-num text-xs text-ios-secondary">
                Total:{' '}
                <strong className="text-[#1E8E3E] dark:text-[#30D158]">
                  {formatCurrencyBRL(generated.reduce((acc, g) => acc + g.cost, 0))}
                </strong>
              </span>
            )}
          </div>

          {genWarning && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FF9500]/35 bg-[#FF9500]/10 p-3.5 text-xs text-[#9A5200] dark:text-[#FF9F0A]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{genWarning}</span>
            </div>
          )}

          {generated.length === 0 ? (
            <div className="ios-subcard mt-6 rounded-2xl p-10 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-ios-tertiary" />
              <p className="mt-3 text-sm font-semibold text-ios-label">
                Configure seus filtros e toque em Gerar
              </p>
              <p className="mt-1 text-xs text-ios-secondary">
                Seus jogos serão validados contra todas as regras escolhidas.
              </p>
            </div>
          ) : (
            <>
              <div className="ios-subcard mt-4 grid grid-cols-1 gap-3 rounded-2xl p-4 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-medium text-ios-secondary">
                    Concurso Alvo
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={targetContest}
                    onChange={(e) => setTargetContest(e.target.value)}
                    placeholder="Opcional"
                    className="ios-input min-h-[40px] w-full rounded-xl px-2.5 font-mono-num text-base sm:text-xs"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="mb-1 block text-[11px] font-medium text-ios-secondary">
                    Nota / Bolão
                  </label>
                  <input
                    type="text"
                    value={gameNotes}
                    onChange={(e) => setGameNotes(e.target.value)}
                    placeholder="Ex: Bolão da semana"
                    className="ios-input min-h-[40px] w-full rounded-xl px-2.5 text-base sm:text-xs"
                  />
                </div>
                <div className="flex items-end sm:col-span-4">
                  <button
                    type="button"
                    disabled={savingGames}
                    onClick={() => void handleSaveGames(generated)}
                    className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] px-3 py-2 text-xs font-semibold text-white active:scale-[0.98] disabled:opacity-50 dark:bg-[#0A84FF]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingGames ? 'Salvando...' : `Salvar (${generated.length})`}
                  </button>
                </div>
                <div className="sm:col-span-12">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ios-secondary">
                    <input
                      type="checkbox"
                      checked={markAsPlayed}
                      onChange={(e) => setMarkAsPlayed(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#34C759]"
                    />
                    <span>Já marcar como apostados</span>
                  </label>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {generated.map((game, idx) => (
                  <div
                    key={numbersSignature(game.numbers)}
                    className="ios-subcard rounded-2xl p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold text-ios-secondary">
                        Jogo #{String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyGame(game.numbers, idx)}
                          className="ios-card inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold text-ios-label active:scale-95"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-[#34C759]" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copiar
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={savingGames}
                          onClick={() => void handleSaveGames([game])}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full bg-[#007AFF]/12 px-3 py-1 text-[11px] font-semibold text-[#007AFF] active:scale-95 dark:text-[#0A84FF]"
                        >
                          <Save className="h-3 w-3" />
                          Salvar
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {game.numbers.map((n) => (
                        <NumberBall
                          key={n}
                          value={n}
                          lottery={lottery}
                          variant={genConfig.fixedNumbers.includes(n) ? 'fixed' : 'selected'}
                          size="md"
                        />
                      ))}
                    </div>

                    <div className="ios-divider mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t pt-2.5 font-mono-num text-[11px] text-ios-secondary">
                      <span>
                        P/I: <strong className="text-ios-label">{game.evenCount}P/{game.oddCount}I</strong>
                      </span>
                      <span>
                        Soma: <strong className="text-ios-label">{game.sum}</strong>
                      </span>
                      {game.repeatedFromPrev != null && (
                        <span>
                          Rep: <strong className="text-ios-label">{game.repeatedFromPrev}</strong>
                        </span>
                      )}
                      <span>
                        Custo:{' '}
                        <strong className="text-[#1E8E3E] dark:text-[#30D158]">
                          {formatCurrencyBRL(game.cost)}
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
