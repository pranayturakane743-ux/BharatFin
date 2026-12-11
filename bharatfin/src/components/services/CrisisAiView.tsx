import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../lib/apiClient';
import { formatDateIN, formatINR, formatINRCompact } from '../../utils/formatters';
import type { CrisisAssessmentResult } from '../../types/bharatfin';

const CRISIS_PRESETS = [
  {
    label: 'Healthy 8-Mo Runway',
    mode: 'personal' as const,
    monthlyIncome: '185000',
    monthlyExpenses: '95000',
    totalDebt: '240000',
    liquidSavings: '780000',
    volatility: '8',
  },
  {
    label: 'Tight Household Budget',
    mode: 'personal' as const,
    monthlyIncome: '82000',
    monthlyExpenses: '79000',
    totalDebt: '620000',
    liquidSavings: '140000',
    volatility: '24',
  },
  {
    label: 'MSME Revenue Shock',
    mode: 'business' as const,
    monthlyIncome: '950000',
    monthlyExpenses: '1040000',
    totalDebt: '5200000',
    liquidSavings: '1650000',
    volatility: '38',
  },
];

export function CrisisAiView() {
  const [mode, setMode] = useState<'personal' | 'business'>('personal');
  const [monthlyIncome, setMonthlyIncome] = useState('185000');
  const [monthlyExpenses, setMonthlyExpenses] = useState('112600');
  const [totalDebt, setTotalDebt] = useState('320000');
  const [liquidSavings, setLiquidSavings] = useState('640000');
  const [volatility, setVolatility] = useState('10');

  const [result, setResult] = useState<CrisisAssessmentResult | null>(null);
  const [history, setHistory] = useState<CrisisAssessmentResult[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const rows = await apiRequest<CrisisAssessmentResult[]>('/crisis/history');
      setHistory(rows);
      if (rows.length > 0) {
        setResult((prev) =>
          prev ?? {
            ...rows[0],
            monthlySurplus: rows[0].monthlySurplus ?? Math.round(rows[0].monthlyIncome - rows[0].monthlyExpenses),
            formulaDisclosure:
              rows[0].formulaDisclosure ||
              'Distress Score (0–100) = 72% Transparent Ratio Formula (Runway, DTI, Margin, Volatility) + 28% Python Crisis Classifier.',
            disclaimer:
              rows[0].disclaimer ||
              'Calibrated early-warning indicator combining dataset-trained ML with cash-flow stress testing. Not a formal insolvency rating.',
          }
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load crisis monitoring history.');
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const runCrisisCheck = async (payload: {
    mode: 'personal' | 'business';
    monthlyIncome: number;
    monthlyExpenses: number;
    totalDebt: number;
    liquidSavings: number;
    revenueVolatilityPct: number;
  }) => {
    if (!Number.isFinite(payload.monthlyIncome) || payload.monthlyIncome <= 0) {
      setError('Enter a valid monthly income/revenue greater than ₹0.');
      return;
    }
    if (!Number.isFinite(payload.monthlyExpenses) || payload.monthlyExpenses <= 0) {
      setError('Enter valid monthly expenses/burn greater than ₹0.');
      return;
    }
    if (!Number.isFinite(payload.totalDebt) || payload.totalDebt < 0 || !Number.isFinite(payload.liquidSavings) || payload.liquidSavings < 0) {
      setError('Total debt and liquid savings must be ₹0 or greater.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<CrisisAssessmentResult>('/crisis/predict', {
        method: 'POST',
        body: payload,
      });
      setResult(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Crisis forecast failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleModeChange = (nextMode: 'personal' | 'business') => {
    setMode(nextMode);
    if (nextMode === 'business') {
      setMonthlyIncome('1250000');
      setMonthlyExpenses('980000');
      setTotalDebt('3800000');
      setLiquidSavings('2600000');
      setVolatility('22');
    } else {
      setMonthlyIncome('185000');
      setMonthlyExpenses('112600');
      setTotalDebt('320000');
      setLiquidSavings('640000');
      setVolatility('10');
    }
  };

  const handlePredict = async (e: FormEvent) => {
    e.preventDefault();
    await runCrisisCheck({
      mode,
      monthlyIncome: Number(monthlyIncome),
      monthlyExpenses: Number(monthlyExpenses),
      totalDebt: Number(totalDebt),
      liquidSavings: Number(liquidSavings),
      revenueVolatilityPct: Number(volatility),
    });
  };

  const applyPreset = (p: (typeof CRISIS_PRESETS)[number]) => {
    setMode(p.mode);
    setMonthlyIncome(p.monthlyIncome);
    setMonthlyExpenses(p.monthlyExpenses);
    setTotalDebt(p.totalDebt);
    setLiquidSavings(p.liquidSavings);
    setVolatility(p.volatility);
    runCrisisCheck({
      mode: p.mode,
      monthlyIncome: Number(p.monthlyIncome),
      monthlyExpenses: Number(p.monthlyExpenses),
      totalDebt: Number(p.totalDebt),
      liquidSavings: Number(p.liquidSavings),
      revenueVolatilityPct: Number(p.volatility),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
            Financial Crisis AI — Distress Early Warning
          </h1>
          <p className="mt-1 text-xs text-[var(--bf-muted)]">
            Check your emergency cash runway and stress-test income drops via Python 3.11 before liquidity tightens.
          </p>
        </div>

        <div className="flex items-center rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] p-1">
          {(['personal', 'business'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => handleModeChange(m)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                mode === m
                  ? 'bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)]'
                  : 'text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
              }`}
            >
              {m === 'personal' ? 'Personal Household' : 'Indian MSME / Business'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handlePredict} className="bf-card space-y-4 rounded-xl p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              {mode === 'business' ? 'Business Cash-Flow Inputs' : 'Personal Stability Inputs'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--bf-muted)]">Quick stress-test presets:</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {CRISIS_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={submitting}
                  onClick={() => applyPreset(p)}
                  className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">
                {mode === 'business' ? 'Monthly Revenue (₹)' : 'Monthly Income (₹)'}
              </label>
              <input
                type="number"
                required
                min={1}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">
                {mode === 'business' ? 'Monthly Burn / OpEx (₹)' : 'Monthly Expenses (₹)'}
              </label>
              <input
                type="number"
                required
                min={1}
                value={monthlyExpenses}
                onChange={(e) => setMonthlyExpenses(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Total Outstanding Debt (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={totalDebt}
                onChange={(e) => setTotalDebt(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Liquid Cash & Reserves (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={liquidSavings}
                onChange={(e) => setLiquidSavings(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <span className="font-medium text-[var(--bf-muted)]">
                {mode === 'business' ? 'Revenue Volatility' : 'Income Variability'}
              </span>
              <span className="font-mono font-bold text-[var(--bf-ink)]">{volatility}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              value={volatility}
              onChange={(e) => setVolatility(e.target.value)}
              className="mt-2 w-full accent-[#EA580C]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2.5 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Simulating in Python 3.11...' : 'Run Distress Early-Warning Check'}
          </button>
        </form>

        <div className="bf-card rounded-xl p-6 lg:col-span-7">
          {result ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--bf-border)] pb-5">
                <div>
                  <div className="text-xs font-medium text-[var(--bf-muted)]">
                    Financial Distress Risk Score {result.engine === 'python-3.11' ? '· Python 3.11' : ''}
                  </div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="font-mono text-4xl font-bold text-[var(--bf-ink)] tabular-nums">
                      {result.distressScore.toFixed(1)}/100
                    </span>
                    <span
                      className={`text-sm font-bold ${
                        result.riskClassification === 'Critical Warning'
                          ? 'text-[var(--bf-danger)]'
                          : result.riskClassification === 'Elevated Distress'
                            ? 'text-[var(--bf-saffron)]'
                            : result.riskClassification === 'Watchful'
                              ? 'text-[var(--bf-gold)]'
                              : 'text-[var(--bf-emerald)]'
                      }`}
                    >
                      {result.riskClassification}
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs text-[var(--bf-muted)]">
                  <div className="font-mono text-sm font-bold text-[var(--bf-indigo)] tabular-nums">
                    {result.runwayMonths.toFixed(1)} months runway
                  </div>
                  <div className="mt-0.5">DTI {result.debtToIncomeRatio.toFixed(1)}%</div>
                </div>
              </div>

              {result.plainEnglishSummary && (
                <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--bf-indigo)]">
                    What This Means
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--bf-ink)]">
                    {result.plainEnglishSummary}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {result.indicators.map((ind) => (
                  <div
                    key={ind.name}
                    className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-[var(--bf-muted)]">
                      <span>{ind.name}</span>
                      <span>{ind.weightPct}% wt</span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span className="font-mono text-base font-bold text-[var(--bf-ink)] tabular-nums">
                        {ind.value}
                      </span>
                      <span
                        className={`font-bold ${
                          ind.status === 'Healthy'
                            ? 'text-[var(--bf-emerald)]'
                            : ind.status === 'Warning'
                              ? 'text-[var(--bf-saffron)]'
                              : 'text-[var(--bf-danger)]'
                        }`}
                      >
                        {ind.status}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">Target: {ind.benchmark}</div>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="text-xs font-bold text-[var(--bf-ink)]">
                  6-Month Liquid Reserve Forecast (Baseline vs Stress Scenario)
                </h3>
                <div className="mt-3 h-[195px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={result.cashFlowForecast} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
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
                      <Area
                        type="monotone"
                        dataKey="projectedBalance"
                        name="Baseline Liquidity"
                        stroke="#059669"
                        fill="#059669"
                        fillOpacity={0.18}
                        strokeWidth={2.5}
                      />
                      <Area
                        type="monotone"
                        dataKey="stressBalance"
                        name="Stress-Tested Liquidity"
                        stroke="#EA580C"
                        fill="#EA580C"
                        fillOpacity={0.14}
                        strokeWidth={2.5}
                        strokeDasharray="4 4"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="border-t border-[var(--bf-border)] pt-4 text-xs">
                <div className="font-bold text-[var(--bf-indigo)]">Corrective Action Plan</div>
                <ul className="mt-1.5 space-y-1 text-[var(--bf-ink)]">
                  {result.correctiveActions.map((act, i) => (
                    <li key={i}>• {act}</li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] text-[var(--bf-subtle)]">{result.formulaDisclosure}</p>
                <p className="mt-1 text-[11px] text-[var(--bf-subtle)]">{result.disclaimer}</p>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-[var(--bf-muted)]">
              Click any stress-test preset or run an assessment to visualize your liquidity runway.
            </div>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <div className="bf-card rounded-xl p-6">
          <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
            Past Stress-Test Snapshots
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                  <th className="py-2 font-semibold">Mode</th>
                  <th className="py-2 text-right font-semibold">Runway</th>
                  <th className="py-2 text-right font-semibold">DTI</th>
                  <th className="py-2 text-right font-semibold">Distress Score</th>
                  <th className="py-2 text-right font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bf-border)]">
                {history.slice(0, 8).map((item, idx) => (
                  <tr
                    key={item.id ?? idx}
                    onClick={() => setResult(item)}
                    className="cursor-pointer hover:bg-[var(--bf-canvas-alt)]/50 transition-colors"
                  >
                    <td className="py-2.5 capitalize font-semibold text-[var(--bf-ink)]">{item.mode}</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-[var(--bf-indigo)] tabular-nums">
                      {item.runwayMonths.toFixed(1)} mo
                    </td>
                    <td className="py-2.5 text-right font-mono text-[var(--bf-muted)] tabular-nums">
                      {item.debtToIncomeRatio.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right font-mono font-bold text-[var(--bf-ink)] tabular-nums">
                      {item.distressScore.toFixed(1)} ({item.riskClassification})
                    </td>
                    <td className="py-2.5 text-right text-[var(--bf-muted)]">
                      {item.createdAt ? formatDateIN(item.createdAt) : 'Just now'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
