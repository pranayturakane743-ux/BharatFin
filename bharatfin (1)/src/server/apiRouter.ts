import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  aiInsights,
  alertNotifications,
  alertPreferences,
  budgets,
  crisisAssessments,
  fraudPredictions,
  investmentHoldings,
  loanAssessments,
  reports,
  transactions,
  users,
} from '../db/schema.ts';
import { recordAuditLog } from '../db/users.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { FINGUARD_BENCHMARK_METRICS, runFinGuardPrediction } from '../services/ai/finguard.ts';
import { runWealthWiseAnalysis } from '../services/ai/wealthwise.ts';
import { autoCategorizeExpense, runSpendSmartAnalysis } from '../services/ai/spendsmart.ts';
import {
  calculateEmi,
  LOANPREDICT_BENCHMARK_METRICS,
  runLoanPredictAssessment,
} from '../services/ai/loanpredict.ts';
import { runFinancialCrisisAssessment } from '../services/ai/crisis.ts';
import {
  getDatasetCustomers,
  getDatasetQualityReport,
  getDatasetStatistics,
  getDatasetSummary,
  getDatasetYears,
  uploadNewDatasetVersion,
  type DatasetFilter,
} from '../services/datasetService.ts';
import { generateFinancialAssistantReply } from '../services/gemini.ts';
import { runLiveAiReliabilityAudit } from '../services/reliabilityAudit.ts';
import {
  getPythonEngine,
  postPythonEngine,
  type PythonEngineStatus,
} from './pythonBridge.ts';
import {
  dispatchTestBudgetAlert,
  evaluateAndDispatchBudgetAlerts,
  getAlertProviderStatus,
  getOrCreateAlertPreferences,
} from '../services/alertDispatcher.ts';
import type {
  CrisisAssessmentResult,
  DashboardSummary,
  FraudPredictionResult,
  InvestmentHolding,
  LoanAssessmentResult,
  SpendAnalysisResult,
  TransactionRecord,
  WealthForecastResult,
} from '../types/bharatfin.ts';

export const apiRouter = Router();

const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down briefly.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 18,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI assistant rate limit reached. Please wait a minute.' },
});

const alertDispatchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Alert dispatch rate limit reached. Please wait a minute before sending more alerts.' },
});

apiRouter.use(generalLimiter);

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'bharatfin-api' });
});

apiRouter.get('/python/status', async (_req, res) => {
  const status = await getPythonEngine<PythonEngineStatus>('/health');
  if (!status) {
    return res.status(503).json({
      status: 'unavailable',
      service: 'bharatfin-python-engine',
      runtime: 'Python 3.11',
      loadedRecords: 0,
      loadedModels: 0,
    });
  }
  return res.json(status);
});

apiRouter.get('/python/dataset-insights', async (_req, res) => {
  const insights = await getPythonEngine<Record<string, unknown>>('/dataset/insights');
  if (!insights) {
    return res.status(503).json({ error: 'Python analytics service is starting up. Please retry shortly.' });
  }
  return res.json(insights);
});

// Public EMI calculator utility for landing preview & tools (Python 3.11 primary)
const emiSchema = z.object({
  principal: z.number().min(10000).max(500000000),
  annualRatePct: z.number().min(1).max(36),
  tenureMonths: z.number().int().min(3).max(480),
});

apiRouter.post('/loan/emi-calculator', async (req, res) => {
  const parsed = emiSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid EMI input values.', details: parsed.error.flatten() });
  }
  const pyResult = await postPythonEngine<Record<string, unknown>>('/calculate/emi', parsed.data);
  if (pyResult) {
    return res.json(pyResult);
  }
  const { principal, annualRatePct, tenureMonths } = parsed.data;
  const emi = Math.round(calculateEmi(principal, annualRatePct, tenureMonths));
  const totalPayable = emi * tenureMonths;
  const totalInterest = Math.max(0, totalPayable - principal);
  return res.json({
    engine: 'node-fallback',
    emi,
    totalPayable,
    totalInterest,
    principal,
    annualRatePct,
    tenureMonths,
  });
});

// Public benchmark disclosures
apiRouter.get('/fraud/benchmarks', (_req, res) => {
  res.json(FINGUARD_BENCHMARK_METRICS);
});

apiRouter.get('/loan/benchmarks', (_req, res) => {
  res.json(LOANPREDICT_BENCHMARK_METRICS);
});

// Helper to parse dataset query filters cleanly
function parseDatasetFilter(query: Record<string, unknown>): DatasetFilter {
  const yearNum = query.year ? Number(query.year) : undefined;
  const custNum = query.customerId ? Number(query.customerId) : undefined;
  const verNum = query.versionId ? Number(query.versionId) : undefined;
  return {
    year: yearNum && Number.isInteger(yearNum) ? yearNum : undefined,
    customerId: custNum && Number.isInteger(custNum) ? custNum : undefined,
    versionId: verNum && Number.isInteger(verNum) ? verNum : undefined,
    employmentType: typeof query.employmentType === 'string' ? query.employmentType : undefined,
    segment: typeof query.segment === 'string' ? query.segment : undefined,
    loanRiskCategory: typeof query.loanRiskCategory === 'string' ? query.loanRiskCategory : undefined,
  };
}

// --- PRIMARY FINANCIAL DATASET AGGREGATE ENDPOINTS (Zero PII Exposed) ---
apiRouter.get('/dataset/summary', async (req, res) => {
  try {
    const summary = await getDatasetSummary(parseDatasetFilter(req.query as Record<string, unknown>));
    return res.json(summary);
  } catch (error) {
    console.error('GET /dataset/summary failed:', error);
    return res.status(500).json({ error: 'Unable to load dataset summary.' });
  }
});

apiRouter.get('/dataset/years', async (req, res) => {
  try {
    const versionId = req.query.versionId ? Number(req.query.versionId) : undefined;
    const years = await getDatasetYears(Number.isInteger(versionId) ? versionId : undefined);
    return res.json(years);
  } catch (error) {
    console.error('GET /dataset/years failed:', error);
    return res.status(500).json({ error: 'Unable to load yearly dataset aggregates.' });
  }
});

apiRouter.get('/dataset/statistics', async (req, res) => {
  try {
    const stats = await getDatasetStatistics(parseDatasetFilter(req.query as Record<string, unknown>));
    return res.json(stats);
  } catch (error) {
    console.error('GET /dataset/statistics failed:', error);
    return res.status(500).json({ error: 'Unable to compute dataset statistics.' });
  }
});

apiRouter.get('/dataset/quality', async (req, res) => {
  try {
    const versionId = req.query.versionId ? Number(req.query.versionId) : undefined;
    const report = await getDatasetQualityReport(Number.isInteger(versionId) ? versionId : undefined);
    return res.json(report);
  } catch (error) {
    console.error('GET /dataset/quality failed:', error);
    return res.status(500).json({ error: 'Unable to load dataset quality report.' });
  }
});

// All routes below require Firebase Auth JWT verification
apiRouter.use(requireAuth);

// --- AUTHENTICATED DATASET ENDPOINTS (Anonymized Customers & Versioned CSV Upload) ---
apiRouter.get('/dataset/customers', async (req: AuthRequest, res) => {
  try {
    const filter = parseDatasetFilter(req.query as Record<string, unknown>);
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 25;
    const result = await getDatasetCustomers({
      ...filter,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 25,
    });
    return res.json(result);
  } catch (error) {
    console.error('GET /dataset/customers failed:', error);
    return res.status(500).json({ error: 'Unable to fetch anonymized dataset customer profiles.' });
  }
});

const datasetUploadSchema = z.object({
  fileName: z.string().min(3).max(160),
  csvText: z.string().min(40).max(3_500_000),
  versionTag: z.string().max(48).optional(),
});

apiRouter.post('/dataset/upload', async (req: AuthRequest, res) => {
  const parsed = datasetUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid CSV upload payload.', details: parsed.error.flatten() });
  }
  try {
    const uid = req.user!.uid;
    const uploaded = await uploadNewDatasetVersion({
      fileName: parsed.data.fileName,
      csvText: parsed.data.csvText,
      versionTag: parsed.data.versionTag,
      uploadedByUid: uid,
    });
    await recordAuditLog(
      uid,
      'DATASET_UPLOADED',
      'dataset_versions',
      `${uploaded.versionTag} (${uploaded.rowCount} rows, ${uploaded.customerCount} customers)`
    );
    return res.status(201).json(uploaded);
  } catch (error: unknown) {
    console.error('POST /dataset/upload failed:', error);
    const message = error instanceof Error ? error.message : 'Unable to validate and upload dataset.';
    return res.status(400).json({ error: message });
  }
});

// --- AUTH & PROFILE ---
apiRouter.get('/auth/me', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User profile not found.' });
    }
    return res.json({
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      monthlyIncome: user.monthlyIncome,
      riskProfile: user.riskProfile,
      isSampleSeeded: user.isSampleSeeded,
      createdAt: user.createdAt.toISOString(),
    });
  } catch (error) {
    console.error('GET /auth/me failed:', error);
    return res.status(500).json({ error: 'Unable to load user profile.' });
  }
});

const profileUpdateSchema = z.object({
  displayName: z.string().min(2).max(80).optional(),
  monthlyIncome: z.number().min(5000).max(50000000).optional(),
  riskProfile: z.enum(['conservative', 'moderate', 'aggressive']).optional(),
});

apiRouter.patch('/auth/profile', async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile update payload.' });
  }
  try {
    const uid = req.user!.uid;
    const updated = await db
      .update(users)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    await recordAuditLog(uid, 'PROFILE_UPDATED', 'users', 'Updated income or risk profile preferences.');
    return res.json(updated[0]);
  } catch (error) {
    console.error('PATCH /auth/profile failed:', error);
    return res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// Helper to compute unified dashboard summary from PostgreSQL
async function buildUserDashboardSummary(uid: string): Promise<DashboardSummary> {
  const [userRows, txRows, holdingsRows, fraudRows, loanRows, crisisRows] = await Promise.all([
    db.select().from(users).where(eq(users.uid, uid)).limit(1),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.userUid, uid))
      .orderBy(desc(transactions.occurredAt)),
    db.select().from(investmentHoldings).where(eq(investmentHoldings.userUid, uid)),
    db
      .select()
      .from(fraudPredictions)
      .where(eq(fraudPredictions.userUid, uid))
      .orderBy(desc(fraudPredictions.createdAt))
      .limit(20),
    db
      .select()
      .from(loanAssessments)
      .where(eq(loanAssessments.userUid, uid))
      .orderBy(desc(loanAssessments.createdAt))
      .limit(1),
    db
      .select()
      .from(crisisAssessments)
      .where(eq(crisisAssessments.userUid, uid))
      .orderBy(desc(crisisAssessments.createdAt))
      .limit(1),
  ]);

  const user = userRows[0];
  const monthlyIncomeTx = txRows
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const monthlyIncome = monthlyIncomeTx > 0 ? monthlyIncomeTx : user?.monthlyIncome ?? 185000;
  const monthlyExpenses = txRows
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const monthlySavings = Math.max(0, monthlyIncome - monthlyExpenses);
  const savingsRatePct = monthlyIncome > 0 ? Number(((monthlySavings / monthlyIncome) * 100).toFixed(1)) : 0;

  const investmentValue = holdingsRows.reduce((sum, h) => sum + h.currentValue, 0);
  const investmentCost = holdingsRows.reduce((sum, h) => sum + h.investedAmount, 0);
  const investmentGainPct =
    investmentCost > 0 ? Number((((investmentValue - investmentCost) / investmentCost) * 100).toFixed(1)) : 0;

  const liquidEstimate = crisisRows[0]?.liquidSavings ?? 640000;
  const totalBalance = Math.round(liquidEstimate + investmentValue);

  const activeFraudAlerts = fraudRows.filter(
    (f) => f.riskLevel === 'Elevated' || f.riskLevel === 'Critical'
  ).length;
  const latestCreditBand = loanRows[0]?.riskBand ?? 'Prime';
  const latestCrisisScore = crisisRows[0]?.distressScore ?? 22;

  // Transparent composite health score (0–100)
  const savingsComponent = Math.min(35, savingsRatePct * 1.1);
  const crisisComponent = Math.max(0, 35 - latestCrisisScore * 0.45);
  const investmentComponent = investmentValue > 0 ? Math.min(20, 12 + investmentGainPct * 0.35) : 6;
  const fraudPenalty = Math.min(10, activeFraudAlerts * 3.5);
  const financialHealthScore = Math.round(
    Math.max(15, Math.min(98, savingsComponent + crisisComponent + investmentComponent + 10 - fraudPenalty))
  );

  const healthBand: DashboardSummary['healthBand'] =
    financialHealthScore >= 76
      ? 'Strong'
      : financialHealthScore >= 58
        ? 'Stable'
        : financialHealthScore >= 40
          ? 'Watchlist'
          : 'At Risk';

  // Category spend breakdown
  const catTotals = new Map<string, number>();
  txRows
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      catTotals.set(t.category, (catTotals.get(t.category) ?? 0) + t.amount);
    });
  const expenseByCategory = Array.from(catTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount: Math.round(amount),
      sharePct: monthlyExpenses > 0 ? Number(((amount / monthlyExpenses) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // 6-month trend curve anchored to actual current month totals
  const monthNames = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const factors = [0.91, 0.94, 0.96, 1.04, 0.98, 1.0];
  const expFactors = [0.89, 0.93, 0.97, 1.09, 0.95, 1.0];
  const monthlyTrends = monthNames.map((month, idx) => {
    const inc = Math.round(monthlyIncome * factors[idx]);
    const exp = Math.round(monthlyExpenses * expFactors[idx]);
    const sav = Math.max(0, inc - exp);
    const hs = Math.min(96, Math.max(45, financialHealthScore - (5 - idx) * 2 + (idx === 3 ? -4 : 0)));
    return { month, income: inc, expenses: exp, savings: sav, healthScore: hs };
  });

  const recentTransactions: TransactionRecord[] = txRows.slice(0, 12).map((t) => ({
    id: t.id,
    userUid: t.userUid,
    title: t.title,
    category: t.category,
    type: t.type as TransactionRecord['type'],
    amount: t.amount,
    paymentMethod: t.paymentMethod,
    location: t.location,
    channel: t.channel,
    merchant: t.merchant,
    occurredAt: t.occurredAt.toISOString(),
    isFlagged: t.isFlagged,
    isSampleData: t.isSampleData,
  }));

  const recommendations: DashboardSummary['recommendations'] = [];
  if (activeFraudAlerts > 0) {
    recommendations.push({
      id: 'rec-fraud',
      service: 'FinGuard AI',
      title: `Review ${activeFraudAlerts} elevated transaction risk alert${activeFraudAlerts > 1 ? 's' : ''}`,
      detail: 'Inspect cross-border or late-night payment channels in FinGuard AI to confirm legitimate authorization.',
      priority: 'High',
    });
  }
  if (savingsRatePct < 30) {
    recommendations.push({
      id: 'rec-spend',
      service: 'SpendSmart AI',
      title: 'Increase monthly savings buffer toward 30%',
      detail: `Current savings rate is ${savingsRatePct}%. Tightening top discretionary categories unlocks additional SIP capacity.`,
      priority: 'Medium',
    });
  }
  recommendations.push({
    id: 'rec-wealth',
    service: 'WealthWise AI',
    title: 'Stress-test 10-year SIP portfolio scenarios',
    detail: `Current portfolio stands at ₹${Math.round(investmentValue).toLocaleString('en-IN')} (${investmentGainPct >= 0 ? '+' : ''}${investmentGainPct}% gain). Run Monte Carlo checks in WealthWise AI.`,
    priority: 'Low',
  });

  const isSampleDataset = txRows.some((t) => t.isSampleData) || holdingsRows.some((h) => h.isSampleData);

  return {
    totalBalance,
    monthlyIncome: Math.round(monthlyIncome),
    monthlyExpenses: Math.round(monthlyExpenses),
    monthlySavings: Math.round(monthlySavings),
    savingsRatePct,
    investmentValue: Math.round(investmentValue),
    investmentGainPct,
    financialHealthScore,
    healthBand,
    activeFraudAlerts,
    latestCreditBand,
    latestCrisisScore,
    monthlyTrends,
    expenseByCategory,
    recentTransactions,
    recommendations,
    isSampleDataset,
  };
}

// --- DASHBOARD ---
apiRouter.get('/dashboard/summary', async (req: AuthRequest, res) => {
  try {
    const summary = await buildUserDashboardSummary(req.user!.uid);
    return res.json(summary);
  } catch (error) {
    console.error('GET /dashboard/summary failed:', error);
    return res.status(500).json({ error: 'Unable to load dashboard summary.' });
  }
});

apiRouter.get('/dashboard/transactions', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userUid, uid))
      .orderBy(desc(transactions.occurredAt));

    return res.json(
      rows.map((t) => ({
        ...t,
        occurredAt: t.occurredAt.toISOString(),
        createdAt: t.createdAt.toISOString(),
      }))
    );
  } catch (error) {
    console.error('GET /dashboard/transactions failed:', error);
    return res.status(500).json({ error: 'Unable to fetch transactions.' });
  }
});

const createTxSchema = z.object({
  title: z.string().min(2).max(120),
  category: z.string().min(2).max(50).optional(),
  type: z.enum(['income', 'expense', 'investment']),
  amount: z.number().positive().max(100000000),
  paymentMethod: z.string().min(2).max(40).default('UPI'),
  location: z.string().min(2).max(60).default('Mumbai, IN'),
  channel: z.string().min(2).max(40).default('UPI'),
  merchant: z.string().max(80).optional(),
});

apiRouter.post('/dashboard/transactions', async (req: AuthRequest, res) => {
  const parsed = createTxSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid transaction payload.', details: parsed.error.flatten() });
  }
  try {
    const uid = req.user!.uid;
    const data = parsed.data;
    const resolvedCategory =
      data.category && data.category !== 'Auto'
        ? data.category
        : data.type === 'income'
          ? 'Salary'
          : data.type === 'investment'
            ? 'Investments'
            : autoCategorizeExpense(data.title, data.merchant ?? '');

    const inserted = await db
      .insert(transactions)
      .values({
        userUid: uid,
        title: data.title,
        category: resolvedCategory,
        type: data.type,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        location: data.location,
        channel: data.channel,
        merchant: data.merchant || data.title,
        occurredAt: new Date(),
        isFlagged: false,
        isSampleData: false,
      })
      .returning();

    await recordAuditLog(uid, 'TRANSACTION_CREATED', 'transactions', `${data.type}: ₹${data.amount}`);

    let triggeredAlerts: unknown[] = [];
    if (data.type === 'expense') {
      try {
        const [allTxRows, userBudgetRows] = await Promise.all([
          db
            .select()
            .from(transactions)
            .where(eq(transactions.userUid, uid))
            .orderBy(desc(transactions.occurredAt))
            .limit(40),
          db.select().from(budgets).where(eq(budgets.userUid, uid)),
        ]);
        const txList: TransactionRecord[] = allTxRows.map((t) => ({
          id: t.id,
          userUid: t.userUid,
          title: t.title,
          category: t.category,
          type: t.type as TransactionRecord['type'],
          amount: t.amount,
          paymentMethod: t.paymentMethod,
          location: t.location,
          channel: t.channel,
          merchant: t.merchant,
          occurredAt: t.occurredAt.toISOString(),
          isFlagged: t.isFlagged,
          isSampleData: t.isSampleData,
        }));
        const evalOutcome = await evaluateAndDispatchBudgetAlerts({
          uid,
          userEmail: req.user?.email || '',
          transactions: txList,
          budgets: userBudgetRows,
          targetTransactionId: inserted[0].id,
        });
        triggeredAlerts = evalOutcome.notifications;
      } catch (alertErr) {
        console.warn('Auto budget alert evaluation skipped:', alertErr);
      }
    }

    return res.status(201).json({
      ...inserted[0],
      occurredAt: inserted[0].occurredAt.toISOString(),
      triggeredAlerts,
    });
  } catch (error) {
    console.error('POST /dashboard/transactions failed:', error);
    return res.status(500).json({ error: 'Unable to save transaction.' });
  }
});

apiRouter.delete('/dashboard/transactions/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid transaction ID.' });
  }
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userUid, uid)))
      .returning();
    if (!deleted.length) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    return res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /dashboard/transactions/:id failed:', error);
    return res.status(500).json({ error: 'Unable to delete transaction.' });
  }
});

// --- SERVICE 1: FINGUARD AI ---
const fraudPredictSchema = z.object({
  transactionAmount: z.number().positive().max(100000000),
  transactionType: z.string().min(2).max(80),
  channel: z.string().min(2).max(60),
  location: z.string().min(2).max(80),
  txFrequency24h: z.number().int().min(1).max(200),
  hourOfDay: z.number().int().min(0).max(23),
});

apiRouter.post('/fraud/predict', async (req: AuthRequest, res) => {
  const parsed = fraudPredictSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid fraud analysis inputs.', details: parsed.error.flatten() });
  }
  try {
    const uid = req.user!.uid;
    const userTxs = await db
      .select({ amount: transactions.amount })
      .from(transactions)
      .where(eq(transactions.userUid, uid))
      .limit(30);
    const avgTicket =
      userTxs.length > 0 ? userTxs.reduce((s, t) => s + t.amount, 0) / userTxs.length : 12000;

    const fraudPayload = {
      ...parsed.data,
      avgUserTicket: avgTicket,
    };
    const prediction =
      (await postPythonEngine<FraudPredictionResult>('/predict/finguard', fraudPayload)) ??
      runFinGuardPrediction(fraudPayload);

    const saved = await db
      .insert(fraudPredictions)
      .values({
        userUid: uid,
        transactionAmount: prediction.transactionAmount,
        transactionType: prediction.transactionType,
        channel: prediction.channel,
        location: prediction.location,
        txFrequency24h: prediction.txFrequency24h,
        hourOfDay: prediction.hourOfDay,
        fraudProbability: prediction.fraudProbability,
        riskLevel: prediction.riskLevel,
        predictionResult: prediction.predictionResult,
        modelConsensus: prediction.modelConsensus,
        riskFactors: prediction.riskFactors,
        recommendedAction: prediction.recommendedAction,
      })
      .returning();

    await recordAuditLog(
      uid,
      'FINGUARD_PREDICTION',
      'fraud_predictions',
      `Risk ${prediction.riskLevel} (${prediction.fraudProbability}%) for ₹${prediction.transactionAmount}`
    );

    return res.status(201).json({
      ...prediction,
      id: saved[0].id,
      createdAt: saved[0].createdAt.toISOString(),
    });
  } catch (error) {
    console.error('POST /fraud/predict failed:', error);
    return res.status(500).json({ error: 'Unable to run FinGuard prediction.' });
  }
});

apiRouter.get('/fraud/history', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(fraudPredictions)
      .where(eq(fraudPredictions.userUid, uid))
      .orderBy(desc(fraudPredictions.createdAt))
      .limit(25);
    return res.json(
      rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        disclaimer:
          'Decision-support risk estimate only. Elevated probability scores indicate statistical anomalies and do not constitute proof of fraud.',
      }))
    );
  } catch (error) {
    console.error('GET /fraud/history failed:', error);
    return res.status(500).json({ error: 'Unable to load fraud history.' });
  }
});

// --- SERVICE 2: WEALTHWISE AI ---
apiRouter.get('/wealth/portfolio', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(investmentHoldings)
      .where(eq(investmentHoldings.userUid, uid))
      .orderBy(desc(investmentHoldings.currentValue));

    const holdings: InvestmentHolding[] = rows.map((h) => ({
      id: h.id,
      assetName: h.assetName,
      assetCategory: h.assetCategory,
      investedAmount: h.investedAmount,
      currentValue: h.currentValue,
      annualReturnPct: h.annualReturnPct,
      riskTier: h.riskTier as InvestmentHolding['riskTier'],
      monthlySip: h.monthlySip,
      isSampleData: h.isSampleData,
    }));

    const rawYears = Number(req.query.years);
    const years = Number.isFinite(rawYears) ? Math.max(1, Math.min(30, Math.round(rawYears))) : 10;
    const rawExtraSip = Number(req.query.extraMonthlySip);
    const extraMonthlySip = Number.isFinite(rawExtraSip) ? Math.max(0, Math.min(5000000, rawExtraSip)) : 0;
    const rawRisk = String(req.query.riskPreference || 'moderate');
    const riskPreference: 'conservative' | 'moderate' | 'aggressive' =
      rawRisk === 'conservative' || rawRisk === 'aggressive' ? rawRisk : 'moderate';

    const wealthPayload = {
      holdings,
      years,
      extraMonthlySip,
      riskPreference,
    };
    const analysis =
      (await postPythonEngine<WealthForecastResult>('/predict/wealth', wealthPayload)) ??
      runWealthWiseAnalysis(wealthPayload);

    return res.json({ holdings, analysis });
  } catch (error) {
    console.error('GET /wealth/portfolio failed:', error);
    return res.status(500).json({ error: 'Unable to load investment portfolio.' });
  }
});

const addHoldingSchema = z.object({
  assetName: z.string().min(2).max(100),
  assetCategory: z.enum(['Equity Mutual Funds', 'Direct Equity', 'Gold & SGB', 'Fixed Income & PPF']),
  investedAmount: z.number().positive().max(500000000),
  currentValue: z.number().positive().max(500000000),
  annualReturnPct: z.number().min(-40).max(60),
  riskTier: z.enum(['Low', 'Moderate', 'High']),
  monthlySip: z.number().min(0).max(5000000),
});

apiRouter.post('/wealth/holdings', async (req: AuthRequest, res) => {
  const parsed = addHoldingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid holding details.' });
  }
  try {
    const uid = req.user!.uid;
    const inserted = await db
      .insert(investmentHoldings)
      .values({
        userUid: uid,
        ...parsed.data,
        isSampleData: false,
      })
      .returning();
    await recordAuditLog(uid, 'HOLDING_ADDED', 'investment_holdings', parsed.data.assetName);
    return res.status(201).json(inserted[0]);
  } catch (error) {
    console.error('POST /wealth/holdings failed:', error);
    return res.status(500).json({ error: 'Unable to save investment holding.' });
  }
});

apiRouter.delete('/wealth/holdings/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid holding ID.' });
  }
  try {
    const uid = req.user!.uid;
    const deleted = await db
      .delete(investmentHoldings)
      .where(and(eq(investmentHoldings.id, id), eq(investmentHoldings.userUid, uid)))
      .returning();
    if (!deleted.length) {
      return res.status(404).json({ error: 'Holding not found.' });
    }
    return res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /wealth/holdings/:id failed:', error);
    return res.status(500).json({ error: 'Unable to remove holding.' });
  }
});

const wealthAnalyzeSchema = z.object({
  years: z.number().int().min(1).max(30),
  extraMonthlySip: z.number().min(0).max(5000000),
  riskPreference: z.enum(['conservative', 'moderate', 'aggressive']),
});

apiRouter.post('/wealth/analyze', async (req: AuthRequest, res) => {
  const parsed = wealthAnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid wealth simulation inputs.' });
  }
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(investmentHoldings)
      .where(eq(investmentHoldings.userUid, uid));

    const holdings: InvestmentHolding[] = rows.map((h) => ({
      id: h.id,
      assetName: h.assetName,
      assetCategory: h.assetCategory,
      investedAmount: h.investedAmount,
      currentValue: h.currentValue,
      annualReturnPct: h.annualReturnPct,
      riskTier: h.riskTier as InvestmentHolding['riskTier'],
      monthlySip: h.monthlySip,
      isSampleData: h.isSampleData,
    }));

    const wealthPayload = {
      holdings,
      ...parsed.data,
    };
    const analysis =
      (await postPythonEngine<WealthForecastResult>('/predict/wealth', wealthPayload)) ??
      runWealthWiseAnalysis(wealthPayload);
    return res.json(analysis);
  } catch (error) {
    console.error('POST /wealth/analyze failed:', error);
    return res.status(500).json({ error: 'Unable to simulate wealth forecast.' });
  }
});

// --- SERVICE 3: SPENDSMART AI ---
async function computeUserSpendAnalysis(uid: string) {
  const [userRows, txRows, rawBudgetRows] = await Promise.all([
    db.select().from(users).where(eq(users.uid, uid)).limit(1),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.userUid, uid))
      .orderBy(desc(transactions.occurredAt)),
    db
      .select()
      .from(budgets)
      .where(eq(budgets.userUid, uid))
      .orderBy(desc(budgets.id)),
  ]);

  // Deduplicate budgets by normalized category keeping the most recent entry
  const seenCats = new Set<string>();
  const budgetRows = rawBudgetRows.filter((b) => {
    const key = b.category.trim().toLowerCase();
    if (!key || seenCats.has(key)) return false;
    seenCats.add(key);
    return true;
  });

  const txs: TransactionRecord[] = txRows.map((t) => ({
    id: t.id,
    userUid: t.userUid,
    title: t.title,
    category: t.category.trim() || 'Other',
    type: t.type as TransactionRecord['type'],
    amount: t.amount,
    paymentMethod: t.paymentMethod,
    location: t.location,
    channel: t.channel,
    merchant: t.merchant,
    occurredAt: t.occurredAt.toISOString(),
    isFlagged: t.isFlagged,
    isSampleData: t.isSampleData,
  }));

  const monthlyIncome =
    txs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0) ||
    userRows[0]?.monthlyIncome ||
    185000;

  const analysis =
    (await postPythonEngine<SpendAnalysisResult>('/predict/spendsmart', {
      transactions: txs,
      budgets: budgetRows,
      monthlyIncome,
    })) ?? runSpendSmartAnalysis(txs, budgetRows, monthlyIncome);

  return { analysis, budgets: budgetRows };
}

apiRouter.get('/expenses/analyze', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const payload = await computeUserSpendAnalysis(uid);
    return res.json(payload);
  } catch (error) {
    console.error('GET /expenses/analyze failed:', error);
    return res.status(500).json({ error: 'Unable to analyze expenses.' });
  }
});

const budgetUpsertSchema = z.object({
  category: z.string().trim().min(2).max(50),
  monthlyLimit: z.number().positive().max(50000000),
});

apiRouter.post('/budgets', async (req: AuthRequest, res) => {
  const parsed = budgetUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a valid category and a monthly limit greater than ₹0.' });
  }
  try {
    const uid = req.user!.uid;
    const normalizedCategory = parsed.data.category.trim();
    const allUserBudgets = await db
      .select()
      .from(budgets)
      .where(eq(budgets.userUid, uid))
      .orderBy(desc(budgets.id));

    const matching = allUserBudgets.filter(
      (b) => b.category.trim().toLowerCase() === normalizedCategory.toLowerCase()
    );

    let savedBudget;
    if (matching.length > 0) {
      const [primary, ...duplicates] = matching;
      const updated = await db
        .update(budgets)
        .set({ category: normalizedCategory, monthlyLimit: parsed.data.monthlyLimit })
        .where(eq(budgets.id, primary.id))
        .returning();
      savedBudget = updated[0];

      if (duplicates.length > 0) {
        await db
          .delete(budgets)
          .where(and(eq(budgets.userUid, uid), inArray(budgets.id, duplicates.map((d) => d.id))));
      }
    } else {
      const inserted = await db
        .insert(budgets)
        .values({
          userUid: uid,
          category: normalizedCategory,
          monthlyLimit: parsed.data.monthlyLimit,
          periodMonth: '2026-12',
        })
        .returning();
      savedBudget = inserted[0];
    }

    await recordAuditLog(
      uid,
      'BUDGET_UPDATED',
      'budgets',
      `${normalizedCategory}: ₹${Math.round(parsed.data.monthlyLimit)}`
    );

    const { analysis, budgets: latestBudgets } = await computeUserSpendAnalysis(uid);
    return res.status(matching.length > 0 ? 200 : 201).json({
      budget: savedBudget,
      analysis,
      budgets: latestBudgets,
    });
  } catch (error) {
    console.error('POST /budgets failed:', error);
    return res.status(500).json({ error: 'Unable to save budget limit.' });
  }
});

// --- CUSTOMIZABLE SMS & EMAIL BUDGET ALERTS ---
const e164PhoneRegex = /^\+[1-9]\d{7,14}$/;

const alertPreferencesSchema = z
  .object({
    emailEnabled: z.boolean(),
    smsEnabled: z.boolean(),
    emailAddress: z.string().trim().max(160).refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: 'Please provide a valid email address.',
    }),
    phoneNumber: z.string().trim().max(20).refine((v) => v === '' || e164PhoneRegex.test(v), {
      message: 'Phone number must be in E.164 format (for example +919876543210).',
    }),
    budgetWarningPct: z.number().int().min(40).max(99),
    budgetCriticalPct: z.number().int().min(60).max(200),
    anomalyZScoreThreshold: z.number().min(0.8).max(4.0),
    highAmountThresholdInr: z.number().min(1000).max(50000000),
    minSeverity: z.enum(['medium', 'high', 'critical']),
    monitoredCategories: z.array(z.string().min(2).max(50)).max(20),
    quietHoursStart: z.number().int().min(0).max(23),
    quietHoursEnd: z.number().int().min(0).max(23),
    respectQuietHours: z.boolean(),
    cooldownMinutes: z.number().int().min(5).max(1440),
  })
  .refine((d) => d.budgetCriticalPct > d.budgetWarningPct, {
    message: 'Critical budget threshold must be higher than warning threshold.',
    path: ['budgetCriticalPct'],
  })
  .refine((d) => !d.emailEnabled || d.emailAddress.length > 0, {
    message: 'Enter an email address when Email alerts are enabled.',
    path: ['emailAddress'],
  })
  .refine((d) => !d.smsEnabled || d.phoneNumber.length > 0, {
    message: 'Enter a valid mobile number (+91...) when SMS alerts are enabled.',
    path: ['phoneNumber'],
  });

apiRouter.get('/alerts/preferences', async (req: AuthRequest, res) => {
  try {
    const prefs = await getOrCreateAlertPreferences(req.user!.uid, req.user?.email || '');
    return res.json(prefs);
  } catch (error) {
    console.error('GET /alerts/preferences failed:', error);
    return res.status(500).json({ error: 'Unable to load alert preferences.' });
  }
});

apiRouter.put('/alerts/preferences', async (req: AuthRequest, res) => {
  const parsed = alertPreferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Invalid alert preferences.';
    return res.status(400).json({ error: firstIssue, details: parsed.error.flatten() });
  }
  try {
    const uid = req.user!.uid;
    await getOrCreateAlertPreferences(uid, req.user?.email || '');
    const updated = await db
      .update(alertPreferences)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(alertPreferences.userUid, uid))
      .returning();

    await recordAuditLog(
      uid,
      'ALERT_PREFERENCES_UPDATED',
      'alert_preferences',
      `email=${parsed.data.emailEnabled}, sms=${parsed.data.smsEnabled}, z>=${parsed.data.anomalyZScoreThreshold}`
    );

    const row = updated[0];
    return res.json({
      emailEnabled: row.emailEnabled,
      smsEnabled: row.smsEnabled,
      emailAddress: row.emailAddress,
      phoneNumber: row.phoneNumber,
      budgetWarningPct: row.budgetWarningPct,
      budgetCriticalPct: row.budgetCriticalPct,
      anomalyZScoreThreshold: row.anomalyZScoreThreshold,
      highAmountThresholdInr: row.highAmountThresholdInr,
      minSeverity: row.minSeverity,
      monitoredCategories: Array.isArray(row.monitoredCategories) ? row.monitoredCategories : [],
      quietHoursStart: row.quietHoursStart,
      quietHoursEnd: row.quietHoursEnd,
      respectQuietHours: row.respectQuietHours,
      cooldownMinutes: row.cooldownMinutes,
      providerStatus: getAlertProviderStatus(),
      updatedAt: row.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('PUT /alerts/preferences failed:', error);
    return res.status(500).json({ error: 'Unable to save alert preferences.' });
  }
});

apiRouter.get('/alerts/history', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(alertNotifications)
      .where(eq(alertNotifications.userUid, uid))
      .orderBy(desc(alertNotifications.createdAt))
      .limit(50);

    const items = rows.map((r) => ({
      id: r.id,
      channel: r.channel,
      recipient: r.recipient,
      severity: r.severity,
      triggerType: r.triggerType,
      category: r.category,
      amountInr: r.amountInr,
      zScore: r.zScore,
      utilizationPct: r.utilizationPct,
      subject: r.subject,
      messageBody: r.messageBody,
      deliveryStatus: r.deliveryStatus,
      providerName: r.providerName,
      providerMessageId: r.providerMessageId,
      errorDetail: r.errorDetail,
      acknowledged: r.acknowledged,
      createdAt: r.createdAt.toISOString(),
    }));
    const unacknowledgedCount = items.filter((i) => !i.acknowledged).length;

    return res.json({
      notifications: items,
      unacknowledgedCount,
      providerStatus: getAlertProviderStatus(),
    });
  } catch (error) {
    console.error('GET /alerts/history failed:', error);
    return res.status(500).json({ error: 'Unable to load alert notification history.' });
  }
});

const evaluateAlertsSchema = z.object({
  forceBypassCooldown: z.boolean().optional(),
});

apiRouter.post('/alerts/evaluate', alertDispatchLimiter, async (req: AuthRequest, res) => {
  const parsed = evaluateAlertsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid evaluation options.' });
  }
  try {
    const uid = req.user!.uid;
    const [txRows, budgetRows] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(eq(transactions.userUid, uid))
        .orderBy(desc(transactions.occurredAt))
        .limit(60),
      db.select().from(budgets).where(eq(budgets.userUid, uid)),
    ]);

    const txs: TransactionRecord[] = txRows.map((t) => ({
      id: t.id,
      userUid: t.userUid,
      title: t.title,
      category: t.category,
      type: t.type as TransactionRecord['type'],
      amount: t.amount,
      paymentMethod: t.paymentMethod,
      location: t.location,
      channel: t.channel,
      merchant: t.merchant,
      occurredAt: t.occurredAt.toISOString(),
      isFlagged: t.isFlagged,
      isSampleData: t.isSampleData,
    }));

    const outcome = await evaluateAndDispatchBudgetAlerts({
      uid,
      userEmail: req.user?.email || '',
      transactions: txs,
      budgets: budgetRows,
      forceBypassCooldown: Boolean(parsed.data.forceBypassCooldown),
    });

    await recordAuditLog(
      uid,
      'BUDGET_ALERTS_EVALUATED',
      'alert_notifications',
      `candidates=${outcome.candidatesDetected}, dispatched=${outcome.dispatchedCount}`
    );

    return res.json(outcome);
  } catch (error) {
    console.error('POST /alerts/evaluate failed:', error);
    return res.status(500).json({ error: 'Unable to evaluate spending anomalies.' });
  }
});

const testAlertSchema = z.object({
  channels: z.array(z.enum(['sms', 'email'])).min(1).max(2).optional(),
  sampleCategory: z.string().min(2).max(50).optional(),
  sampleAmountInr: z.number().positive().max(50000000).optional(),
});

apiRouter.post('/alerts/test', alertDispatchLimiter, async (req: AuthRequest, res) => {
  const parsed = testAlertSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid test alert request.' });
  }
  try {
    const uid = req.user!.uid;
    const prefs = await getOrCreateAlertPreferences(uid, req.user?.email || '');
    const requestedChannels = parsed.data.channels ?? [
      ...(prefs.emailEnabled && prefs.emailAddress ? (['email'] as const) : []),
      ...(prefs.smsEnabled && prefs.phoneNumber ? (['sms'] as const) : []),
    ];

    if (requestedChannels.length === 0) {
      return res.status(400).json({
        error: 'Enable Email or SMS and enter a recipient address/number before sending a test alert.',
      });
    }

    if (requestedChannels.includes('sms') && !prefs.phoneNumber) {
      return res.status(400).json({ error: 'Add and save a valid mobile number (+91...) to test SMS alerts.' });
    }
    if (requestedChannels.includes('email') && !prefs.emailAddress) {
      return res.status(400).json({ error: 'Add and save an email address to test Email alerts.' });
    }

    const notifications = await dispatchTestBudgetAlert({
      uid,
      userEmail: req.user?.email || '',
      channels: requestedChannels,
      sampleCategory: parsed.data.sampleCategory,
      sampleAmountInr: parsed.data.sampleAmountInr,
    });

    await recordAuditLog(
      uid,
      'BUDGET_ALERT_TEST_SENT',
      'alert_notifications',
      `channels=${requestedChannels.join(',')}`
    );

    return res.status(201).json({
      dispatchedCount: notifications.length,
      notifications,
      providerStatus: getAlertProviderStatus(),
    });
  } catch (error) {
    console.error('POST /alerts/test failed:', error);
    return res.status(500).json({ error: 'Unable to send test budget alert.' });
  }
});

apiRouter.patch('/alerts/history/acknowledge-all', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    await db
      .update(alertNotifications)
      .set({ acknowledged: true })
      .where(eq(alertNotifications.userUid, uid));
    return res.json({ acknowledgedAll: true });
  } catch (error) {
    console.error('PATCH /alerts/history/acknowledge-all failed:', error);
    return res.status(500).json({ error: 'Unable to acknowledge alerts.' });
  }
});

apiRouter.patch('/alerts/history/:id/acknowledge', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid alert notification ID.' });
  }
  try {
    const uid = req.user!.uid;
    const updated = await db
      .update(alertNotifications)
      .set({ acknowledged: true })
      .where(and(eq(alertNotifications.id, id), eq(alertNotifications.userUid, uid)))
      .returning();

    if (!updated.length) {
      return res.status(404).json({ error: 'Alert notification not found.' });
    }
    return res.json({ id: updated[0].id, acknowledged: true });
  } catch (error) {
    console.error('PATCH /alerts/history/:id/acknowledge failed:', error);
    return res.status(500).json({ error: 'Unable to acknowledge alert notification.' });
  }
});

// --- SERVICE 4: LOANPREDICT AI ---
const loanPredictSchema = z.object({
  monthlyIncome: z.number().min(10000).max(100000000),
  employmentType: z.string().min(2).max(60),
  existingEmi: z.number().min(0).max(50000000),
  requestedAmount: z.number().min(25000).max(500000000),
  tenureMonths: z.number().int().min(6).max(360),
  creditHistoryScore: z.number().int().min(300).max(900),
  interestRate: z.number().min(4).max(28),
});

apiRouter.post('/loan/predict', async (req: AuthRequest, res) => {
  const parsed = loanPredictSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid loan assessment parameters.' });
  }
  try {
    const uid = req.user!.uid;
    const result =
      (await postPythonEngine<LoanAssessmentResult>('/predict/loan', parsed.data)) ??
      runLoanPredictAssessment(parsed.data);

    const saved = await db
      .insert(loanAssessments)
      .values({
        userUid: uid,
        monthlyIncome: result.monthlyIncome,
        employmentType: result.employmentType,
        existingEmi: result.existingEmi,
        requestedAmount: result.requestedAmount,
        tenureMonths: result.tenureMonths,
        creditHistoryScore: result.creditHistoryScore,
        interestRate: result.interestRate,
        estimatedEmi: result.estimatedEmi,
        eligibilityStatus: result.eligibilityStatus,
        defaultProbability: result.defaultProbability,
        riskBand: result.riskBand,
        keyFactors: result.keyFactors,
        recommendations: result.recommendations,
      })
      .returning();

    await recordAuditLog(
      uid,
      'LOAN_ASSESSMENT',
      'loan_assessments',
      `${result.riskBand} (${result.eligibilityStatus}) for ₹${result.requestedAmount}`
    );

    return res.status(201).json({
      ...result,
      id: saved[0].id,
      createdAt: saved[0].createdAt.toISOString(),
    });
  } catch (error) {
    console.error('POST /loan/predict failed:', error);
    return res.status(500).json({ error: 'Unable to run credit risk prediction.' });
  }
});

apiRouter.get('/loan/history', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(loanAssessments)
      .where(eq(loanAssessments.userUid, uid))
      .orderBy(desc(loanAssessments.createdAt))
      .limit(20);
    return res.json(
      rows.map((r) => {
        const computed = runLoanPredictAssessment({
          monthlyIncome: r.monthlyIncome,
          employmentType: r.employmentType,
          existingEmi: r.existingEmi,
          requestedAmount: r.requestedAmount,
          tenureMonths: r.tenureMonths,
          creditHistoryScore: r.creditHistoryScore,
          interestRate: r.interestRate,
        });
        return {
          ...computed,
          ...r,
          createdAt: r.createdAt.toISOString(),
        };
      })
    );
  } catch (error) {
    console.error('GET /loan/history failed:', error);
    return res.status(500).json({ error: 'Unable to fetch loan assessment history.' });
  }
});

// --- SERVICE 5: FINANCIAL CRISIS AI ---
const crisisPredictSchema = z.object({
  mode: z.enum(['personal', 'business']),
  monthlyIncome: z.number().positive().max(500000000),
  monthlyExpenses: z.number().positive().max(500000000),
  totalDebt: z.number().min(0).max(1000000000),
  liquidSavings: z.number().min(0).max(1000000000),
  revenueVolatilityPct: z.number().min(0).max(80),
});

apiRouter.post('/crisis/predict', async (req: AuthRequest, res) => {
  const parsed = crisisPredictSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid financial distress input values.' });
  }
  try {
    const uid = req.user!.uid;
    const result =
      (await postPythonEngine<CrisisAssessmentResult>('/predict/crisis', parsed.data)) ??
      runFinancialCrisisAssessment(parsed.data);

    const saved = await db
      .insert(crisisAssessments)
      .values({
        userUid: uid,
        mode: result.mode,
        monthlyIncome: result.monthlyIncome,
        monthlyExpenses: result.monthlyExpenses,
        totalDebt: result.totalDebt,
        liquidSavings: result.liquidSavings,
        revenueVolatilityPct: result.revenueVolatilityPct,
        distressScore: result.distressScore,
        riskClassification: result.riskClassification,
        runwayMonths: result.runwayMonths,
        debtToIncomeRatio: result.debtToIncomeRatio,
        indicators: result.indicators,
        cashFlowForecast: result.cashFlowForecast,
        correctiveActions: result.correctiveActions,
      })
      .returning();

    await recordAuditLog(
      uid,
      'CRISIS_ASSESSMENT',
      'crisis_assessments',
      `${result.mode}: ${result.riskClassification} (${result.distressScore}/100)`
    );

    return res.status(201).json({
      ...result,
      id: saved[0].id,
      createdAt: saved[0].createdAt.toISOString(),
    });
  } catch (error) {
    console.error('POST /crisis/predict failed:', error);
    return res.status(500).json({ error: 'Unable to run crisis assessment.' });
  }
});

apiRouter.get('/crisis/history', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(crisisAssessments)
      .where(eq(crisisAssessments.userUid, uid))
      .orderBy(desc(crisisAssessments.createdAt))
      .limit(20);
    return res.json(
      rows.map((r) => ({
        ...r,
        monthlySurplus: Math.round(r.monthlyIncome - r.monthlyExpenses),
        formulaDisclosure:
          'Blended Score = 72% Transparent Ratio Formula (35% Runway + 25% DTI + 25% Margin + 15% Volatility) + 28% Dataset-Trained Crisis Classifier.',
        plainEnglishSummary: `${r.riskClassification} (${r.distressScore.toFixed(1)}/100): liquid reserves cover ${r.runwayMonths.toFixed(1)} months of expenses with a ${r.debtToIncomeRatio.toFixed(1)}% debt-to-annual-income ratio.`,
        disclaimer:
          'Calibrated early-warning indicator combining dataset-trained ML with cash-flow stress testing. Not a formal solvency or bankruptcy rating.',
        createdAt: r.createdAt.toISOString(),
      }))
    );
  } catch (error) {
    console.error('GET /crisis/history failed:', error);
    return res.status(500).json({ error: 'Unable to load crisis assessment history.' });
  }
});

// --- GENERATIVE AI: BHARATFIN INTELLIGENCE ASSISTANT ---
const aiChatSchema = z.object({
  prompt: z.string().min(3).max(1500),
  serviceContext: z.string().min(2).max(50).default('dashboard'),
});

apiRouter.post('/ai/chat', aiLimiter, async (req: AuthRequest, res) => {
  const parsed = aiChatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter a valid question (3–1500 characters).' });
  }
  try {
    const uid = req.user!.uid;
    const [summary, latestFraud, latestLoan, latestCrisis, datasetSummary] = await Promise.all([
      buildUserDashboardSummary(uid),
      db
        .select()
        .from(fraudPredictions)
        .where(eq(fraudPredictions.userUid, uid))
        .orderBy(desc(fraudPredictions.createdAt))
        .limit(3),
      db
        .select()
        .from(loanAssessments)
        .where(eq(loanAssessments.userUid, uid))
        .orderBy(desc(loanAssessments.createdAt))
        .limit(1),
      db
        .select()
        .from(crisisAssessments)
        .where(eq(crisisAssessments.userUid, uid))
        .orderBy(desc(crisisAssessments.createdAt))
        .limit(1),
      getDatasetSummary().catch(() => null),
    ]);

    const snapshot = {
      overview: {
        totalBalanceINR: summary.totalBalance,
        monthlyIncomeINR: summary.monthlyIncome,
        monthlyExpensesINR: summary.monthlyExpenses,
        monthlySavingsINR: summary.monthlySavings,
        savingsRatePct: summary.savingsRatePct,
        investmentValueINR: summary.investmentValue,
        investmentGainPct: summary.investmentGainPct,
        financialHealthScore: summary.financialHealthScore,
        healthBand: summary.healthBand,
        isSampleDataset: summary.isSampleDataset,
      },
      topExpenseCategories: summary.expenseByCategory.slice(0, 5),
      recentFraudChecks: latestFraud.map((f) => ({
        amountINR: f.transactionAmount,
        channel: f.channel,
        location: f.location,
        probabilityPct: f.fraudProbability,
        riskLevel: f.riskLevel,
      })),
      latestLoanEstimate: latestLoan[0]
        ? {
            requestedINR: latestLoan[0].requestedAmount,
            estimatedEmiINR: latestLoan[0].estimatedEmi,
            eligibilityStatus: latestLoan[0].eligibilityStatus,
            riskBand: latestLoan[0].riskBand,
            defaultProbabilityPct: latestLoan[0].defaultProbability,
          }
        : null,
      latestCrisisWarning: latestCrisis[0]
        ? {
            mode: latestCrisis[0].mode,
            distressScore: latestCrisis[0].distressScore,
            classification: latestCrisis[0].riskClassification,
            runwayMonths: latestCrisis[0].runwayMonths,
            debtToIncomePct: latestCrisis[0].debtToIncomeRatio,
          }
        : null,
      primaryDevelopmentDataset: datasetSummary
        ? {
            fileName: datasetSummary.version?.fileName,
            totalRecords: datasetSummary.filteredRowCount,
            uniqueCustomers: datasetSummary.uniqueCustomers,
            avgMonthlyIncomeINR: datasetSummary.averages.monthlyIncome,
            avgMonthlySavingsINR: datasetSummary.averages.monthlySavings,
            fraudRatePct: datasetSummary.rates.fraudRatePct,
            crisisRatePct: datasetSummary.rates.crisisRatePct,
            loanApprovalRatePct: datasetSummary.rates.loanApprovalRatePct,
          }
        : null,
    };

    const reply = await generateFinancialAssistantReply(parsed.data.prompt, {
      userName: req.user?.name || req.user?.email || 'BharatFin Member',
      serviceContext: parsed.data.serviceContext,
      financialSnapshot: snapshot,
    });

    const saved = await db
      .insert(aiInsights)
      .values({
        userUid: uid,
        serviceContext: parsed.data.serviceContext,
        prompt: parsed.data.prompt,
        responseText: reply,
      })
      .returning();

    return res.json({
      id: saved[0].id,
      serviceContext: saved[0].serviceContext,
      prompt: saved[0].prompt,
      responseText: saved[0].responseText,
      createdAt: saved[0].createdAt.toISOString(),
    });
  } catch (error: unknown) {
    console.error('POST /ai/chat failed:', error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'Unable to generate AI explanation right now.';
    return res.status(502).json({ error: message });
  }
});

apiRouter.get('/ai/history', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(aiInsights)
      .where(eq(aiInsights.userUid, uid))
      .orderBy(desc(aiInsights.createdAt))
      .limit(15);
    return res.json(rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })));
  } catch (error) {
    console.error('GET /ai/history failed:', error);
    return res.status(500).json({ error: 'Unable to load assistant history.' });
  }
});

// --- REPORTS & LIVE AI RELIABILITY AUDIT ---
apiRouter.get('/reports/reliability', async (_req: AuthRequest, res) => {
  try {
    const audit = await runLiveAiReliabilityAudit();
    return res.json(audit);
  } catch (error) {
    console.error('GET /reports/reliability failed:', error);
    return res.status(500).json({ error: 'Unable to execute live AI reliability audit.' });
  }
});

apiRouter.get('/reports', async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const rows = await db
      .select()
      .from(reports)
      .where(eq(reports.userUid, uid))
      .orderBy(desc(reports.createdAt))
      .limit(20);
    return res.json(rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })));
  } catch (error) {
    console.error('GET /reports failed:', error);
    return res.status(500).json({ error: 'Unable to fetch saved reports.' });
  }
});

const generateReportSchema = z.object({
  title: z.string().trim().min(3).max(120),
  reportType: z.enum([
    'Comprehensive Financial Intelligence',
    'Full Financial + AI Reliability Dossier',
    'Fraud & Risk Audit',
    'Wealth & SIP Summary',
  ]),
  periodLabel: z.string().trim().min(3).max(40).default('FY 2026-27 Q3'),
});

apiRouter.post('/reports/generate', async (req: AuthRequest, res) => {
  const parsed = generateReportSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid report request.' });
  }
  try {
    const uid = req.user!.uid;
    const [summary, spendPayload] = await Promise.all([
      buildUserDashboardSummary(uid),
      computeUserSpendAnalysis(uid).catch(() => null),
    ]);
    const saved = await db
      .insert(reports)
      .values({
        userUid: uid,
        title: parsed.data.title,
        reportType: parsed.data.reportType,
        periodLabel: parsed.data.periodLabel,
        summaryJson: {
          generatedAt: new Date().toISOString(),
          totalBalanceINR: summary.totalBalance,
          monthlyIncomeINR: summary.monthlyIncome,
          monthlyExpensesINR: summary.monthlyExpenses,
          monthlySavingsINR: summary.monthlySavings,
          savingsRatePct: summary.savingsRatePct,
          investmentValueINR: summary.investmentValue,
          investmentGainPct: summary.investmentGainPct,
          financialHealthScore: summary.financialHealthScore,
          healthBand: summary.healthBand,
          activeFraudAlerts: summary.activeFraudAlerts,
          latestCreditBand: summary.latestCreditBand,
          latestCrisisScore: summary.latestCrisisScore,
          spendSmartCategories: spendPayload?.analysis.categoryBreakdown ?? [],
          recommendations: summary.recommendations,
          isSampleDataset: summary.isSampleDataset,
        },
      })
      .returning();

    await recordAuditLog(uid, 'REPORT_GENERATED', 'reports', parsed.data.title);
    return res.status(201).json({ ...saved[0], createdAt: saved[0].createdAt.toISOString() });
  } catch (error) {
    console.error('POST /reports/generate failed:', error);
    return res.status(500).json({ error: 'Unable to generate report.' });
  }
});
