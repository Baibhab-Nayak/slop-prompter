import type { RuntimePlatformId } from './runtimeProtocol';

export const BENCHMARK_SUITE_VERSION = '2.0.0' as const;
export const SCORING_METHODOLOGY_VERSION = '2.0.0' as const;

export type BenchmarkCategory =
  | 'bug_fixing'
  | 'debugging'
  | 'feature_implementation'
  | 'ui_ux'
  | 'refactoring'
  | 'performance'
  | 'documentation'
  | 'test_generation'
  | 'security'
  | 'ambiguous_poor'
  | 'complex_multistep'
  | 'minimal_change';

export type BenchmarkDifficulty = 'simple' | 'moderate' | 'difficult';

export type BenchmarkEvaluationSource =
  | 'automated_objective'
  | 'human_rubric'
  | 'hybrid';

export type BenchmarkExecutionMode =
  | 'user_assisted_controlled'
  | 'automated_harness'
  | 'local_cli_assisted';

export type BenchmarkRunStatus = 'completed' | 'failed' | 'incomplete';

export interface ScoringWeights {
  taskCompletion: number;
  requirementAdherence: number;
  correctness: number;
  codeQuality: number;
  constraintPreservation: number;
  unnecessaryChanges: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  taskCompletion: 25,
  requirementAdherence: 20,
  correctness: 20,
  codeQuality: 15,
  constraintPreservation: 10,
  unnecessaryChanges: 10,
};

export interface BenchmarkEvaluationMetrics {
  taskCompletion: number; // 0-100
  requirementAdherence: number; // 0-100
  instructionFollowing: number; // 0-100
  correctness: number; // 0-100
  codeQuality: number; // 0-100
  constraintPreservation: number; // 0-100
  unnecessaryChanges: number; // 0-100 (100 = zero unrelated changes)
  efficiency: {
    durationMs: number;
    toolCalls?: number;
    correctionAttempts?: number;
    reworkRequired?: boolean;
  };
}

export interface BenchmarkTaskDefinition {
  id: string;
  title: string;
  category: BenchmarkCategory;
  difficulty: BenchmarkDifficulty;
  description: string;
  rawPrompt: string;
  requirements: string[];
  constraints: string[];
  expectedChangedPaths: string[];
  protectedPaths: string[];
  forbiddenDependencies?: string[];
  forbiddenCodePatterns?: string[];
  requiredCodePatterns?: string[];
}

export interface ScenarioObservationInput {
  status: BenchmarkRunStatus;
  outputSummary: string;
  changedFiles?: string[];
  codeOrDiff?: string;
  testsPassed?: number;
  testsTotal?: number;
  buildPassed?: boolean;
  lintPassed?: boolean;
  addedDependencies?: string[];
  durationMs?: number;
  toolCalls?: number;
  correctionAttempts?: number;
  reworkRequired?: boolean;
  /** Explicit human rubric scores (0-100) clearly labeled as human evaluation */
  humanRubric?: Partial<
    Pick<
      BenchmarkEvaluationMetrics,
      | 'taskCompletion'
      | 'requirementAdherence'
      | 'instructionFollowing'
      | 'codeQuality'
      | 'correctness'
      | 'constraintPreservation'
      | 'unnecessaryChanges'
    >
  >;
  failureReason?: string;
}

export interface ScenarioEvaluationResult {
  status: BenchmarkRunStatus;
  score: number; // Weighted 0-100
  evaluationSource: BenchmarkEvaluationSource;
  metrics: BenchmarkEvaluationMetrics;
  objectiveChecks: {
    testsPassed: number;
    testsTotal: number;
    buildPassed?: boolean;
    lintPassed?: boolean;
    protectedPathViolations: string[];
    unrelatedFilesChanged: string[];
    forbiddenDepsAdded: string[];
    matchedRequirementsCount: number;
    totalRequirementsCount: number;
  };
  outputSummary: string;
  codeOrDiff?: string;
  failureReason?: string;
}

export interface TaskTrialRecord {
  trialIndex: number;
  baseline: ScenarioEvaluationResult;
  enhanced: ScenarioEvaluationResult;
  absoluteImprovement: number;
  relativeImprovementPct: number | null;
}

export interface BenchmarkTaskResult {
  taskId: string;
  taskTitle: string;
  category: BenchmarkCategory;
  difficulty: BenchmarkDifficulty;
  rawPrompt: string;
  enhancedGuidanceText: string;
  adapterDeliveryMode: 'supplementary_context' | 'skipped' | 'unsupported';
  trials: TaskTrialRecord[];
  baselineMeanScore: number;
  enhancedMeanScore: number;
  baselineStdDev: number;
  enhancedStdDev: number;
  absoluteImprovement: number;
  relativeImprovementPct: number | null;
  status: BenchmarkRunStatus;
}

export interface BenchmarkConditionSpec {
  platform: RuntimePlatformId;
  model: string;
  modelConfig: string;
  startingSnapshot: string;
  executionMode: BenchmarkExecutionMode;
}

export interface BenchmarkRunRecord {
  runId: string;
  timestamp: string;
  slopPrompterVersion: string;
  suiteVersion: typeof BENCHMARK_SUITE_VERSION;
  scoringMethodologyVersion: typeof SCORING_METHODOLOGY_VERSION;
  scoringWeights: ScoringWeights;
  platform: RuntimePlatformId;
  categoriesTested: BenchmarkCategory[];
  baselineCondition: BenchmarkConditionSpec;
  enhancedCondition: BenchmarkConditionSpec;
  isControlled: boolean;
  nonControlledReasons: string[];
  evaluationSource: BenchmarkEvaluationSource;
  status: BenchmarkRunStatus;
  taskCount: number;
  completedTaskCount: number;
  failedTaskCount: number;
  baselineScore: number;
  enhancedScore: number;
  baselineStdDev: number;
  enhancedStdDev: number;
  absoluteImprovement: number;
  relativeImprovementPct: number | null;
  secondaryMetrics: {
    taskCompletion: { baseline: number; enhanced: number };
    correctness: { baseline: number; enhanced: number };
    requirementAdherence: { baseline: number; enhanced: number };
    constraintPreservation: { baseline: number; enhanced: number };
    unnecessaryChanges: { baseline: number; enhanced: number };
    avgDurationMs: { baseline: number; enhanced: number };
  };
  testsPassedTotal: { baseline: number; enhanced: number };
  taskResults: BenchmarkTaskResult[];
  limitations: string[];
}

export interface PlatformCapabilitySummary {
  platform: 'antigravity' | 'claude-code' | 'codex';
  displayName: string;
  cliDetected: boolean;
  hookMechanism: string;
  supportsAutomaticPromptRewrite: false;
  supportsSupplementaryInjection: true;
  supportsUnattendedBenchmarkExecution: false;
  recommendedExecutionMode: BenchmarkExecutionMode;
  limitationNote: string;
}

export interface PreparedTaskPair {
  task: BenchmarkTaskDefinition;
  baselinePrompt: string;
  enhancedOriginalPrompt: string;
  enhancedSupplementaryGuidance: string;
  adapterDeliveryMode: 'supplementary_context' | 'skipped' | 'unsupported';
  adapterDurationMs: number;
}

export interface PlatformAggregateComparison {
  platform: RuntimePlatformId;
  runCount: number;
  controlledRunCount: number;
  totalTasksEvaluated: number;
  equivalentConditionsAcrossRuns: boolean;
  comparisonWarning?: string;
  baselineScore: number | null;
  enhancedScore: number | null;
  absoluteImprovement: number | null;
  relativeImprovementPct: number | null;
  taskCompletionRate: { baseline: number; enhanced: number } | null;
  requirementAdherence: { baseline: number; enhanced: number } | null;
  correctness: { baseline: number; enhanced: number } | null;
  avgDurationMs: { baseline: number; enhanced: number } | null;
  testsPassedTotal: { baseline: number; enhanced: number };
}
