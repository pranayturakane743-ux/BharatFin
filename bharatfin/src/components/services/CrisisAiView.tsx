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
      if (rows.length > 0 && !result) {
        setResult({
          ...rows[0],
          monthlySurplus: Math.round(rows[0].monthlyIncome - rows[0].monthlyExpenses),
          formulaDisclosure:
            'Distress Score (0–100) = 35% Liquidity Runway Risk + 25% Debt-to-Income Load + 25% Cash-Flow Margin Deficit + 15% Income/Revenue Volatility.',
          disclaimer:
            'Transparent heuristic & time-series early warning indicator. Not a universal guarantee or formal insolvency rating.',
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load crisis monitoring history.');
    }
  }, [result]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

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
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<CrisisAssessmentResult>('/crisis/predict', {
        method: 'POST',
        body: {
          mode,
          monthlyIncome: Number(monthlyIncome),
          monthlyExpenses: Number(monthlyExpenses),
          totalDebt: Number(totalDebt),
          liquidSavings: Number(liquidSavings),
          revenueVolatilityPct: Number(volatility),
        },
      });
      setResult(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Crisis forecast failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Financial Crisis AI — Distress Early Warning
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Personal & MSME Cash-Flow Stress Testing · Emergency Runway Telemetry · Transparent Weighted Risk Formula
          </p>
        </div>

        <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#101B2D] p-1">
          {(['personal', 'business'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => handleModeChange(m)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                mode === m ? 'bg-[#FF9933] text-[#080F1C] font-semibold' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {m === 'personal' ? 'Personal Household' : 'Indian MSME / Business'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handlePredict}
          className="space-y-4 rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-5"
        >
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            {mode === 'business' ? 'Business Cash-Flow Inputs' : 'Personal Stability Inputs'}
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[#94A3B8]">
                {mode === 'business' ? 'Monthly Revenue (₹)' : 'Monthly Income (₹)'}
              </label>
              <input
                type="number"
                required
                min={1}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8]">
                {mode === 'business' ? 'Monthly Burn / OpEx (₹)' : 'Monthly Expenses (₹)'}
              </label>
              <input
                type="number"
                required
                min={1}
                value={monthlyExpenses}
                onChange={(e) => setMonthlyExpenses(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[#94A3B8]">Total Outstanding Debt (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={totalDebt}
                onChange={(e) => setTotalDebt(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8]">Liquid Cash & Reserves (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={liquidSavings}
                onChange={(e) => setLiquidSavings(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <span className="text-[#94A3B8]">
                {mode === 'business' ? 'Revenue Volatility' : 'Income Variability'}
              </span>
              <span className="font-mono font-semibold text-[#F8FAFC]">{volatility}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              value={volatility}
              onChange={(e) => setVolatility(e.target.value)}
              className="mt-2 w-full accent-[#FF9933]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#FF9933] px-4 py-2.5 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Running Stress Forecast...' : 'Run Distress Early-Warning Check'}
          </button>
        </form>

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-7">
          {result ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
                <div>
                  <div className="text-xs text-[#94A3B8]">Financial Distress Risk Score</div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="font-mono text-4xl font-bold text-[#F8FAFC] tabular-nums">
                      {result.distressScore.toFixed(1)}/100
                    </span>
                    <span
                      className={`text-sm font-semibold ${
                        result.riskClassification === 'Critical Warning'
                          ? 'text-red-400'
                          : result.riskClassification === 'Elevated Distress'
                            ? 'text-[#FF9933]'
                            : result.riskClassification === 'Watchful'
                              ? 'text-[#D4AF37]'
                              : 'text-[#10B981]'
                      }`}
                    >
                      {result.riskClassification}
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs text-[#94A3B8]">
                  <div className="font-mono text-sm font-semibold text-[#D4AF37] tabular-nums">
                    {result.runwayMonths.toFixed(1)} months runway
                  </div>
                  <div className="mt-0.5">DTI {result.debtToIncomeRatio.toFixed(1)}%</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {result.indicators.map((ind) => (
                  <div
                    key={ind.name}
                    className="rounded-lg border border-white/[0.06] bg-[#080F1C] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-[#94A3B8]">
                      <span>{ind.name}</span>
                      <span>{ind.weightPct}% wt</span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span className="font-mono text-base font-bold text-[#F8FAFC] tabular-nums">
                        {ind.value}
                      </span>
                      <span
                        className={`font-semibold ${
                          ind.status === 'Healthy'
                            ? 'text-[#10B981]'
                            : ind.status === 'Warning'
                              ? 'text-[#FF9933]'
                              : 'text-red-400'
                        }`}
                      >
                        {ind.status}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#94A3B8]">Target: {ind.benchmark}</div>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  6-Month Liquid Reserve Forecast (Baseline vs Stress Scenario)
                </h3>
                <div className="mt-3 h-[195px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={result.cashFlowForecast} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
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
                      <Area
                        type="monotone"
                        dataKey="projectedBalance"
                        name="Baseline Liquidity"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.16}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="stressBalance"
                        name="Stress-Tested Liquidity"
                        stroke="#FF9933"
                        fill="#FF9933"
                        fillOpacity={0.12}
                        strokeWidth={2}
                        strokeDasharray="4 4"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-4 text-xs">
                <div className="font-semibold text-[#D4AF37]">Corrective Action Plan</div>
                <ul className="mt-1.5 space-y-1 text-[#F8FAFC]">
                  {result.correctiveActions.map((act, i) => (
                    <li key={i}>• {act}</li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] text-[#94A3B8]">{result.formulaDisclosure}</p>
                <p className="mt-1 text-[11px] text-[#94A3B8]">{result.disclaimer}</p>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-[#94A3B8]">
              Run an assessment to visualize your liquidity runway and stress forecast.
            </div>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Past Stress-Test Snapshots
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                  <th className="py-2 font-medium">Mode</th>
                  <th className="py-2 text-right font-medium">Runway</th>
                  <th className="py-2 text-right font-medium">DTI</th>
                  <th className="py-2 text-right font-medium">Distress Score</th>
                  <th className="py-2 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {history.slice(0, 8).map((item, idx) => (
                  <tr key={item.id ?? idx}>
                    <td className="py-2.5 capitalize text-[#F8FAFC]">{item.mode}</td>
                    <td className="py-2.5 text-right font-mono text-[#D4AF37] tabular-nums">
                      {item.runwayMonths.toFixed(1)} mo
                    </td>
                    <td className="py-2.5 text-right font-mono text-[#94A3B8] tabular-nums">
                      {item.debtToIncomeRatio.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-[#F8FAFC] tabular-nums">
                      {item.distressScore.toFixed(1)} ({item.riskClassification})
                    </td>
                    <td className="py-2.5 text-right text-[#94A3B8]">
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
