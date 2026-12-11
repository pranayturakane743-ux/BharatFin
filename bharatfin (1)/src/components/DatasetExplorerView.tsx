import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileCheck2,
  Printer,
  RotateCcw,
  Upload,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/apiClient';
import { formatINR, formatINRCompact } from '../utils/formatters';
import type {
  DatasetCustomerItem,
  DatasetStatisticsResponse,
  DatasetSummaryResponse,
  DatasetYearRow,
} from '../types/bharatfin';

const CHART_COLORS = ['#EA580C', '#059669', '#1D4ED8', '#D97706', '#7C3AED', '#E11D48'];

type ExplorerTab = 'visualizations' | 'quality' | 'customers' | 'upload';

interface PythonDatasetInsights {
  engine: string;
  pythonVersion: string;
  totalRecords: number;
  uniqueCustomers: number;
  medians?: {
    monthlyIncome: number;
    savingsRatePct: number;
    creditScore: number;
    accountBalance: number;
  };
  cohorts?: Array<{
    employmentType: string;
    records: number;
    medianIncome: number;
    avgSavingsRatePct: number;
    avgCreditScore: number;
    crisisRatePct: number;
    fraudRatePct: number;
  }>;
}

interface QualityReportShape {
  datasetName?: string;
  environmentLabel?: string;
  structure?: {
    totalRows: number;
    uniqueCustomers: number;
    recordsPerCustomerMin: number;
    recordsPerCustomerMax: number;
    columnCount: number;
    yearsCovered: number[];
    renamedTimeColumn?: { from: string; to: string } | null;
  };
  integrityChecks?: {
    missingValues: number;
    exactDuplicateRows: number;
    customerYearCompositeDuplicates?: number;
    piiExcludedFromTraining?: string[];
    rawDatasetUntouched?: boolean;
  };
  calculationConsistency?: {
    expenseSumVsTotalExpenses?: {
      meanAbsDiffInr: number;
      maxAbsDiffInr: number;
      status: string;
    };
    discretionaryVsEntertainment?: {
      exactMatchCount: number;
      totalRows: number;
      note: string;
    };
    ratioDenominatorAudit?: {
      meanEmiRatioDiffFromBaseIncome: number;
      meanSavingsRateDiffFromBaseIncome: number;
      finding: string;
    };
  };
  targetLeakageAudit?: {
    loanRiskScoreVsLoanApprovalCorr: number;
    creditScoreVsLoanApprovalCorr: number;
    emiToIncomeVsLoanApprovalCorr: number;
    mitigation: string;
  };
  splitStrategy?: {
    customerGrouped?: {
      method: string;
      trainCustomers: number;
      testCustomers: number;
      trainRows: number;
      testRows: number;
    };
    chronological?: {
      method: string;
      trainRows: number;
      testRows: number;
    };
  };
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bf-tooltip-bg)',
  borderColor: 'var(--bf-tooltip-border)',
  borderRadius: 10,
  color: 'var(--bf-ink)',
};

export function DatasetExplorerView() {
  const [activeTab, setActiveTab] = useState<ExplorerTab>('visualizations');

  const [year, setYear] = useState<string>('all');
  const [employmentType, setEmploymentType] = useState<string>('all');
  const [segment, setSegment] = useState<string>('all');
  const [loanRiskCategory, setLoanRiskCategory] = useState<string>('all');
  const [customerIdInput, setCustomerIdInput] = useState<string>('');
  const [versionId, setVersionId] = useState<string>('');

  const [summary, setSummary] = useState<DatasetSummaryResponse | null>(null);
  const [stats, setStats] = useState<DatasetStatisticsResponse | null>(null);
  const [yearsData, setYearsData] = useState<DatasetYearRow[]>([]);
  const [quality, setQuality] = useState<QualityReportShape | null>(null);
  const [pyInsights, setPyInsights] = useState<PythonDatasetInsights | null>(null);
  const [customers, setCustomers] = useState<DatasetCustomerItem[]>([]);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState<DatasetCustomerItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadTag, setUploadTag] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const buildQueryString = useCallback(
    (extra: Record<string, string | number> = {}) => {
      const params = new URLSearchParams();
      if (year !== 'all') params.set('year', year);
      if (employmentType !== 'all') params.set('employmentType', employmentType);
      if (segment !== 'all') params.set('segment', segment);
      if (loanRiskCategory !== 'all') params.set('loanRiskCategory', loanRiskCategory);
      if (customerIdInput.trim() && Number.isInteger(Number(customerIdInput))) {
        params.set('customerId', customerIdInput.trim());
      }
      if (versionId) params.set('versionId', versionId);
      for (const [k, v] of Object.entries(extra)) {
        params.set(k, String(v));
      }
      const qs = params.toString();
      return qs ? `?${qs}` : '';
    },
    [year, employmentType, segment, loanRiskCategory, customerIdInput, versionId]
  );

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString();
      const verQs = versionId ? `?versionId=${versionId}` : '';
      const [sumRes, statsRes, yearsRes, qualRes, pyRes] = await Promise.all([
        apiRequest<DatasetSummaryResponse>(`/dataset/summary${qs}`, { requiresAuth: false }),
        apiRequest<DatasetStatisticsResponse>(`/dataset/statistics${qs}`, { requiresAuth: false }),
        apiRequest<DatasetYearRow[]>(`/dataset/years${verQs}`, { requiresAuth: false }),
        apiRequest<QualityReportShape>(`/dataset/quality${verQs}`, { requiresAuth: false }),
        apiRequest<PythonDatasetInsights>('/python/dataset-insights', { requiresAuth: false }).catch(
          () => null
        ),
      ]);
      setSummary(sumRes);
      setStats(statsRes);
      setYearsData(yearsRes);
      setQuality(qualRes);
      setPyInsights(pyRes);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load dataset analytics.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, versionId]);

  const loadCustomers = useCallback(async () => {
    try {
      const qs = buildQueryString({ page, pageSize: 20 });
      const res = await apiRequest<{
        totalCustomers: number;
        customers: DatasetCustomerItem[];
      }>(`/dataset/customers${qs}`);
      setCustomers(res.customers);
      setTotalCustomers(res.totalCustomers);
      if (res.customers.length > 0 && !selectedCustomer) {
        setSelectedCustomer(res.customers[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load anonymized customer list.');
    }
  }, [buildQueryString, page, selectedCustomer]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (activeTab === 'customers') {
      loadCustomers();
    }
  }, [activeTab, loadCustomers]);

  const resetFilters = () => {
    setYear('all');
    setEmploymentType('all');
    setSegment('all');
    setLoanRiskCategory('all');
    setCustomerIdInput('');
    setPage(1);
  };

  const handleExportCsv = () => {
    if (!summary || !stats) return;
    const rows: string[] = [
      'Section,Metric,Value',
      `Summary,Dataset,${summary.version?.fileName ?? 'Financial_AI_Final_Dataset_300_People.csv'}`,
      `Summary,Filtered Rows,${summary.filteredRowCount}`,
      `Summary,Unique Customers,${summary.uniqueCustomers}`,
      `Summary,Avg Monthly Income (INR),${summary.averages.monthlyIncome}`,
      `Summary,Avg Monthly Expenses (INR),${summary.averages.totalMonthlyExpenses}`,
      `Summary,Avg Monthly Savings (INR),${summary.averages.monthlySavings}`,
      `Summary,Avg Savings Rate (%),${summary.averages.savingsRatePct}`,
      `Summary,Historical Fraud Rate (%),${summary.rates.fraudRatePct}`,
      `Summary,Historical Crisis Rate (%),${summary.rates.crisisRatePct}`,
      `Summary,Historical Loan Approval Rate (%),${summary.rates.loanApprovalRatePct}`,
      '',
      'Year,Records,Avg Income,Avg Expenses,Avg Savings,Avg Balance,Fraud Cases,Crisis Cases,Loan Approval %',
      ...yearsData.map(
        (y) =>
          `${y.year},${y.records},${y.avgIncome},${y.avgExpenses},${y.avgSavings},${y.avgBalance},${y.fraudCases},${y.crisisCases},${y.loanApprovalPct}`
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bharatfin-dataset-report-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleCsvFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a valid .csv file.');
      return;
    }
    setUploading(true);
    setUploadNotice(null);
    setError(null);
    try {
      const csvText = await file.text();
      const uploaded = await apiRequest<{
        id: number;
        versionTag: string;
        rowCount: number;
        customerCount: number;
        renamedFromMonth: boolean;
      }>('/dataset/upload', {
        method: 'POST',
        body: {
          fileName: file.name,
          csvText,
          versionTag: uploadTag.trim() || undefined,
        },
      });
      setUploadNotice(
        `Uploaded version ${uploaded.versionTag} (${uploaded.rowCount.toLocaleString('en-IN')} rows, ${uploaded.customerCount} customers)${uploaded.renamedFromMonth ? ' · month automatically mapped to year.' : '.'}`
      );
      setVersionId(String(uploaded.id));
      setUploadTag('');
      await loadAnalytics();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Dataset upload validation failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const modelEval = stats?.modelEvaluations as
    | {
        finguard?: {
          logisticRegression: { rocAuc: number; prAuc: number; f1: number; recall: number };
          randomForest: { rocAuc: number; prAuc: number; f1: number; recall: number };
          xgboost: { rocAuc: number; prAuc: number; f1: number; recall: number };
        };
        loanpredict?: {
          approval: {
            logisticRegression: { accuracy: number; f1: number; rocAuc: number; prAuc: number };
            randomForest: { accuracy: number; f1: number; rocAuc: number; prAuc: number };
            xgboost: { accuracy: number; f1: number; rocAuc: number; prAuc: number };
          };
          riskCategoryMulticlass: { accuracy: number; macroF1: number };
        };
        crisis?: {
          logisticRegression: { precision: number; recall: number; f1: number; rocAuc: number; prAuc: number };
          randomForest: { precision: number; recall: number; f1: number; rocAuc: number; prAuc: number };
          xgboost: { precision: number; recall: number; f1: number; rocAuc: number; prAuc: number };
        };
        wealthwise?: {
          regression: {
            linearRegression: { mae: number; rmse: number; r2: number };
            randomForestRegression: { mae: number; rmse: number; r2: number };
          };
          silhouetteScore: number;
        };
        spendsmart?: {
          forecast: {
            linearRegression: { mae: number; rmse: number; r2: number };
            randomForestRegression: { mae: number; rmse: number; r2: number };
          };
          silhouetteScore: number;
        };
      }
    | undefined;

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
            Primary Financial Dataset Analytics
          </h1>
          <p className="mt-1 text-xs text-[var(--bf-muted)]">
            {summary?.version?.fileName ?? 'Financial_AI_Final_Dataset_300_People.csv'} ·{' '}
            {summary?.version?.versionTag ?? 'v1.0-primary'} · Development Dataset (
            {summary?.version?.yearMin ?? 2021}–{summary?.version?.yearMax ?? 2026}) · Customer PII Anonymized
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!summary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[var(--bf-indigo)]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Responsible AI & Historical vs Prediction Disclosure */}
      <div className="bf-card flex items-start gap-3 rounded-xl px-4 py-3 text-xs text-[var(--bf-muted)]">
        <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bf-indigo)]" />
        <div>
          <span className="font-bold text-[var(--bf-ink)]">Development Dataset Notice: </span>
          Visualizations reflect <span className="font-semibold text-[var(--bf-ink)]">historical dataset labels</span>{' '}
          persisted in PostgreSQL from 300 anonymized Indian households across 2021–2026 (column{' '}
          <code className="font-mono font-semibold text-[var(--bf-indigo)]">month</code> standardized to{' '}
          <code className="font-mono font-semibold text-[var(--bf-indigo)]">year</code>).
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      {/* Interactive Filters Bar */}
      <div className="bf-card grid grid-cols-2 gap-3 rounded-xl p-4 sm:grid-cols-3 lg:grid-cols-7 print:hidden">
        <div>
          <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Dataset Version</label>
          <select
            value={versionId || String(summary?.version?.id ?? '')}
            onChange={(e) => {
              setVersionId(e.target.value);
              setPage(1);
            }}
            className="bf-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          >
            {(summary?.availableVersions ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.versionTag} ({v.rowCount})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Year</label>
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="bf-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Years (2021–2026)</option>
            {[2021, 2022, 2023, 2024, 2025, 2026].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Employment</label>
          <select
            value={employmentType}
            onChange={(e) => {
              setEmploymentType(e.target.value);
              setPage(1);
            }}
            className="bf-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Types</option>
            <option value="salaried">Salaried</option>
            <option value="self_employed">Self-Employed</option>
            <option value="business">Business</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Customer Segment</label>
          <select
            value={segment}
            onChange={(e) => {
              setSegment(e.target.value);
              setPage(1);
            }}
            className="bf-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Segments</option>
            <option value="Strong Saver">Strong Saver</option>
            <option value="Balanced Saver">Balanced Saver</option>
            <option value="Low Saver">Low Saver</option>
            <option value="Crisis Prone">Crisis Prone</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Loan Risk Category</label>
          <select
            value={loanRiskCategory}
            onChange={(e) => {
              setLoanRiskCategory(e.target.value);
              setPage(1);
            }}
            className="bf-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Risk Tiers</option>
            <option value="Low Risk">Low Risk</option>
            <option value="Medium Risk">Medium Risk</option>
            <option value="High Risk">High Risk</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[var(--bf-muted)]">Customer ID (1–300)</label>
          <input
            type="number"
            min={1}
            max={300}
            placeholder="All"
            value={customerIdInput}
            onChange={(e) => {
              setCustomerIdInput(e.target.value);
              setPage(1);
            }}
            className="bf-input mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono text-xs"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bf-muted)] hover:text-[var(--bf-ink)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="bf-card rounded-xl p-4">
            <div className="text-xs font-medium text-[var(--bf-muted)]">Unique Customers</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--bf-ink)] tabular-nums">
              {summary.uniqueCustomers.toLocaleString('en-IN')}
            </div>
            <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">
              {summary.filteredRowCount.toLocaleString('en-IN')} records matched
            </div>
          </div>

          <div className="bf-card rounded-xl p-4">
            <div className="text-xs font-medium text-[var(--bf-muted)]">Avg Monthly Income</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--bf-ink)] tabular-nums">
              {formatINR(summary.averages.monthlyIncome)}
            </div>
            <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">
              Credit Score {summary.averages.creditScore}
            </div>
          </div>

          <div className="bf-card rounded-xl p-4">
            <div className="text-xs font-medium text-[var(--bf-muted)]">Avg Monthly Expenses</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--bf-saffron)] tabular-nums">
              {formatINR(summary.averages.totalMonthlyExpenses)}
            </div>
            <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">
              Avg Balance {formatINRCompact(summary.averages.accountBalance)}
            </div>
          </div>

          <div className="bf-card rounded-xl p-4">
            <div className="text-xs font-medium text-[var(--bf-muted)]">Avg Monthly Savings</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--bf-emerald)] tabular-nums">
              {formatINR(summary.averages.monthlySavings)}
            </div>
            <div className="mt-1 text-[11px] font-semibold text-[var(--bf-emerald)]">
              {summary.averages.savingsRatePct}% avg savings rate
            </div>
          </div>

          <div className="bf-card rounded-xl p-4">
            <div className="text-xs font-medium text-[var(--bf-muted)]">Historical Flag Rates</div>
            <div className="mt-1.5 space-y-0.5 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="font-sans text-[var(--bf-muted)]">Fraud</span>
                <span className="font-bold text-[var(--bf-saffron)]">{summary.rates.fraudRatePct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--bf-muted)]">Crisis</span>
                <span className="font-bold text-[var(--bf-danger)]">{summary.rates.crisisRatePct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--bf-muted)]">Loan Approved</span>
                <span className="font-bold text-[var(--bf-emerald)]">{summary.rates.loanApprovalRatePct}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Python 3.11 Cohort Median Strip */}
      {pyInsights?.cohorts && pyInsights.cohorts.length > 0 && (
        <div className="bf-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                Python {pyInsights.pythonVersion} Statistical Cohort Summary
              </h2>
              <p className="text-xs text-[var(--bf-muted)]">
                Medians computed natively in Python across all {pyInsights.totalRecords.toLocaleString('en-IN')} processed dataset records
              </p>
            </div>
            {pyInsights.medians && (
              <div className="font-mono text-xs text-[var(--bf-indigo)] tabular-nums">
                Median Income {formatINR(pyInsights.medians.monthlyIncome)} · Median Credit {pyInsights.medians.creditScore}
              </div>
            )}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {pyInsights.cohorts.map((c) => (
              <div
                key={c.employmentType}
                className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold capitalize text-[var(--bf-ink)]">
                    {c.employmentType.replace('_', ' ')}
                  </span>
                  <span className="font-mono text-[var(--bf-subtle)]">{c.records} rows</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 font-mono tabular-nums">
                  <div>
                    <div className="font-sans text-[11px] text-[var(--bf-subtle)]">Median Income</div>
                    <div className="font-bold text-[var(--bf-ink)]">{formatINR(c.medianIncome)}</div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-[var(--bf-subtle)]">Avg Savings</div>
                    <div className="font-bold text-[var(--bf-emerald)]">{c.avgSavingsRatePct}%</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--bf-border)] pb-3 print:hidden">
        {(
          [
            { id: 'visualizations', label: 'Distributions & Yearly Trends (10 Views)' },
            { id: 'quality', label: 'ML Metrics, Data Quality & Leakage Audit' },
            { id: 'customers', label: 'Anonymized Customer Explorer' },
            { id: 'upload', label: 'Upload New CSV Version' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)] border border-[var(--bf-saffron)]/40'
                : 'text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && !stats ? (
        <div className="py-12 text-center text-sm text-[var(--bf-muted)]">
          Loading PostgreSQL dataset aggregations...
        </div>
      ) : null}

      {/* TAB 1: ALL 10 REQUIRED DATASET VISUALIZATIONS */}
      {activeTab === 'visualizations' && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                1. Monthly Income Distribution (INR)
              </h2>
              <p className="text-[11px] text-[var(--bf-muted)]">Record count by monthly income bracket</p>
              <div className="mt-4 h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.incomeDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                    <XAxis dataKey="range" stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Records" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                2. Monthly Expense Distribution (INR)
              </h2>
              <p className="text-[11px] text-[var(--bf-muted)]">Total monthly outflow across filtered records</p>
              <div className="mt-4 h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.expenseDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                    <XAxis dataKey="range" stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Records" fill="#EA580C" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="bf-card rounded-xl p-5 lg:col-span-7">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                3. Yearly Income, Expenses & Average Savings Trend (2021–2026)
              </h2>
              <p className="text-[11px] text-[var(--bf-muted)]">
                Computed from standardized <code className="font-mono text-[var(--bf-indigo)]">year</code> column
              </p>
              <div className="mt-4 h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.savingsByYear}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                    <XAxis dataKey="year" stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="var(--bf-chart-axis)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatINR(Number(val))} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="avgIncome" name="Avg Income" stroke="#1D4ED8" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="avgExpenses" name="Avg Expenses" stroke="#EA580C" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="avgSavings" name="Avg Savings" stroke="#059669" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bf-card rounded-xl p-5 lg:col-span-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                4. Expense Category Averages (SpendSmart Base)
              </h2>
              <p className="text-[11px] text-[var(--bf-muted)]">Rent, EMI, Groceries, Transport, Entertainment, Utilities</p>
              <div className="mt-4 h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.expenseCategories} layout="vertical" margin={{ left: 14 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                    <XAxis
                      type="number"
                      stroke="var(--bf-chart-axis)"
                      fontSize={11}
                      tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                    />
                    <YAxis type="category" dataKey="category" stroke="var(--bf-chart-axis)" fontSize={11} width={86} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val: unknown) => formatINR(Number(val))} />
                    <Bar dataKey="avgAmount" name="Monthly Avg" fill="#0284C7" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                5. Employment Type Distribution
              </h2>
              <div className="mt-3 h-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.employmentDistribution}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={76}
                    >
                      {stats.employmentDistribution.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                6. Financial AI Customer Segmentation
              </h2>
              <div className="mt-3 h-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.customerSegmentDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                    <XAxis dataKey="name" stroke="var(--bf-chart-axis)" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Records" radius={[6, 6, 0, 0]}>
                      {stats.customerSegmentDistribution.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                7. Loan Risk Category Distribution
              </h2>
              <div className="mt-3 h-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.loanRiskCategoryDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--bf-chart-grid)" />
                    <XAxis dataKey="name" stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--bf-chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Records" radius={[6, 6, 0, 0]}>
                      {stats.loanRiskCategoryDistribution.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            entry.name.includes('Low')
                              ? '#059669'
                              : entry.name.includes('High')
                                ? '#DC2626'
                                : '#EA580C'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                8. Fraud Flag Distribution (Class Imbalance)
              </h2>
              <p className="text-[11px] text-[var(--bf-muted)]">Historical customer-period label</p>
              <div className="mt-3 space-y-3">
                {stats.fraudFlagDistribution.map((d) => (
                  <div key={d.name}>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[var(--bf-ink)]">{d.name}</span>
                      <span className="font-mono text-[var(--bf-muted)] tabular-nums">
                        {d.count.toLocaleString('en-IN')} ({d.sharePct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full rounded-full bg-[var(--bf-canvas-alt)]">
                      <div
                        className={`h-2.5 rounded-full ${d.name.includes('(1)') ? 'bg-[#EA580C]' : 'bg-[#059669]'}`}
                        style={{ width: `${Math.max(2, d.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                9. Financial Crisis Flag Distribution
              </h2>
              <p className="text-[11px] text-[var(--bf-muted)]">Historical distress indicator (imbalanced)</p>
              <div className="mt-3 space-y-3">
                {stats.crisisFlagDistribution.map((d) => (
                  <div key={d.name}>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[var(--bf-ink)]">{d.name}</span>
                      <span className="font-mono text-[var(--bf-muted)] tabular-nums">
                        {d.count.toLocaleString('en-IN')} ({d.sharePct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full rounded-full bg-[var(--bf-canvas-alt)]">
                      <div
                        className={`h-2.5 rounded-full ${d.name.includes('(1)') ? 'bg-[#DC2626]' : 'bg-[#059669]'}`}
                        style={{ width: `${Math.max(2, d.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bf-card rounded-xl p-5">
              <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                10. Loan Approval Status Distribution
              </h2>
              <p className="text-[11px] text-[var(--bf-muted)]">Historical underwriting outcome label</p>
              <div className="mt-3 space-y-3">
                {stats.loanApprovalDistribution.map((d) => (
                  <div key={d.name}>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[var(--bf-ink)]">{d.name}</span>
                      <span className="font-mono text-[var(--bf-muted)] tabular-nums">
                        {d.count.toLocaleString('en-IN')} ({d.sharePct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full rounded-full bg-[var(--bf-canvas-alt)]">
                      <div
                        className={`h-2.5 rounded-full ${d.name.includes('Approved (1)') ? 'bg-[#059669]' : 'bg-[#D97706]'}`}
                        style={{ width: `${Math.max(2, d.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REAL ML METRICS & DATA QUALITY / LEAKAGE AUDIT */}
      {activeTab === 'quality' && (
        <div className="space-y-6">
          {modelEval && (
            <div className="bf-card rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                Real Held-Out Model Evaluations (Computed Directly on 1,800 Records)
              </h2>
              <p className="mt-1 text-xs text-[var(--bf-muted)]">
                Classification evaluated on unseen 60-customer grouped holdout (360 rows); regression/forecasting evaluated on chronological 2025–2026 holdout (600 rows).
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                      <th className="py-2.5 font-semibold">AI Service</th>
                      <th className="py-2.5 font-semibold">Target / Task</th>
                      <th className="py-2.5 font-semibold">Best Model</th>
                      <th className="py-2.5 text-right font-semibold">Primary Metric</th>
                      <th className="py-2.5 text-right font-semibold">Secondary Metrics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bf-border)] font-mono tabular-nums">
                    <tr>
                      <td className="py-3 font-sans font-bold text-[var(--bf-ink)]">LoanPredict AI</td>
                      <td className="py-3 font-sans text-[var(--bf-muted)]">loan_approval_status (leakage-free)</td>
                      <td className="py-3 font-sans font-semibold text-[var(--bf-emerald)]">Random Forest</td>
                      <td className="py-3 text-right font-bold text-[var(--bf-emerald)]">
                        ROC-AUC {modelEval.loanpredict?.approval.randomForest.rocAuc}
                      </td>
                      <td className="py-3 text-right text-[var(--bf-muted)]">
                        F1 {modelEval.loanpredict?.approval.randomForest.f1} · Acc{' '}
                        {((modelEval.loanpredict?.approval.randomForest.accuracy ?? 0) * 100).toFixed(1)}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-bold text-[var(--bf-ink)]">Financial Crisis AI</td>
                      <td className="py-3 font-sans text-[var(--bf-muted)]">financial_crisis_flag (5.06% pos)</td>
                      <td className="py-3 font-sans font-semibold text-[var(--bf-saffron)]">Gradient Boosted Trees</td>
                      <td className="py-3 text-right font-bold text-[var(--bf-saffron)]">
                        ROC-AUC {modelEval.crisis?.xgboost.rocAuc}
                      </td>
                      <td className="py-3 text-right text-[var(--bf-muted)]">
                        PR-AUC {modelEval.crisis?.xgboost.prAuc} · F1 {modelEval.crisis?.xgboost.f1}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-bold text-[var(--bf-ink)]">SpendSmart AI</td>
                      <td className="py-3 font-sans text-[var(--bf-muted)]">Next-year expense forecast + K-Means</td>
                      <td className="py-3 font-sans font-semibold text-[var(--bf-indigo)]">Linear Regression</td>
                      <td className="py-3 text-right font-bold text-[var(--bf-indigo)]">
                        R² {modelEval.spendsmart?.forecast.linearRegression.r2}
                      </td>
                      <td className="py-3 text-right text-[var(--bf-muted)]">
                        MAE {formatINR(modelEval.spendsmart?.forecast.linearRegression.mae ?? 0)} · Sil{' '}
                        {modelEval.spendsmart?.silhouetteScore}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-bold text-[var(--bf-ink)]">WealthWise AI</td>
                      <td className="py-3 font-sans text-[var(--bf-muted)]">Balance regression + K-Means (k=4)</td>
                      <td className="py-3 font-sans font-semibold text-[var(--bf-gold)]">Linear Reg + K-Means</td>
                      <td className="py-3 text-right font-bold text-[var(--bf-gold)]">
                        R² {modelEval.wealthwise?.regression.linearRegression.r2}
                      </td>
                      <td className="py-3 text-right text-[var(--bf-muted)]">
                        Silhouette {modelEval.wealthwise?.silhouetteScore}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-bold text-[var(--bf-ink)]">FinGuard AI</td>
                      <td className="py-3 font-sans text-[var(--bf-muted)]">fraud_flag (customer-period, 2.67%)</td>
                      <td className="py-3 font-sans text-[var(--bf-muted)]">Random Forest / LR</td>
                      <td className="py-3 text-right text-[var(--bf-muted)]">
                        ROC-AUC {modelEval.finguard?.randomForest.rocAuc}
                      </td>
                      <td className="py-3 text-right text-[var(--bf-muted)]">
                        Requires tx-level event feed for production fraud precision
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {quality && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="bf-card space-y-3 rounded-xl p-6 text-xs">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-[var(--bf-ink)]">
                  <FileCheck2 className="h-4 w-4 text-[var(--bf-emerald)]" />
                  Data Quality & Structural Integrity
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-lg bg-[var(--bf-elevated)] border border-[var(--bf-border)] p-3">
                    <div className="text-[var(--bf-muted)]">Missing Values</div>
                    <div className="mt-1 font-mono text-lg font-bold text-[var(--bf-emerald)]">
                      {quality.integrityChecks?.missingValues ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--bf-elevated)] border border-[var(--bf-border)] p-3">
                    <div className="text-[var(--bf-muted)]">Exact Duplicates</div>
                    <div className="mt-1 font-mono text-lg font-bold text-[var(--bf-emerald)]">
                      {quality.integrityChecks?.exactDuplicateRows ?? 0}
                    </div>
                  </div>
                </div>
                <ul className="space-y-2 text-[var(--bf-muted)]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--bf-emerald)]" />
                    <span>
                      Time column renamed <code className="font-mono font-semibold text-[var(--bf-ink)]">month</code> →{' '}
                      <code className="font-mono font-semibold text-[var(--bf-ink)]">year</code> covering{' '}
                      {quality.structure?.yearsCovered?.join(', ')}.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--bf-emerald)]" />
                    <span>
                      Expense sum check vs <code className="font-mono font-semibold text-[var(--bf-ink)]">total_monthly_expenses</code>:{' '}
                      <strong className="text-[var(--bf-ink)]">
                        {quality.calculationConsistency?.expenseSumVsTotalExpenses?.status ?? 'Verified'}
                      </strong>{' '}
                      (max diff ₹{quality.calculationConsistency?.expenseSumVsTotalExpenses?.maxAbsDiffInr ?? 0}).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--bf-gold)]" />
                    <span>{quality.calculationConsistency?.discretionaryVsEntertainment?.note}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--bf-gold)]" />
                    <span>{quality.calculationConsistency?.ratioDenominatorAudit?.finding}</span>
                  </li>
                </ul>
              </div>

              <div className="bf-card space-y-3 rounded-xl p-6 text-xs">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-[var(--bf-ink)]">
                  <AlertTriangle className="h-4 w-4 text-[var(--bf-saffron)]" />
                  Target Leakage & Split Discipline Audit
                </div>
                {quality.targetLeakageAudit && (
                  <div className="rounded-lg border border-[var(--bf-saffron)]/35 bg-[var(--bf-saffron-soft)] p-3.5 space-y-1.5">
                    <div className="font-bold text-[var(--bf-saffron)]">
                      Detected Correlation: corr(loan_risk_score, loan_approval_status) ={' '}
                      <span className="font-mono">
                        {quality.targetLeakageAudit.loanRiskScoreVsLoanApprovalCorr}
                      </span>
                    </div>
                    <p className="text-[var(--bf-ink)] leading-relaxed">
                      {quality.targetLeakageAudit.mitigation}
                    </p>
                  </div>
                )}
                <div className="space-y-2 text-[var(--bf-muted)]">
                  <div>
                    <span className="font-bold text-[var(--bf-ink)]">Customer-Grouped Split: </span>
                    {quality.splitStrategy?.customerGrouped?.method} —{' '}
                    {quality.splitStrategy?.customerGrouped?.trainCustomers} train customers (
                    {quality.splitStrategy?.customerGrouped?.trainRows} rows) /{' '}
                    {quality.splitStrategy?.customerGrouped?.testCustomers} unseen test customers (
                    {quality.splitStrategy?.customerGrouped?.testRows} rows).
                  </div>
                  <div>
                    <span className="font-bold text-[var(--bf-ink)]">Chronological Split: </span>
                    {quality.splitStrategy?.chronological?.method} —{' '}
                    {quality.splitStrategy?.chronological?.trainRows} train rows /{' '}
                    {quality.splitStrategy?.chronological?.testRows} test rows.
                  </div>
                  <div>
                    <span className="font-bold text-[var(--bf-ink)]">PII Protection: </span>
                    Raw personal names are stripped from analytical tables and excluded from all ML feature vectors.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ANONYMIZED CUSTOMER EXPLORER */}
      {activeTab === 'customers' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="bf-card rounded-xl p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--bf-indigo)]" />
                <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                  Anonymized Customer Profiles ({totalCustomers} matched)
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-[var(--bf-border)] px-2.5 py-1 text-[var(--bf-muted)] disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="font-mono font-semibold text-[var(--bf-ink)]">Page {page}</span>
                <button
                  type="button"
                  disabled={page * 20 >= totalCustomers}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-[var(--bf-border)] px-2.5 py-1 text-[var(--bf-muted)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                    <th className="py-2 font-semibold">Alias</th>
                    <th className="py-2 font-semibold">Profile</th>
                    <th className="py-2 text-right font-semibold">Income</th>
                    <th className="py-2 text-right font-semibold">Credit</th>
                    <th className="py-2 text-right font-semibold">Segment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bf-border)]">
                  {customers.map((c) => (
                    <tr
                      key={c.customerId}
                      onClick={() => setSelectedCustomer(c)}
                      className={`cursor-pointer transition-colors hover:bg-[var(--bf-canvas-alt)]/60 ${
                        selectedCustomer?.customerId === c.customerId ? 'bg-[var(--bf-saffron-soft)]' : ''
                      }`}
                    >
                      <td className="py-2.5 font-mono font-bold text-[var(--bf-indigo)]">
                        {c.customerAlias}
                      </td>
                      <td className="py-2.5 text-[var(--bf-muted)]">
                        Age {c.age} · {c.employmentType.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-[var(--bf-ink)] tabular-nums">
                        {formatINR(c.monthlyIncome)}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-[var(--bf-emerald)] tabular-nums">
                        {c.creditScore}
                      </td>
                      <td className="py-2.5 text-right font-medium text-[var(--bf-ink)]">{c.latestSegment}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bf-card rounded-xl p-5 lg:col-span-5">
            {selectedCustomer ? (
              <div className="space-y-4">
                <div className="border-b border-[var(--bf-border)] pb-3">
                  <div className="font-mono text-lg font-bold text-[var(--bf-indigo)]">
                    {selectedCustomer.customerAlias}
                  </div>
                  <div className="text-xs text-[var(--bf-muted)]">
                    Age {selectedCustomer.age} · {selectedCustomer.employmentType.replace('_', ' ')} ·{' '}
                    {selectedCustomer.dependents} dependents · Credit Score {selectedCustomer.creditScore}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3">
                    <div className="text-[var(--bf-muted)]">Latest Balance</div>
                    <div className="mt-1 font-mono text-base font-bold text-[var(--bf-ink)]">
                      {formatINR(selectedCustomer.latestBalance)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3">
                    <div className="text-[var(--bf-muted)]">Avg Savings Rate</div>
                    <div className="mt-1 font-mono text-base font-bold text-[var(--bf-emerald)]">
                      {selectedCustomer.avgSavingsRatePct}%
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-[var(--bf-ink)]">
                    2021–2026 Multi-Year Financial Trajectory
                  </h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                          <th className="py-1.5">Year</th>
                          <th className="py-1.5 text-right">Expenses</th>
                          <th className="py-1.5 text-right">Savings</th>
                          <th className="py-1.5 text-right">Flags</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--bf-border)] font-mono tabular-nums">
                        {selectedCustomer.yearlyHistory.map((h) => (
                          <tr key={h.year}>
                            <td className="py-1.5 font-semibold text-[var(--bf-ink)]">{h.year}</td>
                            <td className="py-1.5 text-right font-semibold text-[var(--bf-saffron)]">
                              {formatINR(h.totalMonthlyExpenses)}
                            </td>
                            <td className="py-1.5 text-right font-semibold text-[var(--bf-emerald)]">
                              {formatINR(h.monthlySavings)}
                            </td>
                            <td className="py-1.5 text-right font-sans text-[var(--bf-muted)]">
                              {h.fraudFlag ? 'Fraud ' : ''}
                              {h.financialCrisisFlag ? 'Crisis ' : ''}
                              {!h.fraudFlag && !h.financialCrisisFlag ? h.loanRiskCategory : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-[var(--bf-muted)]">
                Select an anonymized customer row to inspect their 6-year trajectory.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: VERSIONED CSV DATASET UPLOAD */}
      {activeTab === 'upload' && (
        <div className="bf-card max-w-2xl space-y-4 rounded-xl p-6">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[var(--bf-saffron)]" />
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              Upload Versioned Financial CSV Dataset
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-[var(--bf-muted)]">
            Upload an updated BharatFin-schema CSV (up to 10,000 rows). The backend validates all
            required financial columns, automatically standardizes <code className="font-mono text-[var(--bf-indigo)]">month</code>{' '}
            to <code className="font-mono text-[var(--bf-indigo)]">year</code>, anonymizes personal names, and stores a new
            version in PostgreSQL without overwriting the original primary dataset.
          </p>

          <div>
            <label className="block text-xs font-medium text-[var(--bf-muted)]">Optional Version Tag (e.g., v2.0-2027)</label>
            <input
              type="text"
              value={uploadTag}
              onChange={(e) => setUploadTag(e.target.value)}
              placeholder="v2.0-custom"
              className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-xs"
            />
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--bf-border-strong)] bg-[var(--bf-elevated)] px-6 py-8 text-center hover:border-[var(--bf-saffron)] transition-colors">
            <Upload className="h-6 w-6 text-[var(--bf-saffron)]" />
            <span className="mt-2 text-xs font-bold text-[var(--bf-ink)]">
              {uploading ? 'Validating & Persisting to PostgreSQL...' : 'Choose CSV File to Upload'}
            </span>
            <span className="mt-1 text-[11px] text-[var(--bf-muted)]">
              Requires BharatFin financial columns (customer_id, age, employment_type, monthly_income, year/month, ...)
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={uploading}
              onChange={handleCsvFileUpload}
              className="hidden"
            />
          </label>

          {uploadNotice && (
            <div className="rounded-lg border border-[var(--bf-emerald)]/35 bg-[var(--bf-emerald-soft)] px-4 py-3 text-xs font-medium text-[var(--bf-emerald)]">
              {uploadNotice}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
