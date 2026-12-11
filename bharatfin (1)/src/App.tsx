import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LandingPage } from './components/LandingPage';
import { AuthGate } from './components/AuthGate';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { DashboardOverview } from './components/DashboardOverview';
import { DatasetExplorerView } from './components/DatasetExplorerView';
import { FinGuardView } from './components/services/FinGuardView';
import { WealthWiseView } from './components/services/WealthWiseView';
import { SpendSmartView } from './components/services/SpendSmartView';
import { BudgetAlertsView } from './components/services/BudgetAlertsView';
import { LoanPredictView } from './components/services/LoanPredictView';
import { CrisisAiView } from './components/services/CrisisAiView';
import { AssistantView } from './components/AssistantView';
import { ReportsView } from './components/ReportsView';
import type { ActiveSection } from './types/bharatfin';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('BharatFin UI ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bf-canvas-bg flex min-h-screen items-center justify-center p-6 text-[var(--bf-ink)]">
          <div className="bf-card max-w-md rounded-xl p-7">
            <h1 className="font-display text-xl font-bold">Something went wrong</h1>
            <p className="mt-2 text-sm text-[var(--bf-muted)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] cursor-pointer"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function BharatFinRouter() {
  const { firebaseUser, loading, signInWithGoogle } = useAuth();
  const [activeSection, setActiveSection] = useState<ActiveSection>('landing');

  const handleNavigate = (section: ActiveSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (activeSection === 'landing') {
    return (
      <LandingPage
        isAuthenticated={Boolean(firebaseUser)}
        onNavigate={handleNavigate}
        onSignIn={async () => {
          await signInWithGoogle();
          setActiveSection('dashboard');
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="bf-canvas-bg flex min-h-screen items-center justify-center text-sm text-[var(--bf-muted)]">
        Verifying BharatFin session...
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate onBackToLanding={() => handleNavigate('landing')} />;
  }

  return (
    <WorkspaceLayout activeSection={activeSection} onNavigate={handleNavigate}>
      {activeSection === 'dashboard' && <DashboardOverview onNavigate={handleNavigate} />}
      {activeSection === 'dataset' && <DatasetExplorerView />}
      {activeSection === 'finguard' && <FinGuardView />}
      {activeSection === 'wealthwise' && <WealthWiseView />}
      {activeSection === 'spendsmart' && <SpendSmartView onNavigate={handleNavigate} />}
      {activeSection === 'alerts' && <BudgetAlertsView />}
      {activeSection === 'loanpredict' && <LoanPredictView />}
      {activeSection === 'crisis' && <CrisisAiView />}
      {activeSection === 'assistant' && <AssistantView />}
      {activeSection === 'reports' && <ReportsView />}
    </WorkspaceLayout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppErrorBoundary>
        <AuthProvider>
          <BharatFinRouter />
        </AuthProvider>
      </AppErrorBoundary>
    </ThemeProvider>
  );
}
