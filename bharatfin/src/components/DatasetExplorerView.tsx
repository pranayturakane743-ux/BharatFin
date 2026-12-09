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

const CHART_COLORS = ['#FF9933', '#10B981', '#D4AF37', '#38BDF8', '#A78BFA', '#F43F5E'];

type ExplorerTab = 'visualizations' | 'quality' | 'customers' | 'upload';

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

export function DatasetExplorerView() {
  const [activeTab, setActiveTab] = useState<ExplorerTab>('visualizations');

  // Filter state
  const [year, setYear] = useState<string>('all');
  const [employmentType, setEmploymentType] = useState<string>('all');
  const [segment, setSegment] = useState<string>('all');
  const [loanRiskCategory, setLoanRiskCategory] = useState<string>('all');
  const [customerIdInput, setCustomerIdInput] = useState<string>('');
  const [versionId, setVersionId] = useState<string>('');

  // Data state
  const [summary, setSummary] = useState<DatasetSummaryResponse | null>(null);
  const [stats, setStats] = useState<DatasetStatisticsResponse | null>(null);
  const [yearsData, setYearsData] = useState<DatasetYearRow[]>([]);
  const [quality, setQuality] = useState<QualityReportShape | null>(null);
  const [customers, setCustomers] = useState<DatasetCustomerItem[]>([]);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState<DatasetCustomerItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Upload state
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
      const [sumRes, statsRes, yearsRes, qualRes] = await Promise.all([
        apiRequest<DatasetSummaryResponse>(`/dataset/summary${qs}`, { requiresAuth: false }),
        apiRequest<DatasetStatisticsResponse>(`/dataset/statistics${qs}`, { requiresAuth: false }),
        apiRequest<DatasetYearRow[]>(`/dataset/years${verQs}`, { requiresAuth: false }),
        apiRequest<QualityReportShape>(`/dataset/quality${verQs}`, { requiresAuth: false }),
      ]);
      setSummary(sumRes);
      setStats(statsRes);
      setYearsData(yearsRes);
      setQuality(qualRes);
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
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Primary Financial Dataset Analytics
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {summary?.version?.fileName ?? 'Financial_AI_Final_Dataset_300_People.csv'} ·{' '}
            {summary?.version?.versionTag ?? 'v1.0-primary'} · Development Dataset (
            {summary?.version?.yearMin ?? 2021}–{summary?.version?.yearMax ?? 2026}) · Customer PII
            Anonymized
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!summary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101B2D] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#D4AF37] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#D4AF37]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9933] px-3.5 py-2 text-xs font-semibold text-[#080F1C] hover:bg-[#FFB366] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF Report
          </button>
        </div>
      </div>

      {/* Responsible AI & Historical vs Prediction Disclosure */}
      <div className="flex items-start gap-3 rounded-xl border border-[#D4AF37]/25 bg-[#101B2D] px-4 py-3 text-xs text-[#94A3B8]">
        <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
        <div>
          <span className="font-semibold text-[#F8FAFC]">Development Dataset Notice: </span>
          Visualizations below reflect <span className="text-[#F8FAFC]">historical dataset labels</span>{' '}
          persisted in PostgreSQL from 300 anonymized Indian households across 2021–2026 (column{' '}
          <code className="font-mono text-[#D4AF37]">month</code> standardized to{' '}
          <code className="font-mono text-[#D4AF37]">year</code>). Live ML predictions are evaluated
          separately on unseen customer-grouped and chronological holdouts.
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Interactive Filters Bar */}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.08] bg-[#101B2D] p-4 sm:grid-cols-3 lg:grid-cols-7 print:hidden">
        <div>
          <label className="block text-[11px] text-[#94A3B8]">Dataset Version</label>
          <select
            value={versionId || String(summary?.version?.id ?? '')}
            onChange={(e) => {
              setVersionId(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
          >
            {(summary?.availableVersions ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.versionTag} ({v.rowCount})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#94A3B8]">Year</label>
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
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
          <label className="block text-[11px] text-[#94A3B8]">Employment</label>
          <select
            value={employmentType}
            onChange={(e) => {
              setEmploymentType(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
          >
            <option value="all">All Types</option>
            <option value="salaried">Salaried</option>
            <option value="self_employed">Self-Employed</option>
            <option value="business">Business</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#94A3B8]">Customer Segment</label>
          <select
            value={segment}
            onChange={(e) => {
              setSegment(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
          >
            <option value="all">All Segments</option>
            <option value="Strong Saver">Strong Saver</option>
            <option value="Balanced Saver">Balanced Saver</option>
            <option value="Low Saver">Low Saver</option>
            <option value="Crisis Prone">Crisis Prone</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#94A3B8]">Loan Risk Category</label>
          <select
            value={loanRiskCategory}
            onChange={(e) => {
              setLoanRiskCategory(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
          >
            <option value="all">All Risk Tiers</option>
            <option value="Low Risk">Low Risk</option>
            <option value="Medium Risk">Medium Risk</option>
            <option value="High Risk">High Risk</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#94A3B8]">Customer ID (1–300)</label>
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
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-2.5 py-1.5 font-mono text-xs text-[#F8FAFC]"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-4">
            <div className="text-xs text-[#94A3B8]">Unique Customers</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
              {summary.uniqueCustomers.toLocaleString('en-IN')}
            </div>
            <div className="mt-1 text-[11px] text-[#94A3B8]">
              {summary.filteredRowCount.toLocaleString('en-IN')} records matched
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-4">
            <div className="text-xs text-[#94A3B8]">Avg Monthly Income</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[#F8FAFC] tabular-nums">
              {formatINR(summary.averages.monthlyIncome)}
            </div>
            <div className="mt-1 text-[11px] text-[#94A3B8]">
              Credit Score {summary.averages.creditScore}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-4">
            <div className="text-xs text-[#94A3B8]">Avg Monthly Expenses</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[#FF9933] tabular-nums">
              {formatINR(summary.averages.totalMonthlyExpenses)}
            </div>
            <div className="mt-1 text-[11px] text-[#94A3B8]">
              Avg Balance {formatINRCompact(summary.averages.accountBalance)}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-4">
            <div className="text-xs text-[#94A3B8]">Avg Monthly Savings</div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-[#10B981] tabular-nums">
              {formatINR(summary.averages.monthlySavings)}
            </div>
            <div className="mt-1 text-[11px] text-[#10B981]">
              {summary.averages.savingsRatePct}% avg savings rate
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-4">
            <div className="text-xs text-[#94A3B8]">Historical Flag Rates</div>
            <div className="mt-1.5 space-y-0.5 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="font-sans text-[#94A3B8]">Fraud</span>
                <span className="text-[#FF9933]">{summary.rates.fraudRatePct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[#94A3B8]">Crisis</span>
                <span className="text-red-400">{summary.rates.crisisRatePct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[#94A3B8]">Loan Approved</span>
                <span className="text-[#10B981]">{summary.rates.loanApprovalRatePct}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3 print:hidden">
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
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#152238] text-[#F8FAFC] border border-[#D4AF37]/40'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && !stats ? (
        <div className="py-12 text-center text-sm text-[#94A3B8]">
          Loading PostgreSQL dataset aggregations...
        </div>
      ) : null}

      {/* TAB 1: ALL 10 REQUIRED DATASET VISUALIZATIONS */}
      {activeTab === 'visualizations' && stats && (
        <div className="space-y-6">
          {/* Row 1: Income Distribution & Expense Distribution */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                1. Monthly Income Distribution (INR)
              </h2>
              <p className="text-[11px] text-[#94A3B8]">Record count by monthly income bracket</p>
              <div className="mt-4 h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.incomeDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="range" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#080F1C', borderColor: 'rgba(212,175,55,0.3)', borderRadius: 8 }}
                    />
                    <Bar dataKey="count" name="Records" fill="#D4AF37" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                2. Monthly Expense Distribution (INR)
              </h2>
              <p className="text-[11px] text-[#94A3B8]">Total monthly outflow across filtered records</p>
              <div className="mt-4 h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.expenseDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="range" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#080F1C', borderColor: 'rgba(212,175,55,0.3)', borderRadius: 8 }}
                    />
                    <Bar dataKey="count" name="Records" fill="#FF9933" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 2: Average Savings by Year (2021-2026) & Expense Category Averages */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5 lg:col-span-7">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                3. Yearly Income, Expenses & Average Savings Trend (2021–2026)
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Computed from standardized <code className="font-mono text-[#D4AF37]">year</code> column
              </p>
              <div className="mt-4 h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.savingsByYear}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="year" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#94A3B8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#080F1C', borderColor: 'rgba(212,175,55,0.3)', borderRadius: 8 }}
                      formatter={(val: unknown) => formatINR(Number(val))}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="avgIncome" name="Avg Income" stroke="#D4AF37" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="avgExpenses" name="Avg Expenses" stroke="#FF9933" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="avgSavings" name="Avg Savings" stroke="#10B981" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5 lg:col-span-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                4. Expense Category Averages (SpendSmart Base)
              </h2>
              <p className="text-[11px] text-[#94A3B8]">Rent, EMI, Groceries, Transport, Entertainment, Utilities</p>
              <div className="mt-4 h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.expenseCategories} layout="vertical" margin={{ left: 14 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis
                      type="number"
                      stroke="#94A3B8"
                      fontSize={11}
                      tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                    />
                    <YAxis type="category" dataKey="category" stroke="#F8FAFC" fontSize={11} width={86} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#080F1C', borderColor: 'rgba(212,175,55,0.3)', borderRadius: 8 }}
                      formatter={(val: unknown) => formatINR(Number(val))}
                    />
                    <Bar dataKey="avgAmount" name="Monthly Avg" fill="#38BDF8" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 3: Employment, Customer Segmentation, Loan Risk Category */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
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
                    <Tooltip
                      contentStyle={{ backgroundColor: '#080F1C', borderColor: 'rgba(212,175,55,0.3)', borderRadius: 8 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                6. Financial AI Customer Segmentation
              </h2>
              <div className="mt-3 h-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.customerSegmentDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#080F1C', borderColor: 'rgba(212,175,55,0.3)', borderRadius: 8 }}
                    />
                    <Bar dataKey="count" name="Records" radius={[4, 4, 0, 0]}>
                      {stats.customerSegmentDistribution.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                7. Loan Risk Category Distribution
              </h2>
              <div className="mt-3 h-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.loanRiskCategoryDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#080F1C', borderColor: 'rgba(212,175,55,0.3)', borderRadius: 8 }}
                    />
                    <Bar dataKey="count" name="Records" radius={[4, 4, 0, 0]}>
                      {stats.loanRiskCategoryDistribution.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            entry.name.includes('Low')
                              ? '#10B981'
                              : entry.name.includes('High')
                                ? '#EF4444'
                                : '#FF9933'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 4: Fraud Flag, Financial Crisis Flag, Loan Approval Status (Historical Labels) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                8. Fraud Flag Distribution (Class Imbalance)
              </h2>
              <p className="text-[11px] text-[#94A3B8]">Historical customer-period label</p>
              <div className="mt-3 space-y-3">
                {stats.fraudFlagDistribution.map((d) => (
                  <div key={d.name}>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F8FAFC]">{d.name}</span>
                      <span className="font-mono text-[#94A3B8] tabular-nums">
                        {d.count.toLocaleString('en-IN')} ({d.sharePct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full rounded bg-[#080F1C]">
                      <div
                        className={`h-2 rounded ${d.name.includes('(1)') ? 'bg-[#FF9933]' : 'bg-[#10B981]'}`}
                        style={{ width: `${Math.max(2, d.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                9. Financial Crisis Flag Distribution
              </h2>
              <p className="text-[11px] text-[#94A3B8]">Historical distress indicator (imbalanced)</p>
              <div className="mt-3 space-y-3">
                {stats.crisisFlagDistribution.map((d) => (
                  <div key={d.name}>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F8FAFC]">{d.name}</span>
                      <span className="font-mono text-[#94A3B8] tabular-nums">
                        {d.count.toLocaleString('en-IN')} ({d.sharePct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full rounded bg-[#080F1C]">
                      <div
                        className={`h-2 rounded ${d.name.includes('(1)') ? 'bg-red-500' : 'bg-[#10B981]'}`}
                        style={{ width: `${Math.max(2, d.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                10. Loan Approval Status Distribution
              </h2>
              <p className="text-[11px] text-[#94A3B8]">Historical underwriting outcome label</p>
              <div className="mt-3 space-y-3">
                {stats.loanApprovalDistribution.map((d) => (
                  <div key={d.name}>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F8FAFC]">{d.name}</span>
                      <span className="font-mono text-[#94A3B8] tabular-nums">
                        {d.count.toLocaleString('en-IN')} ({d.sharePct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full rounded bg-[#080F1C]">
                      <div
                        className={`h-2 rounded ${d.name.includes('Approved (1)') ? 'bg-[#10B981]' : 'bg-[#D4AF37]'}`}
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
          {/* Real Trained Model Evaluation Table */}
          {modelEval && (
            <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Real Held-Out Model Evaluations (Computed Directly on 1,800 Records)
              </h2>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Classification evaluated on unseen 60-customer grouped holdout (360 rows); regression/forecasting evaluated on chronological 2025–2026 holdout (600 rows).
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                      <th className="py-2.5 font-medium">AI Service</th>
                      <th className="py-2.5 font-medium">Target / Task</th>
                      <th className="py-2.5 font-medium">Best Model</th>
                      <th className="py-2.5 text-right font-medium">Primary Metric</th>
                      <th className="py-2.5 text-right font-medium">Secondary Metrics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                    <tr>
                      <td className="py-3 font-sans font-semibold text-[#F8FAFC]">LoanPredict AI</td>
                      <td className="py-3 font-sans text-[#94A3B8]">loan_approval_status (leakage-free)</td>
                      <td className="py-3 font-sans text-[#10B981]">Random Forest</td>
                      <td className="py-3 text-right text-[#10B981]">
                        ROC-AUC {modelEval.loanpredict?.approval.randomForest.rocAuc}
                      </td>
                      <td className="py-3 text-right text-[#94A3B8]">
                        F1 {modelEval.loanpredict?.approval.randomForest.f1} · Acc{' '}
                        {((modelEval.loanpredict?.approval.randomForest.accuracy ?? 0) * 100).toFixed(1)}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-semibold text-[#F8FAFC]">Financial Crisis AI</td>
                      <td className="py-3 font-sans text-[#94A3B8]">financial_crisis_flag (5.06% pos)</td>
                      <td className="py-3 font-sans text-[#FF9933]">Gradient Boosted Trees</td>
                      <td className="py-3 text-right text-[#FF9933]">
                        ROC-AUC {modelEval.crisis?.xgboost.rocAuc}
                      </td>
                      <td className="py-3 text-right text-[#94A3B8]">
                        PR-AUC {modelEval.crisis?.xgboost.prAuc} · F1 {modelEval.crisis?.xgboost.f1}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-semibold text-[#F8FAFC]">SpendSmart AI</td>
                      <td className="py-3 font-sans text-[#94A3B8]">Next-year expense forecast + K-Means</td>
                      <td className="py-3 font-sans text-[#38BDF8]">Linear Regression</td>
                      <td className="py-3 text-right text-[#38BDF8]">
                        R² {modelEval.spendsmart?.forecast.linearRegression.r2}
                      </td>
                      <td className="py-3 text-right text-[#94A3B8]">
                        MAE {formatINR(modelEval.spendsmart?.forecast.linearRegression.mae ?? 0)} · Sil{' '}
                        {modelEval.spendsmart?.silhouetteScore}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-semibold text-[#F8FAFC]">WealthWise AI</td>
                      <td className="py-3 font-sans text-[#94A3B8]">Balance regression + K-Means (k=4)</td>
                      <td className="py-3 font-sans text-[#D4AF37]">Linear Reg + K-Means</td>
                      <td className="py-3 text-right text-[#D4AF37]">
                        R² {modelEval.wealthwise?.regression.linearRegression.r2}
                      </td>
                      <td className="py-3 text-right text-[#94A3B8]">
                        Silhouette {modelEval.wealthwise?.silhouetteScore}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 font-sans font-semibold text-[#F8FAFC]">FinGuard AI</td>
                      <td className="py-3 font-sans text-[#94A3B8]">fraud_flag (customer-period, 2.67%)</td>
                      <td className="py-3 font-sans text-[#94A3B8]">Random Forest / LR</td>
                      <td className="py-3 text-right text-[#94A3B8]">
                        ROC-AUC {modelEval.finguard?.randomForest.rocAuc}
                      </td>
                      <td className="py-3 text-right text-[#94A3B8]">
                        Requires tx-level event feed for production fraud precision
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Data Quality & Target Leakage Cards */}
          {quality && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#F8FAFC]">
                  <FileCheck2 className="h-4 w-4 text-[#10B981]" />
                  Data Quality & Structural Integrity
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-lg bg-[#080F1C] p-3">
                    <div className="text-[#94A3B8]">Missing Values</div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#10B981]">
                      {quality.integrityChecks?.missingValues ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#080F1C] p-3">
                    <div className="text-[#94A3B8]">Exact Duplicates</div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#10B981]">
                      {quality.integrityChecks?.exactDuplicateRows ?? 0}
                    </div>
                  </div>
                </div>
                <ul className="space-y-2 text-[#94A3B8]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                    <span>
                      Time column renamed <code className="font-mono text-[#F8FAFC]">month</code> →{' '}
                      <code className="font-mono text-[#F8FAFC]">year</code> covering{' '}
                      {quality.structure?.yearsCovered?.join(', ')}.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                    <span>
                      Expense sum check vs <code className="font-mono text-[#F8FAFC]">total_monthly_expenses</code>:{' '}
                      <strong className="text-[#F8FAFC]">
                        {quality.calculationConsistency?.expenseSumVsTotalExpenses?.status ?? 'Verified'}
                      </strong>{' '}
                      (max diff ₹{quality.calculationConsistency?.expenseSumVsTotalExpenses?.maxAbsDiffInr ?? 0}).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                    <span>{quality.calculationConsistency?.discretionaryVsEntertainment?.note}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                    <span>{quality.calculationConsistency?.ratioDenominatorAudit?.finding}</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#F8FAFC]">
                  <AlertTriangle className="h-4 w-4 text-[#FF9933]" />
                  Target Leakage & Split Discipline Audit
                </div>
                {quality.targetLeakageAudit && (
                  <div className="rounded-lg border border-[#FF9933]/25 bg-[#080F1C] p-3.5 space-y-1.5">
                    <div className="font-semibold text-[#FF9933]">
                      Detected Correlation: corr(loan_risk_score, loan_approval_status) ={' '}
                      <span className="font-mono">
                        {quality.targetLeakageAudit.loanRiskScoreVsLoanApprovalCorr}
                      </span>
                    </div>
                    <p className="text-[#94A3B8] leading-relaxed">
                      {quality.targetLeakageAudit.mitigation}
                    </p>
                  </div>
                )}
                <div className="space-y-2 text-[#94A3B8]">
                  <div>
                    <span className="font-semibold text-[#F8FAFC]">Customer-Grouped Split: </span>
                    {quality.splitStrategy?.customerGrouped?.method} —{' '}
                    {quality.splitStrategy?.customerGrouped?.trainCustomers} train customers (
                    {quality.splitStrategy?.customerGrouped?.trainRows} rows) /{' '}
                    {quality.splitStrategy?.customerGrouped?.testCustomers} unseen test customers (
                    {quality.splitStrategy?.customerGrouped?.testRows} rows).
                  </div>
                  <div>
                    <span className="font-semibold text-[#F8FAFC]">Chronological Split: </span>
                    {quality.splitStrategy?.chronological?.method} —{' '}
                    {quality.splitStrategy?.chronological?.trainRows} train rows /{' '}
                    {quality.splitStrategy?.chronological?.testRows} test rows.
                  </div>
                  <div>
                    <span className="font-semibold text-[#F8FAFC]">PII Protection: </span>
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
          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#D4AF37]" />
                <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Anonymized Customer Profiles ({totalCustomers} matched)
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-white/[0.1] px-2.5 py-1 text-[#94A3B8] disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="font-mono text-[#F8FAFC]">Page {page}</span>
                <button
                  type="button"
                  disabled={page * 20 >= totalCustomers}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-white/[0.1] px-2.5 py-1 text-[#94A3B8] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                    <th className="py-2 font-medium">Alias</th>
                    <th className="py-2 font-medium">Profile</th>
                    <th className="py-2 text-right font-medium">Income</th>
                    <th className="py-2 text-right font-medium">Credit</th>
                    <th className="py-2 text-right font-medium">Segment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {customers.map((c) => (
                    <tr
                      key={c.customerId}
                      onClick={() => setSelectedCustomer(c)}
                      className={`cursor-pointer hover:bg-white/[0.04] ${
                        selectedCustomer?.customerId === c.customerId ? 'bg-[#152238]' : ''
                      }`}
                    >
                      <td className="py-2.5 font-mono font-semibold text-[#D4AF37]">
                        {c.customerAlias}
                      </td>
                      <td className="py-2.5 text-[#94A3B8]">
                        Age {c.age} · {c.employmentType.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                        {formatINR(c.monthlyIncome)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-[#10B981] tabular-nums">
                        {c.creditScore}
                      </td>
                      <td className="py-2.5 text-right text-[#F8FAFC]">{c.latestSegment}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-5 lg:col-span-5">
            {selectedCustomer ? (
              <div className="space-y-4">
                <div className="border-b border-white/[0.08] pb-3">
                  <div className="font-mono text-lg font-bold text-[#D4AF37]">
                    {selectedCustomer.customerAlias}
                  </div>
                  <div className="text-xs text-[#94A3B8]">
                    Age {selectedCustomer.age} · {selectedCustomer.employmentType.replace('_', ' ')} ·{' '}
                    {selectedCustomer.dependents} dependents · Credit Score{' '}
                    {selectedCustomer.creditScore}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-[#080F1C] p-3">
                    <div className="text-[#94A3B8]">Latest Balance</div>
                    <div className="mt-1 font-mono text-base font-bold text-[#F8FAFC]">
                      {formatINR(selectedCustomer.latestBalance)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#080F1C] p-3">
                    <div className="text-[#94A3B8]">Avg Savings Rate</div>
                    <div className="mt-1 font-mono text-base font-bold text-[#10B981]">
                      {selectedCustomer.avgSavingsRatePct}%
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#F8FAFC]">
                    2021–2026 Multi-Year Financial Trajectory
                  </h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-[#94A3B8]">
                          <th className="py-1.5">Year</th>
                          <th className="py-1.5 text-right">Expenses</th>
                          <th className="py-1.5 text-right">Savings</th>
                          <th className="py-1.5 text-right">Flags</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                        {selectedCustomer.yearlyHistory.map((h) => (
                          <tr key={h.year}>
                            <td className="py-1.5 text-[#F8FAFC]">{h.year}</td>
                            <td className="py-1.5 text-right text-[#FF9933]">
                              {formatINR(h.totalMonthlyExpenses)}
                            </td>
                            <td className="py-1.5 text-right text-[#10B981]">
                              {formatINR(h.monthlySavings)}
                            </td>
                            <td className="py-1.5 text-right font-sans text-[#94A3B8]">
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
              <div className="py-12 text-center text-xs text-[#94A3B8]">
                Select an anonymized customer row to inspect their 6-year trajectory.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: VERSIONED CSV DATASET UPLOAD */}
      {activeTab === 'upload' && (
        <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 max-w-2xl space-y-4">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#FF9933]" />
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              Upload Versioned Financial CSV Dataset
            </h2>
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Upload an updated BharatFin-schema CSV (up to 10,000 rows). The backend validates all
            required financial columns, automatically standardizes <code className="font-mono text-[#D4AF37]">month</code>{' '}
            to <code className="font-mono text-[#D4AF37]">year</code>, anonymizes personal names, and stores a new
            version in PostgreSQL without overwriting the original primary dataset.
          </p>

          <div>
            <label className="block text-xs text-[#94A3B8]">Optional Version Tag (e.g., v2.0-2027)</label>
            <input
              type="text"
              value={uploadTag}
              onChange={(e) => setUploadTag(e.target.value)}
              placeholder="v2.0-custom"
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-xs text-[#F8FAFC]"
            />
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.18] bg-[#080F1C] px-6 py-8 text-center hover:border-[#FF9933] transition-colors">
            <Upload className="h-6 w-6 text-[#D4AF37]" />
            <span className="mt-2 text-xs font-semibold text-[#F8FAFC]">
              {uploading ? 'Validating & Persisting to PostgreSQL...' : 'Choose CSV File to Upload'}
            </span>
            <span className="mt-1 text-[11px] text-[#94A3B8]">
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
            <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-3 text-xs text-[#10B981]">
              {uploadNotice}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
