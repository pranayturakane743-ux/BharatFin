import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Mail,
  PlusCircle,
  Save,
  Smartphone,
} from 'lucide-react';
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
import type { ActiveSection, AlertPreferences, SpendAnalysisResult } from '../../types/bharatfin';

interface SpendSmartViewProps {
  onNavigate?: (section: ActiveSection) => void;
}

const DEFAULT_CATEGORIES = [
  'Housing',
  'Groceries',
  'Food & Dining',
  'Utilities',
  'Transport',
  'Shopping',
  'Healthcare',
  'Entertainment',
  'Other',
];

export function SpendSmartView({ onNavigate }: SpendSmartViewProps) {
  const [analysis, setAnalysis] = useState<SpendAnalysisResult | null>(null);
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [highlightedCategory, setHighlightedCategory] = useState<string | null>(null);

  const [budgetCategory, setBudgetCategory] = useState('Food & Dining');
  const [budgetLimit, setBudgetLimit] = useState('10000');
  const [savingBudget, setSavingBudget] = useState(false);

  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('Food & Dining');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);

  const categoryOptions = useMemo(() => {
    const dynamic = analysis?.categoryBreakdown.map((item) => item.category) ?? [];
    return Array.from(new Set([...DEFAULT_CATEGORIES, ...dynamic]));
  }, [analysis]);

  const syncLimitForCategory = useCallback(
    (category: string, nextAnalysis: SpendAnalysisResult | null) => {
      const match = nextAnalysis?.categoryBreakdown.find(
        (c) => c.category.toLowerCase() === category.toLowerCase()
      );
      if (match && match.budgetLimit > 0) {
        setBudgetLimit(String(Math.round(match.budgetLimit)));
      } else {
        setBudgetLimit('10000');
      }
    },
    []
  );

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, prefsRes] = await Promise.all([
        apiRequest<{ analysis: SpendAnalysisResult }>('/expenses/analyze'),
        apiRequest<AlertPreferences>('/alerts/preferences').catch(() => null),
      ]);
      setAnalysis(res.analysis);
      if (prefsRes) setAlertPrefs(prefsRes);
      return res.analysis;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load SpendSmart analytics.');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExpenses().then((loaded) => {
      if (loaded) {
        syncLimitForCategory('Food & Dining', loaded);
      }
    });
  }, [loadExpenses, syncLimitForCategory]);

  const handleSelectCategory = (category: string) => {
    setBudgetCategory(category);
    syncLimitForCategory(category, analysis);
    setError(null);
  };

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    const limit = Number(budgetLimit);
    if (!Number.isFinite(limit) || limit <= 0) {
      setError('Please enter a valid monthly budget limit greater than ₹0.');
      return;
    }
    if (limit > 50000000) {
      setError('Monthly budget limit cannot exceed ₹5,00,00,000.');
      return;
    }
    setSavingBudget(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await apiRequest<{
        budget: { category: string; monthlyLimit: number };
        analysis?: SpendAnalysisResult;
      }>('/budgets', {
        method: 'POST',
        body: { category: budgetCategory.trim(), monthlyLimit: Math.round(limit) },
      });

      const updatedAnalysis = res.analysis ?? (await loadExpenses());
      if (updatedAnalysis) {
        setAnalysis(updatedAnalysis);
        const updatedRow = updatedAnalysis.categoryBreakdown.find(
          (c) => c.category.toLowerCase() === budgetCategory.trim().toLowerCase()
        );
        setHighlightedCategory(budgetCategory.trim());
        setStatusMessage(
          updatedRow
            ? `Updated ${updatedRow.category} budget to ${formatINR(updatedRow.budgetLimit)} — utilization is now ${updatedRow.utilizationPct.toFixed(1)}% (${formatINR(updatedRow.spent)} spent).`
            : `Updated ${budgetCategory.trim()} monthly budget to ${formatINR(limit)}.`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update budget.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleQuickAddExpense = async (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(expenseAmount);
    if (!expenseTitle.trim() || expenseTitle.trim().length < 2) {
      setError('Enter a short description (at least 2 characters) for the expense.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter an expense amount greater than ₹0.');
      return;
    }
    setSavingExpense(true);
    setError(null);
    setStatusMessage(null);
    try {
      await apiRequest('/dashboard/transactions', {
        method: 'POST',
        body: {
          title: expenseTitle.trim(),
          category: expenseCategory,
          type: 'expense',
          amount: Math.round(amt),
          paymentMethod: 'UPI',
          location: 'Mumbai, IN',
          channel: 'UPI',
          merchant: expenseTitle.trim(),
        },
      });
      const updated = await loadExpenses();
      setExpenseTitle('');
      setExpenseAmount('');
      setShowAddExpense(false);
      setHighlightedCategory(expenseCategory);
      if (updated) {
        const updatedRow = updated.categoryBreakdown.find(
          (c) => c.category.toLowerCase() === expenseCategory.toLowerCase()
        );
        setStatusMessage(
          updatedRow
            ? `Logged ${formatINR(amt)} in ${updatedRow.category} — total spend is now ${formatINR(updated.totalMonthlySpend)} and ${updatedRow.category} utilization is ${updatedRow.utilizationPct.toFixed(1)}%.`
            : `Logged ${formatINR(amt)} expense and recalculated SpendSmart forecasts.`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to log expense.');
    } finally {
      setSavingExpense(false);
    }
  };

  if (loading && !analysis) {
    return <div className="bf-card h-96 rounded-xl" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
            SpendSmart AI — Expense & Budget Intelligence
          </h1>
          <p className="mt-1 text-xs text-[var(--bf-muted)]">
            Edit any category limit or log an expense to recalculate utilization, anomaly flags, and 6-month savings instantly.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddExpense((prev) => !prev);
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity cursor-pointer"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          {showAddExpense ? 'Close Expense Form' : 'Log Expense'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--bf-emerald)]/35 bg-[var(--bf-emerald)]/10 px-4 py-3 text-xs font-medium text-[var(--bf-emerald)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {showAddExpense && (
        <form
          onSubmit={handleQuickAddExpense}
          className="bf-card grid grid-cols-1 gap-4 rounded-xl p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Category</label>
            <select
              value={expenseCategory}
              onChange={(e) => setExpenseCategory(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            >
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Expense Description</label>
            <input
              type="text"
              required
              minLength={2}
              value={expenseTitle}
              onChange={(e) => setExpenseTitle(e.target.value)}
              placeholder="e.g., Swiggy Dinner or Metro Card"
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Amount (INR ₹)</label>
            <input
              type="number"
              required
              min={1}
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              placeholder="2500"
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={savingExpense}
              className="w-full rounded-lg bg-[var(--bf-emerald)] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {savingExpense ? 'Recording...' : 'Add & Recalculate'}
            </button>
          </div>
        </form>
      )}

      {analysis && (
        <>
          {analysis.plainEnglishSummary && (
            <div className="bf-card rounded-xl p-4">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--bf-indigo)]">
                Spending Takeaway {analysis.engine === 'python-3.11' ? '· Python 3.11' : ''}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-[var(--bf-ink)]">
                {analysis.plainEnglishSummary}
              </p>
            </div>
          )}

          {alertPrefs && (
            <div className="bf-card flex flex-wrap items-center justify-between gap-4 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-[var(--bf-saffron-soft)] p-2 text-[var(--bf-saffron)]">
                  <BellRing className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[var(--bf-ink)]">
                    Automated SMS & Email Anomaly Alerts
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--bf-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5 text-[var(--bf-indigo)]" />
                      Email: {alertPrefs.emailEnabled ? 'On' : 'Off'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Smartphone className="h-3.5 w-3.5 text-[var(--bf-emerald)]" />
                      SMS: {alertPrefs.smsEnabled ? 'On' : 'Off'}
                    </span>
                    <span>
                      Rules: {alertPrefs.budgetWarningPct}% warn · Z ≥ {Number(alertPrefs.anomalyZScoreThreshold).toFixed(1)}σ · Cap {formatINR(alertPrefs.highAmountThresholdInr)}
                    </span>
                  </div>
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('alerts')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  Customize Alerts
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="bf-card rounded-xl p-5">
              <div className="text-xs font-medium text-[var(--bf-muted)]">Total Monthly Spend</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-saffron)] tabular-nums">
                {formatINR(analysis.totalMonthlySpend)}
              </div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">
                Against {formatINR(analysis.monthlyIncome)} monthly inflow
              </div>
            </div>
            <div className="bf-card rounded-xl p-5">
              <div className="text-xs font-medium text-[var(--bf-muted)]">Estimated Monthly Savings</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-emerald)] tabular-nums">
                {formatINR(analysis.estimatedMonthlySavings)}
              </div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">
                Savings Rate {formatPercent(analysis.savingsRatePct)}
              </div>
            </div>
            <div className="bf-card rounded-xl p-5">
              <div className="text-xs font-medium text-[var(--bf-muted)]">Unusual Spend Flags</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-indigo)] tabular-nums">
                {analysis.unusualSpends.length}
              </div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">Z-score & budget variance alerts</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Budget Utilization */}
            <div className="bf-card rounded-xl p-6 lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                    Category Budgets & Utilization
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--bf-muted)]">
                    Click any category row below to load and edit its monthly limit
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveBudget} className="mt-4 flex flex-wrap items-end gap-3 border-b border-[var(--bf-border)] pb-5">
                <div className="flex-1 min-w-[140px]">
                  <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Category</label>
                  <select
                    value={budgetCategory}
                    onChange={(e) => handleSelectCategory(e.target.value)}
                    className="bf-input mt-1 w-full rounded-lg px-3 py-2 text-xs"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-36">
                  <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Monthly Limit (₹)</label>
                  <input
                    type="number"
                    min={1}
                    step={100}
                    required
                    value={budgetLimit}
                    onChange={(e) => setBudgetLimit(e.target.value)}
                    className="bf-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingBudget}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingBudget ? 'Updating...' : 'Set Limit'}
                </button>
              </form>

              <div className="mt-4 space-y-2.5">
                {analysis.categoryBreakdown.length === 0 ? (
                  <p className="py-4 text-xs text-[var(--bf-muted)]">
                    No category budgets or expenses recorded yet. Set a limit above or log an expense to begin.
                  </p>
                ) : (
                  analysis.categoryBreakdown.map((item) => {
                    const pct = Math.min(100, Math.max(0, item.utilizationPct));
                    const isOver = item.utilizationPct > 100;
                    const isWarn = item.utilizationPct >= 80 && item.utilizationPct <= 100;
                    const isSelected = budgetCategory.toLowerCase() === item.category.toLowerCase();
                    const isHighlighted =
                      highlightedCategory &&
                      highlightedCategory.toLowerCase() === item.category.toLowerCase();
                    const barColor = isOver
                      ? 'bg-[#DC2626]'
                      : isWarn
                        ? 'bg-[#EA580C]'
                        : 'bg-[#059669]';
                    const utilColor = isOver
                      ? 'text-[var(--bf-danger)] font-bold'
                      : isWarn
                        ? 'text-[var(--bf-saffron)] font-bold'
                        : 'text-[var(--bf-emerald)] font-semibold';
                    return (
                      <button
                        type="button"
                        key={item.category}
                        onClick={() => handleSelectCategory(item.category)}
                        className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                          isHighlighted
                            ? 'border-[var(--bf-emerald)] bg-[var(--bf-emerald)]/10'
                            : isSelected
                              ? 'border-[var(--bf-saffron)]/60 bg-[var(--bf-elevated)]'
                              : 'border-transparent hover:border-[var(--bf-border)] hover:bg-[var(--bf-elevated)]/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--bf-ink)]">{item.category}</span>
                            <span className="text-[10px] font-medium text-[var(--bf-subtle)]">
                              {item.isCustomBudget === false ? 'Auto-est.' : 'Your limit'}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums text-[var(--bf-muted)]">
                            <span className="font-bold text-[var(--bf-ink)]">{formatINR(item.spent)}</span> /{' '}
                            {formatINR(item.budgetLimit)}{' '}
                            <span className={utilColor}>({item.utilizationPct.toFixed(1)}%)</span>
                          </span>
                        </div>
                        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bf-canvas-alt)]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* 6-Month Forecast & Unusual Spends */}
            <div className="space-y-6 lg:col-span-6">
              <div className="bf-card rounded-xl p-6">
                <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                  6-Month Expense & Savings Forecast
                </h2>
                <p className="mt-0.5 text-xs text-[var(--bf-muted)]">
                  Linear trend adjusted for Indian seasonal spending cycles
                </p>

                <div className="mt-4 h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analysis.forecastNext6Months} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                      <XAxis dataKey="month" stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke="var(--bf-chart-axis)"
                        fontSize={11}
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
                      <Bar dataKey="projectedExpense" name="Projected Expense" fill="#EA580C" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="projectedSavings" name="Projected Savings" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bf-card rounded-xl p-6">
                <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                  Unusual Spend Detection & Insights
                </h2>
                {analysis.unusualSpends.length > 0 ? (
                  <div className="mt-4 space-y-3">
                    {analysis.unusualSpends.map((u) => (
                      <div
                        key={u.transactionId}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[var(--bf-saffron)]/35 bg-[var(--bf-saffron-soft)] p-3.5 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-[var(--bf-ink)]">
                            <AlertTriangle className="h-3.5 w-3.5 text-[var(--bf-saffron)]" />
                            {u.title}
                          </div>
                          <p className="mt-1 text-[var(--bf-muted)]">{u.reason}</p>
                        </div>
                        <div className="text-right font-mono font-bold text-[var(--bf-saffron)] tabular-nums whitespace-nowrap">
                          {formatINR(u.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[var(--bf-muted)]">
                    No statistical spend anomalies detected in your recent transactions.
                  </p>
                )}

                <div className="mt-4 space-y-2 border-t border-[var(--bf-border)] pt-4 text-xs text-[var(--bf-muted)]">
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
