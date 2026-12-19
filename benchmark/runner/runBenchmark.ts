import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_USER_CONFIG,
  slopPrompterEngine,
  type GenerationMode,
  type PlatformTarget,
} from '../../src/engine/index';
import {
  renderGroupedBarChartSvg,
  renderHorizontalBarChartSvg,
} from './charts';
import type {
  AggregatedMetricSummary,
  BenchmarkCase,
  BenchmarkCategory,
  BenchmarkRunRecord,
} from './types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = __dirname.endsWith('.dist')
  ? resolve(__dirname, '../../..')
  : resolve(__dirname, '../..');

const MODES: GenerationMode[] = ['quick', 'detailed', 'extreme'];
const PLATFORMS: PlatformTarget[] = ['antigravity', 'claude-code', 'codex'];

function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
}

function normalizeForMatch(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ');
}

function tokenMatchesOutput(token: string, lowerOut: string): boolean {
  const norm = token.toLowerCase();
  if (lowerOut.includes(norm)) return true;

  // Handle common deterministic shorthand expansions so equivalent meaning counts fairly
  const equivalents: Record<string, string[]> = {
    ui: ['user interface', 'ui'],
    db: ['database'],
    auth: ['authentication'],
    'dark mode': ['dark mode'],
    'new npm packages': ['dependencies', 'packages', 'npm'],
    'external dependencies': ['dependencies', 'external'],
    'unrelated': ['unrelated', 'existing'],
  };
  const alts = equivalents[norm];
  if (alts) {
    return alts.some((alt) => lowerOut.includes(alt));
  }
  return false;
}

function countDuplicateOutputLines(prompt: string): number {
  const lines = prompt
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || /^\d+\.\s+/.test(l));
  const seen = new Set<string>();
  let dupes = 0;
  for (const line of lines) {
    const key = line
      .replace(/^[-*]\s+|^\d+\.\s+/, '')
      .toLowerCase()
      .replace(/[.\s]+$/g, '');
    if (seen.has(key)) {
      dupes += 1;
    } else {
      seen.add(key);
    }
  }
  return dupes;
}

function countUnnecessaryExpansion(
  c: BenchmarkCase,
  generatedPrompt: string
): number {
  const lowerOut = generatedPrompt.toLowerCase();
  let count = 0;

  // UI boilerplate added to non-UI robotics/embedded or backend tasks
  if (
    c.category === 'robotics_embedded' &&
    !c.originalInput.toLowerCase().includes('ui') &&
    /visual hierarchy|responsive alignment across mobile/i.test(lowerOut)
  ) {
    count += 1;
  }

  // Forbidden animations suggested positively when explicitly forbidden
  if (
    c.explicitConstraints.includes('animations') &&
    /keep animations subtle|interactive transitions remain smooth/i.test(lowerOut)
  ) {
    count += 1;
  }

  return count;
}

function aggregateRecords(
  records: BenchmarkRunRecord[]
): AggregatedMetricSummary {
  const totalRuns = records.length;
  if (totalRuns === 0) {
    return {
      totalRuns: 0,
      passedRuns: 0,
      failedRuns: 0,
      passRate: 0,
      avgOriginalWords: 0,
      avgGeneratedWords: 0,
      avgExpansionPercentage: 0,
      avgRequirementPreservationRate: 0,
      avgConstraintPreservationRate: 0,
      avgAssumptionsPerPrompt: 0,
      avgUnnecessaryAssumptionsPerPrompt: 0,
      avgRedundancyCount: 0,
      ambiguityDetectionRate: 0,
      avgUnnecessaryExpansionPerPrompt: 0,
      avgGenerationTimeMs: 0,
      p95GenerationTimeMs: 0,
    };
  }

  const sum = (fn: (r: BenchmarkRunRecord) => number) =>
    records.reduce((acc, r) => acc + fn(r), 0);
  const avg = (fn: (r: BenchmarkRunRecord) => number) =>
    Number((sum(fn) / totalRuns).toFixed(2));

  const passedRuns = records.filter((r) => r.passed).length;
  const failedRuns = totalRuns - passedRuns;

  const sortedTimes = [...records]
    .map((r) => r.generationTimeMs)
    .sort((a, b) => a - b);
  const p95Idx = Math.min(
    sortedTimes.length - 1,
    Math.floor(sortedTimes.length * 0.95)
  );

  const reqRates = records.filter((r) => r.totalExplicitRequirements > 0);
  const conRates = records.filter((r) => r.totalExplicitConstraints > 0);

  return {
    totalRuns,
    passedRuns,
    failedRuns,
    passRate: Number(((passedRuns / totalRuns) * 100).toFixed(2)),
    avgOriginalWords: avg((r) => r.originalWordCount),
    avgGeneratedWords: avg((r) => r.generatedWordCount),
    avgExpansionPercentage: avg((r) => r.expansionPercentage),
    avgRequirementPreservationRate: Number(
      (
        (reqRates.reduce((a, r) => a + r.requirementPreservationRate, 0) /
          Math.max(1, reqRates.length)) *
        100
      ).toFixed(2)
    ),
    avgConstraintPreservationRate: Number(
      (
        (conRates.reduce((a, r) => a + r.constraintPreservationRate, 0) /
          Math.max(1, conRates.length)) *
        100
      ).toFixed(2)
    ),
    avgAssumptionsPerPrompt: avg((r) => r.assumptionsCount),
    avgUnnecessaryAssumptionsPerPrompt: avg((r) => r.unnecessaryAssumptionsCount),
    avgRedundancyCount: avg((r) => r.redundancyCount),
    ambiguityDetectionRate: Number(
      (
        (records.filter((r) => r.ambiguitiesDetectedCount > 0).length /
          totalRuns) *
        100
      ).toFixed(2)
    ),
    avgUnnecessaryExpansionPerPrompt: avg((r) => r.unnecessaryExpansionCount),
    avgGenerationTimeMs: avg((r) => r.generationTimeMs),
    p95GenerationTimeMs: Number(sortedTimes[p95Idx].toFixed(2)),
  };
}

function main() {
  const casesPath = resolve(ROOT, 'benchmark/dataset/cases.json');
  const dataset: BenchmarkCase[] = JSON.parse(readFileSync(casesPath, 'utf-8'));

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const runId = `run-${timestamp}`;
  const runDir = resolve(ROOT, `benchmark/results/${runId}`);
  const assetsDir = resolve(ROOT, 'benchmark/assets');
  const dashboardDir = resolve(ROOT, 'benchmark/dashboard');

  mkdirSync(runDir, { recursive: true });
  mkdirSync(assetsDir, { recursive: true });
  mkdirSync(dashboardDir, { recursive: true });

  const records: BenchmarkRunRecord[] = [];

  for (const c of dataset) {
    for (const platform of PLATFORMS) {
      for (const mode of MODES) {
        const start = performance.now();
        let record: BenchmarkRunRecord;

        try {
          const res = slopPrompterEngine.transform({
            rawInput: c.originalInput,
            config: {
              ...DEFAULT_USER_CONFIG,
              platform,
              mode,
            },
          });
          const elapsed = Number((performance.now() - start).toFixed(3));
          const lowerOut = normalizeForMatch(res.enhancedPrompt);

          const origWords = countWords(c.originalInput);
          const genWords = countWords(res.enhancedPrompt);
          const expansionPct =
            origWords > 0
              ? Number((((genWords - origWords) / origWords) * 100).toFixed(1))
              : 0;

          const reqPreserved = c.explicitRequirements.filter((req) =>
            tokenMatchesOutput(req, lowerOut)
          ).length;
          const reqRate =
            c.explicitRequirements.length > 0
              ? reqPreserved / c.explicitRequirements.length
              : 1;

          const conPreserved = c.explicitConstraints.filter((con) =>
            tokenMatchesOutput(con, lowerOut)
          ).length;
          const conRate =
            c.explicitConstraints.length > 0
              ? conPreserved / c.explicitConstraints.length
              : 1;

          const assumptions = res.assumptions.map((a) => a.text);
          const unnecessaryAssumptions =
            c.category === 'well_written' ? assumptions.length : 0;
          const redundancyCount = countDuplicateOutputLines(res.enhancedPrompt);
          const unnecessaryExpansionCount = countUnnecessaryExpansion(
            c,
            res.enhancedPrompt
          );
          const ambiguitiesDetected = [
            ...res.ambiguities.map((a) => a.title),
            ...(res.ir?.unresolvedAmbiguities.map((u) => u.text) ?? []),
          ];

          const failureReasons: string[] = [];
          if (!res.validationReport?.intentPreserved) {
            failureReasons.push('QualityController flagged intentPreserved=false');
          }
          if (reqRate < 1) {
            failureReasons.push(
              `Dropped explicit requirement(s): ${c.explicitRequirements
                .filter((req) => !tokenMatchesOutput(req, lowerOut))
                .join(', ')}`
            );
          }
          if (conRate < 1) {
            failureReasons.push(
              `Dropped explicit constraint(s): ${c.explicitConstraints
                .filter((con) => !tokenMatchesOutput(con, lowerOut))
                .join(', ')}`
            );
          }
          if (unnecessaryExpansionCount > 0) {
            failureReasons.push('Added irrelevant or forbidden expansion');
          }
          if (redundancyCount > 0) {
            failureReasons.push(`Contains ${redundancyCount} duplicate bullet(s)`);
          }

          record = {
            caseId: c.id,
            category: c.category,
            platform,
            mode,
            originalInput: c.originalInput,
            generatedPrompt: res.enhancedPrompt,
            originalWordCount: origWords,
            generatedWordCount: genWords,
            expansionPercentage: expansionPct,
            requirementsPreserved: reqPreserved,
            totalExplicitRequirements: c.explicitRequirements.length,
            requirementPreservationRate: Number(reqRate.toFixed(3)),
            constraintsPreserved: conPreserved,
            totalExplicitConstraints: c.explicitConstraints.length,
            constraintPreservationRate: Number(conRate.toFixed(3)),
            assumptionsCount: assumptions.length,
            assumptions,
            unnecessaryAssumptionsCount: unnecessaryAssumptions,
            redundancyCount,
            ambiguitiesDetectedCount: ambiguitiesDetected.length,
            ambiguitiesDetected,
            unnecessaryExpansionCount,
            validationStatus: res.validationReport?.status ?? 'ready',
            validationWarnings: res.validationReport?.warnings ?? [],
            generationTimeMs: elapsed,
            passed: failureReasons.length === 0,
            failureReasons,
          };
        } catch (err) {
          const elapsed = Number((performance.now() - start).toFixed(3));
          record = {
            caseId: c.id,
            category: c.category,
            platform,
            mode,
            originalInput: c.originalInput,
            generatedPrompt: '',
            originalWordCount: countWords(c.originalInput),
            generatedWordCount: 0,
            expansionPercentage: -100,
            requirementsPreserved: 0,
            totalExplicitRequirements: c.explicitRequirements.length,
            requirementPreservationRate: 0,
            constraintsPreserved: 0,
            totalExplicitConstraints: c.explicitConstraints.length,
            constraintPreservationRate: 0,
            assumptionsCount: 0,
            assumptions: [],
            unnecessaryAssumptionsCount: 0,
            redundancyCount: 0,
            ambiguitiesDetectedCount: 0,
            ambiguitiesDetected: [],
            unnecessaryExpansionCount: 0,
            validationStatus: 'error',
            validationWarnings: [],
            generationTimeMs: elapsed,
            passed: false,
            failureReasons: [
              err instanceof Error ? err.message : 'Unknown transformation error',
            ],
          };
        }

        records.push(record);
      }
    }
  }

  // Aggregations
  const overall = aggregateRecords(records);

  const categories = Array.from(new Set(dataset.map((c) => c.category)));
  const byCategory: Record<string, AggregatedMetricSummary> = {};
  for (const cat of categories) {
    byCategory[cat] = aggregateRecords(records.filter((r) => r.category === cat));
  }

  const byPlatform: Record<string, AggregatedMetricSummary> = {};
  for (const p of PLATFORMS) {
    byPlatform[p] = aggregateRecords(records.filter((r) => r.platform === p));
  }

  const byMode: Record<string, AggregatedMetricSummary> = {};
  for (const m of MODES) {
    byMode[m] = aggregateRecords(records.filter((r) => r.mode === m));
  }

  const failures = records.filter((r) => !r.passed);

  // Representative 10+ Before-and-After Showcase (verbatim Antigravity Detailed outputs)
  const showcaseIds = [
    'vag-01', // Vague instruction
    'prf-04', // Profanity-heavy with restriction
    'fru-01', // Frustrated bug report
    'web-02', // Website design request
    'tec-01', // Technical programming request
    'rob-01', // Robotics request
    'rst-04', // Multiple restrictions
    'gd-01',  // Already good prompt
    'con-01', // Contradictory request
    'sht-01', // Very short instruction
    'slg-01', // Slang-heavy instruction
    'amb-01', // Ambiguous instruction
  ];

  const showcaseExamples = showcaseIds
    .map((id) =>
      records.find(
        (r) =>
          r.caseId === id && r.platform === 'antigravity' && r.mode === 'detailed'
      )
    )
    .filter((r): r is BenchmarkRunRecord => Boolean(r));

  const metadata = {
    runId,
    executedAt: new Date().toISOString(),
    engineVersion: slopPrompterEngine.version,
    datasetCases: dataset.length,
    totalTransformations: records.length,
    modes: MODES,
    platforms: PLATFORMS,
  };

  // Write non-overwriting run artifacts
  writeFileSync(
    resolve(runDir, 'raw-results.json'),
    JSON.stringify({ metadata, records }, null, 2)
  );
  writeFileSync(
    resolve(runDir, 'summary.json'),
    JSON.stringify({ metadata, overall }, null, 2)
  );
  writeFileSync(
    resolve(runDir, 'by-category.json'),
    JSON.stringify({ metadata, byCategory }, null, 2)
  );
  writeFileSync(
    resolve(runDir, 'by-platform.json'),
    JSON.stringify({ metadata, byPlatform }, null, 2)
  );
  writeFileSync(
    resolve(runDir, 'by-mode.json'),
    JSON.stringify({ metadata, byMode }, null, 2)
  );
  writeFileSync(
    resolve(runDir, 'failures.json'),
    JSON.stringify({ metadata, totalFailures: failures.length, failures }, null, 2)
  );
  writeFileSync(
    resolve(runDir, 'showcase-examples.json'),
    JSON.stringify({ metadata, showcaseExamples }, null, 2)
  );

  writeFileSync(
    resolve(ROOT, 'benchmark/results/latest-run.json'),
    JSON.stringify(
      {
        metadata,
        overall,
        byCategory,
        byPlatform,
        byMode,
        totalFailures: failures.length,
        failuresSample: failures.slice(0, 50),
        showcaseExamples,
      },
      null,
      2
    )
  );

  // Write dashboard data module directly from real run output
  writeFileSync(
    resolve(dashboardDir, 'benchmark-data.js'),
    `window.SLOP_BENCHMARK_DATA = ${JSON.stringify(
      {
        metadata,
        overall,
        byCategory,
        byPlatform,
        byMode,
        failures: failures.slice(0, 100),
        showcaseExamples,
      },
      null,
      2
    )};\n`
  );

  // Generate 5 programmatic SVG charts from real benchmark data
  const chartLength = renderGroupedBarChartSvg({
    title: 'Original vs. Enhanced Prompt Length by Mode',
    subtitle: `Actual mean word counts across ${dataset.length} inputs × 3 platforms (${records.length} runs)`,
    legend: [
      { label: 'Original Input (words)', color: '#6B7280' },
      { label: 'Enhanced Output (words)', color: '#E5FF44' },
    ],
    data: MODES.map((m) => ({
      group: m.toUpperCase(),
      seriesA: byMode[m].avgOriginalWords,
      seriesB: byMode[m].avgGeneratedWords,
    })),
    maxValue: Math.max(
      120,
      Math.ceil(Math.max(...MODES.map((m) => byMode[m].avgGeneratedWords)) / 50) * 50
    ),
    unit: 'w',
  });
  writeFileSync(resolve(assetsDir, 'chart-prompt-length.svg'), chartLength);

  const categoryLabels: Record<BenchmarkCategory, string> = {
    extremely_vague: 'Extremely Vague',
    short_incomplete: 'Short / Incomplete',
    slang_heavy: 'Slang-Heavy',
    profanity_heavy: 'Profanity-Heavy',
    frustrated_broken: 'Frustrated / Broken',
    technical_programming: 'Technical Programming',
    website_ui_ux: 'Website & UI/UX',
    debugging: 'Debugging',
    robotics_embedded: 'Robotics & Embedded',
    complex_multi_requirement: 'Complex Multi-Req',
    contradictory: 'Contradictory',
    explicit_restrictions: 'Explicit Restrictions',
    well_written: 'Well-Written',
    ambiguous: 'Ambiguous',
    multiple_tasks: 'Multiple Tasks',
  };

  const chartReqPres = renderHorizontalBarChartSvg({
    title: 'Requirement Preservation Rate by Category',
    subtitle: 'Percentage of explicit requirements retained in generated prompts',
    data: categories
      .map((cat) => ({
        label: categoryLabels[cat],
        value: byCategory[cat].avgRequirementPreservationRate,
        color:
          byCategory[cat].avgRequirementPreservationRate >= 95
            ? '#10B981'
            : byCategory[cat].avgRequirementPreservationRate >= 80
              ? '#E5FF44'
              : '#F59E0B',
      }))
      .sort((a, b) => a.value - b.value),
    maxValue: 100,
    unit: '%',
  });
  writeFileSync(
    resolve(assetsDir, 'chart-requirement-preservation.svg'),
    chartReqPres
  );

  const chartConPres = renderGroupedBarChartSvg({
    title: 'Constraint & Requirement Preservation Across Platforms',
    subtitle: 'Actual preservation rates across all constrained & multi-requirement cases',
    legend: [
      { label: 'Requirement Preservation', color: '#E5FF44' },
      { label: 'Constraint Preservation', color: '#10B981' },
    ],
    data: PLATFORMS.map((p) => ({
      group: p.toUpperCase(),
      seriesA: byPlatform[p].avgRequirementPreservationRate,
      seriesB: byPlatform[p].avgConstraintPreservationRate,
    })),
    maxValue: 100,
    unit: '%',
  });
  writeFileSync(
    resolve(assetsDir, 'chart-constraint-preservation.svg'),
    chartConPres
  );

  const chartModes = renderGroupedBarChartSvg({
    title: 'Generation Mode Comparison (Quick vs. Detailed vs. Extreme)',
    subtitle: 'Average output words and average assumptions per generated prompt',
    legend: [
      { label: 'Avg Output Words', color: '#E5FF44' },
      { label: 'Pass Rate (%)', color: '#10B981' },
    ],
    data: MODES.map((m) => ({
      group: m.toUpperCase(),
      seriesA: byMode[m].avgGeneratedWords,
      seriesB: byMode[m].passRate,
    })),
    maxValue: Math.max(
      120,
      Math.ceil(Math.max(...MODES.map((m) => byMode[m].avgGeneratedWords)) / 50) * 50
    ),
    unit: '',
  });
  writeFileSync(resolve(assetsDir, 'chart-mode-comparison.svg'), chartModes);

  const chartPlatforms = renderGroupedBarChartSvg({
    title: 'Platform Adapter Comparison (Antigravity vs. Claude Code vs. Codex)',
    subtitle: 'Mean output length (words) and overall pass rate (%) across all 315 runs per platform',
    legend: [
      { label: 'Avg Output Words', color: '#38BDF8' },
      { label: 'Pass Rate (%)', color: '#10B981' },
    ],
    data: PLATFORMS.map((p) => ({
      group: p.toUpperCase(),
      seriesA: byPlatform[p].avgGeneratedWords,
      seriesB: byPlatform[p].passRate,
    })),
    maxValue: Math.max(
      120,
      Math.ceil(
        Math.max(...PLATFORMS.map((p) => byPlatform[p].avgGeneratedWords)) / 50
      ) * 50
    ),
    unit: '',
  });
  writeFileSync(
    resolve(assetsDir, 'chart-platform-comparison.svg'),
    chartPlatforms
  );

  console.log(
    JSON.stringify(
      {
        runId,
        datasetCases: dataset.length,
        totalRuns: records.length,
        overall,
        byMode,
        byPlatform,
        totalFailures: failures.length,
      },
      null,
      2
    )
  );
}

main();
