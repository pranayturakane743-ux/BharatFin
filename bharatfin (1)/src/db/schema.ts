import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('BharatFin User'),
  role: text('role').notNull().default('user'), // 'user' | 'admin'
  monthlyIncome: doublePrecision('monthly_income').notNull().default(185000),
  riskProfile: text('risk_profile').notNull().default('moderate'),
  isSampleSeeded: boolean('is_sample_seeded').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull(),
    type: text('type').notNull(), // 'income' | 'expense' | 'investment'
    amount: doublePrecision('amount').notNull(),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    location: text('location').notNull().default('Mumbai, IN'),
    channel: text('channel').notNull().default('UPI'),
    merchant: text('merchant').notNull().default('General'),
    occurredAt: timestamp('occurred_at').defaultNow().notNull(),
    isFlagged: boolean('is_flagged').notNull().default(false),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_transactions_user_uid').on(table.userUid),
    index('idx_transactions_occurred_at').on(table.occurredAt),
  ]
);

export const fraudPredictions = pgTable(
  'fraud_predictions',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    transactionAmount: doublePrecision('transaction_amount').notNull(),
    transactionType: text('transaction_type').notNull(),
    channel: text('channel').notNull(),
    location: text('location').notNull(),
    txFrequency24h: integer('tx_frequency_24h').notNull().default(1),
    hourOfDay: integer('hour_of_day').notNull().default(14),
    fraudProbability: doublePrecision('fraud_probability').notNull(),
    riskLevel: text('risk_level').notNull(),
    predictionResult: text('prediction_result').notNull(),
    modelConsensus: jsonb('model_consensus').notNull(),
    riskFactors: jsonb('risk_factors').notNull(),
    recommendedAction: text('recommended_action').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_fraud_predictions_user_uid').on(table.userUid)]
);

export const investmentHoldings = pgTable(
  'investment_holdings',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    assetName: text('asset_name').notNull(),
    assetCategory: text('asset_category').notNull(),
    investedAmount: doublePrecision('invested_amount').notNull(),
    currentValue: doublePrecision('current_value').notNull(),
    annualReturnPct: doublePrecision('annual_return_pct').notNull(),
    riskTier: text('risk_tier').notNull().default('Moderate'),
    monthlySip: doublePrecision('monthly_sip').notNull().default(0),
    isSampleData: boolean('is_sample_data').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_investment_holdings_user_uid').on(table.userUid)]
);

export const budgets = pgTable(
  'budgets',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    monthlyLimit: doublePrecision('monthly_limit').notNull(),
    periodMonth: text('period_month').notNull().default('2026-12'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_budgets_user_uid').on(table.userUid)]
);

export const loanAssessments = pgTable(
  'loan_assessments',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    monthlyIncome: doublePrecision('monthly_income').notNull(),
    employmentType: text('employment_type').notNull(),
    existingEmi: doublePrecision('existing_emi').notNull(),
    requestedAmount: doublePrecision('requested_amount').notNull(),
    tenureMonths: integer('tenure_months').notNull(),
    creditHistoryScore: integer('credit_history_score').notNull(),
    interestRate: doublePrecision('interest_rate').notNull(),
    estimatedEmi: doublePrecision('estimated_emi').notNull(),
    eligibilityStatus: text('eligibility_status').notNull(),
    defaultProbability: doublePrecision('default_probability').notNull(),
    riskBand: text('risk_band').notNull(),
    keyFactors: jsonb('key_factors').notNull(),
    recommendations: jsonb('recommendations').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_loan_assessments_user_uid').on(table.userUid)]
);

export const crisisAssessments = pgTable(
  'crisis_assessments',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    mode: text('mode').notNull().default('personal'), // 'personal' | 'business'
    monthlyIncome: doublePrecision('monthly_income').notNull(),
    monthlyExpenses: doublePrecision('monthly_expenses').notNull(),
    totalDebt: doublePrecision('total_debt').notNull(),
    liquidSavings: doublePrecision('liquid_savings').notNull(),
    revenueVolatilityPct: doublePrecision('revenue_volatility_pct').notNull().default(10),
    distressScore: doublePrecision('distress_score').notNull(),
    riskClassification: text('risk_classification').notNull(),
    runwayMonths: doublePrecision('runway_months').notNull(),
    debtToIncomeRatio: doublePrecision('debt_to_income_ratio').notNull(),
    indicators: jsonb('indicators').notNull(),
    cashFlowForecast: jsonb('cash_flow_forecast').notNull(),
    correctiveActions: jsonb('corrective_actions').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_crisis_assessments_user_uid').on(table.userUid)]
);

export const aiInsights = pgTable(
  'ai_insights',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    serviceContext: text('service_context').notNull().default('general'),
    prompt: text('prompt').notNull(),
    responseText: text('response_text').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_ai_insights_user_uid').on(table.userUid)]
);

export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    reportType: text('report_type').notNull(),
    periodLabel: text('period_label').notNull(),
    summaryJson: jsonb('summary_json').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_reports_user_uid').on(table.userUid)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid').notNull(),
    action: text('action').notNull(),
    resource: text('resource').notNull(),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_logs_user_uid').on(table.userUid)]
);

export const datasetVersions = pgTable('dataset_versions', {
  id: serial('id').primaryKey(),
  versionTag: text('version_tag').notNull(),
  fileName: text('file_name').notNull(),
  uploadedByUid: text('uploaded_by_uid').notNull().default('system'),
  rowCount: integer('row_count').notNull(),
  customerCount: integer('customer_count').notNull(),
  yearMin: integer('year_min').notNull(),
  yearMax: integer('year_max').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  isDevelopmentDataset: boolean('is_development_dataset').notNull().default(true),
  qualitySummary: jsonb('quality_summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const datasetRecords = pgTable(
  'dataset_records',
  {
    id: serial('id').primaryKey(),
    versionId: integer('version_id')
      .notNull()
      .references(() => datasetVersions.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id').notNull(),
    customerAlias: text('customer_alias').notNull(), // Anonymized CUST-001 (PII name excluded)
    age: integer('age').notNull(),
    employmentType: text('employment_type').notNull(),
    dependents: integer('dependents').notNull(),
    year: integer('year').notNull(), // Renamed from raw 'month' column (2021-2026)
    monthlyIncome: doublePrecision('monthly_income').notNull(),
    creditScore: doublePrecision('credit_score').notNull(),
    monthlySavings: doublePrecision('monthly_savings').notNull(),
    accountBalance: doublePrecision('account_balance').notNull(),
    loanEmi: doublePrecision('loan_emi').notNull(),
    rent: doublePrecision('rent').notNull(),
    groceries: doublePrecision('groceries').notNull(),
    transport: doublePrecision('transport').notNull(),
    utilities: doublePrecision('utilities').notNull(),
    entertainment: doublePrecision('entertainment').notNull(),
    totalMonthlyExpenses: doublePrecision('total_monthly_expenses').notNull(),
    discretionarySpending: doublePrecision('discretionary_spending').notNull(),
    transactionsPerMonth: integer('transactions_per_month').notNull(),
    avgTransactionAmount: doublePrecision('avg_transaction_amount').notNull(),
    fraudFlag: integer('fraud_flag').notNull(),
    financialCrisisFlag: integer('financial_crisis_flag').notNull(),
    emiToIncome: doublePrecision('emi_to_income').notNull(),
    savingsRate: doublePrecision('savings_rate').notNull(),
    balanceToIncome: doublePrecision('balance_to_income').notNull(),
    loanApprovalStatus: integer('loan_approval_status').notNull(),
    loanRiskScore: doublePrecision('loan_risk_score').notNull(),
    loanRiskCategory: text('loan_risk_category').notNull(),
    customerSegment: text('customer_segment').notNull(),
  },
  (table) => [
    index('idx_dataset_records_version_year').on(table.versionId, table.year),
    index('idx_dataset_records_version_customer').on(table.versionId, table.customerId),
    index('idx_dataset_records_version_employment').on(table.versionId, table.employmentType),
  ]
);

export const alertPreferences = pgTable('alert_preferences', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .unique()
    .references(() => users.uid, { onDelete: 'cascade' }),
  emailEnabled: boolean('email_enabled').notNull().default(true),
  smsEnabled: boolean('sms_enabled').notNull().default(false),
  emailAddress: text('email_address').notNull().default(''),
  phoneNumber: text('phone_number').notNull().default(''),
  budgetWarningPct: integer('budget_warning_pct').notNull().default(80),
  budgetCriticalPct: integer('budget_critical_pct').notNull().default(100),
  anomalyZScoreThreshold: doublePrecision('anomaly_zscore_threshold').notNull().default(1.6),
  highAmountThresholdInr: doublePrecision('high_amount_threshold_inr').notNull().default(25000),
  minSeverity: text('min_severity').notNull().default('high'), // 'medium' | 'high' | 'critical'
  monitoredCategories: jsonb('monitored_categories').$type<string[]>().notNull().default([]),
  quietHoursStart: integer('quiet_hours_start').notNull().default(22),
  quietHoursEnd: integer('quiet_hours_end').notNull().default(7),
  respectQuietHours: boolean('respect_quiet_hours').notNull().default(false),
  cooldownMinutes: integer('cooldown_minutes').notNull().default(60),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const alertNotifications = pgTable(
  'alert_notifications',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    channel: text('channel').notNull(), // 'sms' | 'email'
    recipient: text('recipient').notNull(),
    severity: text('severity').notNull(), // 'medium' | 'high' | 'critical'
    triggerType: text('trigger_type').notNull(), // 'spending_anomaly' | 'budget_breach' | 'high_value_spike' | 'test_alert'
    category: text('category').notNull(),
    amountInr: doublePrecision('amount_inr').notNull().default(0),
    zScore: doublePrecision('z_score').notNull().default(0),
    utilizationPct: doublePrecision('utilization_pct').notNull().default(0),
    subject: text('subject').notNull(),
    messageBody: text('message_body').notNull(),
    deliveryStatus: text('delivery_status').notNull().default('simulated_preview'), // 'sent' | 'simulated_preview' | 'failed'
    providerName: text('provider_name').notNull().default('BharatFin Preview'),
    providerMessageId: text('provider_message_id').notNull().default(''),
    errorDetail: text('error_detail').notNull().default(''),
    acknowledged: boolean('acknowledged').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_alert_notifications_user_uid').on(table.userUid),
    index('idx_alert_notifications_created_at').on(table.createdAt),
  ]
);

export const usersRelations = relations(users, ({ many, one }) => ({
  transactions: many(transactions),
  fraudPredictions: many(fraudPredictions),
  investmentHoldings: many(investmentHoldings),
  budgets: many(budgets),
  loanAssessments: many(loanAssessments),
  crisisAssessments: many(crisisAssessments),
  aiInsights: many(aiInsights),
  reports: many(reports),
  alertPreference: one(alertPreferences),
  alertNotifications: many(alertNotifications),
}));

export const datasetVersionsRelations = relations(datasetVersions, ({ many }) => ({
  records: many(datasetRecords),
}));


