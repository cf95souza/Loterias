import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  RefreshCw,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useLottery } from '../contexts/LotteryContext';
import { formatCurrencyBRL, formatDateBR } from '../domain/lotteries';
import {
  checkMyGamesAgainstDraw,
  deleteGeneratedGame,
  fetchSavedGamesWithChecks,
  toggleGamePlayed,
} from '../services/gamesService';
import { fetchRecentDraws } from '../services/syncService';
import type { LoteriasDraw, LoteriasGeneratedGame } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { NumberBall } from '../components/ui/NumberBall';

type GamesFilter = 'all' | 'played' | 'winners';

export function GamesPage() {
  const { lottery, config } = useLottery();
  const [games, setGames] = useState<LoteriasGeneratedGame[]>([]);
  const [recentDraws, setRecentDraws] = useState<LoteriasDraw[]>([]);
  const [selectedDrawId, setSelectedDrawId] = useState<number | ''>('');
  const [filter, setFilter] = useState<GamesFilter>('all');
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [saved, draws] = await Promise.all([
        fetchSavedGamesWithChecks(lottery),
        fetchRecentDraws(lottery, 30),
      ]);
      setGames(saved);
      setRecentDraws(draws);
      if (draws[0]) {
        setSelectedDrawId((prev) =>
          prev && draws.some((d) => d.id === prev) ? prev : draws[0]!.id
        );
      } else {
        setSelectedDrawId('');
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar jogos salvos.',
      });
    } finally {
      setLoading(false);
    }
  }, [lottery]);

  useEffect(() => {
    setFeedback(null);
    setSelectedDrawId('');
    void loadData();
  }, [lottery, loadData]);

  const handleRunCheck = async () => {
    if (!selectedDrawId) return;
    setChecking(true);
    setFeedback(null);
    try {
      const checkedCount = await checkMyGamesAgainstDraw(Number(selectedDrawId));
      await loadData();
      const drawObj = recentDraws.find((d) => d.id === Number(selectedDrawId));
      setFeedback({
        type: 'success',
        text: `${checkedCount} jogo(s) conferido(s) no concurso #${drawObj?.contest_number ?? ''}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao conferir jogos.',
      });
    } finally {
      setChecking(false);
    }
  };

  const handleTogglePlayed = async (game: LoteriasGeneratedGame) => {
    try {
      await toggleGamePlayed(game.id, !game.is_played);
      setGames((prev) =>
        prev.map((g) => (g.id === game.id ? { ...g, is_played: !g.is_played } : g))
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao atualizar jogo.',
      });
    }
  };

  const handleDeleteGame = async (id: string) => {
    try {
      await deleteGeneratedGame(id);
      setGames((prev) => prev.filter((g) => g.id !== id));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao excluir jogo.',
      });
    }
  };

  const metrics = useMemo(() => {
    const played = games.filter((g) => g.is_played);
    const totalInvested = played.reduce((acc, g) => acc + Number(g.bet_cost ?? 0), 0);
    let winningChecks = 0;
    let bestHit = 0;

    for (const g of games) {
      for (const c of g.loterias_game_checks ?? []) {
        if (c.is_winner) winningChecks += 1;
        if (c.hits > bestHit) bestHit = c.hits;
      }
    }

    return {
      totalGames: games.length,
      playedCount: played.length,
      totalInvested,
      winningChecks,
      bestHit,
    };
  }, [games]);

  const filteredGames = useMemo(() => {
    if (filter === 'played') return games.filter((g) => g.is_played);
    if (filter === 'winners') {
      return games.filter((g) => (g.loterias_game_checks ?? []).some((c) => c.is_winner));
    }
    return games;
  }, [games, filter]);

  return (
    <div>
      <PageHeader
        title="Meus Jogos"
        subtitle={`Carteira privada da ${config.name} com conferência automática.`}
        badgeText={`${games.length} jogo(s) salvo(s)`}
        action={
          <button
            type="button"
            onClick={() => void loadData()}
            className="ios-card inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-ios-label active:scale-95"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Salvos"
          value={metrics.totalGames}
          subtitle={`${metrics.playedCount} apostado(s)`}
          icon={<Ticket className="h-3.5 w-3.5" />}
        />
        <StatCard
          label="Apostado"
          value={formatCurrencyBRL(metrics.totalInvested)}
          subtitle="Jogos confirmados"
          icon={<Coins className="h-3.5 w-3.5" />}
        />
        <StatCard
          label="Premiados"
          value={metrics.winningChecks}
          subtitle={`>= ${config.minWinningHits} acertos`}
          accent={metrics.winningChecks > 0 ? 'success' : 'default'}
          icon={<Trophy className="h-3.5 w-3.5" />}
        />
        <StatCard
          label="Melhor"
          value={metrics.bestHit > 0 ? `${metrics.bestHit} pts` : '—'}
          subtitle="Maior pontuação"
          icon={<Sparkles className="h-3.5 w-3.5" />}
        />
      </div>

      {/* Conferidor Automático */}
      <section className="ios-card mt-5 rounded-[22px] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-medium text-ios-secondary">
              Conferir jogos contra o concurso oficial:
            </label>
            <select
              value={selectedDrawId}
              onChange={(e) => setSelectedDrawId(e.target.value ? Number(e.target.value) : '')}
              className="ios-input min-h-[44px] w-full max-w-md rounded-xl px-3 font-mono-num text-base sm:text-xs"
            >
              {recentDraws.length === 0 ? (
                <option value="">Nenhum concurso importado ainda</option>
              ) : (
                recentDraws.map((d) => (
                  <option key={d.id} value={d.id}>
                    Concurso #{d.contest_number} — {formatDateBR(d.draw_date)}
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            disabled={checking || !selectedDrawId || games.length === 0}
            onClick={() => void handleRunCheck()}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#34C759] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {checking ? 'Conferindo...' : 'Conferir Agora'}
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs ${
              feedback.type === 'success'
                ? 'border-[#34C759]/35 bg-[#34C759]/10 text-[#1E8E3E] dark:text-[#30D158]'
                : 'border-[#FF3B30]/35 bg-[#FF3B30]/10 text-[#D70015] dark:text-[#FF6961]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Filtro Segmented */}
      <section className="mt-5">
        <div className="mb-4 grid max-w-md grid-cols-3 gap-1 rounded-[12px] bg-black/[0.06] p-[3px] dark:bg-white/[0.1]">
          {(
            [
              { id: 'all', label: `Todos (${games.length})` },
              { id: 'played', label: `Apostados (${metrics.playedCount})` },
              { id: 'winners', label: `Prêmios (${metrics.winningChecks})` },
            ] as { id: GamesFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] cursor-pointer rounded-[9px] px-2 text-xs font-semibold transition-all ${
                filter === tab.id
                  ? 'bg-white text-[#1C1C1E] shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                  : 'text-ios-secondary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="ios-card rounded-[22px] p-8 text-center text-xs text-ios-secondary">
            Carregando seus jogos...
          </div>
        ) : filteredGames.length === 0 ? (
          <div className="ios-card rounded-[22px] p-10 text-center">
            <p className="text-sm font-semibold text-ios-label">
              Nenhum jogo encontrado neste filtro.
            </p>
            <p className="mt-1 text-xs text-ios-secondary">
              Gere e salve combinações na aba <strong>Gerar</strong> para acompanhá-las aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredGames.map((game) => {
              const checks = [...(game.loterias_game_checks ?? [])].sort(
                (a, b) =>
                  (b.loterias_draws?.contest_number ?? 0) -
                  (a.loterias_draws?.contest_number ?? 0)
              );
              const latestCheck = checks[0] ?? null;
              const matchedSet = new Set(latestCheck?.matched_numbers ?? []);

              return (
                <div key={game.id} className="ios-card rounded-[22px] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-num font-bold text-ios-label">
                        {game.target_contest
                          ? `Alvo #${game.target_contest}`
                          : 'Qualquer concurso'}
                      </span>
                      <span className="text-ios-tertiary">•</span>
                      <span className="font-mono-num text-ios-secondary">
                        {formatCurrencyBRL(Number(game.bet_cost))}
                      </span>
                      {game.notes && (
                        <span className="ios-subcard rounded-full px-2.5 py-0.5 text-[11px] text-ios-secondary">
                          {game.notes}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTogglePlayed(game)}
                        className={`min-h-[34px] cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-all active:scale-95 ${
                          game.is_played
                            ? 'bg-[#34C759]/15 text-[#1E8E3E] dark:text-[#30D158]'
                            : 'ios-subcard text-ios-secondary'
                        }`}
                      >
                        {game.is_played ? '✓ Apostado' : 'Marcar apostado'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteGame(game.id)}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ios-tertiary hover:bg-[#FF3B30]/12 hover:text-[#FF3B30]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {game.numbers.map((n) => (
                      <NumberBall
                        key={n}
                        value={n}
                        lottery={lottery}
                        variant={matchedSet.has(n) ? 'hit' : 'selected'}
                        size="md"
                      />
                    ))}
                  </div>

                  <div className="ios-divider mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                    <span className="font-mono-num text-[11px] text-ios-secondary">
                      {game.even_count}P/{game.odd_count}I • Soma {game.sum_numbers}
                    </span>

                    {latestCheck ? (
                      <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
                        <span className="text-[11px] text-ios-tertiary">
                          #{latestCheck.loterias_draws?.contest_number ?? '?'}:
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            latestCheck.is_winner
                              ? 'bg-[#34C759]/18 text-[#1E8E3E] dark:text-[#30D158]'
                              : 'ios-subcard text-ios-secondary'
                          }`}
                        >
                          {latestCheck.hits} acerto(s)
                          {latestCheck.prize_tier ? ` • ${latestCheck.prize_tier}` : ''}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-ios-tertiary">Não conferido</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
