import { useCallback, useEffect, useState, type FormEvent } from 'react';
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

const ALLOCATION_COLORS = ['#FF9933', '#D4AF37', '#10B981', '#60A5FA', '#A78BFA'];

export function WealthWiseView() {
  const [holdings, setHoldings] = useState<InvestmentHolding[]>([]);
  const [analysis, setAnalysis] = useState<WealthForecastResult | null>(null);
  const [years, setYears] = useState(10);
  const [extraSip, setExtraSip] = useState(10000);
  const [riskPreference, setRiskPreference] = useState<'conservative' | 'moderate' | 'aggressive'>('moderate');
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // Add holding state
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState('Equity Mutual Funds');
  const [investedAmount, setInvestedAmount] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [annualReturnPct, setAnnualReturnPct] = useState('12.5');
  const [monthlySip, setMonthlySip] = useState('10000');

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        holdings: InvestmentHolding[];
        analysis: WealthForecastResult;
      }>('/wealth/portfolio');
      setHoldings(data.holdings);
      setAnalysis(data.analysis);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load WealthWise portfolio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  const runSimulation = async (
    nextYears = years,
    nextSip = extraSip,
    nextRisk = riskPreference
  ) => {
    setSimulating(true);
    try {
      const res = await apiRequest<WealthForecastResult>('/wealth/analyze', {
        method: 'POST',
        body: {
          years: nextYears,
          extraMonthlySip: nextSip,
          riskPreference: nextRisk,
        },
      });
      setAnalysis(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  const handleAddHolding = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/wealth/holdings', {
        method: 'POST',
        body: {
          assetName: assetName.trim(),
          assetCategory,
          investedAmount: Number(investedAmount),
          currentValue: Number(currentValue),
          annualReturnPct: Number(annualReturnPct),
          riskTier: assetCategory.includes('Fixed') ? 'Low' : assetCategory.includes('Direct') ? 'High' : 'Moderate',
          monthlySip: Number(monthlySip || 0),
        },
      });
      setAssetName('');
      setInvestedAmount('');
      setCurrentValue('');
      setShowAdd(false);
      await loadPortfolio();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to add holding.');
    }
  };

  const handleDeleteHolding = async (id: number) => {
    try {
      await apiRequest(`/wealth/holdings/${id}`, { method: 'DELETE' });
      await loadPortfolio();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to remove holding.');
    }
  };

  if (loading && !analysis) {
    return <div className="h-96 rounded-xl border border-white/[0.06] bg-[#101B2D]" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            WealthWise AI — Wealth & Investment Analytics
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            250-Path Monte Carlo Scenario Simulation · Diversification HHI · Indian SIP & Asset Allocation
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9933] px-4 py-2 text-xs font-semibold text-[#080F1C] hover:bg-[#FFB366] transition-colors cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Holding
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAddHolding}
          className="grid grid-cols-1 gap-4 rounded-xl border border-[#D4AF37]/30 bg-[#101B2D] p-5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs text-[#94A3B8]">Asset / Fund Name</label>
            <input
              type="text"
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="e.g., HDFC Mid-Cap Opportunities"
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Category</label>
            <select
              value={assetCategory}
              onChange={(e) => setAssetCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              <option>Equity Mutual Funds</option>
              <option>Direct Equity</option>
              <option>Gold & SGB</option>
              <option>Fixed Income & PPF</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Invested (₹)</label>
            <input
              type="number"
              required
              min={100}
              value={investedAmount}
              onChange={(e) => setInvestedAmount(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Current Value (₹)</label>
            <input
              type="number"
              required
              min={100}
              value={currentValue}
              onChange={(e) => setCurrentValue(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-[#080F1C] cursor-pointer"
            >
              Save Asset
            </button>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Est. Return (% p.a.)</label>
            <input
              type="number"
              step={0.1}
              value={annualReturnPct}
              onChange={(e) => setAnnualReturnPct(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8]">Monthly SIP (₹)</label>
            <input
              type="number"
              min={0}
              value={monthlySip}
              onChange={(e) => setMonthlySip(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
            />
          </div>
        </form>
      )}

      {analysis && (
        <>
          {/* KPI Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <div className="text-xs text-[#94A3B8]">Current Portfolio Value</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
                {formatINR(analysis.totalCurrentValue)}
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">
                Invested {formatINR(analysis.totalInvested)}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <div className="text-xs text-[#94A3B8]">Unrealized Gain</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#10B981] tabular-nums">
                {analysis.totalGain >= 0 ? '+' : ''}
                {formatINR(analysis.totalGain)}
              </div>
              <div className="mt-1 font-mono text-xs text-[#10B981] tabular-nums">
                {analysis.totalGainPct >= 0 ? '+' : ''}
                {formatPercent(analysis.totalGainPct)} overall
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <div className="text-xs text-[#94A3B8]">Diversification Score</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
                {analysis.diversificationScore}/100
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">HHI Concentration Index</div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <div className="text-xs text-[#94A3B8]">Estimated Sharpe Ratio</div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
                {analysis.sharpeEstimate.toFixed(2)}
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">vs 6.8% India 10Y G-Sec</div>
            </div>
          </div>

          {/* Monte Carlo Controls & Scenario Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                    Monte Carlo Wealth Forecast ({years} Years)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    Conservative (P12) · Median (P50) · Optimistic (P88) scenario estimates
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {(['conservative', 'moderate', 'aggressive'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => {
                        setRiskPreference(tier);
                        runSimulation(years, extraSip, tier);
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                        riskPreference === tier
                          ? 'bg-[#FF9933] text-[#080F1C] font-semibold'
                          : 'border border-white/[0.1] bg-[#080F1C] text-[#94A3B8]'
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
                    <span className="text-[#94A3B8]">Investment Horizon</span>
                    <span className="font-mono font-semibold text-[#F8FAFC]">{years} Years</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={25}
                    value={years}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setYears(val);
                      runSimulation(val, extraSip, riskPreference);
                    }}
                    className="mt-2 w-full accent-[#D4AF37]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#94A3B8]">Incremental Monthly SIP</span>
                    <span className="font-mono font-semibold text-[#10B981]">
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
                      runSimulation(years, val, riskPreference);
                    }}
                    className="mt-2 w-full accent-[#10B981]"
                  />
                </div>
              </div>

              <div className="mt-5 h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analysis.scenarios} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="year" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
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
                    <Area type="monotone" dataKey="optimistic" name="Optimistic (P88)" stroke="#10B981" fill="#10B981" fillOpacity={0.12} strokeWidth={2} />
                    <Area type="monotone" dataKey="median" name="Median (P50)" stroke="#D4AF37" fill="#D4AF37" fillOpacity={0.18} strokeWidth={2.5} />
                    <Area type="monotone" dataKey="conservative" name="Conservative (P12)" stroke="#FF9933" fill="none" strokeWidth={1.8} strokeDasharray="4 4" />
                    <Area type="monotone" dataKey="investedCapital" name="Invested Principal" stroke="#94A3B8" fill="none" strokeWidth={1.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <p className="mt-3 text-[11px] text-[#94A3B8]">
                {simulating ? 'Recalculating 250 simulation paths...' : analysis.disclaimer}
              </p>
            </div>

            {/* Allocation Breakdown */}
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-4">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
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
                        backgroundColor: '#080F1C',
                        borderColor: 'rgba(212,175,55,0.3)',
                        borderRadius: '8px',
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
                      <span className="text-[#F8FAFC]">{a.category}</span>
                    </div>
                    <div className="font-mono tabular-nums text-[#94A3B8]">
                      <span className="text-[#F8FAFC] font-semibold">{a.percentage}%</span> / {a.targetPct}%
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 space-y-2 border-t border-white/[0.08] pt-4 text-xs text-[#94A3B8]">
                {analysis.insights.map((ins, i) => (
                  <p key={i}>{ins}</p>
                ))}
              </div>
            </div>
          </div>

          {/* Holdings Table */}
          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Portfolio Holdings
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                    <th className="py-2 font-medium">Instrument</th>
                    <th className="py-2 font-medium">Category</th>
                    <th className="py-2 text-right font-medium">Monthly SIP</th>
                    <th className="py-2 text-right font-medium">Invested</th>
                    <th className="py-2 text-right font-medium">Current Value</th>
                    <th className="py-2 text-right font-medium">Est. CAGR</th>
                    <th className="py-2 text-right font-medium">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {holdings.map((h) => (
                    <tr key={h.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3 font-medium text-[#F8FAFC]">{h.assetName}</td>
                      <td className="py-3 pr-3 text-[#94A3B8]">{h.assetCategory}</td>
                      <td className="py-3 text-right font-mono text-[#D4AF37] tabular-nums">
                        {formatINR(h.monthlySip)}
                      </td>
                      <td className="py-3 text-right font-mono text-[#94A3B8] tabular-nums">
                        {formatINR(h.investedAmount)}
                      </td>
                      <td className="py-3 text-right font-mono font-semibold text-[#F8FAFC] tabular-nums">
                        {formatINR(h.currentValue)}
                      </td>
                      <td className="py-3 text-right font-mono text-[#10B981] tabular-nums">
                        {h.annualReturnPct.toFixed(1)}%
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHolding(h.id)}
                          aria-label={`Remove ${h.assetName}`}
                          className="rounded p-1.5 text-[#94A3B8] hover:text-red-400 cursor-pointer"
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
