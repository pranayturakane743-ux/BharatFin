import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { formatDateIN } from '../utils/formatters';

interface InsightEntry {
  id: number;
  serviceContext: string;
  prompt: string;
  responseText: string;
  createdAt: string;
}

const STARTER_PROMPTS: Array<{ label: string; context: string; prompt: string }> = [
  {
    label: 'Summarize my financial health',
    context: 'dashboard',
    prompt: 'Summarize my current INR financial health score, savings rate, and top priority action based on my account data.',
  },
  {
    label: 'Explain my recent fraud risk check',
    context: 'finguard',
    prompt: 'Explain my most recent FinGuard AI fraud screening result and what practical safeguards I should take.',
  },
  {
    label: 'Review my spending & savings',
    context: 'spendsmart',
    prompt: 'Analyze my top spending categories and suggest concrete ways to lift my monthly savings rate in INR.',
  },
  {
    label: 'Interpret my distress runway',
    context: 'crisis',
    prompt: 'Explain my latest Financial Crisis AI distress score, emergency runway, and debt-to-income balance.',
  },
];

export function AssistantView() {
  const [prompt, setPrompt] = useState('');
  const [serviceContext, setServiceContext] = useState('dashboard');
  const [history, setHistory] = useState<InsightEntry[]>([]);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await apiRequest<InsightEntry[]>('/ai/history');
      setHistory(rows);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load assistant history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const sendQuestion = async (questionText: string, ctx = serviceContext) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    setSending(true);
    setError(null);
    try {
      const reply = await apiRequest<InsightEntry>('/ai/chat', {
        method: 'POST',
        body: { prompt: trimmed, serviceContext: ctx },
      });
      setHistory((prev) => [reply, ...prev]);
      setPrompt('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate assistant explanation.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendQuestion(prompt, serviceContext);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
          BharatFin Intelligence Assistant
        </h1>
        <p className="mt-1 text-xs text-[var(--bf-muted)]">
          Ask plain-English questions grounded strictly in your verified PostgreSQL financial records
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          {error}
        </div>
      )}

      {/* Composer */}
      <div className="bf-card rounded-xl p-6">
        <div className="flex flex-wrap items-center gap-2">
          {STARTER_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={sending}
              onClick={() => {
                setServiceContext(item.context);
                sendQuestion(item.prompt, item.context);
              }}
              className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <select
            value={serviceContext}
            onChange={(e) => setServiceContext(e.target.value)}
            aria-label="Focus Service"
            className="bf-input rounded-lg px-3 py-2.5 text-xs sm:w-44"
          >
            <option value="dashboard">Overall Dashboard</option>
            <option value="finguard">FinGuard AI</option>
            <option value="wealthwise">WealthWise AI</option>
            <option value="spendsmart">SpendSmart AI</option>
            <option value="loanpredict">LoanPredict AI</option>
            <option value="crisis">Financial Crisis AI</option>
          </select>

          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about your INR savings, portfolio allocation, EMI readiness, or fraud flags..."
            className="bf-input flex-1 rounded-lg px-4 py-2.5 text-sm placeholder:text-[var(--bf-subtle)]"
          />

          <button
            type="submit"
            disabled={sending || prompt.trim().length < 3}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--bf-saffron-cta)] px-5 py-2.5 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-50 transition-opacity whitespace-nowrap cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {sending ? 'Analyzing...' : 'Ask Assistant'}
          </button>
        </form>

        <p className="mt-3 text-[11px] text-[var(--bf-subtle)]">
          The assistant only references verified records from your BharatFin database and never fabricates transactions or guaranteed returns.
        </p>
      </div>

      {/* Conversation History */}
      <div className="space-y-4">
        {loading && history.length === 0 ? (
          <div className="bf-card h-44 rounded-xl" />
        ) : history.length === 0 ? (
          <div className="bf-card rounded-xl p-8 text-center text-sm text-[var(--bf-muted)]">
            Select a starter prompt above or ask a question about your financial data to begin.
          </div>
        ) : (
          history.map((entry) => (
            <div key={entry.id} className="bf-card space-y-3 rounded-xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--bf-subtle)]">
                <span className="font-semibold capitalize text-[var(--bf-indigo)]">
                  Context: {entry.serviceContext}
                </span>
                <span>{formatDateIN(entry.createdAt)}</span>
              </div>
              <div className="text-sm font-bold text-[var(--bf-ink)]">{entry.prompt}</div>
              <div className="whitespace-pre-line border-t border-[var(--bf-border)] pt-3 text-sm leading-relaxed text-[var(--bf-muted)]">
                {entry.responseText}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
