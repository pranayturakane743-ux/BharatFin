import { desc, eq, gte, and } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { alertNotifications, alertPreferences } from '../db/schema.ts';
import { postPythonEngine } from '../server/pythonBridge.ts';
import type {
  AlertCandidate,
  AlertChannel,
  AlertEvaluationResponse,
  AlertNotificationRecord,
  AlertPreferences,
  AlertSeverity,
  TransactionRecord,
} from '../types/bharatfin.ts';

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  medium: 1,
  high: 2,
  critical: 3,
};

const DEFAULT_CATEGORY_BUDGETS: Record<string, number> = {
  Housing: 35000,
  Groceries: 14000,
  'Food & Dining': 10000,
  Utilities: 7500,
  Transport: 8000,
  Shopping: 15000,
  Healthcare: 6000,
  Entertainment: 6000,
  Other: 10000,
};

export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHeaderText(input: string): string {
  return String(input).replace(/[\r\n]+/g, ' ').trim();
}

export function formatInrPlain(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function isWithinQuietHours(currentHour: number, startHour: number, endHour: number): boolean {
  const h = ((Math.floor(currentHour) % 24) + 24) % 24;
  const s = ((Math.floor(startHour) % 24) + 24) % 24;
  const e = ((Math.floor(endHour) % 24) + 24) % 24;
  if (s === e) return false;
  if (s < e) {
    return h >= s && h < e;
  }
  // Spans midnight (e.g., 22:00 to 07:00)
  return h >= s || h < e;
}

export function getCurrentIstHour(): number {
  const nowUtc = new Date();
  const istMs = nowUtc.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).getUTCHours();
}

export function getAlertProviderStatus() {
  const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 8);
  const smsConfigured = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER &&
      process.env.TWILIO_ACCOUNT_SID.trim().length > 8
  );

  return {
    emailConfigured,
    smsConfigured,
    emailProvider: emailConfigured ? 'Resend Email API' : 'BharatFin Preview',
    smsProvider: smsConfigured ? 'Twilio SMS API' : 'BharatFin Preview',
  };
}

export async function getOrCreateAlertPreferences(
  uid: string,
  fallbackEmail: string
): Promise<AlertPreferences> {
  const existing = await db
    .select()
    .from(alertPreferences)
    .where(eq(alertPreferences.userUid, uid))
    .limit(1);

  const providerStatus = getAlertProviderStatus();

  if (existing.length > 0) {
    const row = existing[0];
    return {
      emailEnabled: row.emailEnabled,
      smsEnabled: row.smsEnabled,
      emailAddress: row.emailAddress || fallbackEmail,
      phoneNumber: row.phoneNumber || '',
      budgetWarningPct: row.budgetWarningPct,
      budgetCriticalPct: row.budgetCriticalPct,
      anomalyZScoreThreshold: row.anomalyZScoreThreshold,
      highAmountThresholdInr: row.highAmountThresholdInr,
      minSeverity: row.minSeverity as AlertSeverity,
      monitoredCategories: Array.isArray(row.monitoredCategories) ? row.monitoredCategories : [],
      quietHoursStart: row.quietHoursStart,
      quietHoursEnd: row.quietHoursEnd,
      respectQuietHours: row.respectQuietHours,
      cooldownMinutes: row.cooldownMinutes,
      providerStatus,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const inserted = await db
    .insert(alertPreferences)
    .values({
      userUid: uid,
      emailEnabled: true,
      smsEnabled: false,
      emailAddress: fallbackEmail,
      phoneNumber: '',
      budgetWarningPct: 80,
      budgetCriticalPct: 100,
      anomalyZScoreThreshold: 1.6,
      highAmountThresholdInr: 25000,
      minSeverity: 'high',
      monitoredCategories: [],
      quietHoursStart: 22,
      quietHoursEnd: 7,
      respectQuietHours: false,
      cooldownMinutes: 60,
    })
    .returning();

  const row = inserted[0];
  return {
    emailEnabled: row.emailEnabled,
    smsEnabled: row.smsEnabled,
    emailAddress: row.emailAddress,
    phoneNumber: row.phoneNumber,
    budgetWarningPct: row.budgetWarningPct,
    budgetCriticalPct: row.budgetCriticalPct,
    anomalyZScoreThreshold: row.anomalyZScoreThreshold,
    highAmountThresholdInr: row.highAmountThresholdInr,
    minSeverity: row.minSeverity as AlertSeverity,
    monitoredCategories: Array.isArray(row.monitoredCategories) ? row.monitoredCategories : [],
    quietHoursStart: row.quietHoursStart,
    quietHoursEnd: row.quietHoursEnd,
    respectQuietHours: row.respectQuietHours,
    cooldownMinutes: row.cooldownMinutes,
    providerStatus,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function evaluateBudgetAlertsFallback(
  txs: TransactionRecord[],
  userBudgets: Array<{ category: string; monthlyLimit: number }>,
  prefs: AlertPreferences,
  targetTransactionId?: number
): { engine: string; evaluatedTransactions: number; candidates: AlertCandidate[]; plainEnglishSummary: string } {
  const expenses = txs.filter((t) => t.type === 'expense');
  const budgetMap = new Map<string, number>(Object.entries(DEFAULT_CATEGORY_BUDGETS));
  for (const b of userBudgets) {
    budgetMap.set(b.category, b.monthlyLimit);
  }

  const monitoredSet = new Set(prefs.monitoredCategories);
  const isMonitored = (category: string) => monitoredSet.size === 0 || monitoredSet.has(category);

  const amounts = expenses.map((e) => e.amount);
  const mean = amounts.length > 0 ? amounts.reduce((a, b) => a + b, 0) / amounts.length : 0;
  const variance =
    amounts.length > 1
      ? amounts.reduce((acc, v) => acc + (v - mean) ** 2, 0) / amounts.length
      : 0;
  const stdDev = Math.max(1500, Math.sqrt(variance));

  const categoryTotals = new Map<string, number>();
  for (const e of expenses) {
    categoryTotals.set(e.category, (categoryTotals.get(e.category) ?? 0) + e.amount);
  }

  const minRank = SEVERITY_RANK[prefs.minSeverity] ?? 2;
  const candidates: AlertCandidate[] = [];

  // 1. Category budget breach & warning checks
  for (const [category, spent] of categoryTotals.entries()) {
    if (!isMonitored(category)) continue;
    const limit = budgetMap.get(category) ?? 10000;
    const utilizationPct = Number(((spent / Math.max(1, limit)) * 100).toFixed(1));

    if (utilizationPct >= prefs.budgetCriticalPct) {
      const severity: AlertSeverity = 'critical';
      if (SEVERITY_RANK[severity] >= minRank) {
        candidates.push({
          triggerType: 'budget_breach',
          severity,
          category,
          title: `${category} budget exceeded (${utilizationPct}%)`,
          amountInr: Math.round(spent),
          zScore: 0,
          utilizationPct,
          budgetLimitInr: Math.round(limit),
          reason: `${category} spend reached ${formatInrPlain(spent)} against your ${formatInrPlain(limit)} monthly cap (${utilizationPct}%).`,
          recommendedAction: `Pause discretionary ${category} outlays or raise the monthly limit in SpendSmart AI.`,
        });
      }
    } else if (utilizationPct >= prefs.budgetWarningPct) {
      const severity: AlertSeverity = utilizationPct >= 92 ? 'high' : 'medium';
      if (SEVERITY_RANK[severity] >= minRank) {
        candidates.push({
          triggerType: 'budget_breach',
          severity,
          category,
          title: `${category} nearing monthly budget (${utilizationPct}%)`,
          amountInr: Math.round(spent),
          zScore: 0,
          utilizationPct,
          budgetLimitInr: Math.round(limit),
          reason: `${category} has consumed ${utilizationPct}% (${formatInrPlain(spent)} of ${formatInrPlain(limit)}).`,
          recommendedAction: `Keep remaining ${category} spend under ${formatInrPlain(Math.max(0, limit - spent))} this month.`,
        });
      }
    }
  }

  // 2. Transaction-level spending anomaly (Z-score & single-tx high-value spike)
  const scopedExpenses = targetTransactionId
    ? expenses.filter((e) => e.id === targetTransactionId)
    : expenses.slice(0, 20);

  for (const tx of scopedExpenses) {
    if (!isMonitored(tx.category)) continue;
    const zScore = Number(((tx.amount - mean) / stdDev).toFixed(2));
    const limit = budgetMap.get(tx.category) ?? 10000;
    const catSpent = categoryTotals.get(tx.category) ?? tx.amount;
    const utilizationPct = Number(((catSpent / Math.max(1, limit)) * 100).toFixed(1));

    const isZAnomaly = zScore >= prefs.anomalyZScoreThreshold || tx.isFlagged;
    const isHighAmount = tx.amount >= prefs.highAmountThresholdInr;

    if (!isZAnomaly && !isHighAmount) continue;

    let severity: AlertSeverity = 'medium';
    if ((isZAnomaly && isHighAmount) || zScore >= prefs.anomalyZScoreThreshold + 0.9 || tx.isFlagged) {
      severity = 'critical';
    } else if (zScore >= prefs.anomalyZScoreThreshold + 0.3 || tx.amount >= prefs.highAmountThresholdInr * 1.25) {
      severity = 'high';
    }

    if (SEVERITY_RANK[severity] < minRank) continue;

    const triggerType = isZAnomaly ? 'spending_anomaly' : 'high_value_spike';
    candidates.push({
      triggerType,
      severity,
      category: tx.category,
      title: tx.title,
      amountInr: Math.round(tx.amount),
      zScore,
      utilizationPct,
      budgetLimitInr: Math.round(limit),
      reason: isZAnomaly
        ? `"${tx.title}" (${formatInrPlain(tx.amount)}) scored Z=${zScore} above your normal ${formatInrPlain(mean)} average expense.`
        : `"${tx.title}" (${formatInrPlain(tx.amount)}) exceeded your single-transaction alert ceiling of ${formatInrPlain(prefs.highAmountThresholdInr)}.`,
      recommendedAction:
        severity === 'critical'
          ? 'Verify merchant authorization immediately and review card/UPI limits in FinGuard AI.'
          : 'Confirm this expense is planned and monitor your remaining monthly category buffer.',
    });
  }

  candidates.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.amountInr - a.amountInr);
  const topCandidates = candidates.slice(0, 8);

  const plainEnglishSummary =
    topCandidates.length > 0
      ? `Detected ${topCandidates.length} high-risk spending ${topCandidates.length === 1 ? 'anomaly' : 'anomalies'} matching your custom thresholds (highest: ${topCandidates[0].category} at ${formatInrPlain(topCandidates[0].amountInr)}).`
      : `All ${expenses.length} evaluated expenses are within your custom Z-score (${prefs.anomalyZScoreThreshold}σ), ₹${Math.round(prefs.highAmountThresholdInr).toLocaleString('en-IN')} ceiling, and budget limits.`;

  return {
    engine: 'node-fallback',
    evaluatedTransactions: expenses.length,
    candidates: topCandidates,
    plainEnglishSummary,
  };
}

export function buildSmsPayload(candidate: AlertCandidate): { subject: string; body: string } {
  const tag = candidate.severity.toUpperCase();
  const subject = `BharatFin ${tag} Alert: ${candidate.category}`;
  const zPart = candidate.zScore > 0 ? ` | Z=${candidate.zScore}` : '';
  const utilPart = candidate.utilizationPct > 0 ? ` | Budget ${candidate.utilizationPct}%` : '';
  const body =
    `[BharatFin ${tag}] ${candidate.category}: ${formatInrPlain(candidate.amountInr)}${zPart}${utilPart}. ` +
    `${candidate.reason} Action: ${candidate.recommendedAction}`.slice(0, 290);
  return { subject: sanitizeHeaderText(subject), body };
}

export function buildEmailPayload(candidate: AlertCandidate): {
  subject: string;
  textBody: string;
  htmlBody: string;
} {
  const tag = candidate.severity.toUpperCase();
  const subject = sanitizeHeaderText(
    `[BharatFin ${tag} Budget Alert] ${candidate.category} — ${formatInrPlain(candidate.amountInr)}`
  );
  const textBody = [
    `BharatFin Spending Anomaly Alert (${tag})`,
    `Category: ${candidate.category}`,
    `Trigger: ${candidate.title}`,
    `Amount: ${formatInrPlain(candidate.amountInr)}`,
    candidate.zScore > 0 ? `Anomaly Score (Z): ${candidate.zScore}` : null,
    candidate.utilizationPct > 0
      ? `Budget Utilization: ${candidate.utilizationPct}% of ${formatInrPlain(candidate.budgetLimitInr)}`
      : null,
    ``,
    `Why this triggered: ${candidate.reason}`,
    `Recommended next step: ${candidate.recommendedAction}`,
  ]
    .filter(Boolean)
    .join('\n');

  const safeTitle = escapeHtml(candidate.title);
  const safeCategory = escapeHtml(candidate.category);
  const safeReason = escapeHtml(candidate.reason);
  const safeAction = escapeHtml(candidate.recommendedAction);
  const badgeColor =
    candidate.severity === 'critical'
      ? '#DC2626'
      : candidate.severity === 'high'
        ? '#EA580C'
        : '#D97706';

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #F8FAFC; padding: 24px; color: #0F172A;">
      <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
        <div style="height: 4px; background: linear-gradient(90deg, #FF9933, #D4AF37, #138808);"></div>
        <div style="padding: 24px;">
          <div style="font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${badgeColor};">
            BharatFin ${escapeHtml(tag)} Spending Alert
          </div>
          <h2 style="margin: 8px 0 12px; font-size: 20px; color: #0F172A;">${safeTitle}</h2>
          <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: #334155;">${safeReason}</p>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px;">
            <tr>
              <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; color: #64748B;">Category</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: 600;">${safeCategory}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; color: #64748B;">Amount</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: 700;">${escapeHtml(formatInrPlain(candidate.amountInr))}</td>
            </tr>
            ${
              candidate.utilizationPct > 0
                ? `<tr>
                    <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; color: #64748B;">Budget Utilization</td>
                    <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: 600;">${escapeHtml(String(candidate.utilizationPct))}%</td>
                  </tr>`
                : ''
            }
            ${
              candidate.zScore > 0
                ? `<tr>
                    <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; color: #64748B;">Anomaly Z-Score</td>
                    <td style="padding: 8px 0; border-bottom: 1px solid #E2E8F0; text-align: right; font-weight: 600;">${escapeHtml(String(candidate.zScore))}σ</td>
                  </tr>`
                : ''
            }
          </table>
          <div style="background: #F1F5F9; border-radius: 8px; padding: 12px 14px; font-size: 13px; color: #1E293B;">
            <strong>Recommended Next Step:</strong> ${safeAction}
          </div>
        </div>
      </div>
    </div>
  `.trim();

  return { subject, textBody, htmlBody };
}

interface DeliveryOutcome {
  deliveryStatus: 'sent' | 'simulated_preview' | 'failed';
  providerName: string;
  providerMessageId: string;
  errorDetail: string;
}

async function dispatchEmailViaProvider(
  toEmail: string,
  subject: string,
  textBody: string,
  htmlBody: string
): Promise<DeliveryOutcome> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = sanitizeHeaderText(process.env.ALERT_FROM_EMAIL || 'BharatFin Alerts <alerts@bharatfin.in>');
  if (!apiKey || apiKey.length < 8) {
    return {
      deliveryStatus: 'simulated_preview',
      providerName: 'BharatFin Preview',
      providerMessageId: `preview-email-${Date.now()}`,
      errorDetail: '',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [sanitizeHeaderText(toEmail)],
        subject: sanitizeHeaderText(subject),
        text: textBody,
        html: htmlBody,
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return {
        deliveryStatus: 'failed',
        providerName: 'Resend Email API',
        providerMessageId: '',
        errorDetail: data.message || `HTTP ${res.status}`,
      };
    }
    return {
      deliveryStatus: 'sent',
      providerName: 'Resend Email API',
      providerMessageId: data.id || '',
      errorDetail: '',
    };
  } catch (err: unknown) {
    return {
      deliveryStatus: 'failed',
      providerName: 'Resend Email API',
      providerMessageId: '',
      errorDetail: err instanceof Error ? err.message : 'Email provider request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function dispatchSmsViaProvider(toPhone: string, body: string): Promise<DeliveryOutcome> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromPhone = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!sid || !token || !fromPhone || sid.length < 8) {
    return {
      deliveryStatus: 'simulated_preview',
      providerName: 'BharatFin Preview',
      providerMessageId: `preview-sms-${Date.now()}`,
      errorDetail: '',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const form = new URLSearchParams({
      To: toPhone,
      From: fromPhone,
      Body: body,
    });
    const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) {
      return {
        deliveryStatus: 'failed',
        providerName: 'Twilio SMS API',
        providerMessageId: '',
        errorDetail: data.message || `HTTP ${res.status}`,
      };
    }
    return {
      deliveryStatus: 'sent',
      providerName: 'Twilio SMS API',
      providerMessageId: data.sid || '',
      errorDetail: '',
    };
  } catch (err: unknown) {
    return {
      deliveryStatus: 'failed',
      providerName: 'Twilio SMS API',
      providerMessageId: '',
      errorDetail: err instanceof Error ? err.message : 'SMS provider request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function persistAndDispatchCandidate(
  uid: string,
  prefs: AlertPreferences,
  candidate: AlertCandidate,
  channelsOverride?: AlertChannel[]
): Promise<AlertNotificationRecord[]> {
  const channels: AlertChannel[] = channelsOverride ?? [];
  if (!channelsOverride) {
    if (prefs.emailEnabled && prefs.emailAddress) channels.push('email');
    if (prefs.smsEnabled && prefs.phoneNumber) channels.push('sms');
  }

  const createdRecords: AlertNotificationRecord[] = [];
  for (const channel of channels) {
    if (channel === 'email' && prefs.emailAddress) {
      const email = buildEmailPayload(candidate);
      const outcome = await dispatchEmailViaProvider(
        prefs.emailAddress,
        email.subject,
        email.textBody,
        email.htmlBody
      );
      const inserted = await db
        .insert(alertNotifications)
        .values({
          userUid: uid,
          channel: 'email',
          recipient: prefs.emailAddress,
          severity: candidate.severity,
          triggerType: candidate.triggerType,
          category: candidate.category,
          amountInr: candidate.amountInr,
          zScore: candidate.zScore,
          utilizationPct: candidate.utilizationPct,
          subject: email.subject,
          messageBody: email.textBody,
          deliveryStatus: outcome.deliveryStatus,
          providerName: outcome.providerName,
          providerMessageId: outcome.providerMessageId,
          errorDetail: outcome.errorDetail,
          acknowledged: false,
        })
        .returning();
      const row = inserted[0];
      createdRecords.push({
        id: row.id,
        channel: 'email',
        recipient: row.recipient,
        severity: row.severity as AlertSeverity,
        triggerType: row.triggerType as AlertNotificationRecord['triggerType'],
        category: row.category,
        amountInr: row.amountInr,
        zScore: row.zScore,
        utilizationPct: row.utilizationPct,
        subject: row.subject,
        messageBody: row.messageBody,
        deliveryStatus: row.deliveryStatus as AlertNotificationRecord['deliveryStatus'],
        providerName: row.providerName,
        providerMessageId: row.providerMessageId,
        errorDetail: row.errorDetail,
        acknowledged: row.acknowledged,
        createdAt: row.createdAt.toISOString(),
      });
    } else if (channel === 'sms' && prefs.phoneNumber) {
      const sms = buildSmsPayload(candidate);
      const outcome = await dispatchSmsViaProvider(prefs.phoneNumber, sms.body);
      const inserted = await db
        .insert(alertNotifications)
        .values({
          userUid: uid,
          channel: 'sms',
          recipient: prefs.phoneNumber,
          severity: candidate.severity,
          triggerType: candidate.triggerType,
          category: candidate.category,
          amountInr: candidate.amountInr,
          zScore: candidate.zScore,
          utilizationPct: candidate.utilizationPct,
          subject: sms.subject,
          messageBody: sms.body,
          deliveryStatus: outcome.deliveryStatus,
          providerName: outcome.providerName,
          providerMessageId: outcome.providerMessageId,
          errorDetail: outcome.errorDetail,
          acknowledged: false,
        })
        .returning();
      const row = inserted[0];
      createdRecords.push({
        id: row.id,
        channel: 'sms',
        recipient: row.recipient,
        severity: row.severity as AlertSeverity,
        triggerType: row.triggerType as AlertNotificationRecord['triggerType'],
        category: row.category,
        amountInr: row.amountInr,
        zScore: row.zScore,
        utilizationPct: row.utilizationPct,
        subject: row.subject,
        messageBody: row.messageBody,
        deliveryStatus: row.deliveryStatus as AlertNotificationRecord['deliveryStatus'],
        providerName: row.providerName,
        providerMessageId: row.providerMessageId,
        errorDetail: row.errorDetail,
        acknowledged: row.acknowledged,
        createdAt: row.createdAt.toISOString(),
      });
    }
  }
  return createdRecords;
}

export async function evaluateAndDispatchBudgetAlerts(params: {
  uid: string;
  userEmail: string;
  transactions: TransactionRecord[];
  budgets: Array<{ category: string; monthlyLimit: number }>;
  forceBypassCooldown?: boolean;
  targetTransactionId?: number;
}): Promise<AlertEvaluationResponse> {
  const prefs = await getOrCreateAlertPreferences(params.uid, params.userEmail);

  const pythonPayload = {
    transactions: params.transactions,
    budgets: params.budgets,
    preferences: {
      budgetWarningPct: prefs.budgetWarningPct,
      budgetCriticalPct: prefs.budgetCriticalPct,
      anomalyZScoreThreshold: prefs.anomalyZScoreThreshold,
      highAmountThresholdInr: prefs.highAmountThresholdInr,
      minSeverity: prefs.minSeverity,
      monitoredCategories: prefs.monitoredCategories,
    },
    targetTransactionId: params.targetTransactionId ?? null,
  };

  const evalResult =
    (await postPythonEngine<{
      engine: string;
      evaluatedTransactions: number;
      candidates: AlertCandidate[];
      plainEnglishSummary: string;
    }>('/evaluate/budget-alerts', pythonPayload)) ??
    evaluateBudgetAlertsFallback(
      params.transactions,
      params.budgets,
      prefs,
      params.targetTransactionId
    );

  const quietNow =
    prefs.respectQuietHours &&
    !params.forceBypassCooldown &&
    isWithinQuietHours(getCurrentIstHour(), prefs.quietHoursStart, prefs.quietHoursEnd);

  if (quietNow || (!prefs.emailEnabled && !prefs.smsEnabled)) {
    return {
      engine: evalResult.engine,
      evaluatedTransactions: evalResult.evaluatedTransactions,
      candidatesDetected: evalResult.candidates.length,
      dispatchedCount: 0,
      skippedByQuietHours: quietNow,
      skippedByCooldown: 0,
      candidates: evalResult.candidates,
      notifications: [],
      plainEnglishSummary: quietNow
        ? `${evalResult.plainEnglishSummary} Delivery paused due to IST quiet hours (${prefs.quietHoursStart}:00–${prefs.quietHoursEnd}:00).`
        : evalResult.plainEnglishSummary,
    };
  }

  // Cooldown lookup to avoid spamming the same category & trigger type repeatedly
  const cooldownSince = new Date(Date.now() - Math.max(1, prefs.cooldownMinutes) * 60 * 1000);
  const recentRows = params.forceBypassCooldown
    ? []
    : await db
        .select({
          category: alertNotifications.category,
          triggerType: alertNotifications.triggerType,
        })
        .from(alertNotifications)
        .where(
          and(
            eq(alertNotifications.userUid, params.uid),
            gte(alertNotifications.createdAt, cooldownSince)
          )
        )
        .orderBy(desc(alertNotifications.createdAt))
        .limit(40);

  const recentKeys = new Set(recentRows.map((r) => `${r.category}::${r.triggerType}`));

  let skippedByCooldown = 0;
  const dispatchedNotifications: AlertNotificationRecord[] = [];

  for (const candidate of evalResult.candidates.slice(0, 4)) {
    const key = `${candidate.category}::${candidate.triggerType}`;
    if (!params.forceBypassCooldown && recentKeys.has(key)) {
      skippedByCooldown += 1;
      continue;
    }
    const created = await persistAndDispatchCandidate(params.uid, prefs, candidate);
    dispatchedNotifications.push(...created);
    recentKeys.add(key);
  }

  return {
    engine: evalResult.engine,
    evaluatedTransactions: evalResult.evaluatedTransactions,
    candidatesDetected: evalResult.candidates.length,
    dispatchedCount: dispatchedNotifications.length,
    skippedByQuietHours: false,
    skippedByCooldown,
    candidates: evalResult.candidates,
    notifications: dispatchedNotifications,
    plainEnglishSummary: evalResult.plainEnglishSummary,
  };
}

export async function dispatchTestBudgetAlert(params: {
  uid: string;
  userEmail: string;
  channels?: AlertChannel[];
  sampleCategory?: string;
  sampleAmountInr?: number;
}): Promise<AlertNotificationRecord[]> {
  const prefs = await getOrCreateAlertPreferences(params.uid, params.userEmail);
  const category = params.sampleCategory || 'Shopping';
  const amount = params.sampleAmountInr ?? Math.max(18500, Math.round(prefs.highAmountThresholdInr * 1.15));

  const testCandidate: AlertCandidate = {
    triggerType: 'test_alert',
    severity: 'high',
    category,
    title: `Test High-Risk Spending Anomaly (${category})`,
    amountInr: amount,
    zScore: Number((prefs.anomalyZScoreThreshold + 0.6).toFixed(2)),
    utilizationPct: Math.max(prefs.budgetWarningPct + 12, 95),
    budgetLimitInr: DEFAULT_CATEGORY_BUDGETS[category] ?? 15000,
    reason: `Test verification alert: ${formatInrPlain(amount)} in ${category} exceeded your custom Z≥${prefs.anomalyZScoreThreshold}σ and ${prefs.budgetWarningPct}% budget thresholds.`,
    recommendedAction: 'No action needed — your BharatFin customizable alert channel is active and verified.',
  };

  return persistAndDispatchCandidate(params.uid, prefs, testCandidate, params.channels);
}
