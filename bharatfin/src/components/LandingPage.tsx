import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Lock,
  Moon,
  Scale,
  ShieldAlert,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINR, formatINRCompact } from '../utils/formatters';
import { apiRequest } from '../lib/apiClient';
import { useTheme } from '../context/ThemeContext';
import type { ActiveSection } from '../types/bharatfin';

const FinancialGlobeCanvas = lazy(() =>
  import('./three/FinancialGlobeCanvas').then((m) => ({ default: m.FinancialGlobeCanvas }))
);

interface LandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (section: ActiveSection) => void;
  onSignIn: () => void;
}

const SAMPLE_PREVIEW_SERIES = [
  { month: 'Jul', income: 172000, expenses: 98000, wealth: 1840000 },
  { month: 'Aug', income: 178000, expenses: 102000, wealth: 1920000 },
  { month: 'Sep', income: 181000, expenses: 106500, wealth: 2015000 },
  { month: 'Oct', income: 196000, expenses: 118000, wealth: 2110000 },
  { month: 'Nov', income: 184000, expenses: 104000, wealth: 2195000 },
  { month: 'Dec', income: 185000, expenses: 112600, wealth: 2285000 },
];

const FIVE_SERVICES: Array<{
  num: string;
  id: ActiveSection;
  name: string;
  subtitle: string;
  plainSummary: string;
  whatYouGive: string;
  whatYouGet: string;
  models: string;
  icon: typeof ShieldAlert;
}> = [
  {
    num: '01',
    id: 'finguard',
    name: 'FinGuard AI',
    subtitle: 'Fraud Risk Screening',
    plainSummary:
      'Checks whether an Indian UPI, IMPS, or card payment looks normal or suspicious—and clearly explains which signal triggered the score.',
    whatYouGive: 'Amount (₹), payment channel, location, time of day, and 24-hour frequency.',
    whatYouGet: 'Fraud risk score (0–100%), plain-English reason breakdown, and hold/review action.',
    models: 'Python ML Ensemble · XGBoost · Random Forest · Isolation Forest',
    icon: ShieldAlert,
  },
  {
    num: '02',
    id: 'wealthwise',
    name: 'WealthWise AI',
    subtitle: 'Wealth & SIP Forecasting',
    plainSummary:
      'Projects how your Mutual Funds, PPF, Gold Bonds, and monthly SIPs can grow over 5–30 years under conservative, typical, and strong markets.',
    whatYouGive: 'Your holdings, monthly SIP amount, risk comfort, and investment horizon.',
    whatYouGet: '250-path Monte Carlo corpus range, diversification score, and K-Means wealth tier.',
    models: 'Python Monte Carlo · K-Means Segmentation · HHI Balance Score',
    icon: TrendingUp,
  },
  {
    num: '03',
    id: 'spendsmart',
    name: 'SpendSmart AI',
    subtitle: 'Expense & Savings Coach',
    plainSummary:
      'Automatically organizes Indian expenses, flags unusually large bills, compares spend against monthly limits, and forecasts your next 6 months.',
    whatYouGive: 'Monthly income, transactions (Swiggy, UPI, rent, bills), and category limits.',
    whatYouGet: 'Savings rate, budget overage warnings, Z-score spend spikes, and 6-month forecast.',
    models: 'Python Z-Score Detector · Seasonal Forecast · K-Means Cluster',
    icon: Wallet,
  },
  {
    num: '04',
    id: 'loanpredict',
    name: 'LoanPredict AI',
    subtitle: 'EMI & Credit Readiness',
    plainSummary:
      'Calculates exact Indian loan EMIs, tests if total EMIs fit safely inside your income (FOIR), and shows what improves loan readiness most.',
    whatYouGive: 'Monthly income, credit score, existing EMIs, loan amount, interest rate, tenure.',
    whatYouGet: 'Exact EMI, safe max loan limit, approval readiness band, and top risk factors.',
    models: 'Python Leakage-Free Logistic · Random Forest · Credit Affordability',
    icon: Scale,
  },
  {
    num: '05',
    id: 'crisis',
    name: 'Financial Crisis AI',
    subtitle: 'Cash-Flow Early Warning',
    plainSummary:
      'Measures how many months your emergency savings can sustain expenses and stress-tests your finances against a sudden income drop.',
    whatYouGive: 'Monthly income, expenses, total debt, liquid savings, and income volatility.',
    whatYouGet: 'Distress score (0–100), runway in months, 6-month stress chart, and recovery plan.',
    models: 'Python Crisis Classifier · 6-Month Stress Cash-Flow Simulation',
    icon: Activity,
  },
];

const EMI_PRESETS = [
  { label: 'Home Loan (₹35L)', principal: 3500000, rate: 8.75, tenure: 180 },
  { label: 'Car Loan (₹10L)', principal: 1000000, rate: 9.5, tenure: 60 },
  { label: 'Personal Loan (₹5L)', principal: 500000, rate: 12.25, tenure: 36 },
];

export function LandingPage({ isAuthenticated, onNavigate, onSignIn }: LandingPageProps) {
  const { isDark, toggleTheme } = useTheme();
  const [selectedServiceId, setSelectedServiceId] = useState<ActiveSection>('finguard');
  const [emiPrincipal, setEmiPrincipal] = useState(3500000);
  const [emiRate, setEmiRate] = useState(8.75);
  const [emiTenure, setEmiTenure] = useState(180);
  const [emiResult, setEmiResult] = useState<{
    emi: number;
    totalInterest: number;
    totalPayable?: number;
    plainEnglishSummary?: string;
    engine?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{
      emi: number;
      totalInterest: number;
      totalPayable?: number;
      plainEnglishSummary?: string;
      engine?: string;
    }>('/loan/emi-calculator', {
      method: 'POST',
      requiresAuth: false,
      body: {
        principal: emiPrincipal,
        annualRatePct: emiRate,
        tenureMonths: emiTenure,
      },
    })
      .then((res) => {
        if (active) setEmiResult(res);
      })
      .catch(() => {
        // Silent retry if server is warming up
      });
    return () => {
      active = false;
    };
  }, [emiPrincipal, emiRate, emiTenure]);

  const handlePrimaryStart = () => {
    if (isAuthenticated) {
      onNavigate('dashboard');
    } else {
      onSignIn();
    }
  };

  const activeService = FIVE_SERVICES.find((s) => s.id === selectedServiceId) ?? FIVE_SERVICES[0];
  const ActiveIcon = activeService.icon;

  return (
    <div className="bf-canvas-bg min-h-screen text-[var(--bf-ink)]">
      {/* Subtle tricolor top hairline */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#FF9933] via-[#D4AF37] to-[#138808]" />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[var(--bf-border)] bg-[var(--bf-surface)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-bold tracking-tight text-[var(--bf-ink)] whitespace-nowrap shrink-0"
          >
            Bharat<span className="text-[var(--bf-saffron)]">Fin</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--bf-muted)]">
            <a href="#global-hologram" className="hover:text-[var(--bf-ink)] transition-colors whitespace-nowrap shrink-0">
              3D Hologram
            </a>
            <a href="#services" className="hover:text-[var(--bf-ink)] transition-colors whitespace-nowrap shrink-0">
              AI Services
            </a>
            <a href="#how-it-works" className="hover:text-[var(--bf-ink)] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#analytics-preview" className="hover:text-[var(--bf-ink)] transition-colors whitespace-nowrap shrink-0">
              Live Calculator
            </a>
            <a href="#security" className="hover:text-[var(--bf-ink)] transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryStart}
              className="rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section id="top" className="border-b border-[var(--bf-border)]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-10 px-6 py-14 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="mb-3 text-sm font-semibold tracking-wide text-[var(--bf-saffron)]">
              Indian Financial Intelligence Platform · Python ML + PostgreSQL
            </p>
            <h1 className="font-display text-[clamp(2.2rem,4vw,3.5rem)] font-bold leading-[1.09] tracking-tight text-[var(--bf-ink)] max-w-2xl">
              Understand Every Financial Decision Clearly.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--bf-muted)]">
              BharatFin turns complex Indian financial data into plain-English insights. Screen UPI fraud risks, forecast SIP wealth, track budgets, test loan affordability, and check emergency cash runway—powered by a real Python backend.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--bf-saffron-cta)] px-6 py-3 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#global-hologram"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--bf-border-strong)] bg-[var(--bf-surface)] px-5 py-3 text-sm font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Explore 3D Hologram
              </a>
              <button
                type="button"
                onClick={handlePrimaryStart}
                className="inline-flex items-center gap-2 px-3 py-3 text-sm font-semibold text-[var(--bf-muted)] hover:text-[var(--bf-ink)] transition-colors whitespace-nowrap cursor-pointer"
              >
                {isAuthenticated ? 'Go to Dashboard' : 'Sign In with Google'}
              </button>
              <a
                href="https://github.com/pranayturakane743-ux"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2 py-3 text-sm font-medium text-[var(--bf-muted)] hover:text-[var(--bf-ink)] transition-colors whitespace-nowrap"
              >
                GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Clean Multi-Currency & Engine Readiness Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[var(--bf-border-strong)] bg-[var(--bf-surface)] p-6 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)]">
              <div className="flex items-center justify-between border-b border-[var(--bf-border)] pb-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--bf-saffron)]">
                    Global Settlement Intelligence
                  </div>
                  <div className="mt-1 font-display text-lg font-bold text-[var(--bf-ink)]">
                    India Core · Multi-Currency Corridors
                  </div>
                </div>
                <span className="rounded-lg bg-[var(--bf-surface-muted)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--bf-ink)]">
                  5 AI Engines
                </span>
              </div>

              <div className="mt-4 grid grid-cols-5 gap-2">
                {[
                  { sym: '₹', code: 'INR', label: 'India' },
                  { sym: '$', code: 'USD', label: 'USA' },
                  { sym: 'د.إ', code: 'AED', label: 'Arab' },
                  { sym: '¥', code: 'JPY', label: 'Japan' },
                  { sym: '€', code: 'EUR', label: 'Germany' },
                ].map((c) => (
                  <a
                    key={c.code}
                    href="#global-hologram"
                    className="flex flex-col items-center rounded-xl border border-[var(--bf-border)] bg-[var(--bf-surface-muted)]/60 px-2 py-3 text-center hover:border-[var(--bf-saffron)] transition-colors"
                  >
                    <span className="font-mono text-lg font-bold text-[var(--bf-ink)]">{c.sym}</span>
                    <span className="mt-1 text-[10px] font-semibold text-[var(--bf-muted)]">{c.label}</span>
                  </a>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#071226] px-4 py-3 text-xs text-slate-200">
                <span>Interactive 3D Sovereign Globe with Gold, Silver & Emerald finishes</span>
                <a
                  href="#global-hologram"
                  className="ml-3 shrink-0 font-semibold text-[#F4CC70] hover:underline"
                >
                  Open Stage ↓
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Full-Viewport Interactive 3D Global Currency Hologram Section */}
        <section
          id="global-hologram"
          className="relative w-full border-t border-[#E6C15A]/25 bg-[radial-gradient(circle_at_50%_42%,#152C54_0%,#081429_56%,#030812_100%)]"
        >
          <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#E6C15A]/75 to-transparent" />
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#040B18]/85 px-6 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display text-sm font-bold tracking-tight text-white">
                BharatFin 3D Sovereign Currency Hologram
              </span>
              <span className="hidden sm:inline text-xs text-slate-400">
                Rotating Earth with ₹ India · $ USA · د.إ Arab · ¥ Japan · € Germany corridors
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-300">
              <span>Drag to orbit 360° · Click any currency crest or tap Earth for ripples</span>
            </div>
          </div>

          <div className="relative h-[78vh] min-h-[580px] max-h-[860px] w-full">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-slate-300">
                  Loading interactive 3D global currency hologram...
                </div>
              }
            >
              <FinancialGlobeCanvas variant="hero" className="h-full w-full" />
            </Suspense>
          </div>
          <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-[#E6C15A]/45 to-transparent" />
        </section>

        {/* Clean 4-column quantitative proof strip */}
        <div className="border-t border-[var(--bf-border)] bg-[var(--bf-surface)]/75">
          <div className="mx-auto grid max-w-[1280px] grid-cols-2 gap-6 px-6 py-7 lg:grid-cols-4">
            <div>
              <div className="font-mono text-2xl font-bold text-[var(--bf-ink)] tabular-nums">Python 3.11</div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">Real Python backend ML & analytics engine</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[var(--bf-saffron)] tabular-nums">5 AI Engines</div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">Fraud, Wealth, Spend, Loans & Crisis</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[var(--bf-emerald)] tabular-nums">1,800 Rows</div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">Real Indian dataset in Cloud SQL PostgreSQL</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[var(--bf-indigo)] tabular-nums">Plain English</div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">Clear explanations for every score & chart</div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 5-Service Explorer for Instant Understanding */}
      <section id="services" className="mx-auto max-w-[1280px] px-6 py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[var(--bf-saffron)]">Five Specialized AI Services</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--bf-ink)] sm:text-4xl">
              Click any tool to see exactly what it checks and delivers
            </h2>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="h-3.5 w-3.5 text-[var(--bf-gold)]" /> : <Moon className="h-3.5 w-3.5 text-[var(--bf-indigo)]" />}
            Switch to {isDark ? 'Daylight Ivory' : 'Sapphire Night'}
          </button>
        </div>

        {/* Interactive Service Selector Tabs */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-5">
            {FIVE_SERVICES.map((svc) => {
              const Icon = svc.icon;
              const isSelected = svc.id === activeService.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setSelectedServiceId(svc.id)}
                  className={`flex w-full items-center justify-between gap-4 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[var(--bf-saffron)] bg-[var(--bf-surface)] shadow-md'
                      : 'border-[var(--bf-border)] bg-[var(--bf-surface)]/70 hover:bg-[var(--bf-surface)] hover:border-[var(--bf-border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        isSelected
                          ? 'bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)]'
                          : 'bg-[var(--bf-canvas-alt)] text-[var(--bf-muted)]'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-[var(--bf-ink)]">
                        {svc.num}. {svc.name}
                      </div>
                      <div className="truncate text-xs text-[var(--bf-muted)]">{svc.subtitle}</div>
                    </div>
                  </div>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      isSelected ? 'text-[var(--bf-saffron)] translate-x-0.5' : 'text-[var(--bf-subtle)]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Crystal-Clear Active Service Walkthrough Panel */}
          <div className="bf-card flex flex-col justify-between rounded-2xl p-8 lg:col-span-7">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)]">
                  <ActiveIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-[var(--bf-ink)]">{activeService.name}</h3>
                  <p className="text-sm font-medium text-[var(--bf-saffron)]">{activeService.subtitle}</p>
                </div>
              </div>

              <p className="mt-5 text-base leading-relaxed text-[var(--bf-ink)]">
                {activeService.plainSummary}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[var(--bf-indigo)]">
                    1. What You Enter
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--bf-muted)]">
                    {activeService.whatYouGive}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[var(--bf-emerald)]">
                    2. What BharatFin Shows
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--bf-muted)]">
                    {activeService.whatYouGet}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--bf-border)] pt-5">
              <div className="text-xs font-medium text-[var(--bf-subtle)]">{activeService.models}</div>
              <button
                type="button"
                onClick={() => onNavigate(activeService.id)}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--bf-saffron-cta)] px-5 py-2.5 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
              >
                Try {activeService.name}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* How BharatFin Works */}
      <section id="how-it-works" className="border-y border-[var(--bf-border)] bg-[var(--bf-surface)]/70 py-20">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[var(--bf-indigo)]">Simple 3-Step Flow</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--bf-ink)]">
              From raw numbers to confident decisions in seconds
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="bf-card rounded-xl p-6">
              <div className="font-mono text-xs font-semibold text-[var(--bf-saffron)]">STEP 01</div>
              <h3 className="mt-3 font-display text-lg font-bold text-[var(--bf-ink)]">Pick a Preset or Enter Values</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--bf-muted)]">
                Every AI tool includes 1-click realistic Indian scenarios so you can see how scores react immediately, or enter your own INR figures.
              </p>
            </div>
            <div className="bf-card rounded-xl p-6">
              <div className="font-mono text-xs font-semibold text-[var(--bf-indigo)]">STEP 02</div>
              <h3 className="mt-3 font-display text-lg font-bold text-[var(--bf-ink)]">Python ML Engine Computes</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--bf-muted)]">
                Our Python 3.11 microservice runs trained statistical models over 1,800 Indian financial records and stores your history in PostgreSQL.
              </p>
            </div>
            <div className="bf-card rounded-xl p-6">
              <div className="font-mono text-xs font-semibold text-[var(--bf-emerald)]">STEP 03</div>
              <h3 className="mt-3 font-display text-lg font-bold text-[var(--bf-ink)]">Read Clear Plain-English Advice</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--bf-muted)]">
                No confusing jargon—every score includes a concise takeaway, visual charts, and an AI assistant that answers follow-up questions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Analytics Preview + Live Python EMI Calculator */}
      <section id="analytics-preview" className="mx-auto max-w-[1280px] px-6 py-20">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="bf-card rounded-2xl p-7 lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--bf-ink)]">
                  Sample Cash-Flow Clarity
                </h2>
                <p className="mt-1 text-xs text-[var(--bf-muted)]">
                  Monthly Income vs Expenses Trajectory in Indian Rupees (INR ₹)
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--bf-indigo)]">
                <BarChart3 className="h-4 w-4" />
                <span>Sample Household View</span>
              </div>
            </div>

            <div className="mt-6 h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={SAMPLE_PREVIEW_SERIES} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="previewIncome" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="previewExpense" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#EA580C" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#EA580C" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                  <XAxis dataKey="month" stroke="var(--bf-chart-axis)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="var(--bf-chart-axis)"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatINRCompact(Number(v))}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bf-tooltip-bg)',
                      borderColor: 'var(--bf-tooltip-border)',
                      borderRadius: '10px',
                      color: 'var(--bf-ink)',
                    }}
                    formatter={(val: unknown) => [formatINR(Number(val)), '']}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Monthly Income"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fill="url(#previewIncome)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Monthly Expenses"
                    stroke="#EA580C"
                    strokeWidth={2.5}
                    fill="url(#previewExpense)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Live Python-Powered EMI Preview with 1-Click Presets */}
          <div className="bf-card flex flex-col justify-between rounded-2xl p-7 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-[var(--bf-ink)]">Live Indian EMI Calculator</h3>
                <span className="font-mono text-[11px] font-semibold text-[var(--bf-emerald)]">
                  {emiResult?.engine === 'python-3.11' ? 'Python 3.11' : 'Live API'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--bf-muted)]">
                Pick a common loan preset or slide any bar to recalculate instantly.
              </p>

              {/* Interactive 1-Click Presets */}
              <div className="mt-4 flex flex-wrap gap-2">
                {EMI_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setEmiPrincipal(preset.principal);
                      setEmiRate(preset.rate);
                      setEmiTenure(preset.tenure);
                    }}
                    className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--bf-muted)]">Loan Amount</span>
                    <span className="font-mono font-bold text-[var(--bf-ink)] tabular-nums">
                      {formatINR(emiPrincipal)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={200000}
                    max={15000000}
                    step={100000}
                    value={emiPrincipal}
                    onChange={(e) => setEmiPrincipal(Number(e.target.value))}
                    className="mt-2 w-full accent-[#EA580C]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--bf-muted)]">Interest Rate (% p.a.)</span>
                    <span className="font-mono font-bold text-[var(--bf-ink)] tabular-nums">
                      {emiRate.toFixed(2)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6.5}
                    max={16}
                    step={0.25}
                    value={emiRate}
                    onChange={(e) => setEmiRate(Number(e.target.value))}
                    className="mt-2 w-full accent-[#1D4ED8]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--bf-muted)]">Tenure</span>
                    <span className="font-mono font-bold text-[var(--bf-ink)] tabular-nums">
                      {emiTenure} mo ({(emiTenure / 12).toFixed(1)} yrs)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={300}
                    step={12}
                    value={emiTenure}
                    onChange={(e) => setEmiTenure(Number(e.target.value))}
                    className="mt-2 w-full accent-[#047857]"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-[var(--bf-border)] pt-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-[var(--bf-muted)]">Monthly EMI</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[var(--bf-saffron)] tabular-nums">
                    {emiResult ? formatINR(emiResult.emi) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--bf-muted)]">Total Interest</div>
                  <div className="mt-1 font-mono text-xl font-bold text-[var(--bf-ink)] tabular-nums">
                    {emiResult ? formatINRCompact(emiResult.totalInterest) : '—'}
                  </div>
                </div>
              </div>
              {emiResult?.plainEnglishSummary && (
                <p className="mt-3 rounded-lg bg-[var(--bf-elevated)] p-3 text-xs leading-relaxed text-[var(--bf-muted)]">
                  {emiResult.plainEnglishSummary}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Security & CTA */}
      <section id="security" className="border-t border-[var(--bf-border)] bg-[var(--bf-surface)]/70 py-20">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--bf-emerald)]">
                <Lock className="h-4 w-4" />
                <span>Privacy, Accuracy & Responsible Financial AI</span>
              </div>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[var(--bf-ink)]">
                Engineered for transparency and safe decision support
              </h2>
              <div className="mt-6 grid grid-cols-1 gap-4 text-sm text-[var(--bf-muted)] sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bf-emerald)]" />
                  <span>Google Firebase JWT authentication verified server-side on every protected API.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bf-emerald)]" />
                  <span>Python 3.11 analytics microservice bound strictly to internal loopback with Zod validation.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bf-emerald)]" />
                  <span>Per-user isolated Cloud SQL PostgreSQL tables with parameterized Drizzle ORM queries.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bf-emerald)]" />
                  <span>Clear disclosures on every prediction—never auto-rejects loans or fabricates returns.</span>
                </div>
              </div>
            </div>

            <div className="bf-card rounded-2xl p-8 lg:col-span-5">
              <h3 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
                Ready to explore your finances?
              </h3>
              <p className="mt-2 text-sm text-[var(--bf-muted)]">
                Sign in with Google to open your personal workspace, inspect the 1,800-row dataset, and run all five Python AI engines.
              </p>
              <button
                type="button"
                onClick={handlePrimaryStart}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--bf-saffron-cta)] px-5 py-3 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity cursor-pointer"
              >
                {isAuthenticated ? 'Enter BharatFin Dashboard' : 'Get Started Free'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[var(--bf-border)] bg-[var(--bf-surface)]">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-[var(--bf-muted)] sm:flex-row sm:items-center">
          <div>
            <span className="font-display text-sm font-bold text-[var(--bf-ink)]">
              Bharat<span className="text-[var(--bf-saffron)]">Fin</span>
            </span>
            <span className="mx-2">·</span>
            <span>Intelligence for Every Financial Decision</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a
              href="https://github.com/pranayturakane743-ux"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--bf-ink)] transition-colors"
            >
              GitHub
            </a>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hover:text-[var(--bf-ink)] transition-colors cursor-pointer"
            >
              Platform Workspace
            </button>
            <span>© {new Date().getFullYear()} BharatFin</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
