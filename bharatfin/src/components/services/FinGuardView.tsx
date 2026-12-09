import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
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
      if (hist.length > 0 && !latest) {
        setLatest(hist[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load FinGuard data.');
    } finally {
      setLoading(false);
    }
  }, [latest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePredict = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<FraudPredictionResult>('/fraud/predict', {
        method: 'POST',
        body: {
          transactionAmount: Number(amount),
          transactionType: txType,
          channel,
          location,
          txFrequency24h: Number(frequency),
          hourOfDay: Number(hourOfDay),
        },
      });
      setLatest(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Prediction failed.');
    } finally {
      setSubmitting(false);
    }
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
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          FinGuard AI — Financial Fraud Detection
        </h1>
        <p className="mt-1 text-xs text-[#94A3B8]">
          Recall-prioritized multi-model anomaly screening · Logistic Regression · Random Forest · XGBoost · Isolation Forest
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Input Form */}
        <form
          onSubmit={handlePredict}
          className="space-y-4 rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-5"
        >
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Evaluate Transaction Risk
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[#94A3B8]">Amount (INR ₹)</label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[#94A3B8]">Transaction Hour (0–23 IST)</label>
              <input
                type="number"
                required
                min={0}
                max={23}
                value={hourOfDay}
                onChange={(e) => setHourOfDay(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8]">Transaction Type</label>
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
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
              <label className="block text-xs text-[#94A3B8]">Payment Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
              >
                <option>UPI</option>
                <option>Card POS</option>
                <option>NEFT AutoPay</option>
                <option>Card-Not-Present</option>
                <option>International Card</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#94A3B8]">24h Velocity (Txns)</label>
              <input
                type="number"
                required
                min={1}
                max={100}
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8]">Location / Geography</label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC] focus:border-[#FF9933] focus:outline-none"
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
            className="w-full rounded-lg bg-[#FF9933] px-4 py-2.5 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Running Ensemble Scoring...' : 'Run Fraud Risk Prediction'}
          </button>

          <p className="text-[11px] leading-relaxed text-[#94A3B8]">
            FinGuard prioritizes recall to surface suspicious anomalies for review while disclosing that predictions do not prove fraud.
          </p>
        </form>

        {/* Live Result Panel */}
        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-7">
          {!latest && !loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[#94A3B8]">
              Submit transaction details to inspect ensemble risk scores and SHAP attributions.
            </div>
          ) : latest ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-5">
                <div>
                  <div className="text-xs text-[#94A3B8]">Ensemble Fraud Probability</div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="font-mono text-4xl font-bold text-[#F8FAFC] tabular-nums">
                      {latest.fraudProbability.toFixed(1)}%
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                        latest.riskLevel === 'Critical'
                          ? 'text-red-400'
                          : latest.riskLevel === 'Elevated'
                            ? 'text-[#FF9933]'
                            : latest.riskLevel === 'Moderate'
                              ? 'text-[#D4AF37]'
                              : 'text-[#10B981]'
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
                <div className="text-right text-xs text-[#94A3B8]">
                  <div className="font-mono text-sm font-semibold text-[#F8FAFC] tabular-nums">
                    {formatINR(latest.transactionAmount)}
                  </div>
                  <div className="mt-0.5">
                    {latest.channel} · {latest.location}
                  </div>
                </div>
              </div>

              {/* Model Consensus Bar Chart */}
              <div>
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  Multi-Algorithm Consensus (%)
                </h3>
                <div className="mt-3 h-[155px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={consensusChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                      <XAxis dataKey="model" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#080F1C',
                          borderColor: 'rgba(212,175,55,0.3)',
                          borderRadius: '8px',
                        }}
                        formatter={(v: unknown) => [`${Number(v).toFixed(1)}%`, 'Risk Score']}
                      />
                      <Bar dataKey="score" radius={[4, 4, 0, 0]} barSize={32}>
                        {consensusChartData.map((entry) => (
                          <Cell
                            key={entry.model}
                            fill={
                              entry.score >= 70
                                ? '#EF4444'
                                : entry.score >= 45
                                  ? '#FF9933'
                                  : '#10B981'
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
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  Key Risk Attributions (SHAP-Style Contributions)
                </h3>
                <div className="mt-3 space-y-2.5">
                  {latest.riskFactors.slice(0, 4).map((f) => (
                    <div key={f.feature} className="flex items-start justify-between gap-4 text-xs">
                      <div>
                        <div className="font-medium text-[#F8FAFC]">{f.feature}</div>
                        <div className="text-[11px] text-[#94A3B8]">{f.explanation}</div>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                          f.impact > 0 ? 'text-[#FF9933]' : 'text-[#10B981]'
                        }`}
                      >
                        {f.impact > 0 ? '+' : ''}
                        {f.impact} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-4 text-xs">
                <div className="font-semibold text-[#D4AF37]">Recommended Action</div>
                <p className="mt-1 text-[#F8FAFC]">{latest.recommendedAction}</p>
                <p className="mt-2 text-[11px] text-[#94A3B8]">{latest.disclaimer}</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Synthetic Validation Benchmarks & User Prediction History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {benchmarks && (
          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-6">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Primary Dataset Evaluation Benchmarks
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">{benchmarks.datasetLabel}</p>
            {benchmarks.limitationDisclosure && (
              <p className="mt-2 rounded-lg border border-[#D4AF37]/25 bg-[#080F1C] px-3 py-2 text-[11px] text-[#94A3B8]">
                <strong className="text-[#D4AF37]">Scope Disclosure:</strong> {benchmarks.limitationDisclosure}
              </p>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                    <th className="py-2 font-medium">Algorithm</th>
                    <th className="py-2 text-right font-medium">Precision</th>
                    <th className="py-2 text-right font-medium">Recall</th>
                    <th className="py-2 text-right font-medium">F1</th>
                    <th className="py-2 text-right font-medium">PR-AUC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                  {benchmarks.models.map((m) => (
                    <tr key={m.name}>
                      <td className="py-2.5 font-sans font-medium text-[#F8FAFC]">{m.name}</td>
                      <td className="py-2.5 text-right text-[#94A3B8]">{(m.precision * 100).toFixed(1)}%</td>
                      <td className="py-2.5 text-right text-[#10B981]">{(m.recall * 100).toFixed(1)}%</td>
                      <td className="py-2.5 text-right text-[#F8FAFC]">{(m.f1 * 100).toFixed(1)}%</td>
                      <td className="py-2.5 text-right text-[#D4AF37]">{(m.prAuc * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 border-t border-white/[0.08] pt-4 text-center text-xs">
              <div>
                <div className="text-[#94A3B8]">TP</div>
                <div className="font-mono font-semibold text-[#10B981] tabular-nums">
                  {benchmarks.confusionMatrix.truePositive}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">FN</div>
                <div className="font-mono font-semibold text-[#FF9933] tabular-nums">
                  {benchmarks.confusionMatrix.falseNegative}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">FP</div>
                <div className="font-mono font-semibold text-[#D4AF37] tabular-nums">
                  {benchmarks.confusionMatrix.falsePositive}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8]">TN</div>
                <div className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                  {benchmarks.confusionMatrix.trueNegative.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-6">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Recent Fraud Screening History
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">Stored securely in PostgreSQL</p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                  <th className="py-2 font-medium">Channel & Location</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                  <th className="py-2 text-right font-medium">Risk</th>
                  <th className="py-2 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-[#94A3B8]">
                      No screenings recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.slice(0, 8).map((item, idx) => (
                    <tr
                      key={item.id ?? idx}
                      onClick={() => setLatest(item)}
                      className="cursor-pointer hover:bg-white/[0.03]"
                    >
                      <td className="py-2.5 pr-2">
                        <div className="font-medium text-[#F8FAFC]">{item.channel}</div>
                        <div className="text-[11px] text-[#94A3B8]">{item.location}</div>
                      </td>
                      <td className="py-2.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                        {formatINR(item.transactionAmount)}
                      </td>
                      <td
                        className={`py-2.5 text-right font-mono font-semibold tabular-nums ${
                          item.riskLevel === 'Critical'
                            ? 'text-red-400'
                            : item.riskLevel === 'Elevated'
                              ? 'text-[#FF9933]'
                              : 'text-[#10B981]'
                        }`}
                      >
                        {item.fraudProbability.toFixed(1)}% ({item.riskLevel})
                      </td>
                      <td className="py-2.5 text-right text-[#94A3B8]">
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
