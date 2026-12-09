import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './components/LandingPage';
import { AuthGate } from './components/AuthGate';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { DashboardOverview } from './components/DashboardOverview';
import { DatasetExplorerView } from './components/DatasetExplorerView';
import { FinGuardView } from './components/services/FinGuardView';
import { WealthWiseView } from './components/services/WealthWiseView';
import { SpendSmartView } from './components/services/SpendSmartView';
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
        <div className="flex min-h-screen items-center justify-center bg-[#080F1C] p-6 text-[#F8FAFC]">
          <div className="max-w-md rounded-xl border border-white/[0.1] bg-[#101B2D] p-7">
            <h1 className="font-display text-xl font-bold">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#94A3B8]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-5 rounded-lg bg-[#FF9933] px-4 py-2 text-xs font-semibold text-[#080F1C] cursor-pointer"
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
      <div className="flex min-h-screen items-center justify-center bg-[#080F1C] text-sm text-[#94A3B8]">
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
      {activeSection === 'spendsmart' && <SpendSmartView />}
      {activeSection === 'loanpredict' && <LoanPredictView />}
      {activeSection === 'crisis' && <CrisisAiView />}
      {activeSection === 'assistant' && <AssistantView />}
      {activeSection === 'reports' && <ReportsView />}
    </WorkspaceLayout>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <BharatFinRouter />
      </AuthProvider>
    </AppErrorBoundary>
  );
}
