import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ExternalLink,
  Lock,
  ShieldAlert,
  TrendingUp,
  Wallet,
  Scale,
  Activity,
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
  description: string;
  models: string;
  span: string;
  icon: typeof ShieldAlert;
  accentText: string;
}> = [
  {
    num: '01.',
    id: 'finguard',
    name: 'FinGuard AI',
    subtitle: 'Financial Fraud Detection',
    description:
      'Recall-prioritized transaction risk scoring combining Logistic Regression, Random Forest, XGBoost, and Isolation Forest with SHAP factor attribution across Indian UPI, IMPS, and international card channels.',
    models: 'XGBoost · Random Forest · Isolation Forest',
    span: 'lg:col-span-2',
    icon: ShieldAlert,
    accentText: 'text-[#FF9933]',
  },
  {
    num: '02.',
    id: 'wealthwise',
    name: 'WealthWise AI',
    subtitle: 'Wealth & Portfolio Analytics',
    description:
      'Monte Carlo scenario forecasting across NIFTY 50 index funds, Sovereign Gold Bonds, PPF, and equities with diversification and Sharpe ratio diagnostics.',
    models: 'Monte Carlo · HHI · Time-Series',
    span: 'lg:col-span-1',
    icon: TrendingUp,
    accentText: 'text-[#D4AF37]',
  },
  {
    num: '03.',
    id: 'spendsmart',
    name: 'SpendSmart AI',
    subtitle: 'Expense & Budget Intelligence',
    description:
      'Automatic Indian merchant categorization, monthly budget tracking, Z-score unusual spend detection, and 6-month savings projections.',
    models: 'Linear Regression · Z-Score Anomaly',
    span: 'lg:col-span-1',
    icon: Wallet,
    accentText: 'text-[#10B981]',
  },
  {
    num: '04.',
    id: 'loanpredict',
    name: 'LoanPredict AI',
    subtitle: 'Loan Eligibility & Credit Risk',
    description:
      'FOIR affordability analysis, exact Indian EMI calculations, multi-model probability of default estimates, and explainable readiness steps subject to human underwriting.',
    models: 'Logistic Regression · XGBoost · Decision Tree',
    span: 'lg:col-span-1',
    icon: Scale,
    accentText: 'text-[#D4AF37]',
  },
  {
    num: '05.',
    id: 'crisis',
    name: 'Financial Crisis AI',
    subtitle: 'Distress Early Warning',
    description:
      'Personal and business cash-flow stress testing, liquid emergency runway scoring, and transparent early-warning indicators before liquidity deficits compound.',
    models: 'ARIMA Cash-Flow · Stress Telemetry',
    span: 'lg:col-span-1',
    icon: Activity,
    accentText: 'text-[#FF9933]',
  },
];

export function LandingPage({ isAuthenticated, onNavigate, onSignIn }: LandingPageProps) {
  const [emiPrincipal, setEmiPrincipal] = useState(3500000);
  const [emiRate, setEmiRate] = useState(8.75);
  const [emiTenure, setEmiTenure] = useState(180);
  const [emiResult, setEmiResult] = useState<{ emi: number; totalInterest: number } | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ emi: number; totalInterest: number }>('/loan/emi-calculator', {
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
        // Fallback silent calculation if server is restarting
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

  return (
    <div className="min-h-screen bg-[#080F1C] text-[#F8FAFC]">
      {/* Top tricolor hairline accent */}
      <div className="h-[2px] w-full bg-gradient-to-r from-[#FF9933] via-[#D4AF37] to-[#138808]" />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#080F1C]/95">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            Bharat<span className="text-[#D4AF37]">Fin</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#94A3B8]">
            <a href="#services" className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0">
              AI Services
            </a>
            <a href="#how-it-works" className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0">
              Architecture
            </a>
            <a href="#analytics-preview" className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0">
              Analytics
            </a>
            <a href="#security" className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryStart}
              className="rounded-lg bg-[#FF9933] px-4 py-2 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section with Interactive 3D Financial Globe */}
      <section id="top" className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-8 px-6 py-16 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="mb-4 text-sm font-medium tracking-wide text-[#D4AF37]">
              Indian Financial Intelligence Ecosystem · INR Native
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4.1vw,3.65rem)] font-bold leading-[1.08] tracking-tight text-[#F8FAFC] max-w-2xl">
              Smarter Financial Decisions. Powered by Intelligence.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#94A3B8]">
              An intelligent financial ecosystem combining AI, Machine Learning, and Predictive Analytics to transform the way India understands and manages money—across fraud protection, wealth forecasting, spending discipline, credit readiness, and distress early warning.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#FF9933] px-6 py-3 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] transition-colors whitespace-nowrap cursor-pointer"
              >
                Explore Platform
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handlePrimaryStart}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#101B2D] px-5 py-3 text-sm font-medium text-[#F8FAFC] hover:border-[#D4AF37]/60 transition-colors whitespace-nowrap cursor-pointer"
              >
                {isAuthenticated ? 'Go to Workspace' : 'Sign In with Google'}
              </button>
              <a
                href="https://github.com/pranayturakane743-ux"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition-colors whitespace-nowrap"
              >
                View GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="relative min-h-[360px] lg:col-span-6 lg:min-h-[480px]">
            <Suspense
              fallback={
                <div className="flex h-full min-h-[360px] items-center justify-center rounded-xl border border-white/[0.06] bg-[#101B2D]/40 text-sm text-[#94A3B8]">
                  Loading interactive 3D Indian financial universe...
                </div>
              }
            >
              <FinancialGlobeCanvas variant="hero" className="min-h-[360px] lg:min-h-[480px]" />
            </Suspense>
          </div>
        </div>

        {/* Full-width 4-column quantitative proof strip below hero split */}
        <div className="border-t border-white/[0.06] bg-[#101B2D]/60">
          <div className="mx-auto grid max-w-[1280px] grid-cols-2 gap-6 px-6 py-7 lg:grid-cols-4">
            <div>
              <div className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">5 Engines</div>
              <div className="mt-1 text-xs text-[#94A3B8]">Independent AI & ML financial pipelines</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-[#D4AF37] tabular-nums">INR (₹)</div>
              <div className="mt-1 text-xs text-[#94A3B8]">Lakh/Crore formatting, UPI, PPF & SGB native</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-[#10B981] tabular-nums">PostgreSQL</div>
              <div className="mt-1 text-xs text-[#94A3B8]">Per-user isolated relational persistence</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-[#FF9933] tabular-nums">Explainable</div>
              <div className="mt-1 text-xs text-[#94A3B8]">SHAP-style risk drivers & Gemini narratives</div>
            </div>
          </div>
        </div>
      </section>

      {/* Five Independent AI Financial Services (Asymmetric Bento Grid) */}
      <section id="services" className="mx-auto max-w-[1280px] px-6 py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#D4AF37]">Five Specialized Intelligence Services</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl">
            Purpose-built financial models, not a single generic black box
          </h2>
          <p className="mt-4 text-base text-[#94A3B8]">
            Each BharatFin module runs its own domain-specific scoring pipeline, PostgreSQL history, and interactive analytics workspace.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {FIVE_SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <div
                key={svc.id}
                className={`group flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101B2D] p-7 transition-colors hover:border-[#D4AF37]/40 ${svc.span}`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium text-[#94A3B8]">{svc.num}</span>
                    <Icon className={`h-5 w-5 ${svc.accentText}`} />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold text-[#F8FAFC]">{svc.name}</h3>
                  <p className="mt-1 text-sm font-medium text-[#D4AF37]">{svc.subtitle}</p>
                  <p className="mt-3 text-sm leading-relaxed text-[#94A3B8]">{svc.description}</p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-4">
                  <span className="text-xs text-[#94A3B8]">{svc.models}</span>
                  <button
                    type="button"
                    onClick={() => onNavigate(svc.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC] hover:text-[#FF9933] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open Service
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* How BharatFin Works & Platform Architecture */}
      <section id="how-it-works" className="border-y border-white/[0.06] bg-[#0C1526] py-20">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-sm font-medium text-[#D4AF37]">Platform Architecture</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F8FAFC]">
                End-to-end financial decision pipeline
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#94A3B8]">
                Every user action communicates with a versioned Express REST API (`/api/v1`) backed by PostgreSQL with Drizzle ORM, Firebase JWT verification, independent statistical ML modules, and server-side Gemini explanations.
              </p>

              <div className="mt-8 space-y-5 border-t border-white/[0.08] pt-6 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-[#F8FAFC]">Frontend Stack</span>
                  <span className="text-right text-[#94A3B8]">React 19 · TypeScript · Three.js · Recharts · Tailwind</span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-[#F8FAFC]">Backend & Data</span>
                  <span className="text-right text-[#94A3B8]">Node/Express API · PostgreSQL · Drizzle ORM · Zod</span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-[#F8FAFC]">AI & Explainability</span>
                  <span className="text-right text-[#94A3B8]">5 Domain ML Engines · SHAP Drivers · Gemini 4 Flash</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 lg:col-span-7">
              <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
                <div className="font-mono text-xs text-[#FF9933]">Step 01</div>
                <h3 className="mt-3 font-display text-lg font-semibold text-[#F8FAFC]">Ingest & Isolate</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                  Authenticate via Google sign-in. Transactions, SIP holdings, budgets, and risk logs are persisted in PostgreSQL isolated strictly by user identity.
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
                <div className="font-mono text-xs text-[#D4AF37]">Step 02</div>
                <h3 className="mt-3 font-display text-lg font-semibold text-[#F8FAFC]">Predict & Simulate</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                  Run real-time fraud ensembles, 250-path Monte Carlo wealth bands, FOIR credit readiness checks, and cash-flow stress forecasts.
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
                <div className="font-mono text-xs text-[#10B981]">Step 03</div>
                <h3 className="mt-3 font-display text-lg font-semibold text-[#F8FAFC]">Explain & Export</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                  Ask the BharatFin Intelligence Assistant to translate your live account data into plain-English guidance, or export audit-ready reports.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Financial Analytics Preview + Live EMI Calculator */}
      <section id="analytics-preview" className="mx-auto max-w-[1280px] px-6 py-20">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-7 lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
                  Financial Analytics Preview
                </h2>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Sample Indian Household Trajectory · Income vs Expenses (INR ₹)
                </p>
              </div>
              <div className="inline-flex items-center gap-2 text-xs text-[#D4AF37]">
                <BarChart3 className="h-4 w-4" />
                <span>Sample Benchmark Data</span>
              </div>
            </div>

            <div className="mt-6 h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={SAMPLE_PREVIEW_SERIES} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="previewIncome" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="previewExpense" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF9933" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#FF9933" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="month" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#94A3B8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatINRCompact(Number(v))}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#080F1C',
                      borderColor: 'rgba(212,175,55,0.3)',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                    }}
                    formatter={(val: unknown) => [formatINR(Number(val)), '']}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Monthly Income"
                    stroke="#10B981"
                    strokeWidth={2}
                    fill="url(#previewIncome)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Monthly Expenses"
                    stroke="#FF9933"
                    strokeWidth={2}
                    fill="url(#previewExpense)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Live Backend-Powered EMI Preview */}
          <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#101B2D] p-7 lg:col-span-5">
            <div>
              <h3 className="font-display text-xl font-bold text-[#F8FAFC]">Live Indian EMI Estimator</h3>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Calculated in real time via <span className="font-mono">/api/v1/loan/emi-calculator</span>
              </p>

              <div className="mt-6 space-y-5">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#94A3B8]">Loan Principal</span>
                    <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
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
                    className="mt-2 w-full accent-[#FF9933]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#94A3B8]">Interest Rate (% p.a.)</span>
                    <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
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
                    className="mt-2 w-full accent-[#D4AF37]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#94A3B8]">Tenure (Months)</span>
                    <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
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
                    className="mt-2 w-full accent-[#10B981]"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-5">
              <div>
                <div className="text-xs text-[#94A3B8]">Estimated Monthly EMI</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#FF9933] tabular-nums">
                  {emiResult ? formatINR(emiResult.emi) : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#94A3B8]">Total Interest</div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#F8FAFC] tabular-nums">
                  {emiResult ? formatINRCompact(emiResult.totalInterest) : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Security, Privacy & Final Call to Action */}
      <section id="security" className="border-t border-white/[0.06] bg-[#0C1526] py-20">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 text-sm font-medium text-[#10B981]">
                <Lock className="h-4 w-4" />
                <span>Security & Responsible Financial AI</span>
              </div>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F8FAFC]">
                Built for privacy, explainability, and disciplined risk governance
              </h2>
              <div className="mt-6 grid grid-cols-1 gap-4 text-sm text-[#94A3B8] sm:grid-cols-2">
                <p>Server-verified Firebase JWT sessions with zero credentials in client storage.</p>
                <p>Per-user PostgreSQL row isolation with parameterized Drizzle ORM queries.</p>
                <p>Server-side Gemini API proxy with rate limiting and strict data grounding.</p>
                <p>Transparent disclaimers: estimates never fabricate returns or auto-reject credit.</p>
              </div>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/30 bg-[#101B2D] p-8 lg:col-span-5">
              <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                Start analyzing with BharatFin
              </h3>
              <p className="mt-2 text-sm text-[#94A3B8]">
                Sign in with Google to open your personal PostgreSQL-backed financial dashboard and run all five AI services.
              </p>
              <button
                type="button"
                onClick={handlePrimaryStart}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF9933] px-5 py-3 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] transition-colors cursor-pointer"
              >
                {isAuthenticated ? 'Enter BharatFin Dashboard' : 'Get Started Free'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-white/[0.08] bg-[#080F1C]">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-[#94A3B8] sm:flex-row sm:items-center">
          <div>
            <span className="font-display text-sm font-bold text-[#F8FAFC]">
              Bharat<span className="text-[#D4AF37]">Fin</span>
            </span>
            <span className="mx-2">·</span>
            <span>Intelligence for Every Financial Decision</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a
              href="https://github.com/pranayturakane743-ux"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#F8FAFC] transition-colors"
            >
              GitHub
            </a>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hover:text-[#F8FAFC] transition-colors cursor-pointer"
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
