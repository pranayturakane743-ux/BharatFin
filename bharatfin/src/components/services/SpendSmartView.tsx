import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Save } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../lib/apiClient';
import { formatINR, formatINRCompact, formatPercent } from '../../utils/formatters';
import type { SpendAnalysisResult } from '../../types/bharatfin';

export function SpendSmartView() {
  const [analysis, setAnalysis] = useState<SpendAnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Budget form state
  const [budgetCategory, setBudgetCategory] = useState('Food & Dining');
  const [budgetLimit, setBudgetLimit] = useState('10000');
  const [savingBudget, setSavingBudget] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ analysis: SpendAnalysisResult }>('/expenses/analyze');
      setAnalysis(res.analysis);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load SpendSmart analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    const limit = Number(budgetLimit);
    if (!Number.isFinite(limit) || limit <= 0) return;
    setSavingBudget(true);
    try {
      await apiRequest('/budgets', {
        method: 'POST',
        body: { category: budgetCategory, monthlyLimit: limit },
      });
      await loadExpenses();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  if (loading && !analysis) {
    return <div className="h-96 rounded-xl border border-white/[0.06] bg-[#101B2D]" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          SpendSmart AI — Expense & Budget Intelligence
        </h1>
        <p className="mt-1 text-xs text-[#94A3B8]">
          Automatic Indian Merchant Categorization · Budget Utilization · Z-Score Anomaly Detection · 6-Month Savings Forecast
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {analysis && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <div className="text-xs text-[#94A3B8]">Total Monthly Spend</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#FF9933] tabular-nums">
                {formatINR(analysis.totalMonthlySpend)}
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">
                Against {formatINR(analysis.monthlyIncome)} monthly inflow
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <div className="text-xs text-[#94A3B8]">Estimated Monthly Savings</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#10B981] tabular-nums">
                {formatINR(analysis.estimatedMonthlySavings)}
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">
                Savings Rate {formatPercent(analysis.savingsRatePct)}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <div className="text-xs text-[#94A3B8]">Unusual Spend Flags</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
                {analysis.unusualSpends.length}
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">Isolation & Z-Score variance alerts</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Budget Utilization */}
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-6">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Category Budgets & Utilization
              </h2>

              <form onSubmit={handleSaveBudget} className="mt-4 flex flex-wrap items-end gap-3 border-b border-white/[0.08] pb-5">
                <div className="flex-1 min-w-[140px]">
                  <label className="block text-[11px] text-[#94A3B8]">Category</label>
                  <select
                    value={budgetCategory}
                    onChange={(e) => setBudgetCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    <option>Housing</option>
                    <option>Groceries</option>
                    <option>Food & Dining</option>
                    <option>Utilities</option>
                    <option>Transport</option>
                    <option>Shopping</option>
                    <option>Healthcare</option>
                  </select>
                </div>
                <div className="w-36">
                  <label className="block text-[11px] text-[#94A3B8]">Monthly Limit (₹)</label>
                  <input
                    type="number"
                    min={500}
                    value={budgetLimit}
                    onChange={(e) => setBudgetLimit(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-xs text-[#F8FAFC]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingBudget}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9933] px-4 py-2 text-xs font-semibold text-[#080F1C] cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingBudget ? 'Saving...' : 'Set Limit'}
                </button>
              </form>

              <div className="mt-5 space-y-4">
                {analysis.categoryBreakdown.map((item) => {
                  const pct = Math.min(100, item.utilizationPct);
                  const barColor =
                    item.utilizationPct > 100
                      ? 'bg-red-500'
                      : item.utilizationPct >= 80
                        ? 'bg-[#FF9933]'
                        : 'bg-[#10B981]';
                  return (
                    <div key={item.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F8FAFC]">{item.category}</span>
                        <span className="font-mono tabular-nums text-[#94A3B8]">
                          <span className="text-[#F8FAFC]">{formatINR(item.spent)}</span> /{' '}
                          {formatINR(item.budgetLimit)} ({item.utilizationPct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#080F1C]">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 6-Month Forecast & Unusual Spends */}
            <div className="space-y-6 lg:col-span-6">
              <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  6-Month Expense & Savings Forecast
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Linear trend adjusted for Indian seasonal spending cycles
                </p>

                <div className="mt-4 h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analysis.forecastNext6Months} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="month" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke="#94A3B8"
                        fontSize={11}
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
                      <Bar dataKey="projectedExpense" name="Projected Expense" fill="#FF9933" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="projectedSavings" name="Projected Savings" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Unusual Spend Detection & Insights
                </h2>
                {analysis.unusualSpends.length > 0 ? (
                  <div className="mt-4 space-y-3">
                    {analysis.unusualSpends.map((u) => (
                      <div
                        key={u.transactionId}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[#FF9933]/25 bg-[#080F1C] p-3.5 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-semibold text-[#F8FAFC]">
                            <AlertTriangle className="h-3.5 w-3.5 text-[#FF9933]" />
                            {u.title}
                          </div>
                          <p className="mt-1 text-[#94A3B8]">{u.reason}</p>
                        </div>
                        <div className="text-right font-mono font-semibold text-[#FF9933] tabular-nums whitespace-nowrap">
                          {formatINR(u.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[#94A3B8]">
                    No statistical spend anomalies detected in your recent transactions.
                  </p>
                )}

                <div className="mt-4 space-y-2 border-t border-white/[0.08] pt-4 text-xs text-[#94A3B8]">
                  {analysis.recommendations.map((r, i) => (
                    <p key={i}>{r}</p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
