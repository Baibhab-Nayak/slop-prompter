import { redactObjectSecrets } from '../runtime/transparencyBuilder';
import type { BenchmarkRunRecord } from '../shared/benchmarkProtocol';

export interface BenchmarkExportOptions {
  /** When false (default), omits raw prompts, code/diffs, and private output text */
  includePrivateDetails?: boolean;
}

export function sanitizeBenchmarkRunForExport(
  run: BenchmarkRunRecord,
  options: BenchmarkExportOptions = {}
): BenchmarkRunRecord {
  const cloned = structuredClone(run);
  if (!options.includePrivateDetails) {
    cloned.taskResults = cloned.taskResults.map((t) => ({
      ...t,
      rawPrompt: '[REDACTED — enable "Include task prompts & diffs" to export]',
      enhancedGuidanceText:
        '[REDACTED — enable "Include task prompts & diffs" to export]',
      trials: t.trials.map((tr) => ({
        ...tr,
        baseline: {
          ...tr.baseline,
          outputSummary: '[REDACTED]',
          codeOrDiff: undefined,
        },
        enhanced: {
          ...tr.enhanced,
          outputSummary: '[REDACTED]',
          codeOrDiff: undefined,
        },
      })),
    }));
  }
  return redactObjectSecrets(cloned).sanitized;
}

export function exportBenchmarkJson(
  run: BenchmarkRunRecord,
  options: BenchmarkExportOptions = {}
): string {
  const clean = sanitizeBenchmarkRunForExport(run, options);
  return JSON.stringify(clean, null, 2);
}

function csvEscape(value: unknown): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportBenchmarkCsv(
  run: BenchmarkRunRecord,
  options: BenchmarkExportOptions = {}
): string {
  const clean = sanitizeBenchmarkRunForExport(run, options);
  const headers = [
    'runId',
    'timestamp',
    'slopPrompterVersion',
    'platform',
    'model',
    'modelConfig',
    'isControlled',
    'evaluationSource',
    'taskId',
    'taskTitle',
    'category',
    'difficulty',
    'status',
    'baselineScore',
    'enhancedScore',
    'absoluteImprovement',
    'relativeImprovementPct',
    'baselineStdDev',
    'enhancedStdDev',
  ];

  const rows = clean.taskResults.map((task) =>
    [
      clean.runId,
      clean.timestamp,
      clean.slopPrompterVersion,
      clean.platform,
      clean.baselineCondition.model,
      clean.baselineCondition.modelConfig,
      clean.isControlled,
      clean.evaluationSource,
      task.taskId,
      task.taskTitle,
      task.category,
      task.difficulty,
      task.status,
      task.baselineMeanScore,
      task.enhancedMeanScore,
      task.absoluteImprovement,
      task.relativeImprovementPct === null ? 'N/A' : `${task.relativeImprovementPct}%`,
      task.baselineStdDev,
      task.enhancedStdDev,
    ]
      .map(csvEscape)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a dependency-free, standards-compliant PDF 1.4 shareable benchmark report.
 */
export function buildBenchmarkPdfString(
  run: BenchmarkRunRecord,
  options: BenchmarkExportOptions = {}
): string {
  const clean = sanitizeBenchmarkRunForExport(run, options);
  const relText =
    clean.relativeImprovementPct === null
      ? 'N/A (baseline score is 0)'
      : `${clean.relativeImprovementPct >= 0 ? '+' : ''}${clean.relativeImprovementPct}%`;
  const absText = `${clean.absoluteImprovement >= 0 ? '+' : ''}${clean.absoluteImprovement} points`;

  const lines: string[] = [
    'SLOP PROMPTER V2 - CONTROLLED BENCHMARK REPORT',
    `Run ID: ${clean.runId} | Date: ${clean.timestamp}`,
    `Slop Prompter v${clean.slopPrompterVersion} | Suite v${clean.suiteVersion} | Scoring v${clean.scoringMethodologyVersion}`,
    `Platform: ${clean.platform} | Status: ${clean.status.toUpperCase()} | Source: ${clean.evaluationSource}`,
    `Model: ${clean.baselineCondition.model} (${clean.baselineCondition.modelConfig})`,
    `Controlled Comparison: ${clean.isControlled ? 'YES (Equivalent A/B conditions)' : 'NO (Non-controlled)'}`,
    '------------------------------------------------------------------------',
    `WITHOUT SLOP PROMPTER (Baseline): ${clean.baselineScore}/100 (stddev +/-${clean.baselineStdDev})`,
    `WITH SLOP PROMPTER (Enhanced):    ${clean.enhancedScore}/100 (stddev +/-${clean.enhancedStdDev})`,
    `ABSOLUTE IMPROVEMENT:             ${absText}`,
    `RELATIVE IMPROVEMENT:             ${relText}`,
    `Tasks Evaluated: ${clean.taskCount} (Completed: ${clean.completedTaskCount}, Failed: ${clean.failedTaskCount})`,
    '------------------------------------------------------------------------',
    'METRIC BREAKDOWN (Baseline -> Enhanced):',
    `  Task Completion (${clean.scoringWeights.taskCompletion}%):         ${clean.secondaryMetrics.taskCompletion.baseline} -> ${clean.secondaryMetrics.taskCompletion.enhanced}`,
    `  Requirement Adherence (${clean.scoringWeights.requirementAdherence}%):  ${clean.secondaryMetrics.requirementAdherence.baseline} -> ${clean.secondaryMetrics.requirementAdherence.enhanced}`,
    `  Correctness (${clean.scoringWeights.correctness}%):             ${clean.secondaryMetrics.correctness.baseline} -> ${clean.secondaryMetrics.correctness.enhanced}`,
    `  Constraint Preservation (${clean.scoringWeights.constraintPreservation}%): ${clean.secondaryMetrics.constraintPreservation.baseline} -> ${clean.secondaryMetrics.constraintPreservation.enhanced}`,
    `  Unnecessary Changes (${clean.scoringWeights.unnecessaryChanges}%):    ${clean.secondaryMetrics.unnecessaryChanges.baseline} -> ${clean.secondaryMetrics.unnecessaryChanges.enhanced}`,
    `  Tests Passed Total:           ${clean.testsPassedTotal.baseline} -> ${clean.testsPassedTotal.enhanced}`,
    '------------------------------------------------------------------------',
    'TASK SUMMARY:',
    ...clean.taskResults.slice(0, 18).map((t) => {
      const r =
        t.relativeImprovementPct === null ? 'N/A' : `${t.relativeImprovementPct}%`;
      return `  [${t.taskId}] ${t.taskTitle.slice(0, 38)} | ${t.baselineMeanScore} -> ${t.enhancedMeanScore} (${t.absoluteImprovement >= 0 ? '+' : ''}${t.absoluteImprovement} pts, ${r})`;
    }),
    '------------------------------------------------------------------------',
    'METHODOLOGY & LIMITATIONS:',
    ...clean.limitations.map((lim) => `  * ${lim.slice(0, 88)}`),
  ];

  // Split into pages of 46 lines
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += 46) {
    pages.push(lines.slice(i, i + 46));
  }
  if (pages.length === 0) pages.push(['Empty report']);

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Helvetica Font
  const pageObjIds: number[] = [];
  const nextObjStart = 4;

  const pageStreams = pages.map((pageLines, idx) => {
    const contentId = nextObjStart + idx * 2;
    const pageId = contentId + 1;
    pageObjIds.push(pageId);

    const streamOps = ['BT', '/F1 9 Tf', '42 756 Td', '13 TL'];
    for (const ln of pageLines) {
      streamOps.push(`(${escapePdfText(ln)}) Tj T*`);
    }
    streamOps.push('ET');
    const stream = streamOps.join('\n');
    return { contentId, pageId, stream };
  });

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;

  for (const p of pageStreams) {
    objects[p.contentId] =
      `${p.contentId} 0 obj\n<< /Length ${p.stream.length} >>\nstream\n${p.stream}\nendstream\nendobj\n`;
    objects[p.pageId] =
      `${p.pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${p.contentId} 0 R >>\nendobj\n`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = pdf.length;
    pdf += objects[id];
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += `0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return pdf;
}

export function buildBenchmarkPdfBytes(
  run: BenchmarkRunRecord,
  options: BenchmarkExportOptions = {}
): Uint8Array {
  return new TextEncoder().encode(buildBenchmarkPdfString(run, options));
}
