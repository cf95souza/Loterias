import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  Database,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLottery } from '../contexts/LotteryContext';
import { formatCurrencyBRL, formatDateBR } from '../domain/lotteries';
import { fetchOverviewSummary } from '../services/drawsService';
import type { OverviewSummary } from '../types/database';
import { NumberBall } from '../components/ui/NumberBall';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import type { NavSection } from '../components/layout/AppShell';

interface OverviewPageProps {
  onNavigate: (section: NavSection) => void;
}

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  const { isAdmin, schemaReady, refreshProfile } = useAuth();
  const { lottery, config } = useLottery();
  const [summary, setSummary] = useState<OverviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOverviewSummary(lottery);
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar o Supabase.');
    } finally {
      setLoading(false);
    }
  }, [lottery]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const needsSqlSetup = !schemaReady || summary?.schemaMissing;

  return (
    <div>
      <PageHeader
        title="Visão Geral"
        subtitle={`Resumo operacional e último resultado oficial da ${config.name}.`}
        badgeText={
          summary?.latestDraw
            ? `Concurso #${summary.latestDraw.contest_number} • ${formatDateBR(summary.latestDraw.draw_date)}`
            : 'Base sem concursos ainda'
        }
        action={
          <button
            type="button"
            onClick={() => {
              void refreshProfile();
              void loadData();
            }}
            className="ios-card inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-ios-label transition-all active:scale-95"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        }
      />

      {needsSqlSetup && (
        <div className="mb-5 rounded-2xl border border-[#FF9500]/35 bg-[#FF9500]/10 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF9500]" />
            <div className="space-y-1 text-xs sm:text-sm">
              <h2 className="font-semibold text-[#9A5200] dark:text-[#FF9F0A]">
                Ação pendente: executar o script SQL no Supabase
              </h2>
              <p className="text-ios-secondary">
                Execute o script da Seção 3 do arquivo <code>database.md</code> no SQL Editor do
                Supabase e toque em <strong>Atualizar</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-2xl border border-[#FF3B30]/35 bg-[#FF3B30]/10 p-4 text-xs text-[#D70015] dark:text-[#FF6961]">
          {error}
        </div>
      )}

      {/* KPI Cards: 2 colunas no iPhone, 4 no Desktop */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Concursos"
          value={loading ? '...' : (summary?.totalDraws ?? 0).toLocaleString('pt-BR')}
          subtitle={`Histórico ${config.name}`}
          icon={<Database className="h-3.5 w-3.5" />}
        />
        <StatCard
          label="Último"
          value={
            loading
              ? '...'
              : summary?.latestDraw
                ? `#${summary.latestDraw.contest_number}`
                : '—'
          }
          subtitle={
            summary?.latestDraw
              ? formatDateBR(summary.latestDraw.draw_date)
              : 'Importe na aba Sync'
          }
          icon={<Calendar className="h-3.5 w-3.5" />}
        />
        <StatCard
          label="Meus Jogos"
          value={loading ? '...' : (summary?.totalSavedGames ?? 0).toLocaleString('pt-BR')}
          subtitle="Privados via RLS"
          icon={<Sparkles className="h-3.5 w-3.5" />}
        />
        <StatCard
          label="Conta"
          value={isAdmin ? 'Admin' : 'Usuário'}
          subtitle={isAdmin ? 'Controle total' : 'Acesso padrão'}
          accent={isAdmin ? 'success' : 'default'}
          icon={<ShieldCheck className="h-3.5 w-3.5" />}
        />
      </div>

      {/* Bloco Principal */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ios-label">
                Último Resultado Oficial
              </h2>
              <p className="text-xs text-ios-secondary">
                Dezenas sorteadas e métricas pré-calculadas
              </p>
            </div>
            {summary?.latestDraw && (
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                  summary.latestDraw.accumulated
                    ? 'bg-[#FF9500]/15 text-[#C96B00] dark:text-[#FF9F0A]'
                    : 'bg-[#34C759]/15 text-[#1E8E3E] dark:text-[#30D158]'
                }`}
              >
                {summary.latestDraw.accumulated ? 'Acumulou' : 'Teve Ganhador'}
              </span>
            )}
          </div>

          {loading ? (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {Array.from({ length: config.drawSize }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-11 w-11 animate-pulse rounded-full bg-black/[0.06] dark:bg-white/[0.08]"
                />
              ))}
            </div>
          ) : summary?.latestDraw ? (
            <div className="mt-5 space-y-5">
              <div className="flex flex-wrap gap-2 sm:gap-2.5">
                {summary.latestDraw.numbers.map((n) => (
                  <NumberBall
                    key={n}
                    value={n}
                    lottery={lottery}
                    variant="selected"
                    size="lg"
                  />
                ))}
              </div>

              <div className="ios-divider grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4">
                <div className="ios-subcard rounded-xl p-3">
                  <div className="text-[11px] text-ios-tertiary">Pares / Ímpares</div>
                  <div className="mt-0.5 font-mono-num text-sm font-bold text-ios-label">
                    {summary.latestDraw.even_count}P / {summary.latestDraw.odd_count}I
                  </div>
                </div>
                <div className="ios-subcard rounded-xl p-3">
                  <div className="text-[11px] text-ios-tertiary">Soma</div>
                  <div className="mt-0.5 font-mono-num text-sm font-bold text-ios-label">
                    {summary.latestDraw.sum_numbers}
                  </div>
                </div>
                <div className="ios-subcard rounded-xl p-3">
                  <div className="text-[11px] text-ios-tertiary">Primos / Fibo</div>
                  <div className="mt-0.5 font-mono-num text-sm font-bold text-ios-label">
                    {summary.latestDraw.prime_count} / {summary.latestDraw.fibonacci_count}
                  </div>
                </div>
                <div className="ios-subcard rounded-xl p-3">
                  <div className="text-[11px] text-ios-tertiary">Estimativa</div>
                  <div className="mt-0.5 truncate font-mono-num text-sm font-bold text-[#1E8E3E] dark:text-[#30D158]">
                    {formatCurrencyBRL(summary.latestDraw.estimated_next_prize)}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="ios-subcard mt-5 rounded-2xl p-6 text-center">
              <p className="text-sm font-semibold text-ios-label">
                Nenhum concurso da {config.name} importado ainda.
              </p>
              <p className="mt-1 text-xs text-ios-secondary">
                Suba a planilha Excel oficial da Caixa na aba Importação &amp; Sync.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('sync')}
                className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#007AFF] px-5 py-2 text-xs font-semibold text-white active:scale-95 dark:bg-[#0A84FF]"
              >
                <Database className="h-4 w-4" />
                Ir para Importação &amp; Sync
              </button>
            </div>
          )}
        </section>

        {/* Atalhos Rápidos estilo iOS */}
        <section className="ios-card rounded-[22px] p-5 sm:p-6 lg:col-span-4">
          <h2 className="text-base font-bold tracking-tight text-ios-label">Acesso Rápido</h2>
          <p className="mt-0.5 text-xs text-ios-secondary">
            Atalhos diretos para análise e geração
          </p>

          <div className="mt-4 space-y-2.5">
            {(
              [
                {
                  id: 'stats',
                  title: 'Mapa de Calor & Padrões',
                  desc: 'Quentes, atrasadas e gráficos',
                  icon: BarChart3,
                  color: 'text-[#007AFF] dark:text-[#0A84FF] bg-[#007AFF]/12',
                },
                {
                  id: 'generator',
                  title: 'Gerar Jogos Filtrados',
                  desc: 'Fixas, excluídas e estratégias',
                  icon: Sparkles,
                  color: 'text-[#1E8E3E] dark:text-[#30D158] bg-[#34C759]/12',
                },
                {
                  id: 'backtesting',
                  title: 'Testar Estratégia (Lab)',
                  desc: 'ROI real vs. aleatório',
                  icon: FlaskConical,
                  color: 'text-[#8930B8] dark:text-[#BF5AF2] bg-[#AF52DE]/12',
                },
                {
                  id: 'sync',
                  title: 'Importar Excel / Sync',
                  desc: 'Atualizar resultados oficiais',
                  icon: Database,
                  color: 'text-[#C96B00] dark:text-[#FF9F0A] bg-[#FF9500]/12',
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="ios-subcard flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-all active:scale-[0.98]"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.color}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-ios-label">{item.title}</div>
                      <div className="text-[11px] text-ios-tertiary">{item.desc}</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-ios-tertiary" />
                </button>
              );
            })}
          </div>

          {summary?.lastSync && (
            <div className="ios-subcard mt-4 rounded-xl px-3.5 py-2.5 text-[11px] text-ios-secondary">
              Última sync ({summary.lastSync.source}):{' '}
              <strong className="font-mono-num text-ios-label">
                +{summary.lastSync.inserted_count} novos
              </strong>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
