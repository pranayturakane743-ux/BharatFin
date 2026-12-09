import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  budgets,
  crisisAssessments,
  fraudPredictions,
  investmentHoldings,
  loanAssessments,
  transactions,
  users,
} from './schema.ts';

const ADMIN_EMAIL = 'pranayturakane743@gmail.com';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const resolvedName = displayName?.trim() || email.split('@')[0] || 'BharatFin User';
    const role = email.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'user';

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: resolvedName,
        role,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: resolvedName,
          updatedAt: new Date(),
        },
      })
      .returning();

    const user = result[0];

    // Seed clearly-labeled Indian sample dataset once for newly created users so the workspace is immediately interactive
    if (user && !user.isSampleSeeded) {
      await seedInitialIndianSampleData(uid);
      const updated = await db
        .update(users)
        .set({ isSampleSeeded: true, updatedAt: new Date() })
        .where(eq(users.uid, uid))
        .returning();
      return updated[0] ?? user;
    }

    return user;
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Unable to synchronize user account right now.', { cause: error });
  }
}

async function seedInitialIndianSampleData(userUid: string) {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);

  await db.insert(transactions).values([
    {
      userUid,
      title: 'Monthly Salary Credit — TechCorp India',
      category: 'Salary',
      type: 'income',
      amount: 185000,
      paymentMethod: 'NEFT',
      location: 'Bengaluru, IN',
      channel: 'Bank Transfer',
      merchant: 'TechCorp India Pvt Ltd',
      occurredAt: daysAgo(5),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'NIFTY 50 Index SIP — Zerodha Coin',
      category: 'Investments',
      type: 'investment',
      amount: 35000,
      paymentMethod: 'UPI AutoPay',
      location: 'Bengaluru, IN',
      channel: 'UPI',
      merchant: 'Zerodha Broking',
      occurredAt: daysAgo(4),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Apartment Rent — Indiranagar',
      category: 'Housing',
      type: 'expense',
      amount: 32000,
      paymentMethod: 'IMPS',
      location: 'Bengaluru, IN',
      channel: 'IMPS',
      merchant: 'Residential Lease',
      occurredAt: daysAgo(4),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Groceries & Essentials — Blinkit',
      category: 'Groceries',
      type: 'expense',
      amount: 8450,
      paymentMethod: 'UPI',
      location: 'Bengaluru, IN',
      channel: 'UPI',
      merchant: 'Blinkit',
      occurredAt: daysAgo(3),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Dining & Coffee — Swiggy Dineout',
      category: 'Food & Dining',
      type: 'expense',
      amount: 6200,
      paymentMethod: 'Credit Card',
      location: 'Bengaluru, IN',
      channel: 'Card POS',
      merchant: 'Swiggy',
      occurredAt: daysAgo(2),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Electricity, Broadband & Jio Fiber',
      category: 'Utilities',
      type: 'expense',
      amount: 4850,
      paymentMethod: 'UPI',
      location: 'Bengaluru, IN',
      channel: 'UPI',
      merchant: 'BESCOM / Jio',
      occurredAt: daysAgo(2),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Unusual Late-Night International Card Charge',
      category: 'Shopping',
      type: 'expense',
      amount: 48500,
      paymentMethod: 'Credit Card',
      location: 'Cross-Border / Unknown',
      channel: 'International Card',
      merchant: 'Overseas Digital Merchant',
      occurredAt: daysAgo(1),
      isFlagged: true,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Commute & Cab Rides — Uber India',
      category: 'Transport',
      type: 'expense',
      amount: 5400,
      paymentMethod: 'UPI',
      location: 'Bengaluru, IN',
      channel: 'UPI',
      merchant: 'Uber India',
      occurredAt: daysAgo(1),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Consulting Retainer Invoice',
      category: 'Freelance',
      type: 'income',
      amount: 42000,
      paymentMethod: 'IMPS',
      location: 'Mumbai, IN',
      channel: 'Bank Transfer',
      merchant: 'FinEdge Advisory',
      occurredAt: daysAgo(18),
      isFlagged: false,
      isSampleData: true,
    },
    {
      userUid,
      title: 'Health Insurance & Pharmacy — Apollo',
      category: 'Healthcare',
      type: 'expense',
      amount: 7200,
      paymentMethod: 'Credit Card',
      location: 'Bengaluru, IN',
      channel: 'Card POS',
      merchant: 'Apollo Health',
      occurredAt: daysAgo(14),
      isFlagged: false,
      isSampleData: true,
    },
  ]);

  await db.insert(investmentHoldings).values([
    {
      userUid,
      assetName: 'UTI NIFTY 50 Index Direct Growth',
      assetCategory: 'Equity Mutual Funds',
      investedAmount: 540000,
      currentValue: 685000,
      annualReturnPct: 14.2,
      riskTier: 'Moderate',
      monthlySip: 20000,
      isSampleData: true,
    },
    {
      userUid,
      assetName: 'Parag Parikh Flexi Cap Direct',
      assetCategory: 'Equity Mutual Funds',
      investedAmount: 360000,
      currentValue: 462000,
      annualReturnPct: 16.4,
      riskTier: 'High',
      monthlySip: 15000,
      isSampleData: true,
    },
    {
      userUid,
      assetName: 'RBI Sovereign Gold Bonds (SGB)',
      assetCategory: 'Gold & SGB',
      investedAmount: 220000,
      currentValue: 274000,
      annualReturnPct: 11.2,
      riskTier: 'Low',
      monthlySip: 5000,
      isSampleData: true,
    },
    {
      userUid,
      assetName: 'Public Provident Fund (PPF) & EPF',
      assetCategory: 'Fixed Income & PPF',
      investedAmount: 420000,
      currentValue: 488000,
      annualReturnPct: 7.4,
      riskTier: 'Low',
      monthlySip: 12500,
      isSampleData: true,
    },
    {
      userUid,
      assetName: 'NSE Large-Cap Direct Equities',
      assetCategory: 'Direct Equity',
      investedAmount: 310000,
      currentValue: 376000,
      annualReturnPct: 15.1,
      riskTier: 'High',
      monthlySip: 10000,
      isSampleData: true,
    },
  ]);

  await db.insert(budgets).values([
    { userUid, category: 'Housing', monthlyLimit: 35000, periodMonth: '2026-12' },
    { userUid, category: 'Groceries', monthlyLimit: 12000, periodMonth: '2026-12' },
    { userUid, category: 'Food & Dining', monthlyLimit: 8000, periodMonth: '2026-12' },
    { userUid, category: 'Utilities', monthlyLimit: 6500, periodMonth: '2026-12' },
    { userUid, category: 'Transport', monthlyLimit: 7000, periodMonth: '2026-12' },
    { userUid, category: 'Shopping', monthlyLimit: 15000, periodMonth: '2026-12' },
    { userUid, category: 'Healthcare', monthlyLimit: 8000, periodMonth: '2026-12' },
  ]);

  await db.insert(fraudPredictions).values([
    {
      userUid,
      transactionAmount: 48500,
      transactionType: 'International E-Commerce',
      channel: 'International Card',
      location: 'Cross-Border / Unknown',
      txFrequency24h: 6,
      hourOfDay: 2,
      fraudProbability: 81.4,
      riskLevel: 'Critical',
      predictionResult: 'High-Risk Hold Recommended',
      modelConsensus: {
        logisticRegression: 78.2,
        randomForest: 82.5,
        xgboost: 84.9,
        isolationForestAnomaly: 80.1,
      },
      riskFactors: [
        {
          feature: 'Late-night transaction window (02:00 IST)',
          impact: 22.4,
          direction: 'increases_risk',
          explanation: 'Transactions between 00:00 and 04:30 IST carry elevated card-not-present anomaly rates.',
        },
        {
          feature: 'Cross-border location mismatch',
          impact: 28.6,
          direction: 'increases_risk',
          explanation: 'Geographic origin deviates from recent domestic UPI and Bengaluru POS history.',
        },
        {
          feature: 'Elevated 24-hour velocity (6 transactions)',
          impact: 16.2,
          direction: 'increases_risk',
          explanation: 'Burst frequency exceeds typical daily baseline.',
        },
      ],
      recommendedAction:
        'Temporarily freeze international card-not-present channel and verify via bank OTP / fraud desk before settlement.',
    },
  ]);

  await db.insert(loanAssessments).values([
    {
      userUid,
      monthlyIncome: 185000,
      employmentType: 'Salaried (Private Sector)',
      existingEmi: 18000,
      requestedAmount: 4500000,
      tenureMonths: 180,
      creditHistoryScore: 782,
      interestRate: 8.75,
      estimatedEmi: 44975,
      eligibilityStatus: 'Strong Readiness',
      defaultProbability: 7.8,
      riskBand: 'Prime',
      keyFactors: [
        {
          feature: 'Credit Score (782 / 900)',
          impact: -18.5,
          direction: 'reduces_risk',
          explanation: 'Score above 750 indicates consistent Indian bureau repayment history.',
        },
        {
          feature: 'FOIR Utilization (34.0%)',
          impact: -11.2,
          direction: 'reduces_risk',
          explanation: 'Total EMI obligations stay comfortably below the 45% prudent banking threshold.',
        },
      ],
      recommendations: [
        'Compare floating repo-linked home loan rates across PSU and private banks.',
        'Keep credit card utilization under 30% during formal lender underwriting.',
      ],
    },
  ]);

  await db.insert(crisisAssessments).values([
    {
      userUid,
      mode: 'personal',
      monthlyIncome: 185000,
      monthlyExpenses: 112600,
      totalDebt: 320000,
      liquidSavings: 640000,
      revenueVolatilityPct: 8,
      distressScore: 21.5,
      riskClassification: 'Resilient',
      runwayMonths: 5.7,
      debtToIncomeRatio: 14.4,
      indicators: [
        {
          name: 'Emergency Liquid Runway',
          value: '5.7 months',
          benchmark: '≥ 6.0 months',
          status: 'Warning',
          weightPct: 35,
        },
        {
          name: 'Debt-to-Annual-Income',
          value: '14.4%',
          benchmark: '< 35%',
          status: 'Healthy',
          weightPct: 25,
        },
        {
          name: 'Monthly Cash-Flow Margin',
          value: '39.1%',
          benchmark: '≥ 20%',
          status: 'Healthy',
          weightPct: 25,
        },
        {
          name: 'Income Volatility Buffer',
          value: '8.0%',
          benchmark: '< 15%',
          status: 'Healthy',
          weightPct: 15,
        },
      ],
      cashFlowForecast: [
        { month: 'Jan 2027', projectedBalance: 712400, stressBalance: 655000, netFlow: 72400 },
        { month: 'Feb 2027', projectedBalance: 784800, stressBalance: 672000, netFlow: 72400 },
        { month: 'Mar 2027', projectedBalance: 857200, stressBalance: 690000, netFlow: 72400 },
        { month: 'Apr 2027', projectedBalance: 929600, stressBalance: 710000, netFlow: 72400 },
        { month: 'May 2027', projectedBalance: 1002000, stressBalance: 731000, netFlow: 72400 },
        { month: 'Jun 2027', projectedBalance: 1074400, stressBalance: 753000, netFlow: 72400 },
      ],
      correctiveActions: [
        'Top up liquid emergency fund by ₹36,000 to reach a full 6-month buffer in a liquid mutual fund or sweep-in FD.',
        'Review flagged discretionary shopping transactions to protect monthly savings surplus.',
      ],
    },
  ]);

  await db.insert(auditLogs).values({
    userUid,
    action: 'ACCOUNT_INITIALIZED',
    resource: 'users',
    details: 'Provisioned initial BharatFin sample INR financial dataset for new user workspace.',
  });
}

export async function recordAuditLog(
  userUid: string,
  action: string,
  resource: string,
  details: string
) {
  try {
    await db.insert(auditLogs).values({ userUid, action, resource, details });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
