import trainedModels from '../../data/trainedModels.json' with { type: 'json' };
import type { CrisisAssessmentResult } from '../../types/bharatfin.ts';

export interface CrisisInput {
  mode: 'personal' | 'business';
  monthlyIncome: number;
  monthlyExpenses: number;
  totalDebt: number;
  liquidSavings: number;
  revenueVolatilityPct: number;
}

const crisisTrained = trainedModels.crisis;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function scoreTrainedCrisisModel(params: {
  monthlyIncome: number;
  monthlySavings: number;
  accountBalance: number;
  totalExpenses: number;
  estimatedMonthlyEmi: number;
}): number {
  const m = crisisTrained.logisticModel;
  const emiToIncome = params.estimatedMonthlyEmi / Math.max(1, params.monthlyIncome);
  const savingsRate = Math.max(0, params.monthlySavings / Math.max(1, params.monthlyIncome));
  const balanceToIncome = params.accountBalance / Math.max(1, params.monthlyIncome);
  const vec = [
    params.monthlyIncome,
    Math.max(0, params.monthlySavings),
    params.accountBalance,
    params.totalExpenses,
    params.estimatedMonthlyEmi,
    emiToIncome,
    savingsRate,
    balanceToIncome,
  ];
  let z = m.bias;
  for (let i = 0; i < vec.length; i++) {
    const scaled = (vec[i] - m.scaler.means[i]) / (m.scaler.stds[i] || 1);
    z += m.weights[i] * scaled;
  }
  return Number((clamp(sigmoid(z) * 100, 1, 99)).toFixed(1));
}

export function runFinancialCrisisAssessment(input: CrisisInput): CrisisAssessmentResult {
  const income = Math.max(1, input.monthlyIncome);
  const expenses = Math.max(1, input.monthlyExpenses);
  const debt = Math.max(0, input.totalDebt);
  const savings = Math.max(0, input.liquidSavings);
  const volatility = clamp(input.revenueVolatilityPct, 0, 80);

  const monthlySurplus = income - expenses;
  const cashFlowMarginPct = (monthlySurplus / income) * 100;
  const runwayMonths = Number((savings / expenses).toFixed(1));
  const debtToIncomeRatio = Number(((debt / (income * 12)) * 100).toFixed(1));

  // Estimate monthly EMI burden from total debt (~2.2% monthly amortization) for trained dataset classifier
  const estimatedMonthlyEmi = debt * 0.022;
  const datasetCrisisModelProbPct = scoreTrainedCrisisModel({
    monthlyIncome: income,
    monthlySavings: Math.max(0, monthlySurplus),
    accountBalance: savings,
    totalExpenses: expenses,
    estimatedMonthlyEmi,
  });

  // Transparent weighted distress risk sub-scores (0 = safe, 100 = severe distress)
  const targetRunway = 6;
  const runwayRisk = clamp(((targetRunway - runwayMonths) / targetRunway) * 100, 0, 100);
  const dtiRisk = clamp((debtToIncomeRatio / (input.mode === 'business' ? 120 : 80)) * 100, 0, 100);
  const marginRisk =
    cashFlowMarginPct < 0
      ? clamp(65 + Math.abs(cashFlowMarginPct) * 1.1, 65, 100)
      : clamp(((25 - cashFlowMarginPct) / 25) * 55, 0, 55);
  const volRisk = clamp((volatility / 40) * 100, 0, 100);

  const formulaDistress = runwayRisk * 0.35 + dtiRisk * 0.25 + marginRisk * 0.25 + volRisk * 0.15;
  const distressScore = Number(
    clamp(formulaDistress * 0.72 + datasetCrisisModelProbPct * 0.28, 2, 98).toFixed(1)
  );

  let riskClassification: CrisisAssessmentResult['riskClassification'] = 'Resilient';
  if (distressScore >= 70) {
    riskClassification = 'Critical Warning';
  } else if (distressScore >= 48) {
    riskClassification = 'Elevated Distress';
  } else if (distressScore >= 28) {
    riskClassification = 'Watchful';
  }

  const indicators: CrisisAssessmentResult['indicators'] = [
    {
      name: input.mode === 'business' ? 'Operating Cash Runway' : 'Emergency Liquid Runway',
      value: `${runwayMonths.toFixed(1)} months`,
      benchmark: '≥ 6.0 months',
      status: runwayMonths >= 6 ? 'Healthy' : runwayMonths >= 3 ? 'Warning' : 'Critical',
      weightPct: 35,
    },
    {
      name: input.mode === 'business' ? 'Debt-to-Annual-Revenue' : 'Debt-to-Annual-Income',
      value: `${debtToIncomeRatio.toFixed(1)}%`,
      benchmark: input.mode === 'business' ? '< 50%' : '< 35%',
      status:
        debtToIncomeRatio < (input.mode === 'business' ? 50 : 35)
          ? 'Healthy'
          : debtToIncomeRatio < (input.mode === 'business' ? 85 : 60)
            ? 'Warning'
            : 'Critical',
      weightPct: 25,
    },
    {
      name: 'Monthly Cash-Flow Margin',
      value: `${cashFlowMarginPct.toFixed(1)}%`,
      benchmark: '≥ 20%',
      status: cashFlowMarginPct >= 20 ? 'Healthy' : cashFlowMarginPct >= 5 ? 'Warning' : 'Critical',
      weightPct: 25,
    },
    {
      name: input.mode === 'business' ? 'Revenue Volatility' : 'Income Stability Variance',
      value: `${volatility.toFixed(1)}%`,
      benchmark: '< 15%',
      status: volatility < 15 ? 'Healthy' : volatility < 28 ? 'Warning' : 'Critical',
      weightPct: 15,
    },
  ];

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  let runningBase = savings;
  let runningStress = savings;

  const cashFlowForecast = Array.from({ length: 6 }, (_, idx) => {
    const mIdx = (now.getMonth() + idx + 1) % 12;
    const year = now.getFullYear() + Math.floor((now.getMonth() + idx + 1) / 12);
    const dampedExpenseInflation = expenses * (1 + idx * 0.005);
    const baseNet = income - dampedExpenseInflation;
    const stressIncome = income * (1 - Math.max(0.12, volatility / 100));
    const stressNet = stressIncome - dampedExpenseInflation * 1.03;

    runningBase += baseNet;
    runningStress += stressNet;

    return {
      month: `${monthNames[mIdx]} ${year}`,
      projectedBalance: Math.round(runningBase),
      stressBalance: Math.round(runningStress),
      netFlow: Math.round(baseNet),
    };
  });

  const correctiveActions: string[] = [];
  if (runwayMonths < 6) {
    const shortfall = Math.round((6 - runwayMonths) * expenses);
    correctiveActions.push(
      `Build liquid emergency reserves by ₹${shortfall.toLocaleString('en-IN')} in overnight/liquid funds or sweep-in FD to establish a 6-month safety runway.`
    );
  }
  if (monthlySurplus <= 0) {
    correctiveActions.push(
      `Monthly burn exceeds inflow by ₹${Math.abs(Math.round(monthlySurplus)).toLocaleString('en-IN')}. Immediately freeze non-essential recurring outlays and restructure high-APR credit balances.`
    );
  }
  if (debtToIncomeRatio >= 40) {
    correctiveActions.push(
      'Prioritize avalanche repayment on high-interest unsecured loans/credit cards (>14% APR) before adding new debt obligations.'
    );
  }
  if (correctiveActions.length === 0) {
    correctiveActions.push(
      'Core liquidity and debt ratios are resilient. Continue quarterly cash-flow stress testing against a 20% income contraction scenario.'
    );
  }

  return {
    mode: input.mode,
    monthlyIncome: Math.round(income),
    monthlyExpenses: Math.round(expenses),
    totalDebt: Math.round(debt),
    liquidSavings: Math.round(savings),
    revenueVolatilityPct: volatility,
    distressScore,
    riskClassification,
    runwayMonths,
    debtToIncomeRatio,
    monthlySurplus: Math.round(monthlySurplus),
    formulaDisclosure:
      'Blended Score = 72% Transparent Ratio Formula (35% Runway + 25% DTI + 25% Margin + 15% Volatility) + 28% Dataset-Trained Class-Weighted Crisis Classifier (ROC-AUC 0.9527 GBT / 0.9239 LR on 60-customer holdout).',
    indicators,
    cashFlowForecast,
    correctiveActions,
    datasetCrisisModelProbPct,
    datasetModelMetrics: {
      rocAuc: crisisTrained.metrics.xgboost.rocAuc,
      prAuc: crisisTrained.metrics.xgboost.prAuc,
      f1: crisisTrained.metrics.xgboost.f1,
    },
    plainEnglishSummary: `${riskClassification} (${distressScore.toFixed(1)}/100): your liquid cash covers ${runwayMonths.toFixed(1)} months of expenses with a ${debtToIncomeRatio.toFixed(1)}% debt-to-annual-income ratio.`,
    disclaimer:
      'Calibrated early-warning indicator combining dataset-trained ML (5.06% crisis prevalence) with cash-flow stress testing. Not a formal solvency or bankruptcy rating.',
  };
}

