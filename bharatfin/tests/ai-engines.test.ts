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
});

