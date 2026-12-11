import { describe, expect, it } from 'vitest';
import { runFinGuardPrediction } from '../src/services/ai/finguard.ts';
import { runWealthWiseAnalysis } from '../src/services/ai/wealthwise.ts';
import { autoCategorizeExpense, runSpendSmartAnalysis } from '../src/services/ai/spendsmart.ts';
import { calculateEmi, runLoanPredictAssessment } from '../src/services/ai/loanpredict.ts';
import { runFinancialCrisisAssessment } from '../src/services/ai/crisis.ts';
import { formatINR, formatINRCompact } from '../src/utils/formatters.ts';

describe('BharatFin Core AI & Financial Engines', () => {
  it('formats INR with Indian grouping and Lakh/Crore compact suffixes', () => {
    expect(formatINR(1250000)).toBe('₹12,50,000');
    expect(formatINRCompact(1250000)).toBe('₹12.50 L');
    expect(formatINRCompact(25000000)).toBe('₹2.50 Cr');
  });

  it('FinGuard AI differentiates low-risk domestic UPI from high-risk cross-border night transactions', () => {
    const safeTx = runFinGuardPrediction({
      transactionAmount: 1450,
      transactionType: 'Domestic UPI Merchant',
      channel: 'UPI',
      location: 'Bengaluru, IN',
      txFrequency24h: 2,
      hourOfDay: 14,
      avgUserTicket: 5000,
    });

    const riskyTx = runFinGuardPrediction({
      transactionAmount: 85000,
      transactionType: 'International E-Commerce',
      channel: 'International Card',
      location: 'Cross-Border / Unknown',
      txFrequency24h: 8,
      hourOfDay: 2,
      avgUserTicket: 5000,
    });

    expect(safeTx.fraudProbability).toBeLessThan(35);
    expect(riskyTx.fraudProbability).toBeGreaterThan(70);
    expect(riskyTx.riskLevel).toBe('Critical');
    expect(riskyTx.riskFactors.length).toBeGreaterThan(0);
  });

  it('WealthWise AI produces ordered Monte Carlo scenario bands (Conservative <= Median <= Optimistic)', () => {
    const forecast = runWealthWiseAnalysis({
      holdings: [
        {
          id: 1,
          assetName: 'NIFTY 50 Index',
          assetCategory: 'Equity Mutual Funds',
          investedAmount: 500000,
          currentValue: 620000,
          annualReturnPct: 13.5,
          riskTier: 'Moderate',
          monthlySip: 20000,
          isSampleData: true,
        },
        {
          id: 2,
          assetName: 'PPF Account',
          assetCategory: 'Fixed Income & PPF',
          investedAmount: 300000,
          currentValue: 345000,
          annualReturnPct: 7.1,
          riskTier: 'Low',
          monthlySip: 10000,
          isSampleData: true,
        },
      ],
      years: 10,
      extraMonthlySip: 5000,
      riskPreference: 'moderate',
    });

    const lastYear = forecast.scenarios[forecast.scenarios.length - 1];
    expect(forecast.scenarios.length).toBe(11);
    expect(lastYear.conservative).toBeLessThanOrEqual(lastYear.median);
    expect(lastYear.median).toBeLessThanOrEqual(lastYear.optimistic);
    expect(forecast.diversificationScore).toBeGreaterThan(0);
  });

  it('SpendSmart AI auto-categorizes Indian merchants and detects unusual spikes', () => {
    expect(autoCategorizeExpense('Swiggy Dinner Order')).toBe('Food & Dining');
    expect(autoCategorizeExpense('Zerodha Coin SIP')).toBe('Investments');
    expect(autoCategorizeExpense('Blinkit Groceries')).toBe('Groceries');

    const analysis = runSpendSmartAnalysis(
      [
        {
          id: 1,
          userUid: 'u1',
          title: 'Rent',
          category: 'Housing',
          type: 'expense',
          amount: 30000,
          paymentMethod: 'IMPS',
          location: 'Bengaluru',
          channel: 'IMPS',
          merchant: 'Lease',
          occurredAt: new Date().toISOString(),
          isFlagged: false,
          isSampleData: true,
        },
        {
          id: 2,
          userUid: 'u1',
          title: 'Flagged Watch Purchase',
          category: 'Shopping',
          type: 'expense',
          amount: 95000,
          paymentMethod: 'Credit Card',
          location: 'Unknown',
          channel: 'International Card',
          merchant: 'Luxury',
          occurredAt: new Date().toISOString(),
          isFlagged: true,
          isSampleData: true,
        },
      ],
      [{ category: 'Shopping', monthlyLimit: 15000 }],
      180000
    );

    expect(analysis.unusualSpends.length).toBeGreaterThanOrEqual(1);
    expect(analysis.forecastNext6Months.length).toBe(6);
  });

  it('LoanPredict AI computes accurate Indian EMI and FOIR risk bands', () => {
    const emi = Math.round(calculateEmi(1000000, 9.0, 120));
    expect(emi).toBeGreaterThan(12600);
    expect(emi).toBeLessThan(12750);

    const assessment = runLoanPredictAssessment({
      monthlyIncome: 185000,
      employmentType: 'Salaried (Private Sector)',
      existingEmi: 15000,
      requestedAmount: 4000000,
      tenureMonths: 180,
      creditHistoryScore: 790,
      interestRate: 8.75,
    });

    expect(assessment.eligibilityStatus).toBe('Strong Readiness');
    expect(assessment.riskBand).toBe('Prime');
    expect(assessment.foirPct).toBeLessThan(45);
  });

  it('Financial Crisis AI flags high distress when runway is low and expenses exceed income', () => {
    const distress = runFinancialCrisisAssessment({
      mode: 'business',
      monthlyIncome: 500000,
      monthlyExpenses: 620000,
      totalDebt: 5500000,
      liquidSavings: 450000,
      revenueVolatilityPct: 35,
    });

    expect(distress.distressScore).toBeGreaterThan(70);
    expect(distress.riskClassification).toBe('Critical Warning');
    expect(distress.runwayMonths).toBeLessThan(1);
    expect(distress.cashFlowForecast.length).toBe(6);
    expect(distress.datasetCrisisModelProbPct).toBeGreaterThan(0);
  });

  it('Primary Financial Dataset preprocessing preserves 1,800 rows, 300 customers, renames month->year, and prevents leakage & PII in features', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const processedCsv = fs.readFileSync(
      path.resolve('machine_learning/datasets/processed/bharatfin_processed_dataset.csv'),
      'utf-8'
    );
    const lines = processedCsv.trim().split(/\r?\n/);
    expect(lines.length).toBe(1801); // header + 1,800 records
    const headers = lines[0].split(',');
    expect(headers).toContain('year');
    expect(headers).not.toContain('month');
    expect(headers).not.toContain('name');
    expect(headers).toContain('customer_alias');

    const modelsJson = JSON.parse(fs.readFileSync(path.resolve('src/data/trainedModels.json'), 'utf-8'));
    expect(modelsJson.metadata.totalRecords).toBe(1800);
    expect(modelsJson.metadata.uniqueCustomers).toBe(300);
    expect(modelsJson.metadata.years).toEqual([2021, 2022, 2023, 2024, 2025, 2026]);

    // Verify zero PII or leaking columns in LoanPredict AI features
    expect(modelsJson.loanpredict.features).not.toContain('customer_id');
    expect(modelsJson.loanpredict.features).not.toContain('name');
    expect(modelsJson.loanpredict.features).not.toContain('loan_risk_score');
    expect(modelsJson.loanpredict.features).not.toContain('loan_risk_category');
    expect(modelsJson.loanpredict.metrics.randomForest.rocAuc).toBeGreaterThan(0.9);
    expect(modelsJson.crisis.metrics.xgboost.rocAuc).toBeGreaterThan(0.9);
  });

  it('Python 3.11 backend compiles cleanly and computes accurate ML predictions and dataset insights', async () => {
    const { execFileSync } = await import('child_process');
    execFileSync('python3', ['-m', 'py_compile', 'backend_python/app.py'], { stdio: 'pipe' });

    const pyCheck = `
import json, sys
sys.path.insert(0, 'backend_python')
import app
emi = app.handle_emi({'principal': 2500000, 'annualRatePct': 8.75, 'tenureMonths': 180})
fg = app.handle_finguard({
  'transactionAmount': 92000,
  'transactionType': 'International E-Commerce',
  'channel': 'International Card',
  'location': 'Cross-Border / Unknown',
  'txFrequency24h': 9,
  'hourOfDay': 2,
  'avgUserTicket': 4500,
})
loan = app.handle_loan({
  'monthlyIncome': 185000,
  'employmentType': 'Salaried (Private Sector)',
  'existingEmi': 15000,
  'requestedAmount': 4000000,
  'tenureMonths': 180,
  'creditHistoryScore': 790,
  'interestRate': 8.75,
})
crisis = app.handle_crisis({
  'mode': 'business',
  'monthlyIncome': 500000,
  'monthlyExpenses': 620000,
  'totalDebt': 5500000,
  'liquidSavings': 450000,
  'revenueVolatilityPct': 35,
})
insights = app.compute_dataset_insights()
print(json.dumps({
  'emi': emi,
  'fg': fg,
  'loan': loan,
  'crisis': crisis,
  'insights': insights,
}))
`;
    const stdout = execFileSync('python3', ['-c', pyCheck], { encoding: 'utf-8' });
    const parsed = JSON.parse(stdout);

    expect(parsed.emi.engine).toBe('python-3.11');
    expect(parsed.emi.emi).toBeGreaterThan(24000);
    expect(parsed.emi.emi).toBeLessThan(26000);
    expect(parsed.emi.plainEnglishSummary).toBeTruthy();

    expect(parsed.fg.engine).toBe('python-3.11');
    expect(parsed.fg.riskLevel).toBe('Critical');
    expect(parsed.fg.plainEnglishSummary).toBeTruthy();

    expect(parsed.loan.engine).toBe('python-3.11');
    expect(parsed.loan.eligibilityStatus).toBe('Strong Readiness');
    expect(parsed.loan.riskBand).toBe('Prime');

    expect(parsed.crisis.engine).toBe('python-3.11');
    expect(parsed.crisis.riskClassification).toBe('Critical Warning');

    expect(parsed.insights.engine).toBe('python-3.11');
    expect(parsed.insights.totalRecords).toBe(1800);
    expect(parsed.insights.uniqueCustomers).toBe(300);
  });

  it('Customizable SMS & Email Budget Alerts detect high-risk spending anomalies, enforce quiet hours, and escape HTML safely', async () => {
    const { execFileSync } = await import('child_process');
    const { buildEmailPayload, escapeHtml, isWithinQuietHours } = await import(
      '../src/services/alertDispatcher.ts'
    );

    // Quiet hours wrap-around (22:00 - 07:00 IST)
    expect(isWithinQuietHours(23, 22, 7)).toBe(true);
    expect(isWithinQuietHours(3, 22, 7)).toBe(true);
    expect(isWithinQuietHours(14, 22, 7)).toBe(false);
    expect(isWithinQuietHours(10, 9, 17)).toBe(true);

    // HTML escaping for email payload safety
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
    );
    const email = buildEmailPayload({
      triggerType: 'spending_anomaly',
      severity: 'critical',
      category: 'Shopping',
      title: '<b>Luxury Watch</b>',
      amountInr: 85000,
      zScore: 2.9,
      utilizationPct: 240,
      budgetLimitInr: 15000,
      reason: 'Spike detected',
      recommendedAction: 'Review immediately',
    });
    expect(email.htmlBody).toContain('&lt;b&gt;Luxury Watch&lt;/b&gt;');
    expect(email.htmlBody).not.toContain('<b>Luxury Watch</b>');

    // Python 3.11 customizable budget alert evaluator check
    const pyAlertScript = `
import json, sys
sys.path.insert(0, 'backend_python')
import app
res = app.handle_budget_alerts({
  'transactions': [
    {'id': 1, 'type': 'expense', 'category': 'Groceries', 'title': 'Blinkit', 'amount': 2400, 'isFlagged': False},
    {'id': 2, 'type': 'expense', 'category': 'Food & Dining', 'title': 'Swiggy', 'amount': 1800, 'isFlagged': False},
    {'id': 3, 'type': 'expense', 'category': 'Transport', 'title': 'Uber', 'amount': 1200, 'isFlagged': False},
    {'id': 4, 'type': 'expense', 'category': 'Shopping', 'title': 'Unusual Luxury Electronics', 'amount': 68000, 'isFlagged': False},
  ],
  'budgets': [{'category': 'Shopping', 'monthlyLimit': 15000}],
  'preferences': {
    'budgetWarningPct': 80,
    'budgetCriticalPct': 100,
    'anomalyZScoreThreshold': 1.5,
    'highAmountThresholdInr': 25000,
    'minSeverity': 'high',
    'monitoredCategories': ['Shopping'],
  }
})
print(json.dumps(res))
`;
    const pyOut = JSON.parse(execFileSync('python3', ['-c', pyAlertScript], { encoding: 'utf-8' }));
    expect(pyOut.engine).toBe('python-3.11');
    expect(pyOut.candidates.length).toBeGreaterThanOrEqual(2);
    expect(pyOut.candidates.some((c: { triggerType: string }) => c.triggerType === 'budget_breach')).toBe(true);
    expect(pyOut.candidates.some((c: { triggerType: string }) => c.triggerType === 'spending_anomaly')).toBe(true);
    expect(pyOut.candidates.every((c: { category: string }) => c.category === 'Shopping')).toBe(true);
  });
});

describe('BharatFin 5-AI Comprehensive Reliability, Parity & Edge-Case Suite', () => {
  it('1. FinGuard AI Reliability: monotonic risk sensitivity, determinism, bounds, and Python 3.11 vs TS parity', async () => {
    const { execFileSync } = await import('child_process');
    const scenarios = [
      {
        name: 'Safe Domestic UPI',
        transactionAmount: 1800,
        transactionType: 'Domestic UPI Merchant',
        channel: 'UPI',
        location: 'Bengaluru, IN',
        txFrequency24h: 2,
        hourOfDay: 13,
        avgUserTicket: 5000,
      },
      {
        name: 'Moderate Evening Card',
        transactionAmount: 24000,
        transactionType: 'Domestic Card POS',
        channel: 'Card-Not-Present',
        location: 'Mumbai, IN',
        txFrequency24h: 5,
        hourOfDay: 23,
        avgUserTicket: 5000,
      },
      {
        name: 'Critical Cross-Border Burst',
        transactionAmount: 95000,
        transactionType: 'International E-Commerce',
        channel: 'International Card',
        location: 'Cross-Border / Unknown',
        txFrequency24h: 9,
        hourOfDay: 2,
        avgUserTicket: 5000,
      },
    ];

    const tsResults = scenarios.map((s) => runFinGuardPrediction(s));
    const tsRepeat = runFinGuardPrediction(scenarios[2]);

    // Monotonic escalation
    expect(tsResults[0].fraudProbability).toBeLessThan(tsResults[1].fraudProbability);
    expect(tsResults[1].fraudProbability).toBeLessThan(tsResults[2].fraudProbability);
    expect(tsResults[0].riskLevel).toBe('Low');
    expect(tsResults[2].riskLevel).toBe('Critical');

    // Determinism & plainEnglishSummary
    expect(tsRepeat.fraudProbability).toBe(tsResults[2].fraudProbability);
    expect(tsResults.every((r) => Boolean(r.plainEnglishSummary))).toBe(true);

    // Extreme boundary stability (zero NaN / out-of-range)
    const minEdge = runFinGuardPrediction({
      transactionAmount: 1,
      transactionType: 'Domestic UPI Merchant',
      channel: 'UPI',
      location: 'Mumbai, IN',
      txFrequency24h: 1,
      hourOfDay: 12,
    });
    const maxEdge = runFinGuardPrediction({
      transactionAmount: 50000000,
      transactionType: 'High-Value Wire / Wallet',
      channel: 'International Card',
      location: 'VPN / International IP',
      txFrequency24h: 100,
      hourOfDay: 0,
    });
    expect(Number.isFinite(minEdge.fraudProbability)).toBe(true);
    expect(minEdge.fraudProbability).toBeGreaterThanOrEqual(0);
    expect(maxEdge.fraudProbability).toBeLessThanOrEqual(100);

    // Python 3.11 vs TS parity check
    const pyScript = `
import json, sys
sys.path.insert(0, 'backend_python')
import app
scenarios = json.loads(sys.argv[1])
print(json.dumps([app.handle_finguard(s) for s in scenarios]))
`;
    const pyResults = JSON.parse(
      execFileSync('python3', ['-c', pyScript, JSON.stringify(scenarios)], { encoding: 'utf-8' })
    );
    for (let i = 0; i < scenarios.length; i++) {
      expect(pyResults[i].engine).toBe('python-3.11');
      expect(Math.abs(pyResults[i].fraudProbability - tsResults[i].fraudProbability)).toBeLessThanOrEqual(0.2);
      expect(pyResults[i].riskLevel).toBe(tsResults[i].riskLevel);
      expect(pyResults[i].predictionResult).toBe(tsResults[i].predictionResult);
    }
  });

  it('2. WealthWise AI Reliability: SIP/horizon monotonicity, ordered P12<=P50<=P88 bands, empty-portfolio safety, and Python 3.11 parity', async () => {
    const { execFileSync } = await import('child_process');
    const holdings = [
      {
        id: 1,
        assetName: 'Parag Parikh Flexi Cap',
        assetCategory: 'Equity Mutual Funds',
        investedAmount: 450000,
        currentValue: 590000,
        annualReturnPct: 14.2,
        riskTier: 'Moderate' as const,
        monthlySip: 15000,
        isSampleData: false,
      },
      {
        id: 2,
        assetName: 'RBI Sovereign Gold Bond',
        assetCategory: 'Gold & SGB',
        investedAmount: 180000,
        currentValue: 225000,
        annualReturnPct: 10.5,
        riskTier: 'Low' as const,
        monthlySip: 5000,
        isSampleData: false,
      },
    ];

    const base = runWealthWiseAnalysis({ holdings, years: 10, extraMonthlySip: 0, riskPreference: 'moderate' });
    const higherSip = runWealthWiseAnalysis({ holdings, years: 10, extraMonthlySip: 25000, riskPreference: 'moderate' });
    const longerHorizon = runWealthWiseAnalysis({ holdings, years: 20, extraMonthlySip: 0, riskPreference: 'moderate' });
    const emptyPortfolio = runWealthWiseAnalysis({ holdings: [], years: 5, extraMonthlySip: 10000, riskPreference: 'conservative' });

    // Every single year obeys conservative <= median <= optimistic
    for (const row of base.scenarios) {
      expect(row.conservative).toBeLessThanOrEqual(row.median);
      expect(row.median).toBeLessThanOrEqual(row.optimistic);
    }

    // Monotonicity on extra SIP & horizon
    expect(higherSip.scenarios[higherSip.scenarios.length - 1].median).toBeGreaterThan(
      base.scenarios[base.scenarios.length - 1].median
    );
    expect(longerHorizon.scenarios[longerHorizon.scenarios.length - 1].median).toBeGreaterThan(
      base.scenarios[base.scenarios.length - 1].median
    );
    expect(base.plainEnglishSummary).toBeTruthy();

    // Empty holdings safety (zero NaN / crashes)
    expect(emptyPortfolio.totalCurrentValue).toBe(0);
    expect(emptyPortfolio.diversificationScore).toBe(0);
    expect(Number.isFinite(emptyPortfolio.sharpeEstimate)).toBe(true);
    expect(emptyPortfolio.scenarios.length).toBe(6);

    // Python 3.11 vs TS parity
    const pyScript = `
import json, sys
sys.path.insert(0, 'backend_python')
import app
payload = json.loads(sys.argv[1])
print(json.dumps(app.handle_wealth(payload)))
`;
    const pyWealth = JSON.parse(
      execFileSync(
        'python3',
        ['-c', pyScript, JSON.stringify({ holdings, years: 10, extraMonthlySip: 0, riskPreference: 'moderate' })],
        { encoding: 'utf-8' }
      )
    );
    expect(pyWealth.engine).toBe('python-3.11');
    expect(pyWealth.totalInvested).toBe(base.totalInvested);
    expect(pyWealth.totalCurrentValue).toBe(base.totalCurrentValue);
    expect(pyWealth.totalGain).toBe(base.totalGain);
    expect(pyWealth.diversificationScore).toBe(base.diversificationScore);
    expect(pyWealth.sharpeEstimate).toBe(base.sharpeEstimate);
    expect(pyWealth.scenarios.length).toBe(base.scenarios.length);
  });

  it('3. SpendSmart AI Reliability: live budget limit mutations, new expenses, whitespace deduplication, zero-spend safety, and Python 3.11 parity', async () => {
    const { execFileSync } = await import('child_process');
    const baseTxs = [
      {
        id: 101,
        userUid: 'u1',
        title: 'Monthly Rent',
        category: 'Housing',
        type: 'expense' as const,
        amount: 32000,
        paymentMethod: 'IMPS',
        location: 'Mumbai, IN',
        channel: 'IMPS',
        merchant: 'Landlord',
        occurredAt: new Date().toISOString(),
        isFlagged: false,
        isSampleData: false,
      },
      {
        id: 102,
        userUid: 'u1',
        title: 'Swiggy Orders',
        category: ' Food & Dining ',
        type: 'expense' as const,
        amount: 8000,
        paymentMethod: 'UPI',
        location: 'Mumbai, IN',
        channel: 'UPI',
        merchant: 'Swiggy',
        occurredAt: new Date().toISOString(),
        isFlagged: false,
        isSampleData: false,
      },
      {
        id: 103,
        userUid: 'u1',
        title: 'Blinkit Groceries',
        category: 'Groceries',
        type: 'expense' as const,
        amount: 6000,
        paymentMethod: 'UPI',
        location: 'Mumbai, IN',
        channel: 'UPI',
        merchant: 'Blinkit',
        occurredAt: new Date().toISOString(),
        isFlagged: false,
        isSampleData: false,
      },
    ];

    // Step A: Initial budget of ₹20,000 for Food & Dining -> 40.0% utilization
    const before = runSpendSmartAnalysis(
      baseTxs,
      [
        { category: 'Housing', monthlyLimit: 35000 },
        { category: 'Food & Dining', monthlyLimit: 20000 },
        { category: 'Healthcare', monthlyLimit: 5000 },
      ],
      150000
    );
    const foodBefore = before.categoryBreakdown.find((c) => c.category === 'Food & Dining');
    const groceriesBefore = before.categoryBreakdown.find((c) => c.category === 'Groceries');
    const healthBefore = before.categoryBreakdown.find((c) => c.category === 'Healthcare');

    expect(foodBefore?.budgetLimit).toBe(20000);
    expect(foodBefore?.utilizationPct).toBe(40);
    expect(foodBefore?.isCustomBudget).toBe(true);
    expect(groceriesBefore?.isCustomBudget).toBe(false);
    expect(healthBefore?.spent).toBe(0);
    expect(healthBefore?.utilizationPct).toBe(0);

    // Step B: User lowers Food & Dining budget to ₹5,000 -> utilization MUST jump to 160.0% & flag anomaly!
    const afterTightBudget = runSpendSmartAnalysis(
      baseTxs,
      [
        { category: 'Housing', monthlyLimit: 35000 },
        { category: 'Food & Dining', monthlyLimit: 5000 },
      ],
      150000
    );
    const foodAfter = afterTightBudget.categoryBreakdown.find((c) => c.category === 'Food & Dining');
    expect(foodAfter?.budgetLimit).toBe(5000);
    expect(foodAfter?.utilizationPct).toBe(160);
    expect(afterTightBudget.recommendations[0]).toContain('Food & Dining exceeded its monthly limit');
    const foodAnomaly = afterTightBudget.unusualSpends.find((u) => u.category === 'Food & Dining');
    expect(foodAnomaly).toBeDefined();
    expect(foodAnomaly?.reason).toContain('monthly budget limit');

    // Step C: User logs a new ₹12,000 Shopping expense -> totalMonthlySpend increases by ₹12,000 & savings drop by ₹12,000
    const withNewExpense = runSpendSmartAnalysis(
      [
        ...baseTxs,
        {
          id: 104,
          userUid: 'u1',
          title: 'Amazon Electronics',
          category: 'Shopping',
          type: 'expense' as const,
          amount: 12000,
          paymentMethod: 'UPI',
          location: 'Mumbai, IN',
          channel: 'UPI',
          merchant: 'Amazon',
          occurredAt: new Date().toISOString(),
          isFlagged: false,
          isSampleData: false,
        },
      ],
      [
        { category: 'Housing', monthlyLimit: 35000 },
        { category: 'Food & Dining', monthlyLimit: 5000 },
        { category: 'Shopping', monthlyLimit: 10000 },
      ],
      150000
    );
    expect(withNewExpense.totalMonthlySpend).toBe(before.totalMonthlySpend + 12000);
    expect(withNewExpense.estimatedMonthlySavings).toBe(before.estimatedMonthlySavings - 12000);
    expect(withNewExpense.categoryBreakdown.find((c) => c.category === 'Shopping')?.utilizationPct).toBe(120);

    // Step D: Zero-expense edge case (zero NaN)
    const emptySpend = runSpendSmartAnalysis([], [{ category: 'Housing', monthlyLimit: 30000 }], 100000);
    expect(emptySpend.totalMonthlySpend).toBe(0);
    expect(emptySpend.savingsRatePct).toBe(100);
    expect(emptySpend.categoryBreakdown[0].utilizationPct).toBe(0);

    // Step E: Exact Python 3.11 vs TypeScript parity check
    const pyScript = `
import json, sys
sys.path.insert(0, 'backend_python')
import app
payload = json.loads(sys.argv[1])
print(json.dumps(app.handle_spendsmart(payload)))
`;
    const pySpend = JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          pyScript,
          JSON.stringify({
            transactions: baseTxs,
            budgets: [
              { category: 'Housing', monthlyLimit: 35000 },
              { category: 'Food & Dining', monthlyLimit: 5000 },
            ],
            monthlyIncome: 150000,
          }),
        ],
        { encoding: 'utf-8' }
      )
    );
    expect(pySpend.engine).toBe('python-3.11');
    expect(pySpend.totalMonthlySpend).toBe(afterTightBudget.totalMonthlySpend);
    expect(pySpend.estimatedMonthlySavings).toBe(afterTightBudget.estimatedMonthlySavings);
    expect(pySpend.savingsRatePct).toBe(afterTightBudget.savingsRatePct);
    expect(pySpend.categoryBreakdown).toEqual(afterTightBudget.categoryBreakdown);
    expect(pySpend.unusualSpends.length).toBe(afterTightBudget.unusualSpends.length);
  });

  it('4. LoanPredict AI Reliability: credit-score & FOIR monotonicity, boundary stability, and Python 3.11 vs TS parity', async () => {
    const { execFileSync } = await import('child_process');
    const primeInput = {
      monthlyIncome: 200000,
      employmentType: 'Salaried (Private Sector)',
      existingEmi: 10000,
      requestedAmount: 3500000,
      tenureMonths: 180,
      creditHistoryScore: 800,
      interestRate: 8.5,
    };
    const riskyInput = {
      monthlyIncome: 70000,
      employmentType: 'MSME / Business Owner',
      existingEmi: 24000,
      requestedAmount: 2200000,
      tenureMonths: 60,
      creditHistoryScore: 605,
      interestRate: 14.2,
    };

    const prime = runLoanPredictAssessment(primeInput);
    const risky = runLoanPredictAssessment(riskyInput);
    const higherRate = runLoanPredictAssessment({ ...primeInput, interestRate: 11.5 });

    expect(prime.defaultProbability).toBeLessThan(risky.defaultProbability);
    expect(prime.eligibilityStatus).toBe('Strong Readiness');
    expect(risky.eligibilityStatus).toBe('Needs Strengthening');
    expect(higherRate.estimatedEmi).toBeGreaterThan(prime.estimatedEmi);
    expect(prime.plainEnglishSummary).toBeTruthy();

    // Python 3.11 vs TS parity
    const pyScript = `
import json, sys
sys.path.insert(0, 'backend_python')
import app
inputs = json.loads(sys.argv[1])
print(json.dumps([app.handle_loan(x) for x in inputs]))
`;
    const pyLoans = JSON.parse(
      execFileSync('python3', ['-c', pyScript, JSON.stringify([primeInput, riskyInput])], { encoding: 'utf-8' })
    );
    expect(pyLoans[0].engine).toBe('python-3.11');
    expect(pyLoans[0].estimatedEmi).toBe(prime.estimatedEmi);
    expect(pyLoans[0].foirPct).toBe(prime.foirPct);
    expect(pyLoans[0].maxRecommendedLoan).toBe(prime.maxRecommendedLoan);
    expect(pyLoans[0].eligibilityStatus).toBe(prime.eligibilityStatus);
    expect(pyLoans[1].eligibilityStatus).toBe(risky.eligibilityStatus);
    expect(Math.abs(pyLoans[1].defaultProbability - risky.defaultProbability)).toBeLessThanOrEqual(0.2);
  });

  it('5. Financial Crisis AI Reliability: runway/debt/burn sensitivity, stress <= baseline cashflow, edge cases, and Python 3.11 vs TS parity', async () => {
    const { execFileSync } = await import('child_process');
    const resilientInput = {
      mode: 'personal' as const,
      monthlyIncome: 220000,
      monthlyExpenses: 95000,
      totalDebt: 150000,
      liquidSavings: 950000,
      revenueVolatilityPct: 6,
    };
    const criticalInput = {
      mode: 'business' as const,
      monthlyIncome: 600000,
      monthlyExpenses: 760000,
      totalDebt: 7200000,
      liquidSavings: 380000,
      revenueVolatilityPct: 42,
    };
    const zeroSavingsEdge = runFinancialCrisisAssessment({
      mode: 'personal',
      monthlyIncome: 80000,
      monthlyExpenses: 75000,
      totalDebt: 0,
      liquidSavings: 0,
      revenueVolatilityPct: 0,
    });

    const resilient = runFinancialCrisisAssessment(resilientInput);
    const critical = runFinancialCrisisAssessment(criticalInput);

    expect(resilient.distressScore).toBeLessThan(35);
    expect(resilient.riskClassification).toBe('Resilient');
    expect(critical.distressScore).toBeGreaterThan(70);
    expect(critical.riskClassification).toBe('Critical Warning');
    expect(resilient.plainEnglishSummary).toBeTruthy();

    // Stress balance must always be <= baseline projected balance
    for (const pt of resilient.cashFlowForecast) {
      expect(pt.stressBalance).toBeLessThanOrEqual(pt.projectedBalance);
    }

    // Edge-case stability
    expect(zeroSavingsEdge.runwayMonths).toBe(0);
    expect(zeroSavingsEdge.debtToIncomeRatio).toBe(0);
    expect(Number.isFinite(zeroSavingsEdge.distressScore)).toBe(true);

    // Python 3.11 vs TS parity
    const pyScript = `
import json, sys
sys.path.insert(0, 'backend_python')
import app
inputs = json.loads(sys.argv[1])
print(json.dumps([app.handle_crisis(x) for x in inputs]))
`;
    const pyCrisis = JSON.parse(
      execFileSync('python3', ['-c', pyScript, JSON.stringify([resilientInput, criticalInput])], {
        encoding: 'utf-8',
      })
    );
    expect(pyCrisis[0].engine).toBe('python-3.11');
    expect(pyCrisis[0].riskClassification).toBe(resilient.riskClassification);
    expect(pyCrisis[0].runwayMonths).toBe(resilient.runwayMonths);
    expect(Math.abs(pyCrisis[0].distressScore - resilient.distressScore)).toBeLessThanOrEqual(0.2);
    expect(pyCrisis[1].riskClassification).toBe(critical.riskClassification);
    expect(Math.abs(pyCrisis[1].distressScore - critical.distressScore)).toBeLessThanOrEqual(0.2);
  });

  it('6. Executive PDF Reporting: live 5-AI reliability audit and A4 vector PDF builders generate valid multi-page PDF documents', async () => {
    const { runLiveAiReliabilityAudit } = await import('../src/services/reliabilityAudit.ts');
    const {
      buildFinancialReportPdfDoc,
      buildReliabilityAuditPdfDoc,
      formatInrPdf,
      pdfSafeText,
    } = await import('../src/utils/pdfReportGenerator.ts');

    expect(formatInrPdf(1250000)).toBe('INR 12,50,000');
    expect(pdfSafeText('Spend ₹12,000 ≥ 1.4σ — OK')).toBe('Spend INR 12,000 >= 1.4 sigma - OK');

    const audit = await runLiveAiReliabilityAudit();
    expect(audit.totalScenariosRun).toBe(50);
    expect(audit.totalScenariosPassed).toBe(50);
    expect(audit.overallPassRatePct).toBe(100);
    expect(audit.services.length).toBe(5);

    const auditDoc = buildReliabilityAuditPdfDoc(audit);
    const auditBytes = auditDoc.output('arraybuffer');
    const auditHeader = Buffer.from(auditBytes).subarray(0, 5).toString('ascii');
    expect(auditHeader).toBe('%PDF-');
    expect(auditBytes.byteLength).toBeGreaterThan(4000);

    const sampleFinancialReport = {
      id: 42,
      title: 'Q3 FY 2026-27 Financial & AI Reliability Dossier',
      reportType: 'Full Financial + AI Reliability Dossier',
      periodLabel: 'FY 2026-27 Q3',
      createdAt: new Date().toISOString(),
      summaryJson: {
        totalBalanceINR: 845000,
        monthlyIncomeINR: 185000,
        monthlyExpensesINR: 92000,
        monthlySavingsINR: 93000,
        savingsRatePct: 50.3,
        investmentValueINR: 1420000,
        financialHealthScore: 84,
        healthBand: 'Strong',
        activeFraudAlerts: 0,
        latestCreditBand: 'Prime',
        latestCrisisScore: 22.4,
        spendSmartCategories: [
          { category: 'Housing', spent: 32000, budgetLimit: 35000, utilizationPct: 91.4, isCustomBudget: true },
          { category: 'Food & Dining', spent: 8000, budgetLimit: 10000, utilizationPct: 80.0, isCustomBudget: true },
        ],
        recommendations: [
          { service: 'SpendSmart AI', priority: 'Medium', title: 'Keep Food & Dining under INR 10,000', detail: 'Utilization sits at 80%.' },
        ],
      },
    };

    const combinedDoc = buildFinancialReportPdfDoc(sampleFinancialReport, audit);
    const combinedBytes = combinedDoc.output('arraybuffer');
    const combinedHeader = Buffer.from(combinedBytes).subarray(0, 5).toString('ascii');
    expect(combinedHeader).toBe('%PDF-');
    expect(combinedDoc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    expect(combinedBytes.byteLength).toBeGreaterThan(6000);
  });
});



