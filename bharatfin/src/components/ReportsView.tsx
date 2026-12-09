import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, FileText } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { formatDateIN, formatINR } from '../utils/formatters';
import type { ReportRecord } from '../types/bharatfin';

export function ReportsView() {
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [title, setTitle] = useState('Q3 FY 2026-27 Financial Intelligence Dossier');
  const [reportType, setReportType] = useState<
    'Comprehensive Financial Intelligence' | 'Fraud & Risk Audit' | 'Wealth & SIP Summary'
  >('Comprehensive Financial Intelligence');
  const [periodLabel, setPeriodLabel] = useState('FY 2026-27 Q3');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await apiRequest<ReportRecord[]>('/reports');
      setReports(rows);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await apiRequest<ReportRecord>('/reports/generate', {
        method: 'POST',
        body: { title: title.trim(), reportType, periodLabel },
      });
      setReports((prev) => [created, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate report.');
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadJson = (rep: ReportRecord) => {
    const blob = new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bharatfin-report-${rep.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          Reports & Export Center
        </h1>
        <p className="mt-1 text-xs text-[#94A3B8]">
          Generate timestamped PostgreSQL snapshots of your INR financial position and download structured dossiers
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="lg:col-span-2">
          <label className="block text-xs text-[#94A3B8]">Report Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC]"
          />
        </div>
        <div>
          <label className="block text-xs text-[#94A3B8]">Report Category</label>
          <select
            value={reportType}
            onChange={(e) =>
              setReportType(
                e.target.value as
                  | 'Comprehensive Financial Intelligence'
                  | 'Fraud & Risk Audit'
                  | 'Wealth & SIP Summary'
              )
            }
            className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#080F1C] px-3 py-2 text-sm text-[#F8FAFC]"
          >
            <option>Comprehensive Financial Intelligence</option>
            <option>Fraud & Risk Audit</option>
            <option>Wealth & SIP Summary</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-lg bg-[#FF9933] px-4 py-2.5 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] disabled:opacity-60 cursor-pointer"
          >
            {creating ? 'Generating...' : 'Generate Snapshot'}
          </button>
        </div>
      </form>

      <div className="space-y-4">
        {loading && reports.length === 0 ? (
          <div className="h-40 rounded-xl border border-white/[0.06] bg-[#101B2D]" />
        ) : reports.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#101B2D] p-8 text-center text-sm text-[#94A3B8]">
            No reports generated yet. Create your first snapshot above.
          </div>
        ) : (
          reports.map((rep) => {
            const s = rep.summaryJson as Record<string, number | string>;
            return (
              <div
                key={rep.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#101B2D] p-6 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <FileText className="h-4 w-4 text-[#D4AF37]" />
                    <span>{rep.reportType}</span>
                    <span>·</span>
                    <span>{rep.periodLabel}</span>
                    <span>·</span>
                    <span>{formatDateIN(rep.createdAt)}</span>
                  </div>
                  <h2 className="mt-1.5 font-display text-base font-semibold text-[#F8FAFC]">
                    {rep.title}
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-5 font-mono text-xs text-[#94A3B8] tabular-nums">
                    <span>Balance: {formatINR(Number(s.totalBalanceINR || 0))}</span>
                    <span>Investments: {formatINR(Number(s.investmentValueINR || 0))}</span>
                    <span>Health: {String(s.financialHealthScore ?? '—')}/100</span>
                    <span>Credit: {String(s.latestCreditBand ?? '—')}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownloadJson(rep)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#080F1C] px-4 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#D4AF37]/60 whitespace-nowrap cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download JSON
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
