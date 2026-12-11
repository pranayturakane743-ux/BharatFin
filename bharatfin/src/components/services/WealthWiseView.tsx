import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../lib/apiClient';
import { formatINR, formatINRCompact, formatPercent } from '../../utils/formatters';
import type { InvestmentHolding, WealthForecastResult } from '../../types/bharatfin';

const ALLOCATION_COLORS = ['#EA580C', '#1D4ED8', '#059669', '#D97706', '#7C3AED'];

export function WealthWiseView() {
  const [holdings, setHoldings] = useState<InvestmentHolding[]>([]);
  const [analysis, setAnalysis] = useState<WealthForecastResult | null>(null);
  const [years, setYears] = useState(10);
  const [extraSip, setExtraSip] = useState(0);
  const [riskPreference, setRiskPreference] = useState<'conservative' | 'moderate' | 'aggressive'>('moderate');
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState('Equity Mutual Funds');
  const [investedAmount, setInvestedAmount] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [annualReturnPct, setAnnualReturnPct] = useState('12.5');
  const [monthlySip, setMonthlySip] = useState('10000');

  const simSeqRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadPortfolio = useCallback(
    async (opts?: { years?: number; extraMonthlySip?: number; riskPreference?: 'conservative' | 'moderate' | 'aggressive' }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          years: String(opts?.years ?? 10),
          extraMonthlySip: String(opts?.extraMonthlySip ?? 0),
          riskPreference: opts?.riskPreference ?? 'moderate',
        });
        const data = await apiRequest<{
          holdings: InvestmentHolding[];
          analysis: WealthForecastResult;
        }>(`/wealth/portfolio?${params.toString()}`);
        setHoldings(data.holdings);
        setAnalysis(data.analysis);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to load WealthWise portfolio.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadPortfolio();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [loadPortfolio]);

  const runSimulation = useCallback(
    async (nextYears: number, nextSip: number, nextRisk: 'conservative' | 'moderate' | 'aggressive') => {
      const reqId = ++simSeqRef.current;
      setSimulating(true);
      setError(null);
      try {
        const res = await apiRequest<WealthForecastResult>('/wealth/analyze', {
          method: 'POST',
          body: {
            years: nextYears,
            extraMonthlySip: nextSip,
            riskPreference: nextRisk,
          },
        });
        if (reqId === simSeqRef.current) {
          setAnalysis(res);
        }
      } catch (err: unknown) {
        if (reqId === simSeqRef.current) {
          setError(err instanceof Error ? err.message : 'Simulation failed.');
        }
      } finally {
        if (reqId === simSeqRef.current) {
          setSimulating(false);
        }
      }
    },
    []
  );

  const scheduleSimulation = (
    nextYears: number,
    nextSip: number,
    nextRisk: 'conservative' | 'moderate' | 'aggressive'
  ) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      runSimulation(nextYears, nextSip, nextRisk);
    }, 140);
  };

  const handleAddHolding = async (e: FormEvent) => {
    e.preventDefault();
    const inv = Number(investedAmount);
    const cur = Number(currentValue);
    const ret = Number(annualReturnPct);
    const sip = Number(monthlySip || 0);
    if (!assetName.trim() || !Number.isFinite(inv) || inv <= 0 || !Number.isFinite(cur) || cur <= 0) {
      setError('Enter a valid holding name, invested amount (> ₹0), and current value (> ₹0).');
      return;
    }
    setError(null);
    try {
      await apiRequest('/wealth/holdings', {
        method: 'POST',
        body: {
          assetName: assetName.trim(),
          assetCategory,
          investedAmount: inv,
          currentValue: cur,
          annualReturnPct: Number.isFinite(ret) ? ret : 12,
          riskTier: assetCategory.includes('Fixed') ? 'Low' : assetCategory.includes('Direct') ? 'High' : 'Moderate',
          monthlySip: Number.isFinite(sip) && sip >= 0 ? sip : 0,
        },
      });
      setAssetName('');
      setInvestedAmount('');
      setCurrentValue('');
      setShowAdd(false);
      await loadPortfolio({ years, extraMonthlySip: extraSip, riskPreference });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to add holding.');
    }
  };

  const handleDeleteHolding = async (id: number) => {
    try {
      await apiRequest(`/wealth/holdings/${id}`, { method: 'DELETE' });
      await loadPortfolio({ years, extraMonthlySip: extraSip, riskPreference });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to remove holding.');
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
            WealthWise AI — Wealth & SIP Analytics
          </h1>
          <p className="mt-1 text-xs text-[var(--bf-muted)]">
            Adjust horizon, extra SIP, or risk profile to simulate 250 Python Monte Carlo wealth scenarios in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Holding
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAddHolding}
          className="bf-card grid grid-cols-1 gap-4 rounded-xl p-5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Asset / Fund Name</label>
            <input
              type="text"
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="e.g., HDFC Mid-Cap Opportunities"
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Category</label>
            <select
              value={assetCategory}
              onChange={(e) => setAssetCategory(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            >
              <option>Equity Mutual Funds</option>
              <option>Direct Equity</option>
              <option>Gold & SGB</option>
              <option>Fixed Income & PPF</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Invested (₹)</label>
            <input
              type="number"
              required
              min={100}
              value={investedAmount}
              onChange={(e) => setInvestedAmount(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Current Value (₹)</label>
            <input
              type="number"
              required
              min={100}
              value={currentValue}
              onChange={(e) => setCurrentValue(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--bf-emerald)] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Save Asset
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Est. Return (% p.a.)</label>
            <input
              type="number"
              step={0.1}
              value={annualReturnPct}
              onChange={(e) => setAnnualReturnPct(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Monthly SIP (₹)</label>
            <input
              type="number"
              min={0}
              value={monthlySip}
              onChange={(e) => setMonthlySip(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
            />
          </div>
        </form>
      )}

      {analysis && (
        <>
          {analysis.plainEnglishSummary && (
            <div className="bf-card rounded-xl p-4">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--bf-indigo)]">
                Portfolio Takeaway {analysis.engine === 'python-3.11' ? '· Python 3.11' : ''}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-[var(--bf-ink)]">
                {analysis.plainEnglishSummary}
              </p>
            </div>
          )}

          {/* KPI Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="bf-card rounded-xl p-5">
              <div className="text-xs font-medium text-[var(--bf-muted)]">Current Portfolio Value</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-ink)] tabular-nums">
                {formatINR(analysis.totalCurrentValue)}
              </div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">
                Invested {formatINR(analysis.totalInvested)}
              </div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <div className="text-xs font-medium text-[var(--bf-muted)]">Unrealized Gain</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-emerald)] tabular-nums">
                {analysis.totalGain >= 0 ? '+' : ''}
                {formatINR(analysis.totalGain)}
              </div>
              <div className="mt-1 font-mono text-xs font-semibold text-[var(--bf-emerald)] tabular-nums">
                {analysis.totalGainPct >= 0 ? '+' : ''}
                {formatPercent(analysis.totalGainPct)} overall
              </div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <div className="text-xs font-medium text-[var(--bf-muted)]">Diversification Score</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-indigo)] tabular-nums">
                {analysis.diversificationScore}/100
              </div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">HHI Concentration Index</div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <div className="text-xs font-medium text-[var(--bf-muted)]">Estimated Sharpe Ratio</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[var(--bf-ink)] tabular-nums">
                {analysis.sharpeEstimate.toFixed(2)}
              </div>
              <div className="mt-1 text-xs text-[var(--bf-muted)]">vs 6.8% India 10Y G-Sec</div>
            </div>
          </div>

          {/* Monte Carlo Controls & Scenario Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="bf-card rounded-xl p-6 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                    Monte Carlo Wealth Forecast ({years} Years)
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--bf-muted)]">
                    Conservative (P12) · Median (P50) · Optimistic (P88) scenario estimates
                  </p>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-1">
                  {(['conservative', 'moderate', 'aggressive'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => {
                        setRiskPreference(tier);
                        runSimulation(years, extraSip, tier);
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        riskPreference === tier
                          ? 'bg-[var(--bf-saffron-cta)] text-[var(--bf-saffron-cta-ink)]'
                          : 'text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--bf-muted)]">Investment Horizon</span>
                    <span className="font-mono font-bold text-[var(--bf-ink)]">{years} Years</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={25}
                    value={years}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setYears(val);
                      scheduleSimulation(val, extraSip, riskPreference);
                    }}
                    className="mt-2 w-full accent-[#1D4ED8]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--bf-muted)]">Extra Monthly SIP</span>
                    <span className="font-mono font-bold text-[var(--bf-emerald)]">
                      +{formatINR(extraSip)}/mo
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100000}
                    step={2500}
                    value={extraSip}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setExtraSip(val);
                      scheduleSimulation(years, val, riskPreference);
                    }}
                    className="mt-2 w-full accent-[#059669]"
                  />
                </div>
              </div>

              <div className="mt-5 h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analysis.scenarios} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                    <XAxis dataKey="year" stroke="var(--bf-chart-axis)" fontSize={12} tickLine={false} axisLine={false} />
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
                    <Area type="monotone" dataKey="optimistic" name="Optimistic (P88)" stroke="#059669" fill="#059669" fillOpacity={0.14} strokeWidth={2} />
                    <Area type="monotone" dataKey="median" name="Median (P50)" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.16} strokeWidth={2.5} />
                    <Area type="monotone" dataKey="conservative" name="Conservative (P12)" stroke="#EA580C" fill="none" strokeWidth={2} strokeDasharray="4 4" />
                    <Area type="monotone" dataKey="investedCapital" name="Invested Principal" stroke="#64748B" fill="none" strokeWidth={1.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <p className="mt-3 text-[11px] text-[var(--bf-subtle)]">
                {simulating ? 'Recalculating 250 simulation paths in Python...' : analysis.disclaimer}
              </p>
            </div>

            {/* Allocation Breakdown */}
            <div className="bf-card rounded-xl p-6 lg:col-span-4">
              <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                Asset Allocation vs Target
              </h2>
              <div className="mt-4 h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analysis.allocation}
                      dataKey="value"
                      nameKey="category"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {analysis.allocation.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bf-tooltip-bg)',
                        borderColor: 'var(--bf-tooltip-border)',
                        borderRadius: '10px',
                        color: 'var(--bf-ink)',
                      }}
                      formatter={(v: unknown) => [formatINR(Number(v)), 'Value']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 space-y-2.5 text-xs">
                {analysis.allocation.map((a, idx) => (
                  <div key={a.category} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length] }}
                      />
                      <span className="font-medium text-[var(--bf-ink)]">{a.category}</span>
                    </div>
                    <div className="font-mono tabular-nums text-[var(--bf-muted)]">
                      <span className="font-bold text-[var(--bf-ink)]">{a.percentage}%</span> / {a.targetPct}%
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 space-y-2 border-t border-[var(--bf-border)] pt-4 text-xs text-[var(--bf-muted)]">
                {analysis.insights.map((ins, i) => (
                  <p key={i}>{ins}</p>
                ))}
              </div>
            </div>
          </div>

          {/* Holdings Table */}
          <div className="bf-card rounded-xl p-6">
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              Portfolio Holdings
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                    <th className="py-2 font-semibold">Instrument</th>
                    <th className="py-2 font-semibold">Category</th>
                    <th className="py-2 text-right font-semibold">Monthly SIP</th>
                    <th className="py-2 text-right font-semibold">Invested</th>
                    <th className="py-2 text-right font-semibold">Current Value</th>
                    <th className="py-2 text-right font-semibold">Est. CAGR</th>
                    <th className="py-2 text-right font-semibold">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bf-border)]">
                  {holdings.map((h) => (
                    <tr key={h.id} className="hover:bg-[var(--bf-canvas-alt)]/50 transition-colors">
                      <td className="py-3 pr-3 font-semibold text-[var(--bf-ink)]">{h.assetName}</td>
                      <td className="py-3 pr-3 text-[var(--bf-muted)]">{h.assetCategory}</td>
                      <td className="py-3 text-right font-mono font-semibold text-[var(--bf-indigo)] tabular-nums">
                        {formatINR(h.monthlySip)}
                      </td>
                      <td className="py-3 text-right font-mono text-[var(--bf-muted)] tabular-nums">
                        {formatINR(h.investedAmount)}
                      </td>
                      <td className="py-3 text-right font-mono font-bold text-[var(--bf-ink)] tabular-nums">
                        {formatINR(h.currentValue)}
                      </td>
                      <td className="py-3 text-right font-mono font-semibold text-[var(--bf-emerald)] tabular-nums">
                        {h.annualReturnPct.toFixed(1)}%
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHolding(h.id)}
                          aria-label={`Remove ${h.assetName}`}
                          className="rounded p-1.5 text-[var(--bf-subtle)] hover:text-[var(--bf-danger)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
