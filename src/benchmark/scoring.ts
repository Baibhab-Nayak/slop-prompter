import {
  DEFAULT_SCORING_WEIGHTS,
  type BenchmarkConditionSpec,
  type BenchmarkEvaluationMetrics,
  type BenchmarkRunRecord,
  type PlatformAggregateComparison,
  type ScoringWeights,
} from '../shared/benchmarkProtocol';
import type { RuntimePlatformId } from '../shared/runtimeProtocol';

export function validateScoringWeights(weights: ScoringWeights): {
  valid: boolean;
  sum: number;
  error?: string;
} {
  const values = [
    weights.taskCompletion,
    weights.requirementAdherence,
    weights.correctness,
    weights.codeQuality,
    weights.constraintPreservation,
    weights.unnecessaryChanges,
  ];
  for (const val of values) {
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100) {
      return {
        valid: false,
        sum: 0,
        error: 'Each metric weight must be a number between 0 and 100.',
      };
    }
  }
  const sum = Number(values.reduce((acc, n) => acc + n, 0).toFixed(4));
  if (Math.abs(sum - 100) > 0.01) {
    return {
      valid: false,
      sum,
      error: `Scoring weights must total 100% (currently ${sum}%).`,
    };
  }
  return { valid: true, sum };
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Number(Math.max(0, Math.min(100, value)).toFixed(1));
}

export function computeWeightedScore(
  metrics: BenchmarkEvaluationMetrics,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): number {
  const weighted =
    (clampScore(metrics.taskCompletion) * weights.taskCompletion +
      clampScore(metrics.requirementAdherence) * weights.requirementAdherence +
      clampScore(metrics.correctness) * weights.correctness +
      clampScore(metrics.codeQuality) * weights.codeQuality +
      clampScore(metrics.constraintPreservation) * weights.constraintPreservation +
      clampScore(metrics.unnecessaryChanges) * weights.unnecessaryChanges) /
    100;
  return Number(weighted.toFixed(1));
}

export function computeAbsoluteImprovement(
  baselineScore: number,
  enhancedScore: number
): number {
  return Number((enhancedScore - baselineScore).toFixed(1));
}

/**
 * Computes relative improvement % using ((enhanced - baseline) / baseline) * 100.
 * Returns null if baseline <= 0 (never divides by zero or fabricates %).
 */
export function computeRelativeImprovementPct(
  baselineScore: number,
  enhancedScore: number
): number | null {
  if (!Number.isFinite(baselineScore) || baselineScore <= 0) {
    return null;
  }
  return Number((((enhancedScore - baselineScore) / baselineScore) * 100).toFixed(1));
}

export function computeMean(values: number[]): number {
  if (values.length === 0) return 0;
  const total = values.reduce((sum, v) => sum + v, 0);
  return Number((total / values.length).toFixed(1));
}

export function computeStdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Number(Math.sqrt(variance).toFixed(2));
}

export function verifyControlledComparison(
  baseline: BenchmarkConditionSpec,
  enhanced: BenchmarkConditionSpec
): { isControlled: boolean; reasons: string[] } {
  const reasons: string[] = [];

  if (baseline.platform !== enhanced.platform) {
    reasons.push(
      `Platform mismatch: baseline "${baseline.platform}" vs enhanced "${enhanced.platform}".`
    );
  }
  if (baseline.model.trim() !== enhanced.model.trim()) {
    reasons.push(
      `Model mismatch: baseline "${baseline.model}" vs enhanced "${enhanced.model}".`
    );
  }
  if (baseline.modelConfig.trim() !== enhanced.modelConfig.trim()) {
    reasons.push(
      `Model configuration mismatch: "${baseline.modelConfig}" vs "${enhanced.modelConfig}".`
    );
  }
  if (baseline.startingSnapshot.trim() !== enhanced.startingSnapshot.trim()) {
    reasons.push(
      `Starting project snapshot mismatch: "${baseline.startingSnapshot}" vs "${enhanced.startingSnapshot}".`
    );
  }
  if (baseline.executionMode !== enhanced.executionMode) {
    reasons.push(
      `Execution mode mismatch: "${baseline.executionMode}" vs "${enhanced.executionMode}".`
    );
  }

  return {
    isControlled: reasons.length === 0,
    reasons,
  };
}

export function aggregatePlatformComparisons(
  runs: BenchmarkRunRecord[],
  platforms: RuntimePlatformId[] = ['antigravity', 'claude-code', 'codex']
): PlatformAggregateComparison[] {
  return platforms.map((platform) => {
    const platRuns = runs.filter((r) => r.platform === platform);
    const controlledRuns = platRuns.filter((r) => r.isControlled);
    // Do not exclude failed controlled runs from averages; failed runs stay visible in metrics
    const pool = controlledRuns.length > 0 ? controlledRuns : platRuns;

    if (pool.length === 0) {
      return {
        platform,
        runCount: 0,
        controlledRunCount: 0,
        totalTasksEvaluated: 0,
        equivalentConditionsAcrossRuns: true,
        baselineScore: null,
        enhancedScore: null,
        absoluteImprovement: null,
        relativeImprovementPct: null,
        taskCompletionRate: null,
        requirementAdherence: null,
        correctness: null,
        avgDurationMs: null,
        testsPassedTotal: { baseline: 0, enhanced: 0 },
      };
    }

    const models = new Set(pool.map((r) => `${r.baselineCondition.model}::${r.baselineCondition.modelConfig}`));
    const equivalentAcrossRuns =
      controlledRuns.length === platRuns.length && models.size <= 1;

    const baselineScore = computeMean(pool.map((r) => r.baselineScore));
    const enhancedScore = computeMean(pool.map((r) => r.enhancedScore));
    const absoluteImprovement = computeAbsoluteImprovement(
      baselineScore,
      enhancedScore
    );
    const relativeImprovementPct = computeRelativeImprovementPct(
      baselineScore,
      enhancedScore
    );

    const totalTasksEvaluated = pool.reduce((sum, r) => sum + r.taskCount, 0);
    const testsPassedBase = pool.reduce(
      (sum, r) => sum + r.testsPassedTotal.baseline,
      0
    );
    const testsPassedEnh = pool.reduce(
      (sum, r) => sum + r.testsPassedTotal.enhanced,
      0
    );

    let comparisonWarning: string | undefined;
    if (controlledRuns.length < platRuns.length) {
      comparisonWarning =
        'One or more runs are non-controlled due to mismatched model, config, or snapshot.';
    } else if (models.size > 1) {
      comparisonWarning =
        'Non-controlled cross-run aggregation: runs used different model or configuration settings.';
    }

    return {
      platform,
      runCount: platRuns.length,
      controlledRunCount: controlledRuns.length,
      totalTasksEvaluated,
      equivalentConditionsAcrossRuns: equivalentAcrossRuns,
      comparisonWarning,
      baselineScore,
      enhancedScore,
      absoluteImprovement,
      relativeImprovementPct,
      taskCompletionRate: {
        baseline: computeMean(pool.map((r) => r.secondaryMetrics.taskCompletion.baseline)),
        enhanced: computeMean(pool.map((r) => r.secondaryMetrics.taskCompletion.enhanced)),
      },
      requirementAdherence: {
        baseline: computeMean(
          pool.map((r) => r.secondaryMetrics.requirementAdherence.baseline)
        ),
        enhanced: computeMean(
          pool.map((r) => r.secondaryMetrics.requirementAdherence.enhanced)
        ),
      },
      correctness: {
        baseline: computeMean(pool.map((r) => r.secondaryMetrics.correctness.baseline)),
        enhanced: computeMean(pool.map((r) => r.secondaryMetrics.correctness.enhanced)),
      },
      avgDurationMs: {
        baseline: computeMean(pool.map((r) => r.secondaryMetrics.avgDurationMs.baseline)),
        enhanced: computeMean(pool.map((r) => r.secondaryMetrics.avgDurationMs.enhanced)),
      },
      testsPassedTotal: {
        baseline: testsPassedBase,
        enhanced: testsPassedEnh,
      },
    };
  });
}
