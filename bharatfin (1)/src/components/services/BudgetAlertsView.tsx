import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCheck,
  Clock,
  Mail,
  Radar,
  Save,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { formatINR } from '../../utils/formatters';
import type {
  AlertEvaluationResponse,
  AlertNotificationRecord,
  AlertPreferences,
  AlertSeverity,
} from '../../types/bharatfin';

const ALL_CATEGORIES = [
  'Housing',
  'Groceries',
  'Food & Dining',
  'Utilities',
  'Transport',
  'Shopping',
  'Healthcare',
  'Entertainment',
];

const ALERT_PRESETS: Array<{
  id: string;
  label: string;
  hint: string;
  values: Partial<AlertPreferences>;
}> = [
  {
    id: 'strict',
    label: 'Strict Guard',
    hint: 'Catch early spikes (75% budget, Z ≥ 1.3σ, ₹15k cap)',
    values: {
      budgetWarningPct: 75,
      budgetCriticalPct: 95,
      anomalyZScoreThreshold: 1.3,
      highAmountThresholdInr: 15000,
      minSeverity: 'medium',
      cooldownMinutes: 30,
    },
  },
  {
    id: 'balanced',
    label: 'Balanced Household',
    hint: 'Recommended daily balance (80% budget, Z ≥ 1.6σ, ₹25k cap)',
    values: {
      budgetWarningPct: 80,
      budgetCriticalPct: 100,
      anomalyZScoreThreshold: 1.6,
      highAmountThresholdInr: 25000,
      minSeverity: 'high',
      cooldownMinutes: 60,
    },
  },
  {
    id: 'high-value',
    label: 'High-Value Watch',
    hint: 'Critical spikes only (90% budget, Z ≥ 2.1σ, ₹50k cap)',
    values: {
      budgetWarningPct: 90,
      budgetCriticalPct: 110,
      anomalyZScoreThreshold: 2.1,
      highAmountThresholdInr: 50000,
      minSeverity: 'critical',
      cooldownMinutes: 120,
    },
  },
];

const DEFAULT_PREFS: AlertPreferences = {
  emailEnabled: true,
  smsEnabled: false,
  emailAddress: '',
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
};

function severityBadgeClass(severity: AlertSeverity): string {
  if (severity === 'critical') {
    return 'bg-[var(--bf-danger-soft)] text-[var(--bf-danger)] border-[var(--bf-danger)]/30';
  }
  if (severity === 'high') {
    return 'bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)] border-[var(--bf-saffron)]/35';
  }
  return 'bg-[var(--bf-indigo-soft)] text-[var(--bf-indigo)] border-[var(--bf-indigo)]/30';
}

function formatTriggerLabel(triggerType: AlertNotificationRecord['triggerType']): string {
  switch (triggerType) {
    case 'spending_anomaly':
      return 'Z-Score Spend Anomaly';
    case 'budget_breach':
      return 'Budget Threshold Breach';
    case 'high_value_spike':
      return 'High-Value Single Expense';
    case 'test_alert':
      return 'Channel Verification Test';
    default:
      return triggerType;
  }
}

export function BudgetAlertsView() {
  const [prefs, setPrefs] = useState<AlertPreferences>(DEFAULT_PREFS);
  const [history, setHistory] = useState<AlertNotificationRecord[]>([]);
  const [unacknowledgedCount, setUnacknowledgedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastEval, setLastEval] = useState<AlertEvaluationResponse | null>(null);
  const [channelFilter, setChannelFilter] = useState<'all' | 'email' | 'sms' | 'unread'>('all');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prefRes, histRes] = await Promise.all([
        apiRequest<AlertPreferences>('/alerts/preferences'),
        apiRequest<{
          notifications: AlertNotificationRecord[];
          unacknowledgedCount: number;
        }>('/alerts/history'),
      ]);
      setPrefs(prefRes);
      setHistory(histRes.notifications);
      setUnacknowledgedCount(histRes.unacknowledgedCount);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load alert settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const applyPreset = (values: Partial<AlertPreferences>, label: string) => {
    setPrefs((prev) => ({ ...prev, ...values }));
    setFeedback(`Loaded "${label}" preset — click Save Alert Rules to apply.`);
    setError(null);
  };

  const toggleCategory = (cat: string) => {
    setPrefs((prev) => {
      const exists = prev.monitoredCategories.includes(cat);
      return {
        ...prev,
        monitoredCategories: exists
          ? prev.monitoredCategories.filter((c) => c !== cat)
          : [...prev.monitoredCategories, cat],
      };
    });
  };

  const normalizeIndianPhone = (raw: string): string => {
    const cleaned = raw.replace(/[\s()-]/g, '');
    if (/^[6-9]\d{9}$/.test(cleaned)) {
      return `+91${cleaned}`;
    }
    return cleaned;
  };

  const handleSave = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    const normalizedPhone = prefs.phoneNumber.trim()
      ? normalizeIndianPhone(prefs.phoneNumber.trim())
      : '';
    const payload = {
      emailEnabled: prefs.emailEnabled,
      smsEnabled: prefs.smsEnabled,
      emailAddress: prefs.emailAddress.trim(),
      phoneNumber: normalizedPhone,
      budgetWarningPct: Number(prefs.budgetWarningPct),
      budgetCriticalPct: Number(prefs.budgetCriticalPct),
      anomalyZScoreThreshold: Number(prefs.anomalyZScoreThreshold),
      highAmountThresholdInr: Number(prefs.highAmountThresholdInr),
      minSeverity: prefs.minSeverity,
      monitoredCategories: prefs.monitoredCategories,
      quietHoursStart: Number(prefs.quietHoursStart),
      quietHoursEnd: Number(prefs.quietHoursEnd),
      respectQuietHours: prefs.respectQuietHours,
      cooldownMinutes: Number(prefs.cooldownMinutes),
    };

    try {
      const saved = await apiRequest<AlertPreferences>('/alerts/preferences', {
        method: 'PUT',
        body: payload,
      });
      setPrefs(saved);
      setFeedback('Customizable SMS and email alert rules saved to PostgreSQL.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save alert preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleScanNow = async () => {
    setScanning(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await apiRequest<AlertEvaluationResponse>('/alerts/evaluate', {
        method: 'POST',
        body: { forceBypassCooldown: true },
      });
      setLastEval(result);
      setFeedback(
        result.dispatchedCount > 0
          ? `${result.plainEnglishSummary} Dispatched ${result.dispatchedCount} alert notification${result.dispatchedCount > 1 ? 's' : ''}.`
          : result.plainEnglishSummary
      );
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to scan transactions.');
    } finally {
      setScanning(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    setError(null);
    setFeedback(null);
    try {
      // Save unsaved edits first so test uses current inputs
      const normalizedPhone = prefs.phoneNumber.trim()
        ? normalizeIndianPhone(prefs.phoneNumber.trim())
        : '';
      await apiRequest<AlertPreferences>('/alerts/preferences', {
        method: 'PUT',
        body: {
          emailEnabled: prefs.emailEnabled,
          smsEnabled: prefs.smsEnabled,
          emailAddress: prefs.emailAddress.trim(),
          phoneNumber: normalizedPhone,
          budgetWarningPct: Number(prefs.budgetWarningPct),
          budgetCriticalPct: Number(prefs.budgetCriticalPct),
          anomalyZScoreThreshold: Number(prefs.anomalyZScoreThreshold),
          highAmountThresholdInr: Number(prefs.highAmountThresholdInr),
          minSeverity: prefs.minSeverity,
          monitoredCategories: prefs.monitoredCategories,
          quietHoursStart: Number(prefs.quietHoursStart),
          quietHoursEnd: Number(prefs.quietHoursEnd),
          respectQuietHours: prefs.respectQuietHours,
          cooldownMinutes: Number(prefs.cooldownMinutes),
        },
      });

      const res = await apiRequest<{
        dispatchedCount: number;
        notifications: AlertNotificationRecord[];
      }>('/alerts/test', {
        method: 'POST',
        body: {
          sampleCategory: prefs.monitoredCategories[0] || 'Shopping',
          sampleAmountInr: Math.round(prefs.highAmountThresholdInr * 1.15),
        },
      });
      setFeedback(
        `Sent ${res.dispatchedCount} test alert${res.dispatchedCount > 1 ? 's' : ''}. Review delivery details in the log below.`
      );
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send test alert.');
    } finally {
      setTesting(false);
    }
  };

  const handleAcknowledge = async (id: number) => {
    try {
      await apiRequest(`/alerts/history/${id}/acknowledge`, { method: 'PATCH' });
      setHistory((prev) => prev.map((item) => (item.id === id ? { ...item, acknowledged: true } : item)));
      setUnacknowledgedCount((prev) => Math.max(0, prev - 1));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to acknowledge alert.');
    }
  };

  const handleAcknowledgeAll = async () => {
    try {
      await apiRequest('/alerts/history/acknowledge-all', { method: 'PATCH' });
      setHistory((prev) => prev.map((item) => ({ ...item, acknowledged: true })));
      setUnacknowledgedCount(0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to mark all alerts reviewed.');
    }
  };

  const filteredHistory = history.filter((item) => {
    if (channelFilter === 'email') return item.channel === 'email';
    if (channelFilter === 'sms') return item.channel === 'sms';
    if (channelFilter === 'unread') return !item.acknowledged;
    return true;
  });

  const sampleCategory = prefs.monitoredCategories[0] || 'Shopping';
  const sampleAmount = Math.round(prefs.highAmountThresholdInr * 1.15);
  const previewSms = `[BharatFin HIGH] ${sampleCategory}: ${formatINR(sampleAmount)} | Z=${(
    Number(prefs.anomalyZScoreThreshold) + 0.5
  ).toFixed(1)} | Budget ${Math.min(140, Number(prefs.budgetWarningPct) + 18)}%. Spike exceeded your custom alert ceiling. Action: Verify in SpendSmart AI.`;

  if (loading) {
    return <div className="bf-card h-96 rounded-xl" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
            Customizable SMS & Email Budget Alerts
          </h1>
          <p className="mt-1 text-xs text-[var(--bf-muted)]">
            Configure personal thresholds for high-risk spending anomalies, Z-score spikes, and category budget breaches — evaluated in real time by Python 3.11.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleScanNow}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bf-border-strong)] bg-[var(--bf-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Radar className="h-3.5 w-3.5 text-[var(--bf-indigo)]" />
            {scanning ? 'Scanning...' : 'Scan Spending Now'}
          </button>
          <button
            type="button"
            onClick={handleSendTest}
            disabled={testing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            {testing ? 'Sending Test...' : 'Send Test Alert'}
          </button>
        </div>
      </div>

      {/* Live / Preview Delivery Status Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="bf-card rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--bf-muted)]">Email Channel</span>
            <Mail className="h-4 w-4 text-[var(--bf-indigo)]" />
          </div>
          <div className="mt-1.5 text-sm font-bold text-[var(--bf-ink)]">
            {prefs.emailEnabled ? 'Active' : 'Paused'} ·{' '}
            <span className="text-[var(--bf-indigo)]">
              {prefs.providerStatus?.emailConfigured ? 'Live Resend API' : 'Preview Mode'}
            </span>
          </div>
          <div className="mt-1 truncate text-xs text-[var(--bf-muted)]">
            {prefs.emailAddress || 'No email set yet'}
          </div>
        </div>

        <div className="bf-card rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--bf-muted)]">SMS Channel</span>
            <Smartphone className="h-4 w-4 text-[var(--bf-emerald)]" />
          </div>
          <div className="mt-1.5 text-sm font-bold text-[var(--bf-ink)]">
            {prefs.smsEnabled ? 'Active' : 'Paused'} ·{' '}
            <span className="text-[var(--bf-emerald)]">
              {prefs.providerStatus?.smsConfigured ? 'Live Twilio SMS' : 'Preview Mode'}
            </span>
          </div>
          <div className="mt-1 truncate text-xs text-[var(--bf-muted)]">
            {prefs.phoneNumber || 'Add +91 mobile number to enable'}
          </div>
        </div>

        <div className="bf-card rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--bf-muted)]">Unreviewed Alerts</span>
            <BellRing className="h-4 w-4 text-[var(--bf-saffron)]" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-[var(--bf-ink)] tabular-nums">
            {unacknowledgedCount}{' '}
            <span className="font-sans text-xs font-medium text-[var(--bf-muted)]">
              of {history.length} logged
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--bf-muted)]">
            Auto-checked whenever a new expense is added
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs font-medium text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      {feedback && (
        <div className="rounded-lg border border-[var(--bf-emerald)]/35 bg-[var(--bf-emerald-soft)] px-4 py-3 text-xs font-medium text-[var(--bf-emerald)]">
          {feedback}
        </div>
      )}

      {lastEval && lastEval.candidates.length > 0 && (
        <div className="bf-card rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold uppercase tracking-wide text-[var(--bf-saffron)]">
              Latest Python 3.11 Anomaly Scan ({lastEval.candidatesDetected} Detected)
            </div>
            <span className="text-[11px] font-mono text-[var(--bf-muted)]">
              {lastEval.evaluatedTransactions} expenses analyzed
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {lastEval.candidates.slice(0, 4).map((cand, idx) => (
              <div
                key={`${cand.category}-${cand.title}-${idx}`}
                className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--bf-ink)]">{cand.title}</span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(cand.severity)}`}
                  >
                    {cand.severity}
                  </span>
                </div>
                <p className="mt-1.5 text-[var(--bf-muted)]">{cand.reason}</p>
                <div className="mt-2 font-medium text-[var(--bf-ink)]">
                  Next step: <span className="font-normal text-[var(--bf-muted)]">{cand.recommendedAction}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Channel & Sensitivity Configuration */}
        <div className="space-y-6 lg:col-span-7">
          {/* Sensitivity Presets */}
          <div className="bf-card rounded-xl p-6">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[var(--bf-saffron)]" />
              <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
                Quick Sensitivity Presets
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--bf-muted)]">
              Pick a starting profile and fine-tune any threshold below.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {ALERT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.values, preset.label)}
                  className="bf-card-interactive rounded-lg p-3.5 text-left cursor-pointer"
                >
                  <div className="text-xs font-bold text-[var(--bf-ink)]">{preset.label}</div>
                  <div className="mt-1 text-[11px] leading-snug text-[var(--bf-muted)]">
                    {preset.hint}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Delivery Channels */}
          <div className="bf-card rounded-xl p-6 space-y-5">
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              1. Delivery Channels (Email & SMS)
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Email */}
              <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--bf-ink)]">
                    <Mail className="h-4 w-4 text-[var(--bf-indigo)]" />
                    Email Alerts
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.emailEnabled}
                    onChange={(e) => setPrefs((p) => ({ ...p, emailEnabled: e.target.checked }))}
                    className="h-4 w-4 accent-[var(--bf-saffron)] cursor-pointer"
                  />
                </label>
                <div className="mt-3">
                  <label className="block text-[11px] font-medium text-[var(--bf-muted)]">
                    Alert Recipient Email
                  </label>
                  <input
                    type="email"
                    value={prefs.emailAddress}
                    onChange={(e) => setPrefs((p) => ({ ...p, emailAddress: e.target.value }))}
                    placeholder="you@example.com"
                    className="bf-input mt-1 w-full rounded-lg px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* SMS */}
              <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--bf-ink)]">
                    <Smartphone className="h-4 w-4 text-[var(--bf-emerald)]" />
                    SMS Alerts
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.smsEnabled}
                    onChange={(e) => setPrefs((p) => ({ ...p, smsEnabled: e.target.checked }))}
                    className="h-4 w-4 accent-[var(--bf-saffron)] cursor-pointer"
                  />
                </label>
                <div className="mt-3">
                  <label className="block text-[11px] font-medium text-[var(--bf-muted)]">
                    Mobile Number (E.164, e.g. +919876543210)
                  </label>
                  <input
                    type="tel"
                    value={prefs.phoneNumber}
                    onChange={(e) => setPrefs((p) => ({ ...p, phoneNumber: e.target.value }))}
                    onBlur={() =>
                      setPrefs((p) => ({
                        ...p,
                        phoneNumber: p.phoneNumber.trim()
                          ? normalizeIndianPhone(p.phoneNumber.trim())
                          : '',
                      }))
                    }
                    placeholder="+919876543210"
                    className="bf-input mt-1 w-full rounded-lg px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Anomaly & Budget Thresholds */}
          <div className="bf-card rounded-xl p-6 space-y-5">
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              2. Anomaly Detection & Budget Rules
            </h2>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-[var(--bf-ink)]">Budget Warning Threshold</label>
                  <span className="font-mono font-bold text-[var(--bf-saffron)]">
                    {prefs.budgetWarningPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={prefs.budgetWarningPct}
                  onChange={(e) => {
                    const warn = Number(e.target.value);
                    setPrefs((p) => ({
                      ...p,
                      budgetWarningPct: warn,
                      budgetCriticalPct: Math.max(p.budgetCriticalPct, warn + 5),
                    }));
                  }}
                  className="mt-2 w-full accent-[var(--bf-saffron)] cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-[var(--bf-muted)]">
                  Warn early when a category reaches this share of its monthly budget.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-[var(--bf-ink)]">Critical Breach Threshold</label>
                  <span className="font-mono font-bold text-[var(--bf-danger)]">
                    {prefs.budgetCriticalPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={150}
                  step={5}
                  value={prefs.budgetCriticalPct}
                  onChange={(e) => {
                    const crit = Number(e.target.value);
                    setPrefs((p) => ({
                      ...p,
                      budgetCriticalPct: Math.max(crit, p.budgetWarningPct + 5),
                    }));
                  }}
                  className="mt-2 w-full accent-[var(--bf-danger)] cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-[var(--bf-muted)]">
                  Triggers an urgent critical alert when spending exceeds this limit.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-[var(--bf-ink)]">Anomaly Z-Score Sensitivity</label>
                  <span className="font-mono font-bold text-[var(--bf-indigo)]">
                    {Number(prefs.anomalyZScoreThreshold).toFixed(1)}σ
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={3.5}
                  step={0.1}
                  value={prefs.anomalyZScoreThreshold}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, anomalyZScoreThreshold: Number(e.target.value) }))
                  }
                  className="mt-2 w-full accent-[var(--bf-indigo)] cursor-pointer"
                />
                <p className="mt-1 text-[11px] text-[var(--bf-muted)]">
                  Lower σ catches subtle spikes; higher σ alerts only on major outliers.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--bf-ink)]">
                  Single-Expense Ceiling (₹)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={prefs.highAmountThresholdInr}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      highAmountThresholdInr: Math.max(1000, Number(e.target.value) || 1000),
                    }))
                  }
                  className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-xs"
                />
                <p className="mt-1 text-[11px] text-[var(--bf-muted)]">
                  Alert immediately if any single expense crosses this INR amount.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[var(--bf-border)] pt-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[var(--bf-ink)]">
                  Minimum Alert Severity
                </label>
                <select
                  value={prefs.minSeverity}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, minSeverity: e.target.value as AlertSeverity }))
                  }
                  className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-xs"
                >
                  <option value="medium">Medium, High & Critical</option>
                  <option value="high">High & Critical Only</option>
                  <option value="critical">Critical Anomalies Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--bf-ink)]">
                  Duplicate Alert Cooldown
                </label>
                <select
                  value={prefs.cooldownMinutes}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, cooldownMinutes: Number(e.target.value) }))
                  }
                  className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-xs"
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour (Recommended)</option>
                  <option value={180}>3 hours</option>
                  <option value={720}>12 hours</option>
                </select>
              </div>
            </div>

            {/* Category Watchlist */}
            <div className="border-t border-[var(--bf-border)] pt-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--bf-ink)]">
                  Monitored Categories
                </label>
                <button
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, monitoredCategories: [] }))}
                  className="text-[11px] font-semibold text-[var(--bf-indigo)] hover:underline cursor-pointer"
                >
                  {prefs.monitoredCategories.length === 0
                    ? 'Monitoring All Categories'
                    : 'Reset to All Categories'}
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {ALL_CATEGORIES.map((cat) => {
                  const selected = prefs.monitoredCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--bf-saffron)] bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)] font-semibold'
                          : 'border-[var(--bf-border)] bg-[var(--bf-elevated)] text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--bf-muted)]">
                Leave unselected to monitor every spending category automatically.
              </p>
            </div>

            {/* Quiet Hours */}
            <div className="border-t border-[var(--bf-border)] pt-4">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--bf-ink)]">
                  <Clock className="h-4 w-4 text-[var(--bf-indigo)]" />
                  Pause SMS & Email During IST Quiet Hours
                </span>
                <input
                  type="checkbox"
                  checked={prefs.respectQuietHours}
                  onChange={(e) => setPrefs((p) => ({ ...p, respectQuietHours: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--bf-saffron)] cursor-pointer"
                />
              </label>
              {prefs.respectQuietHours && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--bf-muted)]">Start Hour (IST)</label>
                    <select
                      value={prefs.quietHoursStart}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, quietHoursStart: Number(e.target.value) }))
                      }
                      className="bf-input mt-1 w-full rounded-lg px-3 py-1.5 text-xs"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00 IST
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--bf-muted)]">End Hour (IST)</label>
                    <select
                      value={prefs.quietHoursEnd}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, quietHoursEnd: Number(e.target.value) }))
                      }
                      className="bf-input mt-1 w-full rounded-lg px-3 py-1.5 text-xs"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00 IST
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--bf-emerald)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving Rules...' : 'Save Alert Rules'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Live Message Preview & Security Safeguards */}
        <div className="space-y-6 lg:col-span-5">
          <div className="bf-card rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              Live Alert Preview
            </h2>
            <p className="text-xs text-[var(--bf-muted)]">
              Exact formatting delivered when a high-risk anomaly matches your rules.
            </p>

            {/* SMS Preview */}
            <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--bf-muted)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--bf-emerald)]">
                  <Smartphone className="h-3.5 w-3.5" />
                  SMS Message ({prefs.phoneNumber || '+91...'})
                </span>
                <span className="font-mono">{previewSms.length} chars</span>
              </div>
              <p className="mt-2 font-mono text-[11px] leading-relaxed text-[var(--bf-ink)]">
                {previewSms}
              </p>
            </div>

            {/* Email Preview */}
            <div className="rounded-xl border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--bf-indigo)]">
                <Mail className="h-3.5 w-3.5" />
                Email Alert ({prefs.emailAddress || 'recipient@domain.com'})
              </div>
              <div className="text-xs font-bold text-[var(--bf-ink)]">
                Subject: [BharatFin HIGH Budget Alert] {sampleCategory} — {formatINR(sampleAmount)}
              </div>
              <p className="text-xs leading-relaxed text-[var(--bf-muted)]">
                Flags single expenses over {formatINR(prefs.highAmountThresholdInr)}, statistical spikes above{' '}
                {Number(prefs.anomalyZScoreThreshold).toFixed(1)}σ, or {sampleCategory} spend crossing{' '}
                {prefs.budgetWarningPct}% / {prefs.budgetCriticalPct}% of your monthly cap, with plain-English remediation steps.
              </p>
            </div>

            {(!prefs.providerStatus?.emailConfigured || !prefs.providerStatus?.smsConfigured) && (
              <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-canvas-alt)] p-3.5 text-[11px] leading-relaxed text-[var(--bf-muted)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--bf-ink)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--bf-emerald)]" />
                  Live Delivery Setup
                </div>
                <p className="mt-1">
                  Alerts are fully logged and testable right now in Preview Mode. To send live external emails or SMS messages, add{' '}
                  <span className="font-mono text-[var(--bf-ink)]">RESEND_API_KEY</span> or{' '}
                  <span className="font-mono text-[var(--bf-ink)]">TWILIO_ACCOUNT_SID</span> /{' '}
                  <span className="font-mono text-[var(--bf-ink)]">TWILIO_AUTH_TOKEN</span> /{' '}
                  <span className="font-mono text-[var(--bf-ink)]">TWILIO_FROM_NUMBER</span> in your server Secrets.
                </p>
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Alert Notification History */}
      <div className="bf-card rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bf-border)] pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--bf-ink)]">
              SMS & Email Alert Delivery Log
            </h2>
            <p className="mt-0.5 text-xs text-[var(--bf-muted)]">
              Every triggered anomaly alert and channel verification recorded in PostgreSQL.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'email', 'sms', 'unread'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setChannelFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  channelFilter === tab
                    ? 'bg-[var(--bf-saffron-soft)] text-[var(--bf-saffron)]'
                    : 'bg-[var(--bf-elevated)] text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
                }`}
              >
                {tab === 'unread' ? `Unreviewed (${unacknowledgedCount})` : tab}
              </button>
            ))}
            {unacknowledgedCount > 0 && (
              <button
                type="button"
                onClick={handleAcknowledgeAll}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-emerald)] cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5 text-[var(--bf-emerald)]" />
                Mark All Reviewed
              </button>
            )}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--bf-muted)]">
            No alert notifications in this filter yet. Click <span className="font-semibold text-[var(--bf-ink)]">Scan Spending Now</span> or{' '}
            <span className="font-semibold text-[var(--bf-ink)]">Send Test Alert</span> above to verify your channels.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-4 transition-colors ${
                  item.acknowledged
                    ? 'border-[var(--bf-border)] bg-[var(--bf-elevated)]/60'
                    : 'border-[var(--bf-saffron)]/35 bg-[var(--bf-elevated)]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.channel === 'sms' ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bf-emerald-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--bf-emerald)]">
                          <Smartphone className="h-3 w-3" />
                          SMS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bf-indigo-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--bf-indigo)]">
                          <Mail className="h-3 w-3" />
                          Email
                        </span>
                      )}
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${severityBadgeClass(item.severity)}`}
                      >
                        {item.severity}
                      </span>
                      <span className="text-xs font-bold text-[var(--bf-ink)]">
                        {formatTriggerLabel(item.triggerType)} · {item.category}
                      </span>
                      <span className="text-[11px] text-[var(--bf-muted)]">
                        to {item.recipient}
                      </span>
                    </div>

                    <div className="mt-1.5 text-xs font-semibold text-[var(--bf-ink)]">
                      {item.subject}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[var(--bf-muted)]">
                      {item.messageBody}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--bf-subtle)]">
                      <span>Amount: {formatINR(item.amountInr)}</span>
                      {item.zScore > 0 && <span>Z-Score: {item.zScore}σ</span>}
                      {item.utilizationPct > 0 && <span>Budget: {item.utilizationPct}%</span>}
                      <span>
                        Status:{' '}
                        <strong className="text-[var(--bf-ink)]">
                          {item.deliveryStatus === 'sent'
                            ? `Sent via ${item.providerName}`
                            : item.deliveryStatus === 'failed'
                              ? `Failed (${item.errorDetail || 'Provider Error'})`
                              : 'Logged (Preview Mode)'}
                        </strong>
                      </span>
                      <span>{new Date(item.createdAt).toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {item.acknowledged ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--bf-emerald)]">
                        <Check className="h-3.5 w-3.5" />
                        Reviewed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAcknowledge(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--bf-border-strong)] bg-[var(--bf-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-emerald)] cursor-pointer"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-[var(--bf-saffron)]" />
                        Mark Reviewed
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
