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

const LOAN_PRESETS = [
  {
    label: 'Prime Home Loan',
    monthlyIncome: '185000',
    employmentType: 'Salaried (Private Sector)',
    existingEmi: '15000',
    requestedAmount: '4500000',
    tenureMonths: '180',
    creditScore: '785',
    interestRate: '8.75',
  },
  {
    label: 'Moderate Car Loan',
    monthlyIncome: '95000',
    employmentType: 'Salaried (Government / PSU)',
    existingEmi: '12000',
    requestedAmount: '1100000',
    tenureMonths: '60',
    creditScore: '730',
    interestRate: '9.4',
  },
  {
    label: 'Stretched High-FOIR',
    monthlyIncome: '72000',
    employmentType: 'MSME / Business Owner',
    existingEmi: '22000',
    requestedAmount: '1800000',
    tenureMonths: '60',
    creditScore: '640',
    interestRate: '13.5',
  },
];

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
      if (rows.length > 0) {
        setResult((prev) => prev ?? rows[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load loan assessment history.');
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const runAssessment = async (payload: {
    monthlyIncome: number;
    employmentType: string;
    existingEmi: number;
    requestedAmount: number;
    tenureMonths: number;
    creditHistoryScore: number;
    interestRate: number;
  }) => {
    if (!Number.isFinite(payload.monthlyIncome) || payload.monthlyIncome < 10000) {
      setError('Monthly income must be at least ₹10,000.');
      return;
    }
    if (!Number.isFinite(payload.requestedAmount) || payload.requestedAmount < 25000) {
      setError('Requested loan amount must be at least ₹25,000.');
      return;
    }
    if (!Number.isFinite(payload.creditHistoryScore) || payload.creditHistoryScore < 300 || payload.creditHistoryScore > 900) {
      setError('Credit score must be between 300 and 900.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<LoanAssessmentResult>('/loan/predict', {
        method: 'POST',
        body: payload,
      });
      setResult(res);
      setHistory((prev) => [res, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Loan assessment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssess = async (e: FormEvent) => {
    e.preventDefault();
    await runAssessment({
      monthlyIncome: Number(monthlyIncome),
      employmentType,
      existingEmi: Number(existingEmi),
      requestedAmount: Number(requestedAmount),
      tenureMonths: Math.round(Number(tenureMonths)),
      creditHistoryScore: Math.round(Number(creditScore)),
      interestRate: Number(interestRate),
    });
  };

  const applyPreset = (p: (typeof LOAN_PRESETS)[number]) => {
    setMonthlyIncome(p.monthlyIncome);
    setEmploymentType(p.employmentType);
    setExistingEmi(p.existingEmi);
    setRequestedAmount(p.requestedAmount);
    setTenureMonths(p.tenureMonths);
    setCreditScore(p.creditScore);
    setInterestRate(p.interestRate);
    runAssessment({
      monthlyIncome: Number(p.monthlyIncome),
      employmentType: p.employmentType,
      existingEmi: Number(p.existingEmi),
      requestedAmount: Number(p.requestedAmount),
      tenureMonths: Number(p.tenureMonths),
      creditHistoryScore: Number(p.creditScore),
      interestRate: Number(p.interestRate),
    });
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
        <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
          LoanPredict AI — Loan Eligibility & Credit Risk
        </h1>
        <p className="mt-1 text-xs text-[var(--bf-muted)]">
          Test any loan profile via Python 3.11 to see exact EMI, FOIR affordability, safe max loan cap, and credit drivers.
        </p>
      </div>

      {benchmark && (
        <div className="bf-card rounded-xl px-4 py-3 text-xs text-[var(--bf-muted)]">
          <span className="font-bold text-[var(--bf-emerald)]">Leakage-Free Model Verified: </span>
          {benchmark.datasetLabel} · Held-Out Random Forest{' '}
          <span className="font-mono font-semibold text-[var(--bf-ink)]">
            ROC-AUC {benchmark.rocAuc} · F1 {benchmark.f1} · Acc {(benchmark.accuracy * 100).toFixed(1)}%
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleAssess} className="bf-card space-y-4 rounded-xl p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              Credit Profile & Loan Parameters
            </h2>
            <p className="mt-0.5 text-xs text-[var(--bf-muted)]">Try a realistic preset instantly:</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {LOAN_PRESETS.map((p) => (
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
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Monthly Income (₹)</label>
              <input
                type="number"
                required
                min={10000}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Existing Monthly EMIs (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={existingEmi}
                onChange={(e) => setExistingEmi(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Employment Category</label>
            <select
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value)}
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
            >
              <option>Salaried (Government / PSU)</option>
              <option>Salaried (Private Sector)</option>
              <option>Self-Employed Professional</option>
              <option>MSME / Business Owner</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Requested Loan (₹)</label>
              <input
                type="number"
                required
                min={25000}
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Tenure (Months)</label>
              <input
                type="number"
                required
                min={6}
                max={360}
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Credit Score (300–900)</label>
              <input
                type="number"
                required
                min={300}
                max={900}
                value={creditScore}
                onChange={(e) => setCreditScore(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Interest Rate (% p.a.)</label>
              <input
                type="number"
                required
                step={0.1}
                min={4}
                max={28}
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2.5 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Evaluating in Python 3.11...' : 'Estimate Eligibility & Risk'}
          </button>
        </form>

        <div className="bf-card rounded-xl p-6 lg:col-span-7">
          {!result ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-sm text-[var(--bf-muted)]">
              <p>Click any preset or submit your loan details to view EMI breakdown, FOIR ratio, and credit drivers.</p>
              <p className="mt-2 text-xs text-[var(--bf-subtle)]">
                All outputs are decision-support estimates and require regulated lender human review.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4 border-b border-[var(--bf-border)] pb-5 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-[var(--bf-muted)]">Readiness Status</div>
                  <div
                    className={`mt-1 text-sm font-bold ${
                      result.riskBand === 'Prime'
                        ? 'text-[var(--bf-emerald)]'
                        : result.riskBand === 'High Risk'
                          ? 'text-[var(--bf-danger)]'
                          : 'text-[var(--bf-saffron)]'
                    }`}
                  >
                    {result.eligibilityStatus}
                  </div>
                  <div className="text-[11px] text-[var(--bf-subtle)]">{result.riskBand} Band</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--bf-muted)]">Estimated EMI</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[var(--bf-saffron)] tabular-nums">
                    {formatINR(result.estimatedEmi)}
                  </div>
                  <div className="text-[11px] text-[var(--bf-subtle)]">FOIR {result.foirPct}%</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--bf-muted)]">Default Risk</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[var(--bf-ink)] tabular-nums">
                    {result.defaultProbability.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-[var(--bf-subtle)]">
                    {result.engine === 'python-3.11' ? 'Python 3.11' : '4-Model Ensemble'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--bf-muted)]">Prudent Max Loan</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[var(--bf-indigo)] tabular-nums">
                    {formatINRCompact(result.maxRecommendedLoan)}
                  </div>
                  <div className="text-[11px] text-[var(--bf-subtle)]">at 45% FOIR cap</div>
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

              <div>
                <h3 className="text-xs font-bold text-[var(--bf-ink)]">
                  Model Default Probability Comparison (%)
                </h3>
                <div className="mt-3 h-[150px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={modelData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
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
                        formatter={(v: unknown) => [`${Number(v).toFixed(1)}%`, 'Est. PD']}
                      />
                      <Bar dataKey="pd" fill="#1D4ED8" radius={[6, 6, 0, 0]} barSize={34} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <h3 className="font-bold text-[var(--bf-ink)]">Explainable Credit Factors</h3>
                {result.keyFactors.map((f) => (
                  <div key={f.feature} className="flex items-start justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--bf-ink)]">{f.feature}</div>
                      <div className="text-[11px] text-[var(--bf-muted)]">{f.explanation}</div>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums whitespace-nowrap ${
                        f.direction === 'reduces_risk' ? 'text-[var(--bf-emerald)]' : 'text-[var(--bf-saffron)]'
                      }`}
                    >
                      {f.impact > 0 ? '+' : ''}
                      {f.impact} pts
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-[var(--bf-border)] pt-4 text-xs">
                <div className="font-bold text-[var(--bf-indigo)]">Readiness Guidance</div>
                <ul className="mt-1.5 space-y-1 text-[var(--bf-muted)]">
                  {result.recommendations.map((rec, i) => (
                    <li key={i}>• {rec}</li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] text-[var(--bf-subtle)]">{result.disclaimer}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* History */}
      <div className="bf-card rounded-xl p-6">
        <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
          Saved Loan Readiness Assessments
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                <th className="py-2 font-semibold">Requested Loan</th>
                <th className="py-2 font-semibold">Profile</th>
                <th className="py-2 text-right font-semibold">Est. EMI</th>
                <th className="py-2 text-right font-semibold">Readiness</th>
                <th className="py-2 text-right font-semibold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bf-border)]">
              {history.map((item, idx) => (
                <tr
                  key={item.id ?? idx}
                  onClick={() => setResult(item)}
                  className="cursor-pointer hover:bg-[var(--bf-canvas-alt)]/50 transition-colors"
                >
                  <td className="py-2.5 font-mono font-bold text-[var(--bf-ink)] tabular-nums">
                    {formatINR(item.requestedAmount)}
                  </td>
                  <td className="py-2.5 text-[var(--bf-muted)]">
                    {item.employmentType} · Score {item.creditHistoryScore}
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold text-[var(--bf-saffron)] tabular-nums">
                    {formatINR(item.estimatedEmi)}/mo
                  </td>
                  <td className="py-2.5 text-right font-semibold text-[var(--bf-emerald)]">
                    {item.eligibilityStatus} ({item.riskBand})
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
    </div>
  );
}
