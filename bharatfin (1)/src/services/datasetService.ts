import fs from 'fs';
import path from 'path';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { datasetRecords, datasetVersions } from '../db/schema.ts';
import trainedModels from '../data/trainedModels.json' with { type: 'json' };

const PROCESSED_CSV_PATH = path.resolve(
  'machine_learning/datasets/processed/bharatfin_processed_dataset.csv'
);
const QUALITY_REPORT_PATH = path.resolve(
  'machine_learning/datasets/dataset_documentation/data_quality_report.json'
);

export interface DatasetFilter {
  year?: number;
  customerId?: number;
  employmentType?: string;
  segment?: string;
  loanRiskCategory?: string;
  versionId?: number;
}

export interface ParsedDatasetRow {
  customerId: number;
  customerAlias: string;
  age: number;
  employmentType: string;
  dependents: number;
  year: number;
  monthlyIncome: number;
  creditScore: number;
  monthlySavings: number;
  accountBalance: number;
  loanEmi: number;
  rent: number;
  groceries: number;
  transport: number;
  utilities: number;
  entertainment: number;
  totalMonthlyExpenses: number;
  discretionarySpending: number;
  transactionsPerMonth: number;
  avgTransactionAmount: number;
  fraudFlag: number;
  financialCrisisFlag: number;
  emiToIncome: number;
  savingsRate: number;
  balanceToIncome: number;
  loanApprovalStatus: number;
  loanRiskScore: number;
  loanRiskCategory: string;
  customerSegment: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseFinancialCsv(csvText: string): {
  rows: ParsedDatasetRow[];
  renamedFromMonth: boolean;
  missingValues: number;
  duplicateRows: number;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must contain a header row and at least one data record.');
  }

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const timeCol = header.includes('year') ? 'year' : header.includes('month') ? 'month' : null;
  if (!timeCol) {
    throw new Error('CSV is missing required time column ("year" or "month").');
  }

  const requiredBase = [
    'customer_id',
    'age',
    'employment_type',
    'monthly_income',
    'credit_score',
    'dependents',
    'rent',
    'groceries',
    'transport',
    'utilities',
    'entertainment',
    'loan_emi',
    'monthly_savings',
    'account_balance',
    'transactions_per_month',
    'avg_transaction_amount',
    'fraud_flag',
    'financial_crisis_flag',
    'emi_to_income',
    'savings_rate',
    'balance_to_income',
    'total_monthly_expenses',
    'discretionary_spending',
    'loan_approval_status',
    'loan_risk_score',
    'loan_risk_category',
    'financial_ai_customer_segment',
  ];

  const missing = requiredBase.filter((c) => !header.includes(c));
  if (missing.length > 0) {
    throw new Error(`CSV is missing required columns: ${missing.slice(0, 6).join(', ')}`);
  }

  let missingValues = 0;
  let duplicateRows = 0;
  const seenLines = new Set<string>();
  const rows: ParsedDatasetRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (seenLines.has(line)) duplicateRows++;
    seenLines.add(line);

    const cols = parseCsvLine(line);
    if (cols.length !== header.length) continue;

    const get = (name: string) => cols[header.indexOf(name)] ?? '';
    for (const col of requiredBase) {
      const val = get(col);
      if (val === '' || val.toLowerCase() === 'nan' || val.toLowerCase() === 'null') {
        missingValues++;
      }
    }

    const customerId = Math.round(Number(get('customer_id')));
    const yearVal = Math.round(Number(get(timeCol)));
    if (!Number.isFinite(customerId) || !Number.isFinite(yearVal)) continue;

    // Anonymize PII: never store or expose raw personal names in public/analytical dataset tables
    const customerAlias = `CUST-${String(customerId).padStart(3, '0')}`;

    rows.push({
      customerId,
      customerAlias,
      age: Math.round(Number(get('age')) || 0),
      employmentType: get('employment_type') || 'salaried',
      dependents: Math.round(Number(get('dependents')) || 0),
      year: yearVal,
      monthlyIncome: Number(get('monthly_income')) || 0,
      creditScore: Number(get('credit_score')) || 0,
      monthlySavings: Number(get('monthly_savings')) || 0,
      accountBalance: Number(get('account_balance')) || 0,
      loanEmi: Number(get('loan_emi')) || 0,
      rent: Number(get('rent')) || 0,
      groceries: Number(get('groceries')) || 0,
      transport: Number(get('transport')) || 0,
      utilities: Number(get('utilities')) || 0,
      entertainment: Number(get('entertainment')) || 0,
      totalMonthlyExpenses: Number(get('total_monthly_expenses')) || 0,
      discretionarySpending: Number(get('discretionary_spending')) || 0,
      transactionsPerMonth: Math.round(Number(get('transactions_per_month')) || 0),
      avgTransactionAmount: Number(get('avg_transaction_amount')) || 0,
      fraudFlag: Number(get('fraud_flag')) >= 1 ? 1 : 0,
      financialCrisisFlag: Number(get('financial_crisis_flag')) >= 1 ? 1 : 0,
      emiToIncome: Number(get('emi_to_income')) || 0,
      savingsRate: Number(get('savings_rate')) || 0,
      balanceToIncome: Number(get('balance_to_income')) || 0,
      loanApprovalStatus: Number(get('loan_approval_status')) >= 1 ? 1 : 0,
      loanRiskScore: Number(get('loan_risk_score')) || 0,
      loanRiskCategory: get('loan_risk_category') || 'Medium Risk',
      customerSegment: get('financial_ai_customer_segment') || 'Balanced Saver',
    });
  }

  if (rows.length === 0) {
    throw new Error('No valid financial records could be parsed from CSV.');
  }

  return {
    rows,
    renamedFromMonth: timeCol === 'month',
    missingValues,
    duplicateRows,
  };
}

let seedPromise: Promise<number> | null = null;

export async function ensurePrimaryDatasetLoaded(): Promise<number> {
  const active = await db
    .select()
    .from(datasetVersions)
    .where(eq(datasetVersions.isActive, true))
    .orderBy(desc(datasetVersions.createdAt))
    .limit(1);

  if (active.length > 0) {
    return active[0].id;
  }

  if (!seedPromise) {
    seedPromise = (async () => {
      const existing = await db
        .select()
        .from(datasetVersions)
        .orderBy(desc(datasetVersions.createdAt))
        .limit(1);
      if (existing.length > 0) return existing[0].id;

      const csvText = fs.readFileSync(PROCESSED_CSV_PATH, 'utf-8');
      const parsed = parseFinancialCsv(csvText);
      const uniqueCust = new Set(parsed.rows.map((r) => r.customerId));
      const years = parsed.rows.map((r) => r.year);

      let qualitySummary: Record<string, unknown> = {
        missingValues: parsed.missingValues,
        duplicateRows: parsed.duplicateRows,
        renamedMonthToYear: true,
      };
      if (fs.existsSync(QUALITY_REPORT_PATH)) {
        qualitySummary = JSON.parse(fs.readFileSync(QUALITY_REPORT_PATH, 'utf-8'));
      }

      const [created] = await db
        .insert(datasetVersions)
        .values({
          versionTag: 'v1.0-primary',
          fileName: 'Financial_AI_Final_Dataset_300_People.csv',
          uploadedByUid: 'system',
          rowCount: parsed.rows.length,
          customerCount: uniqueCust.size,
          yearMin: Math.min(...years),
          yearMax: Math.max(...years),
          isActive: true,
          isDevelopmentDataset: true,
          qualitySummary,
        })
        .returning();

      const CHUNK_SIZE = 300;
      for (let i = 0; i < parsed.rows.length; i += CHUNK_SIZE) {
        const chunk = parsed.rows.slice(i, i + CHUNK_SIZE).map((r) => ({
          versionId: created.id,
          ...r,
        }));
        await db.insert(datasetRecords).values(chunk);
      }

      return created.id;
    })().finally(() => {
      seedPromise = null;
    });
  }

  return seedPromise;
}

async function fetchFilteredRecords(filter: DatasetFilter = {}) {
  const versionId = filter.versionId ?? (await ensurePrimaryDatasetLoaded());
  const conditions = [eq(datasetRecords.versionId, versionId)];

  if (filter.year !== undefined) conditions.push(eq(datasetRecords.year, filter.year));
  if (filter.customerId !== undefined) conditions.push(eq(datasetRecords.customerId, filter.customerId));
  if (filter.employmentType && filter.employmentType !== 'all') {
    conditions.push(eq(datasetRecords.employmentType, filter.employmentType));
  }
  if (filter.segment && filter.segment !== 'all') {
    conditions.push(eq(datasetRecords.customerSegment, filter.segment));
  }
  if (filter.loanRiskCategory && filter.loanRiskCategory !== 'all') {
    conditions.push(eq(datasetRecords.loanRiskCategory, filter.loanRiskCategory));
  }

  const [versionRows, rows] = await Promise.all([
    db.select().from(datasetVersions).where(eq(datasetVersions.id, versionId)).limit(1),
    db
      .select()
      .from(datasetRecords)
      .where(and(...conditions)),
  ]);

  return { version: versionRows[0], rows };
}

function round(val: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

function buildHistogram(values: number[], buckets: Array<{ label: string; min: number; max: number }>) {
  return buckets.map((b) => ({
    range: b.label,
    count: values.filter((v) => v >= b.min && v < b.max).length,
  }));
}

export async function getDatasetSummary(filter: DatasetFilter = {}) {
  const { version, rows } = await fetchFilteredRecords(filter);
  const allVersions = await db
    .select({
      id: datasetVersions.id,
      versionTag: datasetVersions.versionTag,
      fileName: datasetVersions.fileName,
      rowCount: datasetVersions.rowCount,
      customerCount: datasetVersions.customerCount,
      yearMin: datasetVersions.yearMin,
      yearMax: datasetVersions.yearMax,
      isActive: datasetVersions.isActive,
      createdAt: datasetVersions.createdAt,
    })
    .from(datasetVersions)
    .orderBy(desc(datasetVersions.createdAt))
    .limit(10);

  const uniqueCustomers = new Set(rows.map((r) => r.customerId)).size;
  const n = Math.max(1, rows.length);

  const avgIncome = rows.reduce((s, r) => s + r.monthlyIncome, 0) / n;
  const avgExpenses = rows.reduce((s, r) => s + r.totalMonthlyExpenses, 0) / n;
  const avgSavings = rows.reduce((s, r) => s + r.monthlySavings, 0) / n;
  const avgBalance = rows.reduce((s, r) => s + r.accountBalance, 0) / n;
  const avgCreditScore = rows.reduce((s, r) => s + r.creditScore, 0) / n;
  const avgSavingsRatePct = (rows.reduce((s, r) => s + r.savingsRate, 0) / n) * 100;

  const fraudCount = rows.filter((r) => r.fraudFlag === 1).length;
  const crisisCount = rows.filter((r) => r.financialCrisisFlag === 1).length;
  const loanApprovedCount = rows.filter((r) => r.loanApprovalStatus === 1).length;

  return {
    version: version
      ? {
          id: version.id,
          versionTag: version.versionTag,
          fileName: version.fileName,
          rowCount: version.rowCount,
          customerCount: version.customerCount,
          yearMin: version.yearMin,
          yearMax: version.yearMax,
          isDevelopmentDataset: version.isDevelopmentDataset,
          createdAt: version.createdAt.toISOString(),
        }
      : null,
    availableVersions: allVersions.map((v) => ({
      ...v,
      createdAt: v.createdAt.toISOString(),
    })),
    filteredRowCount: rows.length,
    uniqueCustomers,
    averages: {
      monthlyIncome: Math.round(avgIncome),
      totalMonthlyExpenses: Math.round(avgExpenses),
      monthlySavings: Math.round(avgSavings),
      accountBalance: Math.round(avgBalance),
      creditScore: round(avgCreditScore, 1),
      savingsRatePct: round(avgSavingsRatePct, 1),
    },
    rates: {
      fraudRatePct: round((fraudCount / n) * 100, 2),
      crisisRatePct: round((crisisCount / n) * 100, 2),
      loanApprovalRatePct: round((loanApprovedCount / n) * 100, 2),
    },
    counts: {
      fraudPositive: fraudCount,
      fraudNegative: rows.length - fraudCount,
      crisisPositive: crisisCount,
      crisisNegative: rows.length - crisisCount,
      loanApproved: loanApprovedCount,
      loanRejected: rows.length - loanApprovedCount,
    },
    disclosure:
      'Development Dataset (Financial_AI_Final_Dataset_300_People.csv, 2021–2026). Historical labels are clearly separated from live ML model predictions. Customer names are anonymized for privacy.',
  };
}

export async function getDatasetYears(versionId?: number) {
  const { rows } = await fetchFilteredRecords({ versionId });
  const byYear = new Map<number, typeof rows>();
  for (const r of rows) {
    const arr = byYear.get(r.year) ?? [];
    arr.push(r);
    byYear.set(r.year, arr);
  }

  return Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, list]) => {
      const n = Math.max(1, list.length);
      return {
        year,
        records: list.length,
        uniqueCustomers: new Set(list.map((r) => r.customerId)).size,
        avgIncome: Math.round(list.reduce((s, r) => s + r.monthlyIncome, 0) / n),
        avgExpenses: Math.round(list.reduce((s, r) => s + r.totalMonthlyExpenses, 0) / n),
        avgSavings: Math.round(list.reduce((s, r) => s + r.monthlySavings, 0) / n),
        avgBalance: Math.round(list.reduce((s, r) => s + r.accountBalance, 0) / n),
        avgSavingsRatePct: round((list.reduce((s, r) => s + r.savingsRate, 0) / n) * 100, 1),
        fraudCases: list.filter((r) => r.fraudFlag === 1).length,
        crisisCases: list.filter((r) => r.financialCrisisFlag === 1).length,
        loanApprovalPct: round((list.filter((r) => r.loanApprovalStatus === 1).length / n) * 100, 1),
      };
    });
}

export async function getDatasetStatistics(filter: DatasetFilter = {}) {
  const { rows } = await fetchFilteredRecords(filter);

  const countGroup = (getter: (r: (typeof rows)[number]) => string) => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const k = getter(r);
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({
        name,
        count,
        sharePct: rows.length > 0 ? round((count / rows.length) * 100, 1) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  };

  const incomeDistribution = buildHistogram(
    rows.map((r) => r.monthlyIncome),
    [
      { label: '< ₹25K', min: 0, max: 25000 },
      { label: '₹25K–40K', min: 25000, max: 40000 },
      { label: '₹40K–60K', min: 40000, max: 60000 },
      { label: '₹60K–80K', min: 60000, max: 80000 },
      { label: '₹80K+', min: 80000, max: Infinity },
    ]
  );

  const expenseDistribution = buildHistogram(
    rows.map((r) => r.totalMonthlyExpenses),
    [
      { label: '< ₹20K', min: 0, max: 20000 },
      { label: '₹20K–35K', min: 20000, max: 35000 },
      { label: '₹35K–50K', min: 35000, max: 50000 },
      { label: '₹50K–65K', min: 50000, max: 65000 },
      { label: '₹65K+', min: 65000, max: Infinity },
    ]
  );

  const n = Math.max(1, rows.length);
  const expenseCategories = [
    { category: 'Rent', avgAmount: Math.round(rows.reduce((s, r) => s + r.rent, 0) / n) },
    { category: 'Loan EMI', avgAmount: Math.round(rows.reduce((s, r) => s + r.loanEmi, 0) / n) },
    { category: 'Groceries', avgAmount: Math.round(rows.reduce((s, r) => s + r.groceries, 0) / n) },
    { category: 'Transport', avgAmount: Math.round(rows.reduce((s, r) => s + r.transport, 0) / n) },
    { category: 'Entertainment', avgAmount: Math.round(rows.reduce((s, r) => s + r.entertainment, 0) / n) },
    { category: 'Utilities', avgAmount: Math.round(rows.reduce((s, r) => s + r.utilities, 0) / n) },
  ];

  const byYear = new Map<number, typeof rows>();
  for (const r of rows) {
    const arr = byYear.get(r.year) ?? [];
    arr.push(r);
    byYear.set(r.year, arr);
  }
  const savingsByYear = Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, list]) => {
      const cnt = Math.max(1, list.length);
      return {
        year,
        avgSavings: Math.round(list.reduce((s, r) => s + r.monthlySavings, 0) / cnt),
        avgIncome: Math.round(list.reduce((s, r) => s + r.monthlyIncome, 0) / cnt),
        avgExpenses: Math.round(list.reduce((s, r) => s + r.totalMonthlyExpenses, 0) / cnt),
        avgSavingsRatePct: round((list.reduce((s, r) => s + r.savingsRate, 0) / cnt) * 100, 1),
      };
    });

  return {
    totalFilteredRows: rows.length,
    uniqueCustomers: new Set(rows.map((r) => r.customerId)).size,
    incomeDistribution,
    expenseDistribution,
    expenseCategories,
    savingsByYear,
    employmentDistribution: countGroup((r) =>
      r.employmentType === 'self_employed'
        ? 'Self-Employed'
        : r.employmentType === 'business'
          ? 'Business'
          : 'Salaried'
    ),
    fraudFlagDistribution: [
      {
        name: 'No Fraud Flag (0)',
        count: rows.filter((r) => r.fraudFlag === 0).length,
        sharePct: rows.length ? round((rows.filter((r) => r.fraudFlag === 0).length / rows.length) * 100, 2) : 0,
      },
      {
        name: 'Fraud Flagged (1)',
        count: rows.filter((r) => r.fraudFlag === 1).length,
        sharePct: rows.length ? round((rows.filter((r) => r.fraudFlag === 1).length / rows.length) * 100, 2) : 0,
      },
    ],
    crisisFlagDistribution: [
      {
        name: 'Stable (0)',
        count: rows.filter((r) => r.financialCrisisFlag === 0).length,
        sharePct: rows.length
          ? round((rows.filter((r) => r.financialCrisisFlag === 0).length / rows.length) * 100, 2)
          : 0,
      },
      {
        name: 'Crisis Flagged (1)',
        count: rows.filter((r) => r.financialCrisisFlag === 1).length,
        sharePct: rows.length
          ? round((rows.filter((r) => r.financialCrisisFlag === 1).length / rows.length) * 100, 2)
          : 0,
      },
    ],
    loanApprovalDistribution: [
      {
        name: 'Approved (1)',
        count: rows.filter((r) => r.loanApprovalStatus === 1).length,
        sharePct: rows.length
          ? round((rows.filter((r) => r.loanApprovalStatus === 1).length / rows.length) * 100, 2)
          : 0,
      },
      {
        name: 'Not Approved (0)',
        count: rows.filter((r) => r.loanApprovalStatus === 0).length,
        sharePct: rows.length
          ? round((rows.filter((r) => r.loanApprovalStatus === 0).length / rows.length) * 100, 2)
          : 0,
      },
    ],
    loanRiskCategoryDistribution: countGroup((r) => r.loanRiskCategory),
    customerSegmentDistribution: countGroup((r) => r.customerSegment),
    modelEvaluations: {
      metadata: trainedModels.metadata,
      finguard: trainedModels.finguard.metrics,
      wealthwise: {
        regression: trainedModels.wealthwise.regressionMetrics,
        silhouetteScore: trainedModels.wealthwise.segmentation.silhouetteScore,
      },
      spendsmart: {
        forecast: trainedModels.spendsmart.forecastMetrics,
        silhouetteScore: trainedModels.spendsmart.segmentation.silhouetteScore,
      },
      loanpredict: {
        approval: trainedModels.loanpredict.metrics,
        riskCategoryMulticlass: trainedModels.loanpredict.riskCategoryMulticlass,
      },
      crisis: trainedModels.crisis.metrics,
    },
  };
}

export async function getDatasetCustomers(
  filter: DatasetFilter & { page?: number; pageSize?: number } = {}
) {
  const { rows } = await fetchFilteredRecords(filter);
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filter.pageSize ?? 25));

  // Aggregate per anonymized customer (never expose PII names)
  const grouped = new Map<number, typeof rows>();
  for (const r of rows) {
    const arr = grouped.get(r.customerId) ?? [];
    arr.push(r);
    grouped.set(r.customerId, arr);
  }

  const summaries = Array.from(grouped.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([customerId, list]) => {
      const latest = [...list].sort((a, b) => b.year - a.year)[0];
      const n = list.length;
      return {
        customerId,
        customerAlias: latest.customerAlias,
        age: latest.age,
        employmentType: latest.employmentType,
        dependents: latest.dependents,
        recordsCount: n,
        latestYear: latest.year,
        monthlyIncome: Math.round(latest.monthlyIncome),
        creditScore: round(latest.creditScore, 1),
        avgExpenses: Math.round(list.reduce((s, r) => s + r.totalMonthlyExpenses, 0) / n),
        avgSavings: Math.round(list.reduce((s, r) => s + r.monthlySavings, 0) / n),
        latestBalance: Math.round(latest.accountBalance),
        avgSavingsRatePct: round((list.reduce((s, r) => s + r.savingsRate, 0) / n) * 100, 1),
        fraudFlagsCount: list.filter((r) => r.fraudFlag === 1).length,
        crisisFlagsCount: list.filter((r) => r.financialCrisisFlag === 1).length,
        latestLoanRiskCategory: latest.loanRiskCategory,
        latestLoanApproval: latest.loanApprovalStatus,
        latestSegment: latest.customerSegment,
        yearlyHistory: [...list]
          .sort((a, b) => a.year - b.year)
          .map((r) => ({
            year: r.year,
            monthlyIncome: Math.round(r.monthlyIncome),
            totalMonthlyExpenses: Math.round(r.totalMonthlyExpenses),
            monthlySavings: Math.round(r.monthlySavings),
            accountBalance: Math.round(r.accountBalance),
            loanEmi: Math.round(r.loanEmi),
            savingsRatePct: round(r.savingsRate * 100, 1),
            fraudFlag: r.fraudFlag,
            financialCrisisFlag: r.financialCrisisFlag,
            loanApprovalStatus: r.loanApprovalStatus,
            loanRiskCategory: r.loanRiskCategory,
            customerSegment: r.customerSegment,
          })),
      };
    });

  const start = (page - 1) * pageSize;
  return {
    totalCustomers: summaries.length,
    page,
    pageSize,
    customers: summaries.slice(start, start + pageSize),
  };
}

export async function getDatasetQualityReport(versionId?: number) {
  const activeId = versionId ?? (await ensurePrimaryDatasetLoaded());
  const versionRows = await db
    .select()
    .from(datasetVersions)
    .where(eq(datasetVersions.id, activeId))
    .limit(1);

  if (versionRows.length > 0 && versionRows[0].qualitySummary) {
    return versionRows[0].qualitySummary;
  }
  if (fs.existsSync(QUALITY_REPORT_PATH)) {
    return JSON.parse(fs.readFileSync(QUALITY_REPORT_PATH, 'utf-8'));
  }
  return { status: 'Unavailable' };
}

export async function uploadNewDatasetVersion(params: {
  fileName: string;
  csvText: string;
  uploadedByUid: string;
  versionTag?: string;
}) {
  const parsed = parseFinancialCsv(params.csvText);
  if (parsed.rows.length > 10000) {
    throw new Error('Dataset upload limit exceeded (maximum 10,000 rows per upload).');
  }

  const uniqueCustomers = new Set(parsed.rows.map((r) => r.customerId));
  const years = parsed.rows.map((r) => r.year);
  const tag =
    params.versionTag?.trim() ||
    `v-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-4)}`;

  const qualitySummary = {
    datasetName: params.fileName,
    environmentLabel: 'Uploaded Custom Dataset',
    generatedAt: new Date().toISOString(),
    structure: {
      totalRows: parsed.rows.length,
      uniqueCustomers: uniqueCustomers.size,
      yearsCovered: Array.from(new Set(years)).sort((a, b) => a - b),
      renamedTimeColumn: parsed.renamedFromMonth ? { from: 'month', to: 'year' } : null,
    },
    integrityChecks: {
      missingValues: parsed.missingValues,
      exactDuplicateRows: parsed.duplicateRows,
      piiExcludedFromTraining: ['customer_id', 'name'],
      rawDatasetUntouched: true,
    },
  };

  // Mark previous active versions inactive so the newly uploaded version becomes active
  await db.update(datasetVersions).set({ isActive: false }).where(eq(datasetVersions.isActive, true));

  const [created] = await db
    .insert(datasetVersions)
    .values({
      versionTag: tag,
      fileName: params.fileName,
      uploadedByUid: params.uploadedByUid,
      rowCount: parsed.rows.length,
      customerCount: uniqueCustomers.size,
      yearMin: Math.min(...years),
      yearMax: Math.max(...years),
      isActive: true,
      isDevelopmentDataset: false,
      qualitySummary,
    })
    .returning();

  const CHUNK_SIZE = 300;
  for (let i = 0; i < parsed.rows.length; i += CHUNK_SIZE) {
    const chunk = parsed.rows.slice(i, i + CHUNK_SIZE).map((r) => ({
      versionId: created.id,
      ...r,
    }));
    await db.insert(datasetRecords).values(chunk);
  }

  return {
    id: created.id,
    versionTag: created.versionTag,
    fileName: created.fileName,
    rowCount: created.rowCount,
    customerCount: created.customerCount,
    yearMin: created.yearMin,
    yearMax: created.yearMax,
    renamedFromMonth: parsed.renamedFromMonth,
    createdAt: created.createdAt.toISOString(),
  };
}
