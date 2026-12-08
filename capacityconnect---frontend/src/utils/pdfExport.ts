import { AdminAnalysisAnalytics } from '../services/analyticsApi';

interface ReportLine {
  text: string;
  font: 'F1' | 'F2'; // F1 = Helvetica, F2 = Helvetica-Bold
  size: number;
  spacing: number;
}

function escapePdfText(raw: string): string {
  // Strip non-ASCII chars cleanly and escape PDF string literals
  const ascii = raw.replace(/[^\x20-\x7E]/g, '-');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function formatOptPct(val: number | null | undefined, suffix = '%'): string {
  return val === null || val === undefined || Number.isNaN(val) ? 'No data available' : `${val}${suffix}`;
}

function wrapLine(text: string, maxChars = 90): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = current ? `${current} ${w}` : w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildPdfBytes(reportLines: ReportLine[]): Uint8Array {
  const PAGE_HEIGHT = 792;
  const TOP_Y = 746;
  const BOTTOM_Y = 48;
  const pages: string[] = [];

  let cursorY = TOP_Y;
  let streamCommands: string[] = [];

  const flushPage = () => {
    if (streamCommands.length > 0) {
      pages.push(streamCommands.join('\n'));
      streamCommands = [];
    }
    cursorY = TOP_Y;
  };

  for (const item of reportLines) {
    const wrapped = wrapLine(item.text, item.size >= 13 ? 72 : 92);
    for (let idx = 0; idx < wrapped.length; idx++) {
      if (cursorY - item.spacing < BOTTOM_Y) {
        flushPage();
      }
      const lineStr = escapePdfText(wrapped[idx]);
      streamCommands.push(
        `BT /${item.font} ${item.size} Tf 48 ${cursorY} Td (${lineStr}) Tj ET`,
      );
      cursorY -= item.spacing;
    }
  }
  flushPage();

  if (pages.length === 0) {
    pages.push('BT /F2 12 Tf 48 740 Td (Capacity Connect Analytics Report) Tj ET');
  }

  // Object allocation:
  // 1: Catalog
  // 2: Pages
  // 3: Font Helvetica (F1)
  // 4: Font Helvetica-Bold (F2)
  // 5..4+2*pages.length: alternating Page obj and Content stream obj
  const totalObjects = 4 + pages.length * 2;
  const pageObjIds: number[] = [];
  const objects: string[] = [];

  for (let i = 0; i < pages.length; i++) {
    const pageObjId = 5 + i * 2;
    const contentObjId = pageObjId + 1;
    pageObjIds.push(pageObjId);

    const stream = pages[i];
    const pageDict = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`;
    const contentObj = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;

    objects.push(`${pageObjId} 0 obj\n${pageDict}\nendobj\n`);
    objects.push(`${contentObjId} 0 obj\n${contentObj}\nendobj\n`);
  }

  const header = '%PDF-1.4\n';
  const baseObjects = [
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`,
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`,
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`,
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`,
    ...objects,
  ];

  const offsets: number[] = [0];
  let body = header;
  for (const objStr of baseObjects) {
    offsets.push(body.length);
    body += objStr;
  }

  const xrefOffset = body.length;
  let xref = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const fullPdf = body + xref + trailer;
  const encoder = new TextEncoder();
  return encoder.encode(fullPdf);
}

export function generateAnalyticsReportPdfBlob(
  analysis: AdminAnalysisAnalytics,
  filterLabels?: { divisionName?: string; courseName?: string },
): Blob {
  const lines: ReportLine[] = [];
  const heading = (text: string) => lines.push({ text, font: 'F2', size: 13, spacing: 20 });
  const subheading = (text: string) => lines.push({ text, font: 'F2', size: 10.5, spacing: 16 });
  const row = (text: string) => lines.push({ text, font: 'F1', size: 9.5, spacing: 14 });
  const spacer = () => lines.push({ text: '', font: 'F1', size: 8, spacing: 10 });

  const { appliedFilters, kpis, assessmentOutcomes, monthlyEnrollments, coursePerformance, priorityHubs, divisionAnalysis } =
    analysis;

  lines.push({
    text: 'Capacity Connect - Executive Organizational Analytics Report',
    font: 'F2',
    size: 16,
    spacing: 24,
  });
  row(`Generated: ${new Date(analysis.generatedAt).toLocaleString()}`);
  row(
    `Applied Filters: Timeframe=${appliedFilters.timeframe.toUpperCase()} | Division=${filterLabels?.divisionName || appliedFilters.divisionId || 'All Divisions'} | Course=${filterLabels?.courseName || appliedFilters.courseId || 'All Courses'} | Subject=${appliedFilters.subject || 'All Subjects'}`,
  );
  if (appliedFilters.startDate || appliedFilters.endDate) {
    row(
      `Date Window: ${appliedFilters.startDate ? appliedFilters.startDate.slice(0, 10) : 'Start'} to ${appliedFilters.endDate ? appliedFilters.endDate.slice(0, 10) : 'Present'}`,
    );
  }
  spacer();

  heading('1. Key Performance Summary');
  row(`Total Course Enrollments: ${kpis.totalEnrollments} (${kpis.enrollmentTrend.label})`);
  row(`Active Learners: ${kpis.activeLearners} | Completed Enrollments: ${kpis.completedEnrollments}`);
  row(`Completion Rate: ${formatOptPct(kpis.completionRate)} (${kpis.completionTrend.label})`);
  row(`Average Assessment Score: ${formatOptPct(kpis.avgAssessmentScore)} | Pass Rate: ${formatOptPct(kpis.assessmentPassRate)}`);
  row(`Active Trainers: ${kpis.activeTrainers} | Certificates Issued: ${kpis.certificatesIssued}`);
  row(`Evaluated Course Feedback: ${kpis.totalFeedbackCount} responses | Avg Rating: ${kpis.avgFeedbackRating !== null ? `${kpis.avgFeedbackRating} / 5.0` : 'No feedback yet'}`);
  spacer();

  heading('2. Enrollment & Completion Breakdown');
  if (monthlyEnrollments.length === 0) {
    row('No enrollment records found for the selected filter criteria.');
  } else {
    monthlyEnrollments.forEach((m) => {
      row(`${m.month} ${m.year}: ${m.enrollments} enrollments | ${m.completions} completions`);
    });
  }
  spacer();

  heading('3. Assessment Outcomes');
  if (assessmentOutcomes.totalAttempts === 0 && assessmentOutcomes.notAttemptedCount === 0) {
    row('Insufficient assessment data for selected filters.');
  } else {
    row(`Total Attempts: ${assessmentOutcomes.totalAttempts} | Passed: ${assessmentOutcomes.passedCount} (${formatOptPct(assessmentOutcomes.passedPercent)})`);
    row(`Retake Needed: ${assessmentOutcomes.retakeNeededCount} (${formatOptPct(assessmentOutcomes.retakeNeededPercent)}) | Not Attempted: ${assessmentOutcomes.notAttemptedCount} (${formatOptPct(assessmentOutcomes.notAttemptedPercent)})`);
    row(`Average Score: ${formatOptPct(assessmentOutcomes.avgScore)} | Pass Rate: ${formatOptPct(assessmentOutcomes.passRate)}`);
  }
  spacer();

  heading('4. Course Performance');
  if (coursePerformance.length === 0) {
    row('No course records matched the active filters.');
  } else {
    coursePerformance.slice(0, 20).forEach((c) => {
      row(
        `${c.code} - ${c.title} [${c.category}]: Enr=${c.enrollments}, Comp=${formatOptPct(c.completionRate)}, AvgScore=${formatOptPct(c.avgScore)}, Part=${formatOptPct(c.participationRate)}`,
      );
    });
  }
  spacer();

  heading('5. Division Readiness & Priority Hubs');
  if (priorityHubs.length > 0) {
    subheading('Top Priority Hubs:');
    priorityHubs.forEach((h) => {
      row(`- ${h.name} (${h.zone}): ${h.count} staff, Completion=${formatOptPct(h.completionRate)}, AvgScore=${formatOptPct(h.avgScore)}`);
    });
  }
  if (divisionAnalysis.length === 0) {
    row('No divisions matched the active filters.');
  } else {
    subheading('All Divisions:');
    divisionAnalysis.forEach((d) => {
      row(
        `${d.name} (${d.zone}): Trainees=${d.count}, Enrollments=${d.enrollments}, Completions=${d.completions}, Rate=${formatOptPct(d.completionRate)}, Change=${d.change}`,
      );
    });
  }

  const pdfBytes = buildPdfBytes(lines);
  return new Blob([pdfBytes.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
}

export function triggerAnalyticsPdfDownload(
  analysis: AdminAnalysisAnalytics,
  filterLabels?: { divisionName?: string; courseName?: string },
): string {
  const blob = generateAnalyticsReportPdfBlob(analysis, filterLabels);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `capacity-connect-analytics-${stamp}.pdf`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
