export type ActiveSection =
  | 'landing'
  | 'dashboard'
  | 'dataset'
  | 'finguard'
  | 'wealthwise'
  | 'spendsmart'
  | 'alerts'
  | 'loanpredict'
  | 'crisis'
  | 'assistant'
  | 'reports';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  monthlyIncome: number;
  riskProfile: 'conservative' | 'moderate' | 'aggressive';
  isSampleSeeded: boolean;
  createdAt: string;
}

export interface TransactionRecord {
  id: number;
  userUid: string;
  title: string;
  category: string;
  type: 'income' | 'expense' | 'investment';
  amount: number;
  paymentMethod: string;
  location: string;
  channel: string;
  merchant: string;
  occurredAt: string;
  isFlagged: boolean;
  isSampleData: boolean;
}

export interface DashboardSummary {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySavings: number;
  savingsRatePct: number;
  investmentValue: number;
  investmentGainPct: number;
  financialHealthScore: number;
  healthBand: 'Strong' | 'Stable' | 'Watchlist' | 'At Risk';
  activeFraudAlerts: number;
  latestCreditBand: string;
  latestCrisisScore: number;
  monthlyTrends: Array<{
    month: string;
    income: number;
    expenses: number;
    savings: number;
    healthScore: number;
  }>;
  expenseByCategory: Array<{
    category: string;
    amount: number;
    sharePct: number;
  }>;
  recentTransactions: TransactionRecord[];
  recommendations: Array<{
    id: string;
    service: string;
    title: string;
    detail: string;
    priority: 'High' | 'Medium' | 'Low';
  }>;
  isSampleDataset: boolean;
}

export interface ShapFactor {
  feature: string;
  impact: number; // positive increases risk, negative reduces risk
  direction: 'increases_risk' | 'reduces_risk';
  explanation: string;
}

export interface FraudPredictionResult {
  id?: number;
  transactionAmount: number;
  transactionType: string;
  channel: string;
  location: string;
  txFrequency24h: number;
  hourOfDay: number;
  fraudProbability: number;
  riskLevel: 'Low' | 'Moderate' | 'Elevated' | 'Critical';
  predictionResult: 'Clear' | 'Manual Review Recommended' | 'High-Risk Hold Recommended';
  modelConsensus: {
    logisticRegression: number;
    randomForest: number;
    xgboost: number;
    isolationForestAnomaly: number;
  };
  riskFactors: ShapFactor[];
  recommendedAction: string;
  disclaimer: string;
  datasetModelNote?: string;
  customerPeriodScorePct?: number;
  engine?: string;
  plainEnglishSummary?: string;
  createdAt?: string;
}

export interface InvestmentHolding {
  id: number;
  assetName: string;
  assetCategory: string;
  investedAmount: number;
  currentValue: number;
  annualReturnPct: number;
  riskTier: 'Low' | 'Moderate' | 'High';
  monthlySip: number;
  isSampleData: boolean;
}

export interface WealthForecastResult {
  totalInvested: number;
  totalCurrentValue: number;
  totalGain: number;
  totalGainPct: number;
  diversificationScore: number;
  sharpeEstimate: number;
  allocation: Array<{
    category: string;
    value: number;
    percentage: number;
    targetPct: number;
  }>;
  scenarios: Array<{
    year: number;
    investedCapital: number;
    conservative: number;
    median: number;
    optimistic: number;
  }>;
  insights: string[];
  disclaimer: string;
  datasetWealthSegment?: {
    label: string;
    silhouetteScore: number;
    datasetAvgBalance: number;
    datasetAvgSavingsRate: number;
    limitationNote: string;
  };
  engine?: string;
  plainEnglishSummary?: string;
}

export interface BudgetRecord {
  id: number;
  category: string;
  monthlyLimit: number;
  spentAmount: number;
  utilizationPct: number;
  status: 'On Track' | 'Near Limit' | 'Over Budget';
}

export interface SpendAnalysisResult {
  totalMonthlySpend: number;
  monthlyIncome: number;
  estimatedMonthlySavings: number;
  savingsRatePct: number;
  categoryBreakdown: Array<{
    category: string;
    spent: number;
    budgetLimit: number;
    utilizationPct: number;
    isCustomBudget?: boolean;
  }>;
  forecastNext6Months: Array<{
    month: string;
    projectedExpense: number;
    projectedSavings: number;
  }>;
  unusualSpends: Array<{
    transactionId: number;
    title: string;
    category: string;
    amount: number;
    zScore: number;
    reason: string;
  }>;
  recommendations: string[];
  datasetSpendingCluster?: {
    label: string;
    silhouetteScore: number;
    forecastModelR2: number;
    forecastModelMae: number;
  };
  engine?: string;
  plainEnglishSummary?: string;
}

export interface LoanAssessmentResult {
  id?: number;
  monthlyIncome: number;
  employmentType: string;
  existingEmi: number;
  requestedAmount: number;
  tenureMonths: number;
  creditHistoryScore: number;
  interestRate: number;
  estimatedEmi: number;
  totalInterestPayable: number;
  totalPayable: number;
  foirPct: number;
  maxRecommendedLoan: number;
  eligibilityStatus: 'Strong Readiness' | 'Conditional Readiness' | 'Needs Strengthening';
  defaultProbability: number;
  riskBand: 'Prime' | 'Near-Prime' | 'Sub-Prime' | 'High Risk';
  modelScores: {
    logisticRegression: number;
    randomForest: number;
    xgboost: number;
    decisionTree: number;
  };
  keyFactors: ShapFactor[];
  recommendations: string[];
  disclaimer: string;
  datasetModelApprovalProbPct?: number;
  leakageFreeFeaturesUsed?: string[];
  engine?: string;
  plainEnglishSummary?: string;
  createdAt?: string;
}

export interface CrisisAssessmentResult {
  id?: number;
  mode: 'personal' | 'business';
  monthlyIncome: number;
  monthlyExpenses: number;
  totalDebt: number;
  liquidSavings: number;
  revenueVolatilityPct: number;
  distressScore: number;
  riskClassification: 'Resilient' | 'Watchful' | 'Elevated Distress' | 'Critical Warning';
  runwayMonths: number;
  debtToIncomeRatio: number;
  monthlySurplus: number;
  formulaDisclosure: string;
  indicators: Array<{
    name: string;
    value: string;
    benchmark: string;
    status: 'Healthy' | 'Warning' | 'Critical';
    weightPct: number;
  }>;
  cashFlowForecast: Array<{
    month: string;
    projectedBalance: number;
    stressBalance: number;
    netFlow: number;
  }>;
  correctiveActions: string[];
  disclaimer: string;
  datasetCrisisModelProbPct?: number;
  datasetModelMetrics?: {
    rocAuc: number;
    prAuc: number;
    f1: number;
  };
  engine?: string;
  plainEnglishSummary?: string;
  createdAt?: string;
}

export interface ReportRecord {
  id: number;
  title: string;
  reportType: string;
  periodLabel: string;
  summaryJson: Record<string, unknown>;
  createdAt: string;
}

export interface AiServiceReliabilityItem {
  service: string;
  role: string;
  scenariosPassed: number;
  scenariosTotal: number;
  passRatePct: number;
  avgLatencyMs: number;
  parityStatus: string;
  maxParityDelta: number;
  holdoutMetric: string;
  status: 'Verified' | 'Warning';
  verifiedChecks: string[];
}

export interface AiReliabilityAuditReport {
  generatedAt: string;
  activeEngine: 'python-3.11' | 'typescript-fallback';
  totalScenariosPassed: number;
  totalScenariosRun: number;
  overallPassRatePct: number;
  datasetName: string;
  datasetRecords: number;
  datasetCustomers: number;
  services: AiServiceReliabilityItem[];
  repairedItems: Array<{
    service: string;
    summary: string;
  }>;
  disclaimer: string;
}

export interface DatasetVersionMeta {
  id: number;
  versionTag: string;
  fileName: string;
  rowCount: number;
  customerCount: number;
  yearMin: number;
  yearMax: number;
  isActive?: boolean;
  isDevelopmentDataset?: boolean;
  createdAt: string;
}

export interface DatasetSummaryResponse {
  version: DatasetVersionMeta | null;
  availableVersions: DatasetVersionMeta[];
  filteredRowCount: number;
  uniqueCustomers: number;
  averages: {
    monthlyIncome: number;
    totalMonthlyExpenses: number;
    monthlySavings: number;
    accountBalance: number;
    creditScore: number;
    savingsRatePct: number;
  };
  rates: {
    fraudRatePct: number;
    crisisRatePct: number;
    loanApprovalRatePct: number;
  };
  counts: {
    fraudPositive: number;
    fraudNegative: number;
    crisisPositive: number;
    crisisNegative: number;
    loanApproved: number;
    loanRejected: number;
  };
  disclosure: string;
}

export interface DatasetYearRow {
  year: number;
  records: number;
  uniqueCustomers: number;
  avgIncome: number;
  avgExpenses: number;
  avgSavings: number;
  avgBalance: number;
  avgSavingsRatePct: number;
  fraudCases: number;
  crisisCases: number;
  loanApprovalPct: number;
}

export interface DatasetStatisticsResponse {
  totalFilteredRows: number;
  uniqueCustomers: number;
  incomeDistribution: Array<{ range: string; count: number }>;
  expenseDistribution: Array<{ range: string; count: number }>;
  expenseCategories: Array<{ category: string; avgAmount: number }>;
  savingsByYear: Array<{
    year: number;
    avgSavings: number;
    avgIncome: number;
    avgExpenses: number;
    avgSavingsRatePct: number;
  }>;
  employmentDistribution: Array<{ name: string; count: number; sharePct: number }>;
  fraudFlagDistribution: Array<{ name: string; count: number; sharePct: number }>;
  crisisFlagDistribution: Array<{ name: string; count: number; sharePct: number }>;
  loanApprovalDistribution: Array<{ name: string; count: number; sharePct: number }>;
  loanRiskCategoryDistribution: Array<{ name: string; count: number; sharePct: number }>;
  customerSegmentDistribution: Array<{ name: string; count: number; sharePct: number }>;
  modelEvaluations: Record<string, unknown>;
}

export interface DatasetCustomerItem {
  customerId: number;
  customerAlias: string;
  age: number;
  employmentType: string;
  dependents: number;
  recordsCount: number;
  latestYear: number;
  monthlyIncome: number;
  creditScore: number;
  avgExpenses: number;
  avgSavings: number;
  latestBalance: number;
  avgSavingsRatePct: number;
  fraudFlagsCount: number;
  crisisFlagsCount: number;
  latestLoanRiskCategory: string;
  latestLoanApproval: number;
  latestSegment: string;
  yearlyHistory: Array<{
    year: number;
    monthlyIncome: number;
    totalMonthlyExpenses: number;
    monthlySavings: number;
    accountBalance: number;
    loanEmi: number;
    savingsRatePct: number;
    fraudFlag: number;
    financialCrisisFlag: number;
    loanApprovalStatus: number;
    loanRiskCategory: string;
    customerSegment: string;
  }>;
}

export type AlertSeverity = 'medium' | 'high' | 'critical';
export type AlertChannel = 'sms' | 'email';
export type AlertTriggerType =
  | 'spending_anomaly'
  | 'budget_breach'
  | 'high_value_spike'
  | 'test_alert';

export interface AlertPreferences {
  emailEnabled: boolean;
  smsEnabled: boolean;
  emailAddress: string;
  phoneNumber: string;
  budgetWarningPct: number;
  budgetCriticalPct: number;
  anomalyZScoreThreshold: number;
  highAmountThresholdInr: number;
  minSeverity: AlertSeverity;
  monitoredCategories: string[];
  quietHoursStart: number;
  quietHoursEnd: number;
  respectQuietHours: boolean;
  cooldownMinutes: number;
  providerStatus?: {
    emailConfigured: boolean;
    smsConfigured: boolean;
    emailProvider: string;
    smsProvider: string;
  };
  updatedAt?: string;
}

export interface AlertNotificationRecord {
  id: number;
  channel: AlertChannel;
  recipient: string;
  severity: AlertSeverity;
  triggerType: AlertTriggerType;
  category: string;
  amountInr: number;
  zScore: number;
  utilizationPct: number;
  subject: string;
  messageBody: string;
  deliveryStatus: 'sent' | 'simulated_preview' | 'failed';
  providerName: string;
  providerMessageId: string;
  errorDetail: string;
  acknowledged: boolean;
  createdAt: string;
}

export interface AlertCandidate {
  triggerType: AlertTriggerType;
  severity: AlertSeverity;
  category: string;
  title: string;
  amountInr: number;
  zScore: number;
  utilizationPct: number;
  budgetLimitInr: number;
  reason: string;
  recommendedAction: string;
}

export interface AlertEvaluationResponse {
  engine: string;
  evaluatedTransactions: number;
  candidatesDetected: number;
  dispatchedCount: number;
  skippedByQuietHours: boolean;
  skippedByCooldown: number;
  candidates: AlertCandidate[];
  notifications: AlertNotificationRecord[];
  plainEnglishSummary: string;
}


