import { useState, type FormEvent } from 'react';
import { Lock, Mail, Moon, ShieldCheck, Sun, User as UserIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

export function LoginPage() {
  const { signIn, signUp } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const { error } = await signIn(email.trim(), password);
        if (error) setErrorMsg(error);
      } else {
        if (password.length < 6) {
          setErrorMsg('A senha deve ter no mínimo 6 caracteres.');
          setSubmitting(false);
          return;
        }
        const { error, needsConfirmation } = await signUp(
          email.trim(),
          password,
          displayName
        );
        if (error) {
          setErrorMsg(error);
        } else if (needsConfirmation) {
          setInfoMsg(
            'Conta criada! Confirme o e-mail enviado pelo Supabase (ou faça login caso a confirmação de e-mail esteja desativada).'
          );
          setMode('login');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="safe-pt-page safe-pb safe-px relative flex min-h-[100dvh] items-center justify-center bg-[var(--ios-bg)] px-4 pb-6">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Alternar tema claro e escuro"
        className="ios-card safe-top-floating fixed right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ios-label transition-transform active:scale-90"
      >
        {isDark ? <Sun className="h-4 w-4 text-[#FF9F0A]" /> : <Moon className="h-4 w-4 text-[#5856D6]" />}
      </button>

      <div className="ios-card w-full max-w-[400px] rounded-[28px] p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-[18px] font-mono-num text-xl font-bold text-white shadow-[0_8px_24px_rgba(52,199,89,0.35)]"
            style={{
              background: 'linear-gradient(180deg, #34C759 0%, #248A3D 100%)',
            }}
          >
            LA
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-ios-label">
            Loterias Analytics
          </h1>
          <p className="mt-1 text-xs text-ios-secondary">
            Mega-Sena &amp; Lotofácil • Ambiente Privado
          </p>
        </div>

        {/* Segmented Control iOS */}
        <div className="mb-6 grid grid-cols-2 gap-1 rounded-[12px] bg-black/[0.06] p-[3px] dark:bg-white/[0.1]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`min-h-[38px] cursor-pointer rounded-[9px] text-xs font-semibold transition-all ${
              mode === 'login'
                ? 'bg-white text-[#1C1C1E] shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                : 'text-ios-secondary'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`min-h-[38px] cursor-pointer rounded-[9px] text-xs font-semibold transition-all ${
              mode === 'signup'
                ? 'bg-white text-[#1C1C1E] shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                : 'text-ios-secondary'
            }`}
          >
            Criar conta
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ios-secondary">
                Nome de exibição
              </label>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ios-tertiary" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Como quer ser chamado"
                  className="ios-input min-h-[46px] w-full rounded-xl py-2.5 pr-3.5 pl-10 text-base sm:text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ios-secondary">E-mail</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ios-tertiary" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="ios-input min-h-[46px] w-full rounded-xl py-2.5 pr-3.5 pl-10 text-base sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ios-secondary">Senha</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ios-tertiary" />
              <input
                type="password"
                required
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="ios-input min-h-[46px] w-full rounded-xl py-2.5 pr-3.5 pl-10 text-base sm:text-sm"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#FF3B30]/30 bg-[#FF3B30]/10 px-3.5 py-2.5 text-xs text-[#D70015] dark:text-[#FF6961]">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border border-[#34C759]/30 bg-[#34C759]/10 px-3.5 py-2.5 text-xs text-[#1E8E3E] dark:text-[#30D158]">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full cursor-pointer rounded-2xl bg-[#007AFF] px-4 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(0,122,255,0.35)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0A84FF]"
          >
            {submitting
              ? 'Processando...'
              : mode === 'login'
                ? 'Continuar'
                : 'Criar conta privada'}
          </button>
        </form>

        <div className="ios-subcard mt-6 flex items-start gap-2.5 rounded-2xl p-3.5 text-[11px] text-ios-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#34C759]" />
          <span>
            Seus jogos, filtros e simulações ficam isolados com criptografia e Row Level Security
            no seu Supabase.
          </span>
        </div>
      </div>
    </div>
  );
}
