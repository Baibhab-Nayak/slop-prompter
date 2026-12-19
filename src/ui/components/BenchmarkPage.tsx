import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Layers,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildBenchmarkPdfBytes,
  exportBenchmarkCsv,
  exportBenchmarkJson,
} from '../../benchmark/exporter';
import {
  aggregatePlatformComparisons,
  validateScoringWeights,
} from '../../benchmark/scoring';
import {
  BENCHMARK_CATEGORY_LABELS,
  V2_BENCHMARK_SUITE,
  selectBenchmarkTasks,
} from '../../benchmark/suite';
import { slopPrompterEngine } from '../../engine';
import {
  DEFAULT_SCORING_WEIGHTS,
  type BenchmarkCategory,
  type BenchmarkConditionSpec,
  type BenchmarkRunRecord,
  type BenchmarkRunStatus,
  type PlatformAggregateComparison,
  type PlatformCapabilitySummary,
  type PreparedTaskPair,
  type ScenarioObservationInput,
  type ScoringWeights,
} from '../../shared/benchmarkProtocol';
import type { RuntimeBridgeState } from '../hooks/useRuntimeBridge';

type PlatformId = 'antigravity' | 'claude-code' | 'codex';

interface BenchmarkPageProps {
  bridge: {
    state: RuntimeBridgeState;
    setConnection: (url: string, token: string) => void;
    refresh: (url?: string, token?: string) => Promise<void>;
    prepareBenchmark: (params: {
      platform: PlatformId;
      categories?: BenchmarkCategory[];
      taskIds?: string[];
    }) => Promise<PreparedTaskPair[] | null>;
    submitBenchmarkRun: (payload: {
      platform: PlatformId;
      baselineCondition: BenchmarkConditionSpec;
      enhancedCondition: BenchmarkConditionSpec;
      scoringWeights?: ScoringWeights;
      entries: Array<{
        taskId: string;
        enhancedGuidanceText: string;
        adapterDeliveryMode?: 'supplementary_context' | 'skipped' | 'unsupported';
        trials: Array<{
          baseline: ScenarioObservationInput;
          enhanced: ScenarioObservationInput;
        }>;
      }>;
    }) => Promise<BenchmarkRunRecord | null>;
    deleteBenchmarkRun: (runId: string) => Promise<boolean>;
    exportBenchmarkReport: (params: {
      runId: string;
      format: 'json' | 'csv' | 'pdf';
      includePrivateDetails: boolean;
    }) => Promise<{
      filename: string;
      mimeType: string;
      content?: string;
      contentBase64?: string;
    } | null>;
  };
}

const PLATFORMS: Array<{ id: PlatformId; label: string }> = [
  { id: 'antigravity', label: 'Google Antigravity' },
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'OpenAI Codex' },
];

function triggerDownloadBytes(
  filename: string,
  mimeType: string,
  data: BlobPart
): void {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function MetricBar({
  label,
  baseline,
  enhanced,
}: {
  label: string;
  baseline: number;
  enhanced: number;
}) {
  const delta = Number((enhanced - baseline).toFixed(1));
  return (
    <div className="space-y-1.5 rounded border border-border bg-canvas p-3">
      <div className="flex items-center justify-between font-mono text-[11px]">
        <span className="text-ink-muted">{label}</span>
        <span className={delta >= 0 ? 'text-signal' : 'text-red-400'}>
          {baseline} → {enhanced} ({delta >= 0 ? `+${delta}` : delta})
        </span>
      </div>
      <div className="space-y-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
          <div
            className="h-full bg-ink-dim transition-all"
            style={{ width: `${Math.min(100, Math.max(0, baseline))}%` }}
          />
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
          <div
            className="h-full bg-signal transition-all"
            style={{ width: `${Math.min(100, Math.max(0, enhanced))}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function BenchmarkPage({ bridge }: BenchmarkPageProps) {
  const { state } = bridge;
  const [selectedPlatform, setSelectedPlatform] =
    useState<PlatformId>('antigravity');
  const [selectedCategory, setSelectedCategory] = useState<
    BenchmarkCategory | 'all'
  >('all');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [includePrivateExport, setIncludePrivateExport] = useState(false);

  // Runner / Controlled Capture state
  const [showRunner, setShowRunner] = useState(false);
  const [modelName, setModelName] = useState('claude-sonnet-4-5');
  const [modelConfig, setModelConfig] = useState('temperature=0, default-tools');
  const [snapshotRef, setSnapshotRef] = useState('git-HEAD');
  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_SCORING_WEIGHTS);
  const [preparedPairs, setPreparedPairs] = useState<PreparedTaskPair[]>([]);
  const [activeTaskIdx, setActiveTaskIdx] = useState(0);

  // Per-task observation draft inputs (Baseline A vs Enhanced B)
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        baselineStatus: BenchmarkRunStatus;
        baselineSummary: string;
        baselineFiles: string;
        baselineTestsPassed: number;
        baselineTestsTotal: number;
        baselineDurationMs: number;
        enhancedStatus: BenchmarkRunStatus;
        enhancedSummary: string;
        enhancedFiles: string;
        enhancedTestsPassed: number;
        enhancedTestsTotal: number;
        enhancedDurationMs: number;
      }
    >
  >({});

  const isAuthenticated = Boolean(state.connected && state.stats);
  const runs = state.benchmarkRuns;

  const comparisons: PlatformAggregateComparison[] = useMemo(
    () =>
      state.benchmarkComparisons.length > 0
        ? state.benchmarkComparisons
        : aggregatePlatformComparisons(runs),
    [runs, state.benchmarkComparisons]
  );

  const selectedPlatformAgg = comparisons.find(
    (c) => c.platform === selectedPlatform
  );
  const platformRuns = runs.filter((r) => r.platform === selectedPlatform);
  const activeRun: BenchmarkRunRecord | undefined =
    runs.find((r) => r.runId === selectedRunId) ?? platformRuns[0] ?? runs[0];

  const activeCapability: PlatformCapabilitySummary | undefined =
    state.benchmarkCapabilities.find((c) => c.platform === selectedPlatform);

  const weightValidation = validateScoringWeights(weights);

  const handlePrepareTasks = async () => {
    const categories =
      selectedCategory === 'all' ? undefined : [selectedCategory];
    let pairs: PreparedTaskPair[] | null = null;
    if (isAuthenticated) {
      pairs = await bridge.prepareBenchmark({
        platform: selectedPlatform,
        categories,
      });
    }
    if (!pairs) {
      // Deterministic local preview fallback using shared core engine
      const tasks = selectBenchmarkTasks({ categories }).slice(0, 4);
      pairs = tasks.map((task) => {
        const t0 = performance.now();
        const res = slopPrompterEngine.transform({
          rawInput: task.rawPrompt,
          config: {
            platform: selectedPlatform,
            mode: 'detailed',
            personality: 'direct',
            dontBreakMyShit: true,
            brutalMode: false,
            zeroContextMode: false,
            injectedContext: {
              techStack: [],
              targetFiles: [],
              constraints: [],
              additionalNotes: '',
            },
          },
        });
        const elapsed = Number((performance.now() - t0).toFixed(2));
        return {
          task,
          baselinePrompt: task.rawPrompt,
          enhancedOriginalPrompt: task.rawPrompt,
          enhancedSupplementaryGuidance: res.enhancedPrompt,
          adapterDeliveryMode: 'supplementary_context',
          adapterDurationMs: elapsed,
        };
      });
    } else {
      pairs = pairs.slice(0, 6);
    }

    const nextDrafts: typeof drafts = {};
    for (const p of pairs) {
      nextDrafts[p.task.id] = {
        baselineStatus: 'completed',
        baselineSummary: '',
        baselineFiles: p.task.expectedChangedPaths.join(', '),
        baselineTestsPassed: 0,
        baselineTestsTotal: 2,
        baselineDurationMs: 4200,
        enhancedStatus: 'completed',
        enhancedSummary: '',
        enhancedFiles: p.task.expectedChangedPaths.join(', '),
        enhancedTestsPassed: 0,
        enhancedTestsTotal: 2,
        enhancedDurationMs: 4500,
      };
    }
    setPreparedPairs(pairs);
    setDrafts(nextDrafts);
    setActiveTaskIdx(0);
    setShowRunner(true);
  };

  const handleSubmitRun = async () => {
    if (!weightValidation.valid || preparedPairs.length === 0) return;
    const condition: BenchmarkConditionSpec = {
      platform: selectedPlatform,
      model: modelName.trim() || 'unspecified-model',
      modelConfig: modelConfig.trim() || 'default',
      startingSnapshot: snapshotRef.trim() || 'git-HEAD',
      executionMode: 'user_assisted_controlled',
    };

    const entries = preparedPairs.map((pair) => {
      const d = drafts[pair.task.id];
      return {
        taskId: pair.task.id,
        enhancedGuidanceText: pair.enhancedSupplementaryGuidance,
        adapterDeliveryMode: pair.adapterDeliveryMode,
        trials: [
          {
            baseline: {
              status: d.baselineStatus,
              outputSummary: d.baselineSummary,
              changedFiles: d.baselineFiles
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              codeOrDiff: d.baselineSummary,
              testsPassed: d.baselineTestsPassed,
              testsTotal: d.baselineTestsTotal,
              durationMs: d.baselineDurationMs,
            },
            enhanced: {
              status: d.enhancedStatus,
              outputSummary: d.enhancedSummary,
              changedFiles: d.enhancedFiles
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              codeOrDiff: d.enhancedSummary,
              testsPassed: d.enhancedTestsPassed,
              testsTotal: d.enhancedTestsTotal,
              durationMs: d.enhancedDurationMs,
            },
          },
        ],
      };
    });

    const created = await bridge.submitBenchmarkRun({
      platform: selectedPlatform,
      baselineCondition: condition,
      enhancedCondition: condition,
      scoringWeights: weights,
      entries,
    });
    if (created) {
      setSelectedRunId(created.runId);
      setShowRunner(false);
    }
  };

  const handleExport = async (
    run: BenchmarkRunRecord,
    format: 'json' | 'csv' | 'pdf'
  ) => {
    if (isAuthenticated) {
      const remote = await bridge.exportBenchmarkReport({
        runId: run.runId,
        format,
        includePrivateDetails: includePrivateExport,
      });
      if (remote) {
        if (remote.contentBase64) {
          const bin = atob(remote.contentBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          triggerDownloadBytes(remote.filename, remote.mimeType, bytes);
          return;
        }
        if (remote.content !== undefined) {
          triggerDownloadBytes(remote.filename, remote.mimeType, remote.content);
          return;
        }
      }
    }

    if (format === 'pdf') {
      const bytes = buildBenchmarkPdfBytes(run, {
        includePrivateDetails: includePrivateExport,
      });
      triggerDownloadBytes(
        `${run.runId}-${run.platform}.pdf`,
        'application/pdf',
        bytes.slice().buffer
      );
    } else if (format === 'csv') {
      triggerDownloadBytes(
        `${run.runId}-${run.platform}.csv`,
        'text/csv;charset=utf-8',
        exportBenchmarkCsv(run, { includePrivateDetails: includePrivateExport })
      );
    } else {
      triggerDownloadBytes(
        `${run.runId}-${run.platform}.json`,
        'application/json;charset=utf-8',
        exportBenchmarkJson(run, { includePrivateDetails: includePrivateExport })
      );
    }
  };

  const displayBaseline = activeRun?.baselineScore ?? selectedPlatformAgg?.baselineScore ?? null;
  const displayEnhanced = activeRun?.enhancedScore ?? selectedPlatformAgg?.enhancedScore ?? null;
  const displayAbs = activeRun?.absoluteImprovement ?? selectedPlatformAgg?.absoluteImprovement ?? null;
  const displayRel =
    activeRun !== undefined
      ? activeRun.relativeImprovementPct
      : selectedPlatformAgg?.relativeImprovementPct ?? null;

  const activeTaskDetail =
    activeRun?.taskResults.find((t) => t.taskId === selectedTaskId) ??
    activeRun?.taskResults[0];

  return (
    <div className="space-y-8 py-6">
      {/* Top Benchmark Header & Platform Selectors */}
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded border border-signal/40 bg-signal-muted px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-signal">
            <FlaskConical className="h-3 w-3" />
            <span>Controlled A/B Evaluation</span>
          </div>
          <h1 className="mt-2 font-mono text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Slop Prompter Benchmark
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Measures coding-agent output quality with and without Slop Prompter supplementary guidance under identical models, tasks, and starting snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Benchmark platform selector">
          {PLATFORMS.map((p) => {
            const active = selectedPlatform === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedPlatform(p.id);
                  setSelectedRunId(null);
                  setSelectedTaskId(null);
                }}
                className={`rounded border px-3 py-1.5 font-mono text-xs transition-colors ${
                  active
                    ? 'border-signal bg-signal text-black font-semibold'
                    : 'border-border bg-surface text-ink-muted hover:border-border-strong hover:text-ink'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Centerpiece: Before & After Comparison */}
      <section className="rounded border border-border-strong bg-surface p-6">
        {displayBaseline !== null && displayEnhanced !== null ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="rounded border border-border bg-canvas px-2 py-0.5 text-ink">
                  {activeRun ? activeRun.platform : selectedPlatform}
                </span>
                <span
                  className={`rounded border px-2 py-0.5 ${
                    (activeRun?.isControlled ?? true)
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  {(activeRun?.isControlled ?? true)
                    ? 'Controlled Comparison'
                    : 'Non-Controlled Comparison'}
                </span>
                <span className="rounded border border-border bg-canvas px-2 py-0.5 text-ink-dim">
                  Source: {activeRun?.evaluationSource ?? 'recorded'}
                </span>
                <span className="text-ink-dim">
                  Across {activeRun?.taskCount ?? selectedPlatformAgg?.totalTasksEvaluated ?? 0} task(s)
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handlePrepareTasks()}
                className="flex items-center gap-1.5 rounded border border-signal/60 bg-signal-muted px-3 py-1.5 font-mono text-xs font-medium text-signal hover:border-signal"
              >
                <Play className="h-3.5 w-3.5" />
                <span>New Controlled Run</span>
              </button>
            </div>

            <div className="grid gap-6 md:grid-cols-3 md:items-center">
              {/* WITHOUT SLOP PROMPTER */}
              <div className="space-y-2 rounded border border-border bg-canvas p-5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-ink-dim">
                  Without Slop Prompter
                </div>
                <div className="font-mono text-4xl font-bold text-ink-muted">
                  {displayBaseline}
                  <span className="text-lg font-normal text-ink-dim">/100</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full bg-ink-dim transition-all"
                    style={{ width: `${Math.min(100, displayBaseline)}%` }}
                  />
                </div>
                {activeRun && (
                  <div className="font-mono text-[10px] text-ink-dim">
                    Mean across {activeRun.taskCount} tasks (±{activeRun.baselineStdDev})
                  </div>
                )}
              </div>

              {/* IMPROVEMENT DELTA */}
              <div className="flex flex-col items-center justify-center space-y-2 text-center">
                <div className="font-mono text-3xl font-bold text-signal sm:text-4xl">
                  {displayAbs !== null && displayAbs >= 0 ? `+${displayAbs}` : displayAbs}{' '}
                  POINTS
                </div>
                <div className="rounded border border-signal/50 bg-signal-muted px-3 py-1 font-mono text-xs font-semibold text-signal">
                  {displayRel === null
                    ? 'Relative % N/A (baseline is 0)'
                    : `${displayRel >= 0 ? '+' : ''}${displayRel}% RELATIVE IMPROVEMENT`}
                </div>
                <p className="max-w-xs text-[11px] text-ink-dim">
                  Absolute = Enhanced − Baseline. Relative = ((Enhanced − Baseline) / Baseline) × 100.
                </p>
              </div>

              {/* WITH SLOP PROMPTER */}
              <div className="space-y-2 rounded border border-signal/50 bg-canvas p-5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-signal">
                  With Slop Prompter
                </div>
                <div className="font-mono text-4xl font-bold text-ink">
                  {displayEnhanced}
                  <span className="text-lg font-normal text-ink-dim">/100</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full bg-signal transition-all"
                    style={{ width: `${Math.min(100, displayEnhanced)}%` }}
                  />
                </div>
                {activeRun && (
                  <div className="font-mono text-[10px] text-ink-dim">
                    Mean across {activeRun.taskCount} tasks (±{activeRun.enhancedStdDev})
                  </div>
                )}
              </div>
            </div>

            {/* Secondary Metrics */}
            {activeRun && (
              <div className="grid gap-3 border-t border-border pt-5 sm:grid-cols-5">
                <MetricBar
                  label="Task Completion (25%)"
                  baseline={activeRun.secondaryMetrics.taskCompletion.baseline}
                  enhanced={activeRun.secondaryMetrics.taskCompletion.enhanced}
                />
                <MetricBar
                  label="Correctness (20%)"
                  baseline={activeRun.secondaryMetrics.correctness.baseline}
                  enhanced={activeRun.secondaryMetrics.correctness.enhanced}
                />
                <MetricBar
                  label="Requirements (20%)"
                  baseline={activeRun.secondaryMetrics.requirementAdherence.baseline}
                  enhanced={activeRun.secondaryMetrics.requirementAdherence.enhanced}
                />
                <MetricBar
                  label="Constraints (10%)"
                  baseline={activeRun.secondaryMetrics.constraintPreservation.baseline}
                  enhanced={activeRun.secondaryMetrics.constraintPreservation.enhanced}
                />
                <MetricBar
                  label="No Unrelated Edits (10%)"
                  baseline={activeRun.secondaryMetrics.unnecessaryChanges.baseline}
                  enhanced={activeRun.secondaryMetrics.unnecessaryChanges.enhanced}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center space-y-4 py-8 text-center">
            <Award className="h-8 w-8 text-signal" />
            <div className="space-y-1">
              <h2 className="font-mono text-base font-semibold text-ink">
                No Controlled Benchmark Runs Recorded Yet for{' '}
                {PLATFORMS.find((p) => p.id === selectedPlatform)?.label}
              </h2>
              <p className="mx-auto max-w-xl text-xs text-ink-muted">
                Slop Prompter never fabricates improvement numbers. Prepare our 24-task suite across 12 engineering categories, run Baseline (A) and Adapter-Enhanced (B) under identical model and snapshot conditions, and score outcomes objectively.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <select
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(
                    e.target.value as BenchmarkCategory | 'all'
                  )
                }
                aria-label="Select benchmark category"
                className="rounded border border-border bg-canvas px-3 py-2 font-mono text-xs text-ink"
              >
                <option value="all">
                  Complete Suite ({V2_BENCHMARK_SUITE.length} tasks · 12 categories)
                </option>
                {Object.entries(BENCHMARK_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handlePrepareTasks()}
                className="flex items-center gap-1.5 rounded bg-signal px-4 py-2 font-mono text-xs font-semibold text-black hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Prepare A/B Tasks &amp; Record Run</span>
              </button>
            </div>
          </div>
        )}

        {activeCapability && (
          <div className="mt-4 rounded border border-border bg-canvas px-3 py-2 text-[11px] text-ink-dim">
            <strong className="font-mono text-ink">Platform Capability Note ({activeCapability.displayName}):</strong>{' '}
            {activeCapability.limitationNote}
          </div>
        )}
      </section>

      {/* Connect Prompt when runtime offline */}
      {!isAuthenticated && (
        <section className="rounded border border-border bg-surface-subtle p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                Local Runtime URL (To persist &amp; export benchmark runs)
              </label>
              <input
                type="text"
                value={state.url}
                onChange={(e) => bridge.setConnection(e.target.value, state.token)}
                className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              />
            </div>
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                Bearer Token
              </label>
              <input
                type="password"
                value={state.token}
                onChange={(e) => bridge.setConnection(state.url, e.target.value)}
                placeholder="From ~/.slop-prompter/runtime.token"
                className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              />
            </div>
            <button
              type="button"
              onClick={() => void bridge.refresh()}
              disabled={state.checking}
              className="flex items-center gap-1.5 rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{state.checking ? 'Connecting...' : 'Connect Runtime'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Controlled Benchmark Runner Drawer/Panel */}
      {showRunner && preparedPairs.length > 0 && (
        <section className="space-y-4 rounded border border-signal/50 bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-signal">
                Controlled Benchmark Runner ({selectedPlatform})
              </h2>
              <p className="text-xs text-ink-dim">
                Condition A uses the raw prompt verbatim. Condition B delivers the exact adapter supplementary guidance alongside the identical prompt.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRunner(false)}
              className="rounded border border-border px-2.5 py-1 font-mono text-xs text-ink-muted hover:text-ink"
            >
              Close Runner
            </button>
          </div>

          {/* Equivalence Lock Fields */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                Model (Identical for A &amp; B)
              </label>
              <input
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                Model Configuration
              </label>
              <input
                type="text"
                value={modelConfig}
                onChange={(e) => setModelConfig(e.target.value)}
                className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                Starting Project Snapshot
              </label>
              <input
                type="text"
                value={snapshotRef}
                onChange={(e) => setSnapshotRef(e.target.value)}
                className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              />
            </div>
          </div>

          {/* Configurable Scoring Weights */}
          <div className="rounded border border-border bg-canvas p-3">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
              <span className="text-ink">
                Scoring Weights (Sum = {weightValidation.sum}%)
              </span>
              {!weightValidation.valid && (
                <span className="text-red-400">{weightValidation.error}</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-[11px] sm:grid-cols-6">
              {(
                [
                  ['taskCompletion', 'Completion'],
                  ['requirementAdherence', 'Requirements'],
                  ['correctness', 'Correctness'],
                  ['codeQuality', 'Quality'],
                  ['constraintPreservation', 'Constraints'],
                  ['unnecessaryChanges', 'Focused Diff'],
                ] as const
              ).map(([key, lbl]) => (
                <label key={key} className="block">
                  <span className="text-[10px] text-ink-dim">{lbl}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={weights[key]}
                    onChange={(e) =>
                      setWeights((prev) => ({
                        ...prev,
                        [key]: Number(e.target.value),
                      }))
                    }
                    className="mt-0.5 w-full rounded border border-border bg-surface px-2 py-1 text-xs text-ink"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Active Prepared Task Card */}
          {(() => {
            const pair = preparedPairs[activeTaskIdx];
            const d = drafts[pair.task.id];
            return (
              <div className="space-y-3 rounded border border-border bg-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-ink">
                      Task {activeTaskIdx + 1}/{preparedPairs.length}:{' '}
                      {pair.task.title}
                    </span>
                    <span className="ml-2 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-ink-dim">
                      {pair.task.difficulty}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={activeTaskIdx === 0}
                      onClick={() => setActiveTaskIdx((i) => i - 1)}
                      className="rounded border border-border px-2 py-1 font-mono text-[11px] disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={activeTaskIdx >= preparedPairs.length - 1}
                      onClick={() => setActiveTaskIdx((i) => i + 1)}
                      className="rounded border border-border px-2 py-1 font-mono text-[11px] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded border border-border bg-surface p-3">
                    <div className="mb-1 font-mono text-[10px] uppercase text-ink-dim">
                      Condition A — Raw Baseline Prompt
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-xs text-ink">
                      {pair.baselinePrompt}
                    </pre>
                  </div>
                  <div className="rounded border border-signal/30 bg-surface p-3">
                    <div className="mb-1 font-mono text-[10px] uppercase text-signal">
                      Condition B — Adapter Guidance ({pair.adapterDeliveryMode})
                    </div>
                    <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-ink-muted">
                      {pair.enhancedSupplementaryGuidance || 'Skipped'}
                    </pre>
                  </div>
                </div>

                {/* Observations for A and B */}
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-2 rounded border border-border p-3">
                    <div className="font-mono text-[11px] font-semibold text-ink">
                      Baseline (A) Observed Result
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                      <select
                        value={d.baselineStatus}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pair.task.id]: {
                              ...d,
                              baselineStatus: e.target
                                .value as BenchmarkRunStatus,
                            },
                          }))
                        }
                        className="rounded border border-border bg-surface px-2 py-1 text-ink"
                      >
                        <option value="completed">completed</option>
                        <option value="incomplete">incomplete</option>
                        <option value="failed">failed</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={d.baselineTestsPassed}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pair.task.id]: {
                              ...d,
                              baselineTestsPassed: Number(e.target.value),
                            },
                          }))
                        }
                        placeholder="Passed"
                        aria-label="Baseline tests passed"
                        className="rounded border border-border bg-surface px-2 py-1 text-ink"
                      />
                      <input
                        type="number"
                        min={0}
                        value={d.baselineTestsTotal}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pair.task.id]: {
                              ...d,
                              baselineTestsTotal: Number(e.target.value),
                            },
                          }))
                        }
                        placeholder="Total"
                        aria-label="Baseline tests total"
                        className="rounded border border-border bg-surface px-2 py-1 text-ink"
                      />
                    </div>
                    <input
                      type="text"
                      value={d.baselineFiles}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [pair.task.id]: {
                            ...d,
                            baselineFiles: e.target.value,
                          },
                        }))
                      }
                      placeholder="Changed file paths (comma separated)"
                      className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-ink"
                    />
                    <textarea
                      rows={2}
                      value={d.baselineSummary}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [pair.task.id]: {
                            ...d,
                            baselineSummary: e.target.value,
                          },
                        }))
                      }
                      placeholder="Paste agent output summary or diff notes..."
                      className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-ink"
                    />
                  </div>

                  <div className="space-y-2 rounded border border-signal/30 p-3">
                    <div className="font-mono text-[11px] font-semibold text-signal">
                      Enhanced (B) Observed Result
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                      <select
                        value={d.enhancedStatus}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pair.task.id]: {
                              ...d,
                              enhancedStatus: e.target
                                .value as BenchmarkRunStatus,
                            },
                          }))
                        }
                        className="rounded border border-border bg-surface px-2 py-1 text-ink"
                      >
                        <option value="completed">completed</option>
                        <option value="incomplete">incomplete</option>
                        <option value="failed">failed</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={d.enhancedTestsPassed}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pair.task.id]: {
                              ...d,
                              enhancedTestsPassed: Number(e.target.value),
                            },
                          }))
                        }
                        aria-label="Enhanced tests passed"
                        className="rounded border border-border bg-surface px-2 py-1 text-ink"
                      />
                      <input
                        type="number"
                        min={0}
                        value={d.enhancedTestsTotal}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [pair.task.id]: {
                              ...d,
                              enhancedTestsTotal: Number(e.target.value),
                            },
                          }))
                        }
                        aria-label="Enhanced tests total"
                        className="rounded border border-border bg-surface px-2 py-1 text-ink"
                      />
                    </div>
                    <input
                      type="text"
                      value={d.enhancedFiles}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [pair.task.id]: {
                            ...d,
                            enhancedFiles: e.target.value,
                          },
                        }))
                      }
                      placeholder="Changed file paths (comma separated)"
                      className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-ink"
                    />
                    <textarea
                      rows={2}
                      value={d.enhancedSummary}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [pair.task.id]: {
                            ...d,
                            enhancedSummary: e.target.value,
                          },
                        }))
                      }
                      placeholder="Paste enhanced agent output summary or diff notes..."
                      className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-ink"
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="flex items-center justify-end gap-2">
            {!isAuthenticated && (
              <span className="text-xs text-amber-300">
                Connect runtime above to persist evaluated runs.
              </span>
            )}
            <button
              type="button"
              disabled={!isAuthenticated || !weightValidation.valid || state.saving}
              onClick={() => void handleSubmitRun()}
              className="flex items-center gap-1.5 rounded bg-signal px-4 py-2 font-mono text-xs font-semibold text-black hover:opacity-90 disabled:opacity-40"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Evaluate &amp; Persist Run</span>
            </button>
          </div>
        </section>
      )}

      {/* Platform Comparison Table */}
      <section className="space-y-3 rounded border border-border bg-surface p-5">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-signal" />
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
            Cross-Platform Benchmark Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-border text-[10px] uppercase text-ink-dim">
                <th className="py-2 pr-3">Platform</th>
                <th className="py-2 pr-3">Runs (Tasks)</th>
                <th className="py-2 pr-3">Baseline</th>
                <th className="py-2 pr-3">Enhanced</th>
                <th className="py-2 pr-3">Abs / Rel Δ</th>
                <th className="py-2 pr-3">Tests Passed</th>
                <th className="py-2">Equivalence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {comparisons.map((row) => (
                <tr key={row.platform} className="text-ink-muted">
                  <td className="py-2.5 pr-3 font-semibold text-ink">
                    {row.platform}
                  </td>
                  <td className="py-2.5 pr-3">
                    {row.runCount} ({row.totalTasksEvaluated})
                  </td>
                  <td className="py-2.5 pr-3">
                    {row.baselineScore !== null ? `${row.baselineScore}/100` : '—'}
                  </td>
                  <td className="py-2.5 pr-3 text-ink">
                    {row.enhancedScore !== null ? `${row.enhancedScore}/100` : '—'}
                  </td>
                  <td className="py-2.5 pr-3 text-signal">
                    {row.absoluteImprovement !== null
                      ? `${row.absoluteImprovement >= 0 ? '+' : ''}${row.absoluteImprovement} pts (${row.relativeImprovementPct === null ? 'N/A' : `${row.relativeImprovementPct}%`})`
                      : '—'}
                  </td>
                  <td className="py-2.5 pr-3">
                    {row.runCount > 0
                      ? `${row.testsPassedTotal.baseline} → ${row.testsPassedTotal.enhanced}`
                      : '—'}
                  </td>
                  <td className="py-2.5">
                    {row.runCount === 0 ? (
                      <span className="text-ink-dim">No data</span>
                    ) : row.equivalentConditionsAcrossRuns ? (
                      <span className="text-emerald-300">Controlled</span>
                    ) : (
                      <span className="text-amber-300">Non-Controlled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Benchmark History + Shareable Report Export + Individual Task Comparison */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Run History List */}
        <div className="space-y-3 rounded border border-border bg-surface p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
              Benchmark History ({runs.length})
            </h2>
            <span className="font-mono text-[10px] text-ink-dim">
              Failed runs preserved
            </span>
          </div>

          {runs.length === 0 ? (
            <p className="rounded border border-border bg-canvas p-4 text-xs text-ink-dim">
              No saved benchmark runs yet.
            </p>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {runs.map((run) => {
                const isSelected = activeRun?.runId === run.runId;
                return (
                  <div
                    key={run.runId}
                    className={`rounded border p-3 transition-colors ${
                      isSelected
                        ? 'border-signal bg-canvas'
                        : 'border-border bg-canvas hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRunId(run.runId);
                          setSelectedTaskId(null);
                        }}
                        className="flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          <span className="font-semibold text-ink">
                            {run.platform}
                          </span>
                          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-ink-muted">
                            {run.status}
                          </span>
                          {!run.isControlled && (
                            <span className="rounded border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-300">
                              non-controlled
                            </span>
                          )}
                        </div>
                        <div className="mt-1 font-mono text-xs text-signal">
                          {run.baselineScore} → {run.enhancedScore} (
                          {run.absoluteImprovement >= 0 ? '+' : ''}
                          {run.absoluteImprovement} pts)
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-ink-dim">
                          {new Date(run.timestamp).toLocaleString()} ·{' '}
                          {run.taskCount} tasks · {run.evaluationSource}
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete run ${run.runId}`}
                        onClick={() => void bridge.deleteBenchmarkRun(run.runId)}
                        className="rounded p-1 text-ink-dim hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Run Details & Shareable Export */}
        <div className="space-y-4 rounded border border-border bg-surface p-5 lg:col-span-7">
          {!activeRun ? (
            <div className="flex h-full items-center justify-center p-8 text-xs text-ink-dim">
              Select or record a benchmark run to inspect individual task comparisons and export PDF/JSON/CSV reports.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Run Breakdown: {activeRun.runId}
                  </h2>
                  <p className="font-mono text-[11px] text-ink-dim">
                    {activeRun.baselineCondition.model} ({activeRun.baselineCondition.modelConfig}) · Snapshot {activeRun.baselineCondition.startingSnapshot}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[10px] text-ink-muted">
                    <input
                      type="checkbox"
                      checked={includePrivateExport}
                      onChange={(e) => setIncludePrivateExport(e.target.checked)}
                      className="accent-[#E5FF44]"
                    />
                    <span>Include prompts/diffs</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleExport(activeRun, 'pdf')}
                    className="flex items-center gap-1 rounded border border-signal/50 bg-signal-muted px-2.5 py-1 font-mono text-[11px] text-signal"
                  >
                    <FileText className="h-3 w-3" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport(activeRun, 'csv')}
                    className="flex items-center gap-1 rounded border border-border bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink"
                  >
                    <FileSpreadsheet className="h-3 w-3" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport(activeRun, 'json')}
                    className="flex items-center gap-1 rounded border border-border bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink"
                  >
                    <Download className="h-3 w-3" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              {!activeRun.isControlled && (
                <div className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{activeRun.nonControlledReasons.join(' ')}</span>
                </div>
              )}

              {/* Task Picker */}
              <select
                value={activeTaskDetail?.taskId ?? ''}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                aria-label="Inspect benchmark task"
                className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              >
                {activeRun.taskResults.map((t) => (
                  <option key={t.taskId} value={t.taskId}>
                    [{t.taskId}] {t.taskTitle} — {t.baselineMeanScore} → {t.enhancedMeanScore} ({t.absoluteImprovement >= 0 ? '+' : ''}{t.absoluteImprovement} pts)
                  </option>
                ))}
              </select>

              {activeTaskDetail && (
                <div className="space-y-3">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="mb-1 font-mono text-[10px] uppercase text-ink-dim">
                        Original Prompt ({activeTaskDetail.category})
                      </div>
                      <pre className="whitespace-pre-wrap font-mono text-xs text-ink">
                        {activeTaskDetail.rawPrompt}
                      </pre>
                    </div>
                    <div className="rounded border border-signal/30 bg-canvas p-3">
                      <div className="mb-1 font-mono text-[10px] uppercase text-signal">
                        Adapter Supplementary Guidance ({activeTaskDetail.adapterDeliveryMode})
                      </div>
                      <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-ink-muted">
                        {activeTaskDetail.enhancedGuidanceText || 'None'}
                      </pre>
                    </div>
                  </div>

                  {activeTaskDetail.trials.map((tr) => (
                    <div
                      key={tr.trialIndex}
                      className="grid gap-3 md:grid-cols-2"
                    >
                      <div className="space-y-1.5 rounded border border-border bg-canvas p-3 font-mono text-[11px]">
                        <div className="flex justify-between font-semibold text-ink-muted">
                          <span>Baseline Trial #{tr.trialIndex}</span>
                          <span>{tr.baseline.score}/100 ({tr.baseline.status})</span>
                        </div>
                        <div className="text-ink-dim">
                          Tests: {tr.baseline.objectiveChecks.testsPassed}/{tr.baseline.objectiveChecks.testsTotal} · Violations: {tr.baseline.objectiveChecks.protectedPathViolations.length}
                        </div>
                        <p className="text-xs font-sans text-ink-muted">
                          {tr.baseline.outputSummary || 'No output summary recorded.'}
                        </p>
                      </div>

                      <div className="space-y-1.5 rounded border border-signal/30 bg-canvas p-3 font-mono text-[11px]">
                        <div className="flex justify-between font-semibold text-signal">
                          <span>Enhanced Trial #{tr.trialIndex}</span>
                          <span>{tr.enhanced.score}/100 ({tr.enhanced.status})</span>
                        </div>
                        <div className="text-ink-dim">
                          Tests: {tr.enhanced.objectiveChecks.testsPassed}/{tr.enhanced.objectiveChecks.testsTotal} · Violations: {tr.enhanced.objectiveChecks.protectedPathViolations.length}
                        </div>
                        <p className="text-xs font-sans text-ink">
                          {tr.enhanced.outputSummary || 'No output summary recorded.'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-border pt-2 text-[11px] text-ink-dim">
                <Check className="mr-1 inline h-3 w-3 text-signal" />
                Methodology v{activeRun.scoringMethodologyVersion} · Suite v{activeRun.suiteVersion}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
