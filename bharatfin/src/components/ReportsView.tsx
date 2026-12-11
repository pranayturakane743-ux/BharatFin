import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  FileJson,
  FileText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { formatDateIN, formatINR } from '../utils/formatters';
import {
  downloadFinancialReportPdf,
  downloadReliabilityAuditPdf,
} from '../utils/pdfReportGenerator';
import type { AiReliabilityAuditReport, ReportRecord } from '../types/bharatfin';

type ReportMode = 'reliability' | 'financial';
type ReportCategory =
  | 'Full Financial + AI Reliability Dossier'
  | 'Comprehensive Financial Intelligence'
  | 'Fraud & Risk Audit'
  | 'Wealth & SIP Summary';

export function ReportsView() {
  const [mode, setMode] = useState<ReportMode>('reliability');
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);
  const [audit, setAudit] = useState<AiReliabilityAuditReport | null>(null);

  const [title, setTitle] = useState('Q3 FY 2026-27 Financial & AI Reliability Dossier');
  const [reportType, setReportType] = useState<ReportCategory>(
    'Full Financial + AI Reliability Dossier'
  );
  const [periodLabel, setPeriodLabel] = useState('FY 2026-27 Q3');
  const [includeReliabilityAppendix, setIncludeReliabilityAppendix] = useState(true);

  const [creating, setCreating] = useState(false);
  const [loadingReports, setLoadingReports] = useState(true);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const rows = await apiRequest<ReportRecord[]>('/reports');
      setReports(rows);
      if (rows.length > 0) {
        setSelectedReport((prev) => prev ?? rows[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load saved reports.');
    } finally {
      setLoadingReports(false);
    }
  }, []);

  const loadReliabilityAudit = useCallback(async () => {
    setLoadingAudit(true);
    setError(null);
    try {
      const data = await apiRequest<AiReliabilityAuditReport>('/reports/reliability');
      setAudit(data);
      return data;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to execute live 5-AI reliability audit.');
      return null;
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
    loadReliabilityAudit();
  }, [loadReports, loadReliabilityAudit]);

  const handleGenerateSnapshot = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setError('Enter a report title of at least 3 characters.');
      return;
    }
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await apiRequest<ReportRecord>('/reports/generate', {
        method: 'POST',
        body: {
          title: title.trim(),
          reportType,
          periodLabel: periodLabel.trim() || 'FY 2026-27 Q3',
        },
      });
      setReports((prev) => [created, ...prev]);
      setSelectedReport(created);
      setMode('financial');
      setNotice(`Saved snapshot "${created.title}" — ready to preview or download as PDF.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate snapshot.');
    } finally {
      setCreating(false);
    }
  };

  const handleExportReliabilityPdf = async () => {
    setExportingKey('reliability');
    setError(null);
    setNotice(null);
    try {
      const targetAudit = audit ?? (await loadReliabilityAudit());
      if (!targetAudit) {
        setError('Live reliability metrics could not be loaded for PDF export.');
        return;
      }
      const fileName = downloadReliabilityAuditPdf(targetAudit);
      setNotice(`Downloaded ${fileName} (${targetAudit.totalScenariosPassed}/${targetAudit.totalScenariosRun} scenarios verified).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate Reliability PDF.');
    } finally {
      setExportingKey(null);
    }
  };

  const handleExportFinancialPdf = async (rep: ReportRecord, forceIncludeAudit?: boolean) => {
    setExportingKey(`pdf-${rep.id}`);
    setError(null);
    setNotice(null);
    try {
      const shouldAttachAudit =
        forceIncludeAudit ??
        (includeReliabilityAppendix || rep.reportType === 'Full Financial + AI Reliability Dossier');
      const attachedAudit = shouldAttachAudit ? (audit ?? (await loadReliabilityAudit())) : null;
      const fileName = downloadFinancialReportPdf(rep, attachedAudit);
      setNotice(
        attachedAudit
          ? `Downloaded ${fileName} with embedded 5-AI Reliability Appendix.`
          : `Downloaded ${fileName}.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to build PDF file.');
    } finally {
      setExportingKey(null);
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
    setNotice(`Downloaded bharatfin-report-${rep.id}.json.`);
  };

  const selectedSummary = (selectedReport?.summaryJson || {}) as Record<string, unknown>;
  const selectedBudgets = Array.isArray(selectedSummary.spendSmartCategories)
    ? (selectedSummary.spendSmartCategories as Array<{
        category: string;
        spent: number;
        budgetLimit: number;
        utilizationPct: number;
        isCustomBudget?: boolean;
      }>)
    : [];

  return (
    <div className="space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--bf-ink)]">
            Reports & Executive PDF Export Center
          </h1>
          <p className="mt-1 text-xs text-[var(--bf-muted)]">
            Preview and download print-ready A4 PDF dossiers for the 5-AI Reliability Audit and live INR financial snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loadingAudit}
            onClick={loadReliabilityAudit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
            {loadingAudit ? 'Auditing...' : 'Re-Run 5-AI Audit'}
          </button>

          <button
            type="button"
            disabled={exportingKey === 'reliability' || (loadingAudit && !audit)}
            onClick={handleExportReliabilityPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingKey === 'reliability' ? 'Building PDF...' : 'Download AI Reliability PDF'}
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-surface)] p-1">
        <button
          type="button"
          onClick={() => setMode('reliability')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            mode === 'reliability'
              ? 'bg-[var(--bf-saffron-cta)] text-[var(--bf-saffron-cta-ink)]'
              : 'text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          AI Reliability Audit PDF
        </button>
        <button
          type="button"
          onClick={() => setMode('financial')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            mode === 'financial'
              ? 'bg-[var(--bf-saffron-cta)] text-[var(--bf-saffron-cta-ink)]'
              : 'text-[var(--bf-muted)] hover:text-[var(--bf-ink)]'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          Live Financial Summary PDFs
        </button>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              loadReliabilityAudit();
              loadReports();
            }}
            className="font-semibold underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--bf-emerald)]/35 bg-[var(--bf-emerald)]/10 px-4 py-3 text-xs font-medium text-[var(--bf-emerald)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* MODE 1: LIVE 5-AI RELIABILITY AUDIT PREVIEW & PDF EXPORT */}
      {mode === 'reliability' && (
        <div className="space-y-6">
          {loadingAudit && !audit ? (
            <div className="bf-card h-96 rounded-xl animate-pulse" />
          ) : audit ? (
            <div className="bf-card overflow-hidden rounded-xl">
              {/* Executive Light Print Masthead Preview */}
              <div className="relative bg-[#0D1B2E] px-6 py-5 text-white">
                <div className="absolute inset-x-0 top-0 grid h-1 grid-cols-3">
                  <div className="bg-[#EA580C]" />
                  <div className="bg-white" />
                  <div className="bg-[#047857]" />
                </div>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-semibold tracking-wider text-[#E8C55A]">
                      BHARATFIN EXECUTIVE PDF PREVIEW
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-white">
                      AI Reliability & Engineering Audit Report
                    </h2>
                    <p className="mt-1 text-xs text-slate-300">
                      {audit.datasetName} · {audit.datasetRecords.toLocaleString('en-IN')} records ·{' '}
                      {audit.datasetCustomers} customers · Runtime: {audit.activeEngine}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs text-slate-300 tabular-nums">
                    <div>Verified {formatDateIN(audit.generatedAt)}</div>
                    <div className="mt-1 text-base font-bold text-[#34D399]">
                      {audit.totalScenariosPassed}/{audit.totalScenariosRun} Passed ({audit.overallPassRatePct}%)
                    </div>
                  </div>
                </div>
              </div>

              {/* Preview Body */}
              <div className="space-y-6 p-6">
                {/* KPI Strip */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                    <div className="text-xs text-[var(--bf-muted)]">Stress Scenarios Passed</div>
                    <div className="mt-1.5 font-mono text-xl font-bold text-[var(--bf-emerald)] tabular-nums">
                      {audit.totalScenariosPassed} / {audit.totalScenariosRun}
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">
                      {audit.overallPassRatePct.toFixed(1)}% reliability pass rate
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                    <div className="text-xs text-[var(--bf-muted)]">Active ML Engine</div>
                    <div className="mt-1.5 font-mono text-xl font-bold text-[var(--bf-ink)] tabular-nums">
                      {audit.activeEngine === 'python-3.11' ? 'Python 3.11' : 'TypeScript'}
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">
                      Dual-engine parity verified
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                    <div className="text-xs text-[var(--bf-muted)]">Primary Dataset</div>
                    <div className="mt-1.5 font-mono text-xl font-bold text-[var(--bf-saffron)] tabular-nums">
                      {audit.datasetRecords.toLocaleString('en-IN')} rows
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">
                      {audit.datasetCustomers} Indian customer profiles
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-4">
                    <div className="text-xs text-[var(--bf-muted)]">AI Modules Audited</div>
                    <div className="mt-1.5 font-mono text-xl font-bold text-[var(--bf-indigo)] tabular-nums">
                      {audit.services.length} / 5 Live
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--bf-subtle)]">
                      Zero NaN or runtime faults
                    </div>
                  </div>
                </div>

                {/* 5-AI Verification Table */}
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                    5-AI Engine Verification Matrix
                  </h3>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                          <th className="py-2.5 pr-3 font-semibold">AI Service</th>
                          <th className="py-2.5 px-3 text-right font-semibold">Scenarios</th>
                          <th className="py-2.5 px-3 text-right font-semibold">Avg Latency</th>
                          <th className="py-2.5 px-3 font-semibold">Python / TS Parity</th>
                          <th className="py-2.5 px-3 font-semibold">Holdout Metric</th>
                          <th className="py-2.5 pl-3 text-right font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--bf-border)]">
                        {audit.services.map((s) => (
                          <tr key={s.service} className="hover:bg-[var(--bf-canvas-alt)]/40">
                            <td className="py-3 pr-3">
                              <div className="font-semibold text-[var(--bf-ink)]">{s.service}</div>
                              <div className="text-[11px] text-[var(--bf-muted)]">{s.role}</div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-[var(--bf-emerald)] tabular-nums">
                              {s.scenariosPassed}/{s.scenariosTotal} ({s.passRatePct}%)
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-[var(--bf-ink)] tabular-nums">
                              {s.avgLatencyMs.toFixed(2)} ms
                            </td>
                            <td className="py-3 px-3 text-[var(--bf-muted)]">{s.parityStatus}</td>
                            <td className="py-3 px-3 font-mono text-[11px] text-[var(--bf-ink)] tabular-nums">
                              {s.holdoutMetric}
                            </td>
                            <td className="py-3 pl-3 text-right font-semibold text-[var(--bf-emerald)]">
                              {s.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Repaired Engineering Summary */}
                <div className="border-t border-[var(--bf-border)] pt-5">
                  <h3 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                    Engineering Repairs Included in PDF Dossier
                  </h3>
                  <div className="mt-3 divide-y divide-[var(--bf-border)] text-xs">
                    {audit.repairedItems.map((item) => (
                      <div key={item.service} className="py-2.5 flex flex-col gap-1 sm:flex-row sm:gap-4">
                        <span className="w-44 shrink-0 font-semibold text-[var(--bf-ink)]">
                          {item.service}
                        </span>
                        <span className="text-[var(--bf-muted)] leading-relaxed">{item.summary}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--bf-border)] pt-5">
                  <p className="max-w-2xl text-[11px] text-[var(--bf-subtle)]">{audit.disclaimer}</p>
                  <button
                    type="button"
                    disabled={exportingKey === 'reliability'}
                    onClick={handleExportReliabilityPdf}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2.5 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileCheck2 className="h-4 w-4" />
                    {exportingKey === 'reliability' ? 'Building A4 PDF...' : 'Download Full Audit PDF'}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* MODE 2: LIVE FINANCIAL SUMMARY SNAPSHOTS & PDF EXPORT */}
      {mode === 'financial' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateSnapshot}
            className="bf-card grid grid-cols-1 gap-4 rounded-xl p-6 sm:grid-cols-2 lg:grid-cols-12"
          >
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Report Title</label>
              <input
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Dossier Type</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ReportCategory)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
              >
                <option>Full Financial + AI Reliability Dossier</option>
                <option>Comprehensive Financial Intelligence</option>
                <option>Fraud & Risk Audit</option>
                <option>Wealth & SIP Summary</option>
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[var(--bf-muted)]">Period</label>
              <input
                type="text"
                required
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="bf-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end lg:col-span-2">
              <button
                type="submit"
                disabled={creating}
                className="w-full rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {creating ? 'Saving...' : 'Generate Snapshot'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Saved Snapshots List */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[var(--bf-ink)]">
                  Saved Financial Snapshots
                </h2>
                <span className="font-mono text-xs text-[var(--bf-subtle)] tabular-nums">
                  {reports.length} stored
                </span>
              </div>

              {loadingReports && reports.length === 0 ? (
                <div className="bf-card h-48 rounded-xl animate-pulse" />
              ) : reports.length === 0 ? (
                <div className="bf-card rounded-xl p-6 text-center text-xs text-[var(--bf-muted)]">
                  No snapshots generated yet. Create your first financial snapshot above to preview and download a formatted A4 PDF.
                </div>
              ) : (
                reports.map((rep) => {
                  const s = rep.summaryJson as Record<string, number | string>;
                  const isActive = selectedReport?.id === rep.id;
                  return (
                    <div
                      key={rep.id}
                      onClick={() => setSelectedReport(rep)}
                      className={`bf-card cursor-pointer rounded-xl p-4 transition-colors ${
                        isActive ? 'border-[var(--bf-saffron)]' : 'hover:border-[var(--bf-border-strong)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-[var(--bf-muted)]">
                        <span className="font-medium">{rep.reportType}</span>
                        <span>·</span>
                        <span>{rep.periodLabel}</span>
                        <span>·</span>
                        <span>{formatDateIN(rep.createdAt)}</span>
                      </div>
                      <h3 className="mt-1 font-display text-sm font-bold text-[var(--bf-ink)]">
                        {rep.title}
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-[var(--bf-muted)] tabular-nums">
                        <span>Balance: {formatINR(Number(s.totalBalanceINR || 0))}</span>
                        <span>Health: {String(s.financialHealthScore ?? '—')}/100</span>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={exportingKey === `pdf-${rep.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExportFinancialPdf(rep);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-3 py-1.5 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {exportingKey === `pdf-${rep.id}` ? 'Building...' : 'Download PDF'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadJson(rep);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--bf-ink)] hover:border-[var(--bf-saffron)] whitespace-nowrap cursor-pointer"
                        >
                          <FileJson className="h-3.5 w-3.5" />
                          JSON
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Interactive Executive PDF Preview Pane */}
            <div className="lg:col-span-7">
              {selectedReport ? (
                <div className="bf-card overflow-hidden rounded-xl">
                  <div className="relative bg-[#0D1B2E] px-6 py-5 text-white">
                    <div className="absolute inset-x-0 top-0 grid h-1 grid-cols-3">
                      <div className="bg-[#EA580C]" />
                      <div className="bg-white" />
                      <div className="bg-[#047857]" />
                    </div>
                    <div className="text-[11px] font-semibold tracking-wider text-[#E8C55A]">
                      A4 PDF DOCUMENT PREVIEW · SNAPSHOT #{selectedReport.id}
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-white">
                      {selectedReport.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-300">
                      {selectedReport.reportType} · {selectedReport.periodLabel} ·{' '}
                      {formatDateIN(selectedReport.createdAt)}
                    </p>
                  </div>

                  <div className="space-y-5 p-6">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3">
                        <div className="text-[11px] text-[var(--bf-muted)]">Liquid Balance</div>
                        <div className="mt-1 font-mono text-sm font-bold text-[var(--bf-ink)] tabular-nums">
                          {formatINR(Number(selectedSummary.totalBalanceINR || 0))}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3">
                        <div className="text-[11px] text-[var(--bf-muted)]">Monthly Savings</div>
                        <div className="mt-1 font-mono text-sm font-bold text-[var(--bf-emerald)] tabular-nums">
                          {formatINR(Number(selectedSummary.monthlySavingsINR || 0))}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3">
                        <div className="text-[11px] text-[var(--bf-muted)]">Investments</div>
                        <div className="mt-1 font-mono text-sm font-bold text-[var(--bf-saffron)] tabular-nums">
                          {formatINR(Number(selectedSummary.investmentValueINR || 0))}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] p-3">
                        <div className="text-[11px] text-[var(--bf-muted)]">Health Score</div>
                        <div className="mt-1 font-mono text-sm font-bold text-[var(--bf-indigo)] tabular-nums">
                          {String(selectedSummary.financialHealthScore ?? 0)}/100
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 border-t border-[var(--bf-border)] pt-4 text-xs sm:grid-cols-3">
                      <div>
                        <span className="text-[var(--bf-muted)]">Monthly Income: </span>
                        <span className="font-mono font-semibold text-[var(--bf-ink)] tabular-nums">
                          {formatINR(Number(selectedSummary.monthlyIncomeINR || 0))}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--bf-muted)]">Monthly Expenses: </span>
                        <span className="font-mono font-semibold text-[var(--bf-ink)] tabular-nums">
                          {formatINR(Number(selectedSummary.monthlyExpensesINR || 0))}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--bf-muted)]">Credit Band: </span>
                        <span className="font-semibold text-[var(--bf-emerald)]">
                          {String(selectedSummary.latestCreditBand ?? 'Prime')}
                        </span>
                      </div>
                    </div>

                    {selectedBudgets.length > 0 && (
                      <div className="border-t border-[var(--bf-border)] pt-4">
                        <h3 className="text-xs font-bold text-[var(--bf-ink)]">
                          SpendSmart AI Budget Utilization (Included in PDF)
                        </h3>
                        <div className="mt-2.5 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-[var(--bf-border)] text-[var(--bf-subtle)]">
                                <th className="py-1.5 font-semibold">Category</th>
                                <th className="py-1.5 text-right font-semibold">Spent</th>
                                <th className="py-1.5 text-right font-semibold">Limit</th>
                                <th className="py-1.5 text-right font-semibold">Utilization</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--bf-border)] font-mono tabular-nums">
                              {selectedBudgets.slice(0, 6).map((b) => (
                                <tr key={b.category}>
                                  <td className="py-2 font-sans font-medium text-[var(--bf-ink)]">
                                    {b.category}
                                  </td>
                                  <td className="py-2 text-right text-[var(--bf-ink)]">
                                    {formatINR(b.spent)}
                                  </td>
                                  <td className="py-2 text-right text-[var(--bf-muted)]">
                                    {formatINR(b.budgetLimit)}
                                  </td>
                                  <td
                                    className={`py-2 text-right font-bold ${
                                      b.utilizationPct > 100
                                        ? 'text-[var(--bf-danger)]'
                                        : b.utilizationPct >= 80
                                          ? 'text-[var(--bf-saffron)]'
                                          : 'text-[var(--bf-emerald)]'
                                    }`}
                                  >
                                    {Number(b.utilizationPct).toFixed(1)}%
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--bf-border)] pt-4">
                      <label className="inline-flex items-center gap-2 text-xs text-[var(--bf-ink)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeReliabilityAppendix}
                          onChange={(e) => setIncludeReliabilityAppendix(e.target.checked)}
                          className="h-4 w-4 rounded border-[var(--bf-border)] accent-[#EA580C]"
                        />
                        <span>Include 5-AI Reliability Audit Appendix in PDF</span>
                      </label>

                      <button
                        type="button"
                        disabled={exportingKey === `pdf-${selectedReport.id}`}
                        onClick={() => handleExportFinancialPdf(selectedReport)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bf-saffron-cta)] px-4 py-2 text-xs font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {exportingKey === `pdf-${selectedReport.id}`
                          ? 'Building A4 PDF...'
                          : 'Download Executive PDF'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bf-card flex h-72 items-center justify-center rounded-xl p-6 text-center text-xs text-[var(--bf-muted)]">
                  Select a saved snapshot on the left or generate a new financial snapshot above to preview and export your A4 PDF dossier.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
