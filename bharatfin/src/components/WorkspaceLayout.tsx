import { useState, type ReactNode } from 'react';
import {
  Activity,
  BellRing,
  Bot,
  Database,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Scale,
  ShieldAlert,
  Sun,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { ActiveSection } from '../types/bharatfin';

interface WorkspaceLayoutProps {
  activeSection: ActiveSection;
  onNavigate: (section: ActiveSection) => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  helper: string;
  group: 'Core' | 'AI Services' | 'Intelligence';
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    helper: 'Your cash flow, health score & recent INR transactions',
    group: 'Core',
    icon: LayoutDashboard,
  },
  {
    id: 'dataset',
    label: 'Dataset Analytics',
    helper: 'Explore 1,800 Indian financial records & Python cohort stats',
    group: 'Core',
    icon: Database,
  },
  {
    id: 'finguard',
    label: 'FinGuard AI',
    helper: 'Score any UPI or card transaction for fraud anomalies',
    group: 'AI Services',
    icon: ShieldAlert,
  },
  {
    id: 'wealthwise',
    label: 'WealthWise AI',
    helper: 'Track holdings and run 10-year Monte Carlo SIP projections',
    group: 'AI Services',
    icon: TrendingUp,
  },
  {
    id: 'spendsmart',
    label: 'SpendSmart AI',
    helper: 'Spot overspending, set category budgets & forecast savings',
    group: 'AI Services',
    icon: Wallet,
  },
  {
    id: 'alerts',
    label: 'SMS & Email Alerts',
    helper: 'Customize high-risk spending anomaly & budget breach notifications',
    group: 'AI Services',
    icon: BellRing,
  },
  {
    id: 'loanpredict',
    label: 'LoanPredict AI',
    helper: 'Calculate Indian EMI, FOIR affordability & approval readiness',
    group: 'AI Services',
    icon: Scale,
  },
  {
    id: 'crisis',
    label: 'Financial Crisis AI',
    helper: 'Test emergency runway and stress-test cash flow resilience',
    group: 'AI Services',
    icon: Activity,
  },
  {
    id: 'assistant',
    label: 'Intelligence Assistant',
    helper: 'Ask plain-English questions grounded in your live data',
    group: 'Intelligence',
    icon: Bot,
  },
  {
    id: 'reports',
    label: 'Reports & Export',
    helper: 'Generate printable financial summaries & audit snapshots',
    group: 'Intelligence',
    icon: FileText,
  },
];

export function WorkspaceLayout({ activeSection, onNavigate, children }: WorkspaceLayoutProps) {
  const { profile, firebaseUser, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection);

  const handleSelect = (id: ActiveSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--bf-sidebar)] border-r border-[var(--bf-border)]">
      <div>
        <div className="h-[3px] w-full bg-gradient-to-r from-[#FF9933] via-[#D4AF37] to-[#138808]" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--bf-border)]">
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="font-display text-lg font-bold tracking-tight text-[var(--bf-ink)] cursor-pointer"
          >
            Bharat<span className="text-[var(--bf-saffron)]">Fin</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-[var(--bf-muted)] hover:text-[var(--bf-ink)] lg:hidden cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-5">
          {(['Core', 'AI Services', 'Intelligence'] as const).map((group) => (
            <div key={group}>
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--bf-subtle)]">
                {group}
              </div>
              <div className="space-y-1">
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)] font-semibold'
                          : 'text-[var(--bf-muted)] hover:bg-[var(--bf-canvas-alt)] hover:text-[var(--bf-ink)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-[var(--bf-border)] p-4 space-y-3">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3 py-2 text-xs font-medium text-[var(--bf-ink)] hover:border-[var(--bf-border-strong)] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            {isDark ? <Sun className="h-3.5 w-3.5 text-[var(--bf-gold)]" /> : <Moon className="h-3.5 w-3.5 text-[var(--bf-indigo)]" />}
            {isDark ? 'Daylight Theme' : 'Sapphire Night'}
          </span>
          <span className="text-[11px] text-[var(--bf-subtle)]">{isDark ? 'Dark' : 'Light'}</span>
        </button>

        <div className="text-xs px-0.5">
          <div className="truncate font-semibold text-[var(--bf-ink)]">
            {profile?.displayName || firebaseUser?.displayName || 'BharatFin User'}
          </div>
          <div className="truncate text-[11px] text-[var(--bf-subtle)]">
            {profile?.email || firebaseUser?.email}
            {profile?.role === 'admin' ? ' · Admin' : ''}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3 py-2 text-xs font-medium text-[var(--bf-muted)] hover:text-[var(--bf-ink)] cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3 py-2 text-xs font-medium text-[var(--bf-muted)] hover:text-[var(--bf-danger)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="bf-canvas-bg flex min-h-screen text-[var(--bf-ink)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 max-w-[80vw]">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close overlay"
            className="flex-1 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[var(--bf-border)] bg-[var(--bf-surface)]/92 backdrop-blur-md px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-[var(--bf-border)] p-2 text-[var(--bf-muted)] hover:text-[var(--bf-ink)] lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[var(--bf-ink)]">
                {currentNav?.label || 'Workspace'}
              </div>
              {currentNav?.helper && (
                <div className="hidden sm:block truncate text-xs text-[var(--bf-subtle)]">
                  {currentNav.helper}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelect('alerts')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSection === 'alerts'
                  ? 'border-[var(--bf-saffron)] bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)]'
                  : 'border-[var(--bf-border)] bg-[var(--bf-elevated)] text-[var(--bf-ink)] hover:border-[var(--bf-saffron)]'
              }`}
            >
              <BellRing className="h-3.5 w-3.5 text-[var(--bf-saffron)]" />
              <span className="hidden sm:inline">Budget Alerts</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelect('assistant')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Bot className="h-3.5 w-3.5 text-[var(--bf-saffron)]" />
              Ask AI Assistant
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-7">{children}</main>
      </div>
    </div>
  );
}
