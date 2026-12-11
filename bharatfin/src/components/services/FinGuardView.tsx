import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../lib/apiClient';
import { formatDateIN, formatINR } from '../../utils/formatters';
import type { FraudPredictionResult } from '../../types/bharatfin';

interface BenchmarkData {
  datasetLabel: string;
  limitationDisclosure?: string;
  models: Array<{ name: string; precision: number; recall: number; f1: number; prAuc: number; rocAuc?: number }>;
  confusionMatrix: {
    truePositive: number;
    falseNegative: number;
    falsePositive: number;
    trueNegative: number;
  };
}

const FRAUD_PRESETS = [
  {
    label: 'Safe Domestic UPI',
    amount: '2450',
    txType: 'Domestic UPI Merchant',
    channel: 'UPI',
    location: 'Mumbai, IN',
    frequency: '2',
    hourOfDay: '14',
  },
  {
    label: 'Night International Card',
    amount: '85000',
    txType: 'International E-Commerce',
    channel: 'International Card',
    location: 'Cross-Border / Unknown',
    frequency: '6',
    hourOfDay: '2',
  },
  {
    label: 'Rapid Velocity Burst',
    amount: '38000',
    txType: 'High-Value Wire / Wallet',
    channel: 'Card-Not-Present',
    location: 'VPN / International IP',
    frequency: '9',
    hourOfDay: '23',
  },
];

export function FinGuardView() {
  const [amount, setAmount] = useState('48500');
  const [txType, setTxType] = useState('International E-Commerce');
  const [channel, setChannel] = useState('International Card');
  const [location, setLocation] = useState('Cross-Border / Unknown');
  const [frequency, setFrequency] = useState('5');
  const [hourOfDay, setHourOfDay] = useState('2');

  const [latest, setLatest] = useState<FraudPredictionResult | null>(null);
  const [history, setHistory] = useState<FraudPredictionResult[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hist, bench] = await Promise.all([
        apiRequest<FraudPredictionResult[]>('/fraud/history'),
        apiRequest<BenchmarkData>('/fraud/benchmarks', { requiresAuth: false }),
      ]);
      setHistory(hist);
      setBenchmarks(bench);
      if (hist.length > 0) {
        setLatest((prev) => prev ?? hist[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load FinGuard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runPrediction = async (payload: {
    transactionAmount: number;
    transactionType: string;
    channel: string;
    location: string;
    txFrequency24h: number;
    hourOfDay: number;
  }) => {
    if (!Number.isFinite(payload.transactionAmount) || payload.transactionAmount <= 0) {
      setError('Enter a valid transaction amount greater than ₹0.');
      return;
    }
    if (!Number.isFinite(payload.hourOfDay) || payload.hourOfDay < 0 || payload.hourOfDay > 23) {
      setError('Transaction hour must be between 0 and 23 (IST).');
      return;
    }
    if (!Number.isFinite(payload.txFrequency24h) || payload.txFrequency24h < 1 || payload.txFrequency24h > 200) {
      setError('24h transaction velocity must be between 1 and 200.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<FraudPredictionResult>('/fraud/predict', {
        method: 'POST',
        body: payload,
      });
      setLatest(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Prediction failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePredict = async (e: FormEvent) => {
    e.preventDefault();
    await runPrediction({
      transactionAmount: Number(amount),
      transactionType: txType,
      channel,
      location,
      txFrequency24h: Math.round(Number(frequency)),
      hourOfDay: Math.round(Number(hourOfDay)),
    });
  };

  const applyPreset = (p: (typeof FRAUD_PRESETS)[number]) => {
    setAmount(p.amount);
    setTxType(p.txType);
    setChannel(p.channel);
    setLocation(p.location);
    setFrequency(p.frequency);
    setHourOfDay(p.hourOfDay);
    runPrediction({
      transactionAmount: Number(p.amount),
      transactionType: p.txType,
      channel: p.channel,
      location: p.location,
      txFrequency24h: Number(p.frequency),
      hourOfDay: Number(p.hourOfDay),
    });
  };

  const consensusChartData = latest
    ? [
        { model: 'XGBoost', score: latest.modelConsensus.xgboost },
        { model: 'Random Forest', score: latest.modelConsensus.randomForest },
        { model: 'Logistic Reg.', score: latest.modelConsensus.logisticRegression },
        { model: 'Isolation Forest', score: latest.modelConsensus.isolationForestAnomaly },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
          FinGuard AI — Fraud Risk Screening
        </h1>
        <p className="mt-1 text-xs text-[var(--bf-muted)]">
          Try a 1-click preset or enter any transaction to see how our Python 3.11 ML ensemble evaluates fraud signals.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Input Form + 1-Click Presets */}
        <form onSubmit={handlePredict} className="bf-card space-y-4 rounded-xl p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              Evaluate Transaction Risk
            </h2>
            <p className="mt-0.5 text-xs text-[var(--bf-muted)]">Quick scenarios (runs Python ML immediately):</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {FRAUD_PRESETS.map((p) => (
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
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Amount (INR ₹)</label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Transaction Hour (0–23 IST)</label>
              <input
                type="number"
                required
                min={0}
                max={23}
                value={hourOfDay}
                onChange={(e) => setHourOfDay(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Transaction Type</label>
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            >
              <option>Domestic UPI Merchant</option>
              <option>NEFT / RTGS Transfer</option>
              <option>Domestic Card POS</option>
              <option>International E-Commerce</option>
              <option>High-Value Wire / Wallet</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Payment Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
              >
                <option>UPI</option>
                <option>Card POS</option>
                <option>NEFT AutoPay</option>
                <option>Card-Not-Present</option>
                <option>International Card</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">24h Velocity (Txns)</label>
              <input
                type="number"
                required
                min={1}
                max={100}
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Location / Geography</label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            >
              <option>Bengaluru, IN</option>
              <option>Mumbai, IN</option>
              <option>Delhi NCR, IN</option>
              <option>Cross-Border / Unknown</option>
              <option>VPN / International IP</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2.5 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            {submitting ? 'Scoring in Python 3.11...' : 'Run Fraud Risk Prediction'}
          </button>

          <p className="text-[11px] leading-relaxed text-[var(--bf-subtle)]">
            FinGuard prioritizes recall to surface anomalies for review; elevated scores indicate unusual patterns, not proof of fraud.
          </p>
        </form>

        {/* Live Result Panel */}
        <div className="bf-card rounded-xl p-6 lg:col-span-7">
          {!latest && !loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--bf-muted)]">
              Click a quick scenario or submit transaction details to inspect risk scores and plain-English reasons.
            </div>
          ) : latest ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--bf-border)] pb-5">
                <div>
                  <div className="text-xs font-medium text-[var(--bf-muted)]">
                    Ensemble Fraud Probability {latest.engine === 'python-3.11' ? '· Python 3.11' : ''}
                  </div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="font-mono text-4xl font-bold text-[var(--bf-ink)] tabular-nums">
                      {latest.fraudProbability.toFixed(1)}%
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                        latest.riskLevel === 'Critical'
                          ? 'text-[var(--bf-danger)]'
                          : latest.riskLevel === 'Elevated'
                            ? 'text-[var(--bf-saffron)]'
                            : latest.riskLevel === 'Moderate'
                              ? 'text-[var(--bf-gold)]'
                              : 'text-[var(--bf-emerald)]'
                      }`}
                    >
                      {latest.riskLevel === 'Low' ? (
                        <ShieldCheck className="h-4 w-4" />
                      ) : latest.riskLevel === 'Critical' ? (
                        <ShieldAlert className="h-4 w-4" />
                      ) : (
                        <AlertTriangle className="h-4 w-4" />
                      )}
                      {latest.riskLevel} Risk · {latest.predictionResult}
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs text-[var(--bf-muted)]">
                  <div className="font-mono text-sm font-bold text-[var(--bf-ink)] tabular-nums">
                    {formatINR(latest.transactionAmount)}
                  </div>
                  <div className="mt-0.5">
                    {latest.channel} · {latest.location}
                  </div>
                </div>
              </div>

              {/* Plain-English Takeaway */}
              <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                <div className="text-xs font-bold uppercase tracking-wide text-[var(--bf-indigo)]">
                  What This Means
                </div>
                <p className="mt-1 text-sm leading-relaxed text-[var(--bf-ink)]">
                  {latest.plainEnglishSummary || latest.recommendedAction}
                </p>
              </div>

              {/* Model Consensus Bar Chart */}
              <div>
                <h3 className="text-xs font-bold text-[var(--bf-ink)]">
                  Multi-Algorithm Consensus (%)
                </h3>
                <div className="mt-3 h-[155px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={consensusChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                      <XAxis dataKey="model" stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bf-tooltip-bg)',
                          borderColor: 'var(--bf-tooltip-border)',
                          borderRadius: '10px',
                          color: 'var(--bf-ink)',
                        }}
                        formatter={(v: unknown) => [`${Number(v).toFixed(1)}%`, 'Risk Score']}
                      />
                      <Bar dataKey="score" radius={[6, 6, 0, 0]} barSize={34}>
                        {consensusChartData.map((entry) => (
                          <Cell
                            key={entry.model}
                            fill={
                              entry.score >= 70
                                ? '#DC2626'
                                : entry.score >= 45
                                  ? '#EA580C'
                                  : '#059669'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Explainable Risk Factors */}
              <div>
                <h3 className="text-xs font-bold text-[var(--bf-ink)]">
                  Why It Got This Score (Top Drivers)
                </h3>
                <div className="mt-3 space-y-2.5">
                  {latest.riskFactors.slice(0, 4).map((f) => (
                    <div key={f.feature} className="flex items-start justify-between gap-4 text-xs">
                      <div>
                        <div className="font-semibold text-[var(--bf-ink)]">{f.feature}</div>
                        <div className="text-[11px] text-[var(--bf-muted)]">{f.explanation}</div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums whitespace-nowrap ${
                          f.impact > 0 ? 'text-[var(--bf-saffron)]' : 'text-[var(--bf-emerald)]'
                        }`}
                      >
                        {f.impact > 0 ? '+' : ''}
                        {f.impact} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--bf-border)] pt-4 text-xs">
                <div className="font-bold text-[var(--bf-indigo)]">Recommended Next Step</div>
                <p className="mt-1 text-[var(--bf-ink)]">{latest.recommendedAction}</p>
                <p className="mt-2 text-[11px] text-[var(--bf-subtle)]">{latest.disclaimer}</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Benchmarks & User Prediction History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {benchmarks && (
          <div className="bf-card rounded-xl p-6 lg:col-span-6">
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              Primary Dataset Evaluation Benchmarks
            </h2>
            <p className="mt-0.5 text-xs text-[var(--bf-muted)]">{benchmarks.datasetLabel}</p>
            {benchmarks.limitationDisclosure && (
              <p className="mt-2.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3 py-2 text-[11px] text-[var(--bf-muted)]">
                <strong className="text-[var(--bf-gold)]">Scope Disclosure:</strong> {benchmarks.limitationDisclosure}
              </p>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                    <th className="py-2 font-semibold">Algorithm</th>
                    <th className="py-2 text-right font-semibold">Precision</th>
                    <th className="py-2 text-right font-semibold">Recall</th>
                    <th className="py-2 text-right font-semibold">F1</th>
                    <th className="py-2 text-right font-semibold">PR-AUC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bf-border)] font-mono tabular-nums">
                  {benchmarks.models.map((m) => (
                    <tr key={m.name}>
                      <td className="py-2.5 font-sans font-semibold text-[var(--bf-ink)]">{m.name}</td>
                      <td className="py-2.5 text-right text-[var(--bf-muted)]">{(m.precision * 100).toFixed(1)}%</td>
                      <td className="py-2.5 text-right text-[var(--bf-emerald)]">{(m.recall * 100).toFixed(1)}%</td>
                      <td className="py-2.5 text-right text-[var(--bf-ink)]">{(m.f1 * 100).toFixed(1)}%</td>
                      <td className="py-2.5 text-right text-[var(--bf-indigo)]">{(m.prAuc * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[var(--bf-border)] pt-4 text-center text-xs">
              <div>
                <div className="text-[var(--bf-subtle)]">TP</div>
                <div className="font-mono font-bold text-[var(--bf-emerald)] tabular-nums">
                  {benchmarks.confusionMatrix.truePositive}
                </div>
              </div>
              <div>
                <div className="text-[var(--bf-subtle)]">FN</div>
                <div className="font-mono font-bold text-[var(--bf-saffron)] tabular-nums">
                  {benchmarks.confusionMatrix.falseNegative}
                </div>
              </div>
              <div>
                <div className="text-[var(--bf-subtle)]">FP</div>
                <div className="font-mono font-bold text-[var(--bf-gold)] tabular-nums">
                  {benchmarks.confusionMatrix.falsePositive}
                </div>
              </div>
              <div>
                <div className="text-[var(--bf-subtle)]">TN</div>
                <div className="font-mono font-bold text-[var(--bf-ink)] tabular-nums">
                  {benchmarks.confusionMatrix.trueNegative.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="bf-card rounded-xl p-6 lg:col-span-6">
          <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
            Recent Fraud Screening History
          </h2>
          <p className="mt-0.5 text-xs text-[var(--bf-muted)]">Click any row to inspect its detailed breakdown</p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                  <th className="py-2 font-semibold">Channel & Location</th>
                  <th className="py-2 text-right font-semibold">Amount</th>
                  <th className="py-2 text-right font-semibold">Risk</th>
                  <th className="py-2 text-right font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bf-border)]">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[var(--bf-muted)]">
                      No screenings recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.slice(0, 8).map((item, idx) => (
                    <tr
                      key={item.id ?? idx}
                      onClick={() => setLatest(item)}
                      className="cursor-pointer hover:bg-[var(--bf-canvas-alt)]/50 transition-colors"
                    >
                      <td className="py-2.5 pr-2">
                        <div className="font-semibold text-[var(--bf-ink)]">{item.channel}</div>
                        <div className="text-[11px] text-[var(--bf-subtle)]">{item.location}</div>
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-[var(--bf-ink)] tabular-nums">
                        {formatINR(item.transactionAmount)}
                      </td>
                      <td
                        className={`py-2.5 text-right font-mono font-bold tabular-nums ${
                          item.riskLevel === 'Critical'
                            ? 'text-[var(--bf-danger)]'
                            : item.riskLevel === 'Elevated'
                              ? 'text-[var(--bf-saffron)]'
                              : 'text-[var(--bf-emerald)]'
                        }`}
                      >
                        {item.fraudProbability.toFixed(1)}% ({item.riskLevel})
                      </td>
                      <td className="py-2.5 text-right text-[var(--bf-muted)]">
                        {item.createdAt ? formatDateIN(item.createdAt) : 'Just now'}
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
