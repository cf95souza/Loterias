import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  CheckCircle2,
  CloudDownload,
  Database,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLottery } from '../../contexts/LotteryContext';
import { useTheme, type ThemePreference } from '../../contexts/ThemeContext';
import type { LotteryType } from '../../domain/lotteries';

export type NavSection =
  | 'overview'
  | 'stats'
  | 'generator'
  | 'backtesting'
  | 'games'
  | 'sync';

interface NavItem {
  id: NavSection;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
}

const SIDEBAR_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Visão Geral', mobileLabel: 'Início', icon: LayoutDashboard },
  { id: 'stats', label: 'Estatísticas & Padrões', mobileLabel: 'Padrões', icon: BarChart3 },
  { id: 'generator', label: 'Gerador de Jogos', mobileLabel: 'Gerar', icon: Sparkles },
  { id: 'backtesting', label: 'Laboratório (Backtest)', mobileLabel: 'Lab', icon: FlaskConical },
  { id: 'games', label: 'Meus Jogos & Conferência', mobileLabel: 'Jogos', icon: CheckCircle2 },
  { id: 'sync', label: 'Importação & Sync', mobileLabel: 'Sync', icon: Database },
];

// 5 abas principais estilo iOS na Bottom Tab Bar do iPhone (Sync fica a 1 toque no topo)
const MOBILE_TAB_ITEMS = SIDEBAR_ITEMS.slice(0, 5);

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  children: ReactNode;
}

export function AppShell({ activeSection, onSelectSection, children }: AppShellProps) {
  const { user, profile, isAdmin, signOut } = useAuth();
  const { lottery, config, setLottery } = useLottery();
  const { preference, isDark, setPreference, toggleTheme } = useTheme();
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);

  const initials = (profile?.display_name ?? user?.email ?? 'U')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const activeAccentText =
    lottery === 'megasena'
      ? 'text-[#1E8E3E] dark:text-[#30D158]'
      : 'text-[#8930B8] dark:text-[#BF5AF2]';

  const renderSegmentedControl = (compact = false) => {
    const options: { id: LotteryType; label: string }[] = [
      { id: 'megasena', label: 'Mega-Sena' },
      { id: 'lotofacil', label: 'Lotofácil' },
    ];

    return (
      <div className="grid grid-cols-2 gap-1 rounded-[11px] bg-black/[0.06] p-[3px] dark:bg-white/[0.1]">
        {options.map((opt) => {
          const isActive = lottery === opt.id;
          const dotColor = opt.id === 'megasena' ? 'bg-[#34C759]' : 'bg-[#AF52DE]';
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLottery(opt.id)}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] font-semibold transition-all duration-150 active:scale-[0.98] ${
                compact ? 'min-h-[32px] px-2 text-xs' : 'min-h-[36px] px-3 text-xs'
              } ${
                isActive
                  ? 'bg-white text-[#1C1C1E] shadow-[0_1px_4px_rgba(0,0,0,0.12)] dark:bg-[#3A3A3C] dark:text-white'
                  : 'text-ios-secondary hover:text-ios-label'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${dotColor}`} />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderThemeSegment = () => {
    const opts: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
      { id: 'light', label: 'Claro', icon: Sun },
      { id: 'dark', label: 'Escuro', icon: Moon },
      { id: 'system', label: 'Auto', icon: Monitor },
    ];
    return (
      <div className="grid grid-cols-3 gap-1 rounded-[11px] bg-black/[0.06] p-[3px] dark:bg-white/[0.1]">
        {opts.map((opt) => {
          const Icon = opt.icon;
          const active = preference === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPreference(opt.id)}
              className={`flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-[8px] px-2 text-[11px] font-semibold transition-all ${
                active
                  ? 'bg-white text-[#1C1C1E] shadow-[0_1px_4px_rgba(0,0,0,0.12)] dark:bg-[#3A3A3C] dark:text-white'
                  : 'text-ios-secondary hover:text-ios-label'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex min-h-[100dvh] bg-[var(--ios-bg)] text-[var(--ios-label)]">
      {/* Sidebar Desktop estilo macOS / iPadOS (260px) */}
      <aside className="hidden w-[264px] shrink-0 lg:block">
        <div className="ios-glass ios-divider sticky top-0 flex h-screen flex-col border-r">
          <div className="flex items-center justify-between px-5 pt-5 pb-4">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-[12px] font-mono-num text-sm font-bold text-white shadow-sm"
                style={{
                  background:
                    lottery === 'megasena'
                      ? 'linear-gradient(180deg, #34C759 0%, #248A3D 100%)'
                      : 'linear-gradient(180deg, #BF5AF2 0%, #8930B8 100%)',
                }}
              >
                LA
              </div>
              <div>
                <div className="text-[15px] font-bold tracking-tight text-ios-label">
                  Loterias
                </div>
                <div className="text-[11px] text-ios-tertiary">Analytics Privado</div>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/[0.05] text-ios-secondary transition-colors hover:text-ios-label active:scale-95 dark:bg-white/[0.09]"
            >
              {isDark ? <Sun className="h-4 w-4 text-[#FF9F0A]" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <div className="px-4 pb-3">{renderSegmentedControl()}</div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`flex min-h-[42px] w-full cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 text-left text-[13.5px] transition-all active:scale-[0.98] ${
                    active
                      ? config.activeNavClasses
                      : 'border-transparent text-ios-secondary hover:bg-black/[0.04] hover:text-ios-label dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="ios-divider space-y-3 border-t p-4">
            {renderThemeSegment()}

            <div className="ios-subcard rounded-xl px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-ios-label">
                  {profile?.display_name ?? user?.email ?? 'Usuário'}
                </span>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/15 px-2 py-0.5 text-[10px] font-semibold text-[#1E8E3E] dark:text-[#30D158]">
                    <ShieldCheck className="h-3 w-3" />
                    Admin
                  </span>
                )}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-ios-tertiary">{user?.email}</div>
            </div>

            <button
              type="button"
              onClick={() => void signOut()}
              className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF3B30]/10 px-3 py-2 text-xs font-semibold text-[#D70015] transition-colors hover:bg-[#FF3B30]/18 active:scale-[0.98] dark:text-[#FF453A]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair da conta
            </button>
          </div>
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar iOS (Mobile / iPhone com respiro para Dynamic Island / Notch) */}
        <header className="ios-glass ios-divider safe-pt-header safe-px sticky top-0 z-30 border-b lg:hidden">
          <div className="px-4 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-[10px] font-mono-num text-xs font-bold text-white shadow-sm"
                  style={{
                    background:
                      lottery === 'megasena'
                        ? 'linear-gradient(180deg, #34C759 0%, #248A3D 100%)'
                        : 'linear-gradient(180deg, #BF5AF2 0%, #8930B8 100%)',
                  }}
                >
                  LA
                </div>
                <span className="text-[16px] font-bold tracking-tight text-ios-label">
                  Loterias
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectSection('sync')}
                  aria-label="Importação e Sync"
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-all active:scale-90 ${
                    activeSection === 'sync'
                      ? 'bg-[#007AFF] text-white shadow-sm'
                      : 'bg-black/[0.06] text-ios-label dark:bg-white/[0.1]'
                  }`}
                >
                  <CloudDownload className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Alternar tema claro e escuro"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/[0.06] text-ios-label transition-all active:scale-90 dark:bg-white/[0.1]"
                >
                  {isDark ? (
                    <Sun className="h-4 w-4 text-[#FF9F0A]" />
                  ) : (
                    <Moon className="h-4 w-4 text-[#5856D6]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setAccountSheetOpen(true)}
                  aria-label="Conta e configurações"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-black/[0.08] font-mono-num text-xs font-bold text-ios-label transition-all active:scale-90 dark:bg-white/[0.14]"
                >
                  {initials}
                </button>
              </div>
            </div>

            {/* Segmented Control iOS sempre acessível no topo do iPhone */}
            <div className="mt-2.5">{renderSegmentedControl(true)}</div>
          </div>
        </header>

        {/* Conteúdo das páginas (com folga extra no bottom para a Tab Bar do iPhone) */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-28 sm:px-6 sm:pt-6 lg:px-8 lg:py-8">
          {children}
        </main>

        {/* Bottom Tab Bar Nativa iOS (Mobile / iPhone) */}
        <nav
          aria-label="Navegação principal"
          className="ios-glass ios-divider safe-pb fixed right-0 bottom-0 left-0 z-40 border-t lg:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-1.5 pb-1.5">
            {MOBILE_TAB_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-all active:scale-90 ${
                    active ? activeAccentText : 'text-ios-tertiary'
                  }`}
                >
                  <Icon
                    className="h-[22px] w-[22px]"
                    strokeWidth={active ? 2.3 : 1.8}
                  />
                  <span className={`text-[10px] leading-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* iOS Bottom Sheet de Conta & Aparência (Mobile) */}
      {accountSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center lg:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setAccountSheetOpen(false)}
          />
          <div className="ios-card safe-pb relative z-10 w-full max-w-lg rounded-t-[28px] px-5 pt-3 pb-6">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#007AFF]/15 text-[#007AFF] dark:text-[#0A84FF]">
                  <UserIcon className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-ios-label">
                      {profile?.display_name ?? 'Minha Conta'}
                    </span>
                    {isAdmin && (
                      <span className="rounded-full bg-[#34C759]/15 px-2 py-0.5 text-[10px] font-semibold text-[#1E8E3E] dark:text-[#30D158]">
                        Admin
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ios-secondary">{user?.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAccountSheetOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.06] text-ios-secondary dark:bg-white/[0.1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ios-tertiary">
                  Aparência do Sistema
                </div>
                {renderThemeSegment()}
              </div>

              <button
                type="button"
                onClick={() => {
                  setAccountSheetOpen(false);
                  onSelectSection('sync');
                }}
                className="ios-subcard flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-ios-label active:scale-[0.98]"
              >
                <CloudDownload className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]" />
                Abrir Importação &amp; Sync
              </button>

              <button
                type="button"
                onClick={() => {
                  setAccountSheetOpen(false);
                  void signOut();
                }}
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF3B30]/12 px-4 text-sm font-semibold text-[#D70015] active:scale-[0.98] dark:text-[#FF453A]"
              >
                <LogOut className="h-4 w-4" />
                Sair da conta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
