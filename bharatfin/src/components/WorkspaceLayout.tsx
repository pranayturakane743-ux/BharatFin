import { useState, type ReactNode } from 'react';
import {
  Activity,
  Bot,
  Database,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  ShieldAlert,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ActiveSection } from '../types/bharatfin';

interface WorkspaceLayoutProps {
  activeSection: ActiveSection;
  onNavigate: (section: ActiveSection) => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  group: 'Core' | 'AI Services' | 'Intelligence';
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', group: 'Core', icon: LayoutDashboard },
  { id: 'dataset', label: 'Dataset Analytics', group: 'Core', icon: Database },
  { id: 'finguard', label: 'FinGuard AI', group: 'AI Services', icon: ShieldAlert },
  { id: 'wealthwise', label: 'WealthWise AI', group: 'AI Services', icon: TrendingUp },
  { id: 'spendsmart', label: 'SpendSmart AI', group: 'AI Services', icon: Wallet },
  { id: 'loanpredict', label: 'LoanPredict AI', group: 'AI Services', icon: Scale },
  { id: 'crisis', label: 'Financial Crisis AI', group: 'AI Services', icon: Activity },
  { id: 'assistant', label: 'Intelligence Assistant', group: 'Intelligence', icon: Bot },
  { id: 'reports', label: 'Reports & Export', group: 'Intelligence', icon: FileText },
];

export function WorkspaceLayout({ activeSection, onNavigate, children }: WorkspaceLayoutProps) {
  const { profile, firebaseUser, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection);

  const handleSelect = (id: ActiveSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B1424] border-r border-white/[0.08]">
      <div>
        <div className="h-[2px] w-full bg-gradient-to-r from-[#FF9933] via-[#D4AF37] to-[#138808]" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="font-display text-lg font-bold tracking-tight text-[#F8FAFC] cursor-pointer"
          >
            Bharat<span className="text-[#D4AF37]">Fin</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-[#94A3B8] hover:text-[#F8FAFC] lg:hidden cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-5">
          {(['Core', 'AI Services', 'Intelligence'] as const).map((group) => (
            <div key={group}>
              <div className="px-3 pb-1.5 text-[11px] font-medium text-[#94A3B8]">{group}</div>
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
                          ? 'bg-[#152238] text-[#F8FAFC]'
                          : 'text-[#94A3B8] hover:bg-white/[0.03] hover:text-[#F8FAFC]'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF9933]' : ''}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-white/[0.08] p-4 space-y-3">
        <div className="text-xs">
          <div className="truncate font-semibold text-[#F8FAFC]">
            {profile?.displayName || firebaseUser?.displayName || 'BharatFin User'}
          </div>
          <div className="truncate text-[11px] text-[#94A3B8]">
            {profile?.email || firebaseUser?.email}
            {profile?.role === 'admin' ? ' · Admin' : ''}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101B2D] px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#101B2D] px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#080F1C] text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 max-w-[80vw]">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close overlay"
            className="flex-1 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#080F1C]/95 px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-white/[0.1] p-2 text-[#94A3B8] hover:text-[#F8FAFC] lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="truncate text-sm text-[#94A3B8]">
              <span>BharatFin</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-[#F8FAFC]">
                {currentNav?.label || 'Workspace'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSelect('assistant')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#101B2D] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#FF9933] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bot className="h-3.5 w-3.5 text-[#D4AF37]" />
            Ask AI Assistant
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-7">{children}</main>
      </div>
    </div>
  );
}
