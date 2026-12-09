import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Download,
  Plus,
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
import type { ActiveSection, DashboardSummary } from '../types/bharatfin';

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
      await apiRequest('/dashboard/transactions', {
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
            <div key={n} className="h-28 rounded-xl border border-white/[0.06] bg-[#101B2D]" />
          ))}
        </div>
        <div className="h-80 rounded-xl border border-white/[0.06] bg-[#101B2D]" />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">
        <p>{error}</p>
        <button
          type="button"
          onClick={loadSummary}
          className="mt-4 rounded-lg bg-[#FF9933] px-4 py-2 text-xs font-semibold text-[#080F1C] cursor-pointer"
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
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC]">
            Financial Intelligence Dashboard
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            INR Portfolio & Cash-Flow Overview
            {summary.isSampleDataset ? ' · Personal ledger + 1,800-record primary dataset integrated' : ' · Live user records'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('dataset')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#101B2D] px-3 py-1.5 text-xs font-medium text-[#D4AF37] hover:border-[#FF9933] hover:text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer"
          >
            Explore 1,800-Record Dataset
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#101B2D] p-1">
            {(['monthly', 'quarterly', 'yearly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer ${
                  period === p
                    ? 'bg-[#1C2D47] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101B2D] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#D4AF37]/50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9933] px-3.5 py-2 text-xs font-semibold text-[#080F1C] hover:bg-[#FFB366] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Transaction
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Quick Add Transaction Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddTransaction}
          className="grid grid-cols-1 gap-4 rounded-xl border border-[#D4AF37]/30 bg-[#101B2D] p-5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs text-[#94A3B8]">Description / Merchant</label>
            <input
              type="text"
              required
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder="e.g., Swiggy Dinner or SIP Transfer"
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Type</label>
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value as 'expense' | 'income' | 'investment')}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="investment">Investment</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Amount (₹)</label>
            <input
              type="number"
              required
              min={1}
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="5000"
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Method</label>
            <select
              value={txMethod}
              onChange={(e) => setTxMethod(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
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
              className="w-full rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-[#080F1C] hover:bg-[#34D399] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
          <div className="text-xs text-[#94A3B8]">Total Financial Balance</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
            {formatINR(summary.totalBalance)}
          </div>
          <div className="mt-2 text-xs text-[#94A3B8]">
            Investments {formatINRCompact(summary.investmentValue)} · Gain {summary.investmentGainPct >= 0 ? '+' : ''}
            {formatPercent(summary.investmentGainPct)}
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
          <div className="text-xs text-[#94A3B8]">{periodLabel} Income & Outflow</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#10B981] tabular-nums">
            {formatINR(summary.monthlyIncome * periodMultiplier)}
          </div>
          <div className="mt-2 text-xs text-[#94A3B8]">
            Expenses <span className="font-mono text-[#FF9933] tabular-nums">{formatINR(summary.monthlyExpenses * periodMultiplier)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
          <div className="text-xs text-[#94A3B8]">{periodLabel} Net Savings</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
            {formatINR(summary.monthlySavings * periodMultiplier)}
          </div>
          <div className="mt-2 text-xs text-[#94A3B8]">
            Savings Rate <span className="font-mono text-[#F8FAFC] tabular-nums">{formatPercent(summary.savingsRatePct)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
          <div className="text-xs text-[#94A3B8]">Financial Health & Risk Overview</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
              {summary.financialHealthScore}/100
            </span>
            <span className="text-xs font-semibold text-[#10B981]">{summary.healthBand}</span>
          </div>
          <div className="mt-2 text-xs text-[#94A3B8]">
            Credit {summary.latestCreditBand} · Fraud Alerts {summary.activeFraudAlerts}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Income, Expenses & Savings Trend
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">6-Month Cash-Flow Trajectory (INR ₹)</p>
            </div>
          </div>
          <div className="mt-5 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.monthlyTrends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashInc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="dashExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF9933" stopOpacity={0.28} />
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
                  }}
                  formatter={(v: unknown) => [formatINR(Number(v)), '']}
                />
                <Area type="monotone" dataKey="income" name="Income" stroke="#10B981" strokeWidth={2} fill="url(#dashInc)" />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#FF9933" strokeWidth={2} fill="url(#dashExp)" />
                <Area type="monotone" dataKey="savings" name="Savings" stroke="#D4AF37" strokeWidth={2} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Expense Category Distribution
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">Top Outflows by Category (INR ₹)</p>
          <div className="mt-5 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.expenseByCategory.slice(0, 6)}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  stroke="#F8FAFC"
                  fontSize={12}
                  width={92}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1C',
                    borderColor: 'rgba(212,175,55,0.3)',
                    borderRadius: '8px',
                  }}
                  formatter={(v: unknown) => [formatINR(Number(v)), 'Spend']}
                />
                <Bar dataKey="amount" fill="#D4AF37" radius={[0, 4, 4, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recommendations + Recent Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              AI Intelligence Insights
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="text-xs font-medium text-[#FF9933] hover:text-[#FFB366] cursor-pointer"
            >
              Ask Assistant
            </button>
          </div>

          <div className="mt-5 divide-y divide-white/[0.06]">
            {summary.recommendations.map((rec) => (
              <div key={rec.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                  <span className="font-medium text-[#D4AF37]">{rec.service}</span>
                  <span>{rec.priority} Priority</span>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-[#F8FAFC]">{rec.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{rec.detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-5">
            <button
              type="button"
              onClick={() => onNavigate('finguard')}
              className="inline-flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#080F1C] px-3.5 py-2.5 text-xs font-medium text-[#F8FAFC] hover:border-[#FF9933]/50 transition-colors cursor-pointer"
            >
              <span>Run FinGuard Check</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#FF9933]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('crisis')}
              className="inline-flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#080F1C] px-3.5 py-2.5 text-xs font-medium text-[#F8FAFC] hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
            >
              <span>Stress Test Cash Flow</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37]" />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Recent Transactions
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">Persisted in PostgreSQL · Click trash icon to remove</p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                  <th className="py-2.5 font-medium">Transaction</th>
                  <th className="py-2.5 font-medium">Category</th>
                  <th className="py-2.5 font-medium">Date</th>
                  <th className="py-2.5 text-right font-medium">Amount</th>
                  <th className="py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {summary.recentTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#94A3B8]">
                      No transactions recorded yet. Use “Add Transaction” to log your first entry.
                    </td>
                  </tr>
                ) : (
                  summary.recentTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-[#F8FAFC]">{tx.title}</div>
                        <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                          {tx.paymentMethod} · {tx.location}
                          {tx.isFlagged && (
                            <span className="ml-2 inline-flex items-center gap-1 text-[#FF9933] font-medium">
                              <ShieldAlert className="h-3 w-3" /> Flagged
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-[#94A3B8]">{tx.category}</td>
                      <td className="py-3 pr-3 text-[#94A3B8] whitespace-nowrap">
                        {formatDateIN(tx.occurredAt)}
                      </td>
                      <td
                        className={`py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-[#10B981]'
                            : tx.type === 'investment'
                              ? 'text-[#D4AF37]'
                              : 'text-[#F8FAFC]'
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
                          className="rounded p-1.5 text-[#94A3B8] hover:text-red-400 transition-colors cursor-pointer"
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
