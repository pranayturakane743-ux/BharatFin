import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
import { formatDateIN, formatINR, formatINRCompact } from '../../utils/formatters';
import type { LoanAssessmentResult } from '../../types/bharatfin';

export function LoanPredictView() {
  const [monthlyIncome, setMonthlyIncome] = useState('185000');
  const [employmentType, setEmploymentType] = useState('Salaried (Private Sector)');
  const [existingEmi, setExistingEmi] = useState('18000');
  const [requestedAmount, setRequestedAmount] = useState('4500000');
  const [tenureMonths, setTenureMonths] = useState('180');
  const [creditScore, setCreditScore] = useState('782');
  const [interestRate, setInterestRate] = useState('8.75');

  const [result, setResult] = useState<LoanAssessmentResult | null>(null);
  const [history, setHistory] = useState<LoanAssessmentResult[]>([]);
  const [benchmark, setBenchmark] = useState<{
    datasetLabel: string;
    accuracy: number;
    f1: number;
    rocAuc: number;
    excludedLeakageColumns?: string[];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const [rows, bench] = await Promise.all([
        apiRequest<LoanAssessmentResult[]>('/loan/history'),
        apiRequest<{
          datasetLabel: string;
          accuracy: number;
          f1: number;
          rocAuc: number;
          excludedLeakageColumns?: string[];
        }>('/loan/benchmarks', { requiresAuth: false }),
      ]);
      setHistory(rows);
      setBenchmark(bench);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load loan assessment history.');
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleAssess = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<LoanAssessmentResult>('/loan/predict', {
        method: 'POST',
        body: {
          monthlyIncome: Number(monthlyIncome),
          employmentType,
          existingEmi: Number(existingEmi),
          requestedAmount: Number(requestedAmount),
          tenureMonths: Number(tenureMonths),
          creditHistoryScore: Number(creditScore),
          interestRate: Number(interestRate),
        },
      });
      setResult(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Loan assessment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const modelData = result
    ? [
        { model: 'XGBoost', pd: result.modelScores.xgboost },
        { model: 'Random Forest', pd: result.modelScores.randomForest },
        { model: 'Logistic Reg.', pd: result.modelScores.logisticRegression },
        { model: 'Decision Tree', pd: result.modelScores.decisionTree },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          LoanPredict AI — Loan Eligibility & Credit Risk
        </h1>
        <p className="mt-1 text-xs text-[#94A3B8]">
          FOIR Affordability · Indian EMI Calculator · Multi-Model Default Risk Estimation · Decision-Support Only
        </p>
      </div>

      {benchmark && (
        <div className="rounded-xl border border-[#10B981]/25 bg-[#101B2D] px-4 py-3 text-xs text-[#94A3B8]">
          <span className="font-semibold text-[#10B981]">Leakage-Free Model Verified: </span>
          {benchmark.datasetLabel} · Held-Out Random Forest{' '}
          <span className="font-mono text-[#F8FAFC]">
            ROC-AUC {benchmark.rocAuc} · F1 {benchmark.f1} · Acc {(benchmark.accuracy * 100).toFixed(1)}%
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleAssess}
          className="space-y-4 rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-5"
        >
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Credit Profile & Loan Parameters
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[#94A3B8]">Monthly Income (₹)</label>
              <input
                type="number"
                required
                min={10000}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8]">Existing Monthly EMIs (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={existingEmi}
                onChange={(e) => setExistingEmi(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8]">Employment Category</label>
            <select
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              <option>Salaried (Government / PSU)</option>
              <option>Salaried (Private Sector)</option>
              <option>Self-Employed Professional</option>
              <option>MSME / Business Owner</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[#94A3B8]">Requested Loan (₹)</label>
              <input
                type="number"
                required
                min={25000}
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8]">Tenure (Months)</label>
              <input
                type="number"
                required
                min={6}
                max={360}
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[#94A3B8]">Credit Score (300–900)</label>
              <input
                type="number"
                required
                min={300}
                max={900}
                value={creditScore}
                onChange={(e) => setCreditScore(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8]">Interest Rate (% p.a.)</label>
              <input
                type="number"
                required
                step={0.1}
                min={4}
                max={28}
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 font-mono text-sm text-[#F8FAFC]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#FF9933] px-4 py-2.5 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Evaluating Credit Readiness...' : 'Estimate Eligibility & Risk'}
          </button>
        </form>

        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 lg:col-span-7">
          {!result ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-sm text-[#94A3B8]">
              <p>Run a credit readiness check to view EMI breakdown, FOIR ratio, and explainable risk drivers.</p>
              <p className="mt-2 text-xs">
                All outputs are decision-support estimates and require regulated lender human review.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 border-b border-white/[0.08] pb-5 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-[#94A3B8]">Readiness Status</div>
                  <div className="mt-1 text-sm font-bold text-[#10B981]">
                    {result.eligibilityStatus}
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">{result.riskBand} Band</div>
                </div>
                <div>
                  <div className="text-xs text-[#94A3B8]">Estimated EMI</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#FF9933] tabular-nums">
                    {formatINR(result.estimatedEmi)}
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">FOIR {result.foirPct}%</div>
                </div>
                <div>
                  <div className="text-xs text-[#94A3B8]">Default Probability</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
                    {result.defaultProbability.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">4-Model Ensemble</div>
                </div>
                <div>
                  <div className="text-xs text-[#94A3B8]">Prudent Max Loan</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#D4AF37] tabular-nums">
                    {formatINRCompact(result.maxRecommendedLoan)}
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">at 45% FOIR cap</div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#F8FAFC]">
                  Model Default Probability Comparison (%)
                </h3>
                <div className="mt-3 h-[150px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={modelData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                      <XAxis dataKey="model" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#080F1C',
                          borderColor: 'rgba(212,175,55,0.3)',
                          borderRadius: '8px',
                        }}
                        formatter={(v: unknown) => [`${Number(v).toFixed(1)}%`, 'Est. PD']}
                      />
                      <Bar dataKey="pd" fill="#D4AF37" radius={[4, 4, 0, 0]} barSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <h3 className="font-semibold text-[#F8FAFC]">Explainable Credit Factors</h3>
                {result.keyFactors.map((f) => (
                  <div key={f.feature} className="flex items-start justify-between gap-4">
                    <div>
                      <div className="font-medium text-[#F8FAFC]">{f.feature}</div>
                      <div className="text-[11px] text-[#94A3B8]">{f.explanation}</div>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                        f.direction === 'reduces_risk' ? 'text-[#10B981]' : 'text-[#FF9933]'
                      }`}
                    >
                      {f.impact > 0 ? '+' : ''}
                      {f.impact} pts
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/[0.08] pt-4 text-xs">
                <div className="font-semibold text-[#D4AF37]">Readiness Guidance</div>
                <ul className="mt-1.5 space-y-1 text-[#94A3B8]">
                  {result.recommendations.map((rec, i) => (
                    <li key={i}>• {rec}</li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] text-[#94A3B8]">{result.disclaimer}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* History */}
      <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
        <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
          Saved Loan Readiness Assessments
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                <th className="py-2 font-medium">Requested Loan</th>
                <th className="py-2 font-medium">Profile</th>
                <th className="py-2 text-right font-medium">Est. EMI</th>
                <th className="py-2 text-right font-medium">Readiness</th>
                <th className="py-2 text-right font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {history.map((item, idx) => (
                <tr key={item.id ?? idx} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 font-mono font-semibold text-[#F8FAFC] tabular-nums">
                    {formatINR(item.requestedAmount)}
                  </td>
                  <td className="py-2.5 text-[#94A3B8]">
                    {item.employmentType} · Score {item.creditHistoryScore}
                  </td>
                  <td className="py-2.5 text-right font-mono text-[#D4AF37] tabular-nums">
                    {formatINR(item.estimatedEmi)}/mo
                  </td>
                  <td className="py-2.5 text-right text-[#10B981]">
                    {item.eligibilityStatus} ({item.riskBand})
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
    </div>
  );
}
