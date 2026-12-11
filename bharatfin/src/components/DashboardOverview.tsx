import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  BellRing,
  Database,
  Download,
  Plus,
  Scale,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/apiClient';
import { formatDateIN, formatINR, formatINRCompact, formatPercent } from '../utils/formatters';
import type { ActiveSection, AlertNotificationRecord, DashboardSummary } from '../types/bharatfin';

interface DashboardOverviewProps {
  onNavigate: (section: ActiveSection) => void;
}

export function DashboardOverview({ onNavigate }: DashboardOverviewProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add transaction form state
  const [txTitle, setTxTitle] = useState('');
  const [txType, setTxType] = useState<'expense' | 'income' | 'investment'>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Auto');
  const [txMethod, setTxMethod] = useState('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [triggeredAlerts, setTriggeredAlerts] = useState<AlertNotificationRecord[]>([]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<DashboardSummary>('/dashboard/summary');
      setSummary(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load financial dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleAddTransaction = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(txAmount);
    if (!txTitle.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;
    setSubmitting(true);
    try {
      const created = await apiRequest<{ triggeredAlerts?: AlertNotificationRecord[] }>('/dashboard/transactions', {
        method: 'POST',
        body: {
          title: txTitle.trim(),
          type: txType,
          amount: numericAmount,
          category: txCategory,
          paymentMethod: txMethod,
          channel: txMethod,
          location: 'India',
        },
      });
      if (Array.isArray(created.triggeredAlerts) && created.triggeredAlerts.length > 0) {
        setTriggeredAlerts(created.triggeredAlerts);
      }
      setTxTitle('');
      setTxAmount('');
      setShowAddForm(false);
      await loadSummary();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTx = async (id: number) => {
    try {
      await apiRequest(`/dashboard/transactions/${id}`, { method: 'DELETE' });
      await loadSummary();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete transaction.');
    }
  };

  const handleExportCsv = () => {
    if (!summary) return;
    const header = ['Date', 'Title', 'Category', 'Type', 'Amount (INR)', 'Method', 'Location', 'Flagged'];
    const rows = summary.recentTransactions.map((t) => [
      formatDateIN(t.occurredAt),
      `"${t.title.replace(/"/g, '""')}"`,
      t.category,
      t.type,
      String(t.amount),
      t.paymentMethod,
      `"${t.location}"`,
      t.isFlagged ? 'Yes' : 'No',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bharatfin-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bf-card h-28 rounded-xl" />
          ))}
        </div>
        <div className="bf-card h-80 rounded-xl" />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="rounded-xl border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] p-6 text-sm text-[var(--bf-danger)]">
        <p>{error}</p>
        <button
          type="button"
          onClick={loadSummary}
          className="mt-4 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] cursor-pointer"
        >
          Retry Loading
        </button>
      </div>
    );
  }

  if (!summary) return null;

  const periodMultiplier = period === 'yearly' ? 12 : period === 'quarterly' ? 3 : 1;
  const periodLabel = period === 'yearly' ? 'Annualized' : period === 'quarterly' ? 'Quarterly' : 'Monthly';

  return (
    <div className="space-y-6">
      {/* Header Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--bf-ink)]">
            Financial Intelligence Dashboard
          </h1>
          <p className="mt-1 text-xs text-[var(--bf-muted)]">
            INR Portfolio & Cash-Flow Overview
            {summary.isSampleDataset
              ? ' · Personal ledger + 1,800-record dataset powered by Python 3.11'
              : ' · Live user records'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] p-1">
            {(['monthly', 'quarterly', 'yearly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap cursor-pointer ${
                  period === p
                    ? 'bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)]'
                    : 'text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-border-strong)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Transaction
          </button>
        </div>
      </div>

      {triggeredAlerts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--bf-saffron)]/40 bg-[var(--bf-saffron-soft)] px-4 py-3.5 text-xs">
          <div className="flex items-start gap-2.5">
            <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bf-saffron)]" />
            <div>
              <div className="font-bold text-[var(--bf-ink)]">
                High-Risk Spending Alert Triggered ({triggeredAlerts.length}{' '}
                {triggeredAlerts.length === 1 ? 'notification' : 'notifications'})
              </div>
              <p className="mt-0.5 text-[var(--bf-muted)]">
                {triggeredAlerts[0].subject} — delivered via{' '}
                {Array.from(new Set(triggeredAlerts.map((a) => a.channel.toUpperCase()))).join(' & ')}.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="rounded-lg bg-[var(--bf-saffron-cta)] px-3 py-1.5 font-semibold text-[var(--bf-saffron-cta-ink)] cursor-pointer"
            >
              View Alert Log
            </button>
            <button
              type="button"
              onClick={() => setTriggeredAlerts([])}
              className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] px-2.5 py-1.5 font-medium text-[var(--bf-muted)] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Interactive Quick-Action Strip for Effortless Discovery */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('finguard')}
          className="bf-card-interactive flex items-center justify-between gap-3 rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)]">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--bf-ink)]">Screen a Payment</div>
              <div className="truncate text-[11px] text-[var(--bf-muted)]">Test FinGuard AI fraud risk</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--bf-subtle)]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('loanpredict')}
          className="bf-card-interactive flex items-center justify-between gap-3 rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bf-indigo-soft)] text-[var(--bf-indigo)]">
              <Scale className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--bf-ink)]">Check Loan Readiness</div>
              <div className="truncate text-[11px] text-[var(--bf-muted)]">EMI, FOIR & approval score</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--bf-subtle)]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('crisis')}
          className="bf-card-interactive flex items-center justify-between gap-3 rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bf-emerald-soft)] text-[var(--bf-emerald)]">
              <Activity className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--bf-ink)]">Stress-Test Cash Flow</div>
              <div className="truncate text-[11px] text-[var(--bf-muted)]">Check 6-month safety runway</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--bf-subtle)]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dataset')}
          className="bf-card-interactive flex items-center justify-between gap-3 rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bf-gold-soft)] text-[var(--bf-gold)]">
              <Database className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--bf-ink)]">1,800-Row Dataset</div>
              <div className="truncate text-[11px] text-[var(--bf-muted)]">Filter cohorts & ML metrics</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--bf-subtle)]" />
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      {/* Quick Add Transaction Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddTransaction}
          className="bf-card grid grid-cols-1 gap-4 rounded-xl p-5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Description / Merchant</label>
            <input
              type="text"
              required
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder="e.g., Swiggy Dinner or SIP Transfer"
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Type</label>
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value as 'expense' | 'income' | 'investment')}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="investment">Investment</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Amount (₹)</label>
            <input
              type="number"
              required
              min={1}
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="5000"
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Method</label>
            <select
              value={txMethod}
              onChange={(e) => setTxMethod(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="Credit Card">Credit Card</option>
              <option value="IMPS">IMPS</option>
              <option value="NEFT">NEFT</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[var(--bf-emerald)] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="bf-card rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--bf-muted)]">Total Financial Balance</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-ink)] tabular-nums">
            {formatINR(summary.totalBalance)}
          </div>
          <div className="mt-2 text-xs text-[var(--bf-muted)]">
            Investments {formatINRCompact(summary.investmentValue)} · Gain {summary.investmentGainPct >= 0 ? '+' : ''}
            {formatPercent(summary.investmentGainPct)}
          </div>
        </div>

        <div className="bf-card rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--bf-muted)]">{periodLabel} Income & Outflow</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-emerald)] tabular-nums">
            {formatINR(summary.monthlyIncome * periodMultiplier)}
          </div>
          <div className="mt-2 text-xs text-[var(--bf-muted)]">
            Expenses{' '}
            <span className="font-mono font-semibold text-[var(--bf-saffron)] tabular-nums">
              {formatINR(summary.monthlyExpenses * periodMultiplier)}
            </span>
          </div>
        </div>

        <div className="bf-card rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--bf-muted)]">{periodLabel} Net Savings</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-indigo)] tabular-nums">
            {formatINR(summary.monthlySavings * periodMultiplier)}
          </div>
          <div className="mt-2 text-xs text-[var(--bf-muted)]">
            Savings Rate{' '}
            <span className="font-mono font-semibold text-[var(--bf-ink)] tabular-nums">
              {formatPercent(summary.savingsRatePct)}
            </span>
          </div>
        </div>

        <div className="bf-card rounded-xl p-5">
          <div className="text-xs font-medium text-[var(--bf-muted)]">Financial Health Score</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[var(--bf-ink)] tabular-nums">
              {summary.financialHealthScore}/100
            </span>
            <span className="text-xs font-bold text-[var(--bf-emerald)]">{summary.healthBand}</span>
          </div>
          <div className="mt-2 text-xs text-[var(--bf-muted)]">
            Credit {summary.latestCreditBand} · Fraud Alerts {summary.activeFraudAlerts}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="bf-card rounded-xl p-6 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                Income, Expenses & Savings Trend
              </h2>
              <p className="mt-0.5 text-xs text-[var(--bf-muted)]">6-Month Cash-Flow Trajectory (INR ₹)</p>
            </div>
          </div>
          <div className="mt-5 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.monthlyTrends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashInc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="dashExp" x1="0" y1="0" x2="0" y2="1">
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
                  formatter={(v: unknown) => [formatINR(Number(v)), '']}
                />
                <Area type="monotone" dataKey="income" name="Income" stroke="#059669" strokeWidth={2.5} fill="url(#dashInc)" />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#EA580C" strokeWidth={2.5} fill="url(#dashExp)" />
                <Area type="monotone" dataKey="savings" name="Savings" stroke="#1D4ED8" strokeWidth={2} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bf-card rounded-xl p-6 lg:col-span-5">
          <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
            Expense Category Distribution
          </h2>
          <p className="mt-0.5 text-xs text-[var(--bf-muted)]">Top Outflows by Category (INR ₹)</p>
          <div className="mt-5 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.expenseByCategory.slice(0, 6)}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="var(--bf-chart-axis)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  stroke="var(--bf-chart-axis)"
                  fontSize={12}
                  width={92}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bf-tooltip-bg)',
                    borderColor: 'var(--bf-tooltip-border)',
                    borderRadius: '10px',
                    color: 'var(--bf-ink)',
                  }}
                  formatter={(v: unknown) => [formatINR(Number(v)), 'Spend']}
                />
                <Bar dataKey="amount" fill="#EA580C" radius={[0, 6, 6, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recommendations + Recent Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="bf-card rounded-xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              Key Insights & Next Steps
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="text-xs font-semibold text-[var(--bf-saffron)] hover:underline cursor-pointer"
            >
              Ask Assistant
            </button>
          </div>

          <div className="mt-5 divide-y divide-[var(--bf-border)]">
            {summary.recommendations.map((rec) => (
              <div key={rec.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between text-xs text-[var(--bf-subtle)]">
                  <span className="font-semibold text-[var(--bf-indigo)]">{rec.service}</span>
                  <span>{rec.priority} Priority</span>
                </div>
                <h3 className="mt-1 text-sm font-bold text-[var(--bf-ink)]">{rec.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--bf-muted)]">{rec.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bf-card rounded-xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                Recent Transactions
              </h2>
              <p className="mt-0.5 text-xs text-[var(--bf-muted)]">Persisted in PostgreSQL · Click trash icon to remove</p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                  <th className="py-2.5 font-semibold">Transaction</th>
                  <th className="py-2.5 font-semibold">Category</th>
                  <th className="py-2.5 font-semibold">Date</th>
                  <th className="py-2.5 text-right font-semibold">Amount</th>
                  <th className="py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bf-border)]">
                {summary.recentTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[var(--bf-muted)]">
                      No transactions recorded yet. Use “Add Transaction” to log your first entry.
                    </td>
                  </tr>
                ) : (
                  summary.recentTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[var(--bf-canvas-alt)]/50 transition-colors">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[var(--bf-ink)]">{tx.title}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--bf-subtle)]">
                          {tx.paymentMethod} · {tx.location}
                          {tx.isFlagged && (
                            <span className="ml-2 inline-flex items-center gap-1 text-[var(--bf-saffron)] font-semibold">
                              <ShieldAlert className="h-3 w-3" /> Flagged
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-[var(--bf-muted)]">{tx.category}</td>
                      <td className="py-3 pr-3 text-[var(--bf-muted)] whitespace-nowrap">
                        {formatDateIN(tx.occurredAt)}
                      </td>
                      <td
                        className={`py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-[var(--bf-emerald)]'
                            : tx.type === 'investment'
                              ? 'text-[var(--bf-indigo)]'
                              : 'text-[var(--bf-ink)]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteTx(tx.id)}
                          aria-label={`Delete ${tx.title}`}
                          className="rounded p-1.5 text-[var(--bf-subtle)] hover:text-[var(--bf-danger)] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
