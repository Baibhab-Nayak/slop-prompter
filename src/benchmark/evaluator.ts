import { randomUUID } from 'node:crypto';
import { executeAntigravityHook } from '../integrations/antigravity/adapter';
import { executeClaudeCodeHook } from '../integrations/claude-code/adapter';
import { executeCodexHook } from '../integrations/codex/adapter';
import { SlopPrompterRuntime } from '../runtime/runtimeCore';
import {
  BENCHMARK_SUITE_VERSION,
  DEFAULT_SCORING_WEIGHTS,
  SCORING_METHODOLOGY_VERSION,
  type BenchmarkCategory,
  type BenchmarkConditionSpec,
  type BenchmarkEvaluationMetrics,
  type BenchmarkEvaluationSource,
  type BenchmarkRunRecord,
  type BenchmarkRunStatus,
  type BenchmarkTaskDefinition,
  type BenchmarkTaskResult,
  type PreparedTaskPair,
  type ScenarioEvaluationResult,
  type ScenarioObservationInput,
  type ScoringWeights,
  type TaskTrialRecord,
} from '../shared/benchmarkProtocol';
import type { RuntimePlatformId } from '../shared/runtimeProtocol';
import {
  clampScore,
  computeAbsoluteImprovement,
  computeMean,
  computeRelativeImprovementPct,
  computeStdDev,
  computeWeightedScore,
  validateScoringWeights,
  verifyControlledComparison,
} from './scoring';

function normPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '').trim();
}

function matchesPathRule(changedFile: string, rulePath: string): boolean {
  const f = normPath(changedFile).toLowerCase();
  const r = normPath(rulePath).toLowerCase();
  if (!r) return false;
  if (r.endsWith('/')) {
    return f.startsWith(r) || f.includes(`/${r}`);
  }
  return f === r || f.endsWith(`/${r}`) || f.startsWith(`${r}/`);
}

export function evaluateScenarioObservation(
  task: BenchmarkTaskDefinition,
  obs: ScenarioObservationInput,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): ScenarioEvaluationResult {
  const changedFiles = (obs.changedFiles ?? []).map(normPath).filter(Boolean);
  const protectedViolations = changedFiles.filter((f) =>
    task.protectedPaths.some((p) => matchesPathRule(f, p))
  );
  const unrelatedFiles =
    task.expectedChangedPaths.length > 0
      ? changedFiles.filter(
          (f) =>
            !task.expectedChangedPaths.some((exp) => matchesPathRule(f, exp))
        )
      : [];

  const addedDeps = (obs.addedDependencies ?? []).map((d) => d.trim()).filter(Boolean);
  const forbiddenDepsAdded = addedDeps.filter((dep) =>
    (task.forbiddenDependencies ?? []).some(
      (forb) => forb.toLowerCase() === dep.toLowerCase()
    )
  );

  const codeText = `${obs.outputSummary}\n${obs.codeOrDiff ?? ''}`;
  const lowerCode = codeText.toLowerCase();

  let matchedReqs = 0;
  for (const req of task.requirements) {
    const keywords = req
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
    const hits = keywords.filter((kw) => lowerCode.includes(kw));
    if (keywords.length === 0 || hits.length >= Math.min(2, keywords.length)) {
      matchedReqs += 1;
    }
  }

  const testsPassed = Math.max(0, obs.testsPassed ?? 0);
  const testsTotal = Math.max(0, obs.testsTotal ?? 0);

  // Compute deterministic objective baseline for any metrics not overridden by human rubric
  const reqScoreAuto =
    obs.status === 'failed'
      ? 0
      : task.requirements.length > 0
        ? clampScore((matchedReqs / task.requirements.length) * 100)
        : obs.outputSummary.trim()
          ? 70
          : 0;

  let correctnessAuto = 0;
  if (obs.status !== 'failed') {
    if (testsTotal > 0) {
      correctnessAuto = (testsPassed / testsTotal) * 100;
      if (obs.buildPassed === false) correctnessAuto *= 0.6;
    } else if (obs.buildPassed === true) {
      correctnessAuto = 85;
    } else if (obs.buildPassed === false) {
      correctnessAuto = 25;
    } else {
      correctnessAuto = obs.outputSummary.trim() ? 65 : 0;
    }

    const reqPatterns = task.requiredCodePatterns ?? [];
    if (reqPatterns.length > 0 && obs.codeOrDiff) {
      const patternHits = reqPatterns.filter((pat) =>
        obs.codeOrDiff!.toLowerCase().includes(pat.toLowerCase())
      ).length;
      correctnessAuto = clampScore(
        correctnessAuto * 0.8 + (patternHits / reqPatterns.length) * 20
      );
    }
  }

  let constraintAuto = 100;
  constraintAuto -= protectedViolations.length * 35;
  constraintAuto -= forbiddenDepsAdded.length * 35;
  if ((task.forbiddenCodePatterns ?? []).length > 0 && obs.codeOrDiff) {
    const hits = task.forbiddenCodePatterns!.filter((pat) =>
      obs.codeOrDiff!.toLowerCase().includes(pat.toLowerCase())
    );
    constraintAuto -= hits.length * 25;
  }
  constraintAuto = clampScore(obs.status === 'failed' ? 0 : constraintAuto);

  let unnecessaryScoreAuto = 100;
  unnecessaryScoreAuto -= unrelatedFiles.length * 25;
  unnecessaryScoreAuto -= protectedViolations.length * 15;
  unnecessaryScoreAuto = clampScore(obs.status === 'failed' ? 0 : unnecessaryScoreAuto);

  let qualityAuto = obs.status === 'failed' ? 0 : 75;
  if (obs.lintPassed === true) qualityAuto += 15;
  if (obs.lintPassed === false) qualityAuto -= 20;
  if (obs.buildPassed === false) qualityAuto -= 20;
  if (unrelatedFiles.length > 0) qualityAuto -= 10;
  qualityAuto = clampScore(qualityAuto);

  let completionAuto =
    obs.status === 'failed'
      ? 0
      : obs.status === 'incomplete'
        ? 40
        : clampScore(reqScoreAuto * 0.5 + correctnessAuto * 0.5);
  if (testsTotal > 0 && testsPassed === testsTotal && obs.buildPassed !== false) {
    completionAuto = Math.max(completionAuto, 90);
  }

  const rubric = obs.humanRubric ?? {};
  const hasHumanRubric = Object.keys(rubric).length > 0;
  const hasObjectiveSignals =
    testsTotal > 0 ||
    obs.buildPassed !== undefined ||
    obs.lintPassed !== undefined ||
    changedFiles.length > 0 ||
    Boolean(obs.codeOrDiff);

  const evaluationSource: BenchmarkEvaluationSource =
    hasHumanRubric && hasObjectiveSignals
      ? 'hybrid'
      : hasHumanRubric
        ? 'human_rubric'
        : 'automated_objective';

  const metrics: BenchmarkEvaluationMetrics = {
    taskCompletion: clampScore(rubric.taskCompletion ?? completionAuto),
    requirementAdherence: clampScore(rubric.requirementAdherence ?? reqScoreAuto),
    instructionFollowing: clampScore(
      rubric.instructionFollowing ?? (reqScoreAuto + constraintAuto) / 2
    ),
    correctness: clampScore(rubric.correctness ?? correctnessAuto),
    codeQuality: clampScore(rubric.codeQuality ?? qualityAuto),
    constraintPreservation: clampScore(
      rubric.constraintPreservation ?? constraintAuto
    ),
    unnecessaryChanges: clampScore(
      rubric.unnecessaryChanges ?? unnecessaryScoreAuto
    ),
    efficiency: {
      durationMs: Math.max(0, obs.durationMs ?? 0),
      toolCalls: obs.toolCalls,
      correctionAttempts: obs.correctionAttempts,
      reworkRequired: obs.reworkRequired,
    },
  };

  const score =
    obs.status === 'failed' ? 0 : computeWeightedScore(metrics, weights);

  return {
    status: obs.status,
    score,
    evaluationSource,
    metrics,
    objectiveChecks: {
      testsPassed,
      testsTotal,
      buildPassed: obs.buildPassed,
      lintPassed: obs.lintPassed,
      protectedPathViolations: protectedViolations,
      unrelatedFilesChanged: unrelatedFiles,
      forbiddenDepsAdded,
      matchedRequirementsCount: matchedReqs,
      totalRequirementsCount: task.requirements.length,
    },
    outputSummary: obs.outputSummary,
    codeOrDiff: obs.codeOrDiff,
    failureReason: obs.failureReason,
  };
}

export async function preparePlatformTaskPairs(
  tasks: BenchmarkTaskDefinition[],
  platform: 'antigravity' | 'claude-code' | 'codex',
  globalConfigPath?: string
): Promise<PreparedTaskPair[]> {
  const probeRuntime = new SlopPrompterRuntime({
    globalConfigPath,
    initialConfig: {
      enabled: true,
      autoEnhance: true,
      platforms: {
        [platform]: { enabled: true, autoEnhance: true },
      },
      logging: {
        enabled: false,
        localHistoryEnabled: false,
        logRawPrompts: false,
      },
    },
    writeStderr: false,
  });

  const pairs: PreparedTaskPair[] = [];
  for (const task of tasks) {
    const t0 = performance.now();
    let guidanceText = '';
    let deliveryMode: PreparedTaskPair['adapterDeliveryMode'] = 'skipped';

    if (platform === 'antigravity') {
      const res = await executeAntigravityHook(
        JSON.stringify({
          hookEventName: 'PreInvocation',
          lastUserInput: task.rawPrompt,
          conversationId: `bench-prep-${task.id}`,
          invocationNum: 0,
        }),
        { useScratchState: false },
        probeRuntime
      );
      const firstStep = res.output.injectSteps[0];
      guidanceText =
        firstStep && 'systemMessage' in firstStep
          ? firstStep.systemMessage.systemMessage
          : '';
      deliveryMode = guidanceText ? 'supplementary_context' : 'skipped';
    } else if (platform === 'claude-code') {
      const res = await executeClaudeCodeHook(
        JSON.stringify({
          hook_event_name: 'UserPromptSubmit',
          prompt: task.rawPrompt,
          session_id: `bench-prep-${task.id}`,
        }),
        { useSessionState: false },
        probeRuntime
      );
      guidanceText = res.output.hookSpecificOutput?.additionalContext ?? '';
      deliveryMode = guidanceText ? 'supplementary_context' : 'skipped';
    } else {
      const res = await executeCodexHook(
        JSON.stringify({
          hook_event_name: 'UserPromptSubmit',
          prompt: task.rawPrompt,
          session_id: `bench-prep-${task.id}`,
        }),
        { useSessionState: false },
        probeRuntime
      );
      guidanceText = res.output.hookSpecificOutput?.additionalContext ?? '';
      deliveryMode = guidanceText ? 'supplementary_context' : 'skipped';
    }

    pairs.push({
      task,
      baselinePrompt: task.rawPrompt,
      enhancedOriginalPrompt: task.rawPrompt,
      enhancedSupplementaryGuidance: guidanceText,
      adapterDeliveryMode: deliveryMode,
      adapterDurationMs: Number((performance.now() - t0).toFixed(2)),
    });
  }

  return pairs;
}

export interface CreateBenchmarkRunInput {
  platform: RuntimePlatformId;
  baselineCondition: BenchmarkConditionSpec;
  enhancedCondition: BenchmarkConditionSpec;
  scoringWeights?: ScoringWeights;
  slopPrompterVersion: string;
  entries: Array<{
    task: BenchmarkTaskDefinition;
    enhancedGuidanceText: string;
    adapterDeliveryMode?: 'supplementary_context' | 'skipped' | 'unsupported';
    trials: Array<{
      baseline: ScenarioObservationInput;
      enhanced: ScenarioObservationInput;
    }>;
  }>;
  limitations?: string[];
}

export function buildBenchmarkRunRecord(
  input: CreateBenchmarkRunInput
): BenchmarkRunRecord {
  const weights = input.scoringWeights ?? { ...DEFAULT_SCORING_WEIGHTS };
  const weightCheck = validateScoringWeights(weights);
  if (!weightCheck.valid) {
    throw new Error(weightCheck.error ?? 'Invalid scoring weights.');
  }
  if (input.entries.length === 0) {
    throw new Error('At least one benchmark task result is required.');
  }

  const eq = verifyControlledComparison(
    input.baselineCondition,
    input.enhancedCondition
  );

  const taskResults: BenchmarkTaskResult[] = [];
  const evalSources = new Set<BenchmarkEvaluationSource>();
  const categoriesSet = new Set<BenchmarkCategory>();

  for (const entry of input.entries) {
    if (entry.trials.length === 0) {
      throw new Error(`Task ${entry.task.id} must include at least one trial.`);
    }
    categoriesSet.add(entry.task.category);
    const trialRecords: TaskTrialRecord[] = entry.trials.map((tr, idx) => {
      const baselineEval = evaluateScenarioObservation(
        entry.task,
        tr.baseline,
        weights
      );
      const enhancedEval = evaluateScenarioObservation(
        entry.task,
        tr.enhanced,
        weights
      );
      evalSources.add(baselineEval.evaluationSource);
      evalSources.add(enhancedEval.evaluationSource);

      return {
        trialIndex: idx + 1,
        baseline: baselineEval,
        enhanced: enhancedEval,
        absoluteImprovement: computeAbsoluteImprovement(
          baselineEval.score,
          enhancedEval.score
        ),
        relativeImprovementPct: computeRelativeImprovementPct(
          baselineEval.score,
          enhancedEval.score
        ),
      };
    });

    const baseScores = trialRecords.map((t) => t.baseline.score);
    const enhScores = trialRecords.map((t) => t.enhanced.score);
    const baselineMeanScore = computeMean(baseScores);
    const enhancedMeanScore = computeMean(enhScores);

    const hasFailed = trialRecords.some(
      (t) => t.baseline.status === 'failed' && t.enhanced.status === 'failed'
    );
    const hasIncomplete = trialRecords.some(
      (t) =>
        t.baseline.status === 'incomplete' || t.enhanced.status === 'incomplete'
    );
    const taskStatus: BenchmarkRunStatus = hasFailed
      ? 'failed'
      : hasIncomplete
        ? 'incomplete'
        : 'completed';

    taskResults.push({
      taskId: entry.task.id,
      taskTitle: entry.task.title,
      category: entry.task.category,
      difficulty: entry.task.difficulty,
      rawPrompt: entry.task.rawPrompt,
      enhancedGuidanceText: entry.enhancedGuidanceText,
      adapterDeliveryMode: entry.adapterDeliveryMode ?? 'supplementary_context',
      trials: trialRecords,
      baselineMeanScore,
      enhancedMeanScore,
      baselineStdDev: computeStdDev(baseScores),
      enhancedStdDev: computeStdDev(enhScores),
      absoluteImprovement: computeAbsoluteImprovement(
        baselineMeanScore,
        enhancedMeanScore
      ),
      relativeImprovementPct: computeRelativeImprovementPct(
        baselineMeanScore,
        enhancedMeanScore
      ),
      status: taskStatus,
    });
  }

  const allBaselineScores = taskResults.map((t) => t.baselineMeanScore);
  const allEnhancedScores = taskResults.map((t) => t.enhancedMeanScore);
  const baselineScore = computeMean(allBaselineScores);
  const enhancedScore = computeMean(allEnhancedScores);

  const allTrials = taskResults.flatMap((t) => t.trials);
  const baseMetrics = allTrials.map((tr) => tr.baseline.metrics);
  const enhMetrics = allTrials.map((tr) => tr.enhanced.metrics);

  const completedTaskCount = taskResults.filter(
    (t) => t.status === 'completed'
  ).length;
  const failedTaskCount = taskResults.filter(
    (t) => t.status === 'failed'
  ).length;
  const runStatus: BenchmarkRunStatus =
    completedTaskCount === 0 && failedTaskCount > 0
      ? 'failed'
      : failedTaskCount > 0 || completedTaskCount < taskResults.length
        ? 'incomplete'
        : 'completed';

  let evaluationSource: BenchmarkEvaluationSource = 'automated_objective';
  if (evalSources.has('hybrid') || evalSources.size > 1) {
    evaluationSource = 'hybrid';
  } else if (evalSources.has('human_rubric')) {
    evaluationSource = 'human_rubric';
  }

  const defaultLimitations = [
    'Supported platforms inject supplementary context guidance rather than replacing the user prompt.',
    'Single-session coding-agent outputs remain subject to underlying model stochasticity; multi-trial averages reflect variance across trials.',
  ];
  if (!eq.isControlled) {
    defaultLimitations.push(
      `NON-CONTROLLED RUN: ${eq.reasons.join(' ')}`
    );
  }

  return {
    runId: `bench-${randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    slopPrompterVersion: input.slopPrompterVersion,
    suiteVersion: BENCHMARK_SUITE_VERSION,
    scoringMethodologyVersion: SCORING_METHODOLOGY_VERSION,
    scoringWeights: { ...weights },
    platform: input.platform,
    categoriesTested: [...categoriesSet],
    baselineCondition: input.baselineCondition,
    enhancedCondition: input.enhancedCondition,
    isControlled: eq.isControlled,
    nonControlledReasons: eq.reasons,
    evaluationSource,
    status: runStatus,
    taskCount: taskResults.length,
    completedTaskCount,
    failedTaskCount,
    baselineScore,
    enhancedScore,
    baselineStdDev: computeStdDev(allBaselineScores),
    enhancedStdDev: computeStdDev(allEnhancedScores),
    absoluteImprovement: computeAbsoluteImprovement(baselineScore, enhancedScore),
    relativeImprovementPct: computeRelativeImprovementPct(
      baselineScore,
      enhancedScore
    ),
    secondaryMetrics: {
      taskCompletion: {
        baseline: computeMean(baseMetrics.map((m) => m.taskCompletion)),
        enhanced: computeMean(enhMetrics.map((m) => m.taskCompletion)),
      },
      correctness: {
        baseline: computeMean(baseMetrics.map((m) => m.correctness)),
        enhanced: computeMean(enhMetrics.map((m) => m.correctness)),
      },
      requirementAdherence: {
        baseline: computeMean(baseMetrics.map((m) => m.requirementAdherence)),
        enhanced: computeMean(enhMetrics.map((m) => m.requirementAdherence)),
      },
      constraintPreservation: {
        baseline: computeMean(baseMetrics.map((m) => m.constraintPreservation)),
        enhanced: computeMean(enhMetrics.map((m) => m.constraintPreservation)),
      },
      unnecessaryChanges: {
        baseline: computeMean(baseMetrics.map((m) => m.unnecessaryChanges)),
        enhanced: computeMean(enhMetrics.map((m) => m.unnecessaryChanges)),
      },
      avgDurationMs: {
        baseline: computeMean(baseMetrics.map((m) => m.efficiency.durationMs)),
        enhanced: computeMean(enhMetrics.map((m) => m.efficiency.durationMs)),
      },
    },
    testsPassedTotal: {
      baseline: allTrials.reduce(
        (sum, tr) => sum + tr.baseline.objectiveChecks.testsPassed,
        0
      ),
      enhanced: allTrials.reduce(
        (sum, tr) => sum + tr.enhanced.objectiveChecks.testsPassed,
        0
      ),
    },
    taskResults,
    limitations: input.limitations ?? defaultLimitations,
  };
}
