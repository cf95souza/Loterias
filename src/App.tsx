import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LotteryProvider } from './contexts/LotteryContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AppShell, type NavSection } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { SyncPage } from './pages/SyncPage';
import { StatsPage } from './pages/StatsPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { BacktestPage } from './pages/BacktestPage';
import { GamesPage } from './pages/GamesPage';

function AuthenticatedApp() {
  const { user, loading } = useAuth();
  const [activeSection, setActiveSection] = useState<NavSection>('overview');

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-[var(--ios-bg)] text-sm text-ios-secondary">
        <div
          className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl font-mono-num text-base font-bold text-white"
          style={{
            background: 'linear-gradient(180deg, #34C759 0%, #248A3D 100%)',
          }}
        >
          LA
        </div>
        <span>Conectando ao seu ambiente privado...</span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'overview':
        return <OverviewPage onNavigate={setActiveSection} />;
      case 'stats':
        return <StatsPage />;
      case 'generator':
        return <GeneratorPage />;
      case 'backtesting':
        return <BacktestPage />;
      case 'games':
        return <GamesPage />;
      case 'sync':
        return <SyncPage />;
    }
  };

  return (
    <AppShell activeSection={activeSection} onSelectSection={setActiveSection}>
      {renderSection()}
    </AppShell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <LotteryProvider>
          <AuthenticatedApp />
        </LotteryProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
