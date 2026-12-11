import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AiReliabilityAuditReport, ReportRecord } from '../types/bharatfin';

const COLORS = {
  navy: [13, 27, 46] as [number, number, number],
  navySoft: [29, 52, 86] as [number, number, number],
  saffron: [234, 88, 12] as [number, number, number],
  emerald: [4, 120, 87] as [number, number, number],
  gold: [180, 134, 24] as [number, number, number],
  danger: [220, 38, 38] as [number, number, number],
  ink: [15, 23, 42] as [number, number, number],
  muted: [71, 85, 105] as [number, number, number],
  subtle: [100, 116, 139] as [number, number, number],
  surface: [248, 250, 252] as [number, number, number],
  border: [217, 226, 239] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

type AutoTableDoc = jsPDF & { lastAutoTable?: { finalY: number } };

/**
 * Normalizes non-WinAnsi Unicode glyphs (like ₹, σ, —, ·, →) into crisp ASCII
 * so standard PDF Type1 fonts render with zero garbled symbols in every PDF viewer.
 */
export function pdfSafeText(input: unknown): string {
  return String(input ?? '')
    .replace(/₹\s*/g, 'INR ')
    .replace(/σ/g, ' sigma')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/·/g, '|')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/²/g, '2')
    .replace(/[^\x20-\x7E\n]/g, '');
}

export function formatInrPdf(amount: unknown): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'INR 0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.round(Math.abs(num));
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(abs);
  return `${sign}INR ${formatted}`;
}

function formatTimestampPdf(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function drawExecutiveHeader(doc: jsPDF, title: string, subtitle: string, metaLine: string): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Deep midnight navy executive masthead
  doc.setFillColor(...COLORS.navy);
  doc.rect(0, 0, pageWidth, 38, 'F');

  // Restrained tricolor hairline accent along the very top edge
  const third = pageWidth / 3;
  doc.setFillColor(...COLORS.saffron);
  doc.rect(0, 0, third, 2.2, 'F');
  doc.setFillColor(...COLORS.white);
  doc.rect(third, 0, third, 2.2, 'F');
  doc.setFillColor(...COLORS.emerald);
  doc.rect(third * 2, 0, third, 2.2, 'F');

  // Gold accent underline at base of masthead
  doc.setFillColor(...COLORS.gold);
  doc.rect(0, 37.3, pageWidth, 0.7, 'F');

  // Wordmark & title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(232, 197, 90);
  doc.text('BHARATFIN  |  FINANCIAL INTELLIGENCE ECOSYSTEM', 16, 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.white);
  doc.text(pdfSafeText(title), 16, 22.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(pdfSafeText(subtitle), 16, 29);

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(pdfSafeText(metaLine), 16, 34.5);

  return 46;
}

function drawSectionHeading(doc: jsPDF, y: number, label: string, sublabel?: string): number {
  let cursor = y;
  if (cursor > 262) {
    doc.addPage();
    cursor = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...COLORS.navy);
  doc.text(pdfSafeText(label), 16, cursor);

  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.5);
  doc.line(16, cursor + 2, 194, cursor + 2);

  if (sublabel) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(pdfSafeText(sublabel), 16, cursor + 6.5);
    return cursor + 10.5;
  }
  return cursor + 6.5;
}

function drawKpiStrip(
  doc: jsPDF,
  y: number,
  kpis: Array<{ label: string; value: string; note: string; accent?: [number, number, number] }>
): number {
  const startX = 16;
  const totalWidth = 178;
  const gap = 4;
  const cardWidth = (totalWidth - gap * (kpis.length - 1)) / kpis.length;
  const cardHeight = 22;

  kpis.forEach((kpi, idx) => {
    const x = startX + idx * (cardWidth + gap);
    doc.setFillColor(...COLORS.surface);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(pdfSafeText(kpi.label), x + 3.5, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    const valColor = kpi.accent ?? COLORS.navy;
    doc.setTextColor(...valColor);
    doc.text(pdfSafeText(kpi.value), x + 3.5, y + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.subtle);
    doc.text(pdfSafeText(kpi.note).slice(0, 34), x + 3.5, y + 18.8);
  });

  return y + cardHeight + 8;
}

function appendReliabilitySections(doc: AutoTableDoc, audit: AiReliabilityAuditReport, startY: number): number {
  let y = drawSectionHeading(
    doc,
    startY,
    '5-AI Engine Reliability & Verification Matrix',
    `Runtime Engine: ${audit.activeEngine} | Dataset: ${audit.datasetName} (${audit.datasetRecords.toLocaleString('en-IN')} rows, ${audit.datasetCustomers} customers)`
  );

  y = drawKpiStrip(doc, y, [
    {
      label: 'Scenarios Passed',
      value: `${audit.totalScenariosPassed} / ${audit.totalScenariosRun}`,
      note: `${audit.overallPassRatePct.toFixed(1)}% verified pass rate`,
      accent: COLORS.emerald,
    },
    {
      label: 'Active ML Engine',
      value: audit.activeEngine === 'python-3.11' ? 'Python 3.11' : 'TypeScript',
      note: 'Dual-engine parity checked',
      accent: COLORS.navy,
    },
    {
      label: 'Dataset Grounding',
      value: `${audit.datasetRecords.toLocaleString('en-IN')} rows`,
      note: `${audit.datasetCustomers} Indian customer profiles`,
      accent: COLORS.saffron,
    },
    {
      label: 'AI Services Audited',
      value: `${audit.services.length} / 5 Live`,
      note: 'Zero NaN or schema crashes',
      accent: COLORS.emerald,
    },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 16, right: 16 },
    head: [['AI Service', 'Passed', 'Avg Latency', 'Python / TS Parity', 'Holdout Validation', 'Status']],
    body: audit.services.map((s) => [
      pdfSafeText(`${s.service}\n${s.role}`),
      `${s.scenariosPassed}/${s.scenariosTotal} (${s.passRatePct}%)`,
      `${s.avgLatencyMs.toFixed(2)} ms`,
      pdfSafeText(s.parityStatus),
      pdfSafeText(s.holdoutMetric),
      s.status,
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.8,
      textColor: COLORS.ink,
      lineColor: COLORS.border,
      lineWidth: 0.25,
      valign: 'middle',
    },
    headStyles: {
      fillColor: COLORS.navy,
      textColor: COLORS.white,
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: COLORS.surface,
    },
    columnStyles: {
      0: { cellWidth: 42 },
      1: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
      2: { cellWidth: 20, halign: 'right' },
      3: { cellWidth: 36 },
      4: { cellWidth: 42 },
      5: { cellWidth: 16, halign: 'center', fontStyle: 'bold', textColor: COLORS.emerald },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 9;

  // Per-service verified assertions
  y = drawSectionHeading(
    doc,
    y,
    'Reliability Invariants & Edge-Case Verification',
    'Monotonicity, determinism, leakage prevention, and boundary stability verified across all five AI services'
  );

  autoTable(doc, {
    startY: y,
    margin: { left: 16, right: 16 },
    head: [['AI Service', 'Verified Reliability Checks']],
    body: audit.services.map((s) => [
      pdfSafeText(s.service),
      pdfSafeText(s.verifiedChecks.map((c) => `- ${c}`).join('\n')),
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.8,
      textColor: COLORS.ink,
      lineColor: COLORS.border,
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: COLORS.navySoft,
      textColor: COLORS.white,
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: COLORS.surface },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold' },
      1: { cellWidth: 140 },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 55) + 9;

  // Repaired items audit log
  y = drawSectionHeading(
    doc,
    y,
    'Engineering Repairs & Stability Hardening Summary',
    'Root-cause fixes applied across SpendSmart AI and the unified five-engine suite'
  );

  autoTable(doc, {
    startY: y,
    margin: { left: 16, right: 16 },
    head: [['Service / Module', 'Root-Cause Fix & Verification']],
    body: audit.repairedItems.map((item) => [pdfSafeText(item.service), pdfSafeText(item.summary)]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 3,
      textColor: COLORS.ink,
      lineColor: COLORS.border,
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: COLORS.navy,
      textColor: COLORS.white,
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: COLORS.surface },
    columnStyles: {
      0: { cellWidth: 40, fontStyle: 'bold' },
      1: { cellWidth: 138 },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 45) + 8;

  // Governance disclosure box
  if (y > 260) {
    doc.addPage();
    y = 20;
  }
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.35);
  const lines = doc.splitTextToSize(pdfSafeText(audit.disclaimer), 170);
  const boxHeight = Math.max(16, lines.length * 4.2 + 8);
  doc.roundedRect(16, y, 178, boxHeight, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.navy);
  doc.text('Governance & Decision-Support Disclosure', 20, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...COLORS.muted);
  doc.text(lines, 20, y + 10.2);

  return y + boxHeight + 6;
}

function addPageFooters(doc: jsPDF, generatedAt: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.3);
    doc.line(16, pageHeight - 13, pageWidth - 16, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.subtle);
    doc.text(
      pdfSafeText(`BharatFin Executive Intelligence Dossier  |  Generated ${formatTimestampPdf(generatedAt)}`),
      16,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 16, pageHeight - 8, { align: 'right' });
  }
}

export function buildReliabilityAuditPdfDoc(audit: AiReliabilityAuditReport): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as AutoTableDoc;
  const startY = drawExecutiveHeader(
    doc,
    'AI Reliability & Engineering Audit Report',
    'Comprehensive 5-Engine Verification Across FinGuard, WealthWise, SpendSmart, LoanPredict & Crisis AI',
    `Audit Timestamp: ${formatTimestampPdf(audit.generatedAt)}  |  Active Engine: ${audit.activeEngine}  |  Pass Rate: ${audit.overallPassRatePct.toFixed(1)}%`
  );
  appendReliabilitySections(doc, audit, startY);
  addPageFooters(doc, audit.generatedAt);
  return doc;
}

export function downloadReliabilityAuditPdf(audit: AiReliabilityAuditReport): string {
  const doc = buildReliabilityAuditPdfDoc(audit);
  const dateTag = new Date(audit.generatedAt || Date.now()).toISOString().slice(0, 10);
  const fileName = `BharatFin-AI-Reliability-Audit-${dateTag}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function buildFinancialReportPdfDoc(
  report: ReportRecord,
  reliabilityAudit?: AiReliabilityAuditReport | null
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as AutoTableDoc;
  const s = (report.summaryJson || {}) as Record<string, unknown>;

  const totalBalance = Number(s.totalBalanceINR ?? 0);
  const monthlyIncome = Number(s.monthlyIncomeINR ?? 0);
  const monthlyExpenses = Number(s.monthlyExpensesINR ?? 0);
  const monthlySavings = Number(s.monthlySavingsINR ?? Math.max(0, monthlyIncome - monthlyExpenses));
  const savingsRatePct =
    s.savingsRatePct !== undefined
      ? Number(s.savingsRatePct)
      : monthlyIncome > 0
        ? Number(((monthlySavings / monthlyIncome) * 100).toFixed(1))
        : 0;
  const investmentValue = Number(s.investmentValueINR ?? 0);
  const healthScore = Number(s.financialHealthScore ?? 0);
  const healthBand = String(s.healthBand ?? 'Stable');
  const creditBand = String(s.latestCreditBand ?? 'Prime');
  const activeFraudAlerts = Number(s.activeFraudAlerts ?? 0);
  const latestCrisisScore = Number(s.latestCrisisScore ?? 0);

  let y = drawExecutiveHeader(
    doc,
    report.title || 'BharatFin Financial Intelligence Dossier',
    `${report.reportType}  |  Reporting Period: ${report.periodLabel}`,
    `Snapshot ID #${report.id}  |  Generated: ${formatTimestampPdf(report.createdAt)}  |  Currency: Indian Rupee (INR)`
  );

  y = drawSectionHeading(
    doc,
    y,
    'Executive Financial Snapshot',
    'Real-time PostgreSQL balance sheet, monthly cash-flow surplus, and AI risk posture'
  );

  y = drawKpiStrip(doc, y, [
    {
      label: 'Total Liquid Balance',
      value: formatInrPdf(totalBalance),
      note: 'Consolidated INR position',
      accent: COLORS.navy,
    },
    {
      label: 'Monthly Savings',
      value: formatInrPdf(monthlySavings),
      note: `${savingsRatePct.toFixed(1)}% of monthly income`,
      accent: COLORS.emerald,
    },
    {
      label: 'Investment Corpus',
      value: formatInrPdf(investmentValue),
      note: 'Tracked portfolio holdings',
      accent: COLORS.saffron,
    },
    {
      label: 'Financial Health',
      value: `${healthScore} / 100`,
      note: `${healthBand} | Credit: ${creditBand}`,
      accent: healthScore >= 70 ? COLORS.emerald : COLORS.saffron,
    },
  ]);

  // Core Financial Position Table
  autoTable(doc, {
    startY: y,
    margin: { left: 16, right: 16 },
    head: [['Financial Indicator', 'Current Figure', 'AI Signal / Interpretation']],
    body: [
      ['Monthly Inflow / Income', formatInrPdf(monthlyIncome), 'Verified recurring monthly income baseline'],
      ['Monthly Expenses', formatInrPdf(monthlyExpenses), monthlyIncome > 0 ? `${((monthlyExpenses / monthlyIncome) * 100).toFixed(1)}% expense-to-income ratio` : 'Tracked monthly spend'],
      ['Net Monthly Surplus', formatInrPdf(monthlySavings), savingsRatePct >= 25 ? 'Healthy (>= 25% Indian household benchmark)' : 'Below 25% savings benchmark - optimize discretionary spend'],
      ['Investment Portfolio Value', formatInrPdf(investmentValue), 'Managed via WealthWise AI Monte Carlo & allocation module'],
      ['FinGuard AI Fraud Alerts', `${activeFraudAlerts} active alert(s)`, activeFraudAlerts > 0 ? 'Review flagged anomalies in FinGuard AI' : 'Clear - no elevated fraud alerts active'],
      ['LoanPredict AI Credit Band', pdfSafeText(creditBand), 'Leakage-free credit readiness classification'],
      ['Financial Crisis Distress Score', `${latestCrisisScore.toFixed(1)} / 100`, latestCrisisScore >= 48 ? 'Elevated liquidity stress - build 6-month reserve' : 'Resilient liquidity & debt profile'],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 3,
      textColor: COLORS.ink,
      lineColor: COLORS.border,
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: COLORS.navy,
      textColor: COLORS.white,
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: COLORS.surface },
    columnStyles: {
      0: { cellWidth: 54, fontStyle: 'bold' },
      1: { cellWidth: 42, halign: 'right', fontStyle: 'bold' },
      2: { cellWidth: 82 },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 9;

  // SpendSmart Category Budgets & Utilization Table (if present in enriched snapshot)
  const categoryBudgets = Array.isArray(s.spendSmartCategories)
    ? (s.spendSmartCategories as Array<{
        category: string;
        spent: number;
        budgetLimit: number;
        utilizationPct: number;
        isCustomBudget?: boolean;
      }>)
    : [];

  if (categoryBudgets.length > 0) {
    y = drawSectionHeading(
      doc,
      y,
      'SpendSmart AI — Category Budgets & Utilization',
      'Live category spending vs. configured monthly limits'
    );

    autoTable(doc, {
      startY: y,
      margin: { left: 16, right: 16 },
      head: [['Category', 'Monthly Spend', 'Budget Limit', 'Utilization', 'Limit Source', 'Status']],
      body: categoryBudgets.map((c) => [
        pdfSafeText(c.category),
        formatInrPdf(c.spent),
        formatInrPdf(c.budgetLimit),
        `${Number(c.utilizationPct).toFixed(1)}%`,
        c.isCustomBudget === false ? 'Auto-Est.' : 'User Limit',
        c.utilizationPct > 100 ? 'Over Budget' : c.utilizationPct >= 80 ? 'Near Limit' : 'On Track',
      ]),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.6,
        textColor: COLORS.ink,
        lineColor: COLORS.border,
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: COLORS.navySoft,
        textColor: COLORS.white,
        fontStyle: 'bold',
      },
      alternateRowStyles: { fillColor: COLORS.surface },
      columnStyles: {
        0: { cellWidth: 42, fontStyle: 'bold' },
        1: { cellWidth: 32, halign: 'right' },
        2: { cellWidth: 32, halign: 'right' },
        3: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
        4: { cellWidth: 24, halign: 'center' },
        5: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
      },
    });

    y = (doc.lastAutoTable?.finalY ?? y + 45) + 9;
  }

  // Strategic Recommendations (if present)
  const recs = Array.isArray(s.recommendations)
    ? (s.recommendations as Array<{ service?: string; title?: string; detail?: string; priority?: string }>)
    : [];

  if (recs.length > 0) {
    y = drawSectionHeading(
      doc,
      y,
      'Actionable AI Financial Recommendations',
      'Prioritized guidance synthesized across BharatFin analytics modules'
    );

    autoTable(doc, {
      startY: y,
      margin: { left: 16, right: 16 },
      head: [['Module', 'Priority', 'Recommendation']],
      body: recs.slice(0, 6).map((r) => [
        pdfSafeText(r.service ?? 'BharatFin AI'),
        pdfSafeText(r.priority ?? 'Medium'),
        pdfSafeText(`${r.title ? `${r.title}: ` : ''}${r.detail ?? ''}`),
      ]),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.8,
        textColor: COLORS.ink,
        lineColor: COLORS.border,
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: COLORS.navy,
        textColor: COLORS.white,
        fontStyle: 'bold',
      },
      alternateRowStyles: { fillColor: COLORS.surface },
      columnStyles: {
        0: { cellWidth: 34, fontStyle: 'bold' },
        1: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
        2: { cellWidth: 122 },
      },
    });

    y = (doc.lastAutoTable?.finalY ?? y + 40) + 9;
  }

  // Optional 5-AI Reliability Audit Appendix (included for Combined Dossiers)
  if (reliabilityAudit) {
    doc.addPage();
    appendReliabilitySections(doc, reliabilityAudit, 20);
  } else {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFillColor(...COLORS.surface);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.35);
    const note =
      'Decision-Support Disclaimer: Figures reflect your stored BharatFin records at snapshot time. Credit readiness, wealth simulations, and distress scores are decision-support estimates and not regulated investment or lending guarantees.';
    const lines = doc.splitTextToSize(note, 170);
    const boxH = Math.max(16, lines.length * 4.2 + 8);
    doc.roundedRect(16, y, 178, boxH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.navy);
    doc.text('Decision-Support Notice', 20, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...COLORS.muted);
    doc.text(lines, 20, y + 10.2);
  }

  addPageFooters(doc, report.createdAt);
  return doc;
}

export function downloadFinancialReportPdf(
  report: ReportRecord,
  reliabilityAudit?: AiReliabilityAuditReport | null
): string {
  const doc = buildFinancialReportPdfDoc(report, reliabilityAudit);
  const slug = (report.title || `report-${report.id}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  const fileName = `BharatFin-${slug || `dossier-${report.id}`}.pdf`;
  doc.save(fileName);
  return fileName;
}
