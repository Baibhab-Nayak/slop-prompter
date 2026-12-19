import type {
  GenerationMode,
  PlatformTarget,
  ValidationStatus,
} from '../../src/engine/core/types';

export type BenchmarkCategory =
  | 'extremely_vague'
  | 'short_incomplete'
  | 'slang_heavy'
  | 'profanity_heavy'
  | 'frustrated_broken'
  | 'technical_programming'
  | 'website_ui_ux'
  | 'debugging'
  | 'robotics_embedded'
  | 'complex_multi_requirement'
  | 'contradictory'
  | 'explicit_restrictions'
  | 'well_written'
  | 'ambiguous'
  | 'multiple_tasks';

export interface BenchmarkCase {
  id: string;
  originalInput: string;
  category: BenchmarkCategory;
  expectedPrimaryIntent: string;
  explicitRequirements: string[];
  explicitConstraints: string[];
  expectedBehaviour: string;
}

export interface BenchmarkRunRecord {
  caseId: string;
  category: BenchmarkCategory;
  platform: PlatformTarget;
  mode: GenerationMode;
  originalInput: string;
  generatedPrompt: string;
  originalWordCount: number;
  generatedWordCount: number;
  expansionPercentage: number;
  requirementsPreserved: number;
  totalExplicitRequirements: number;
  requirementPreservationRate: number;
  constraintsPreserved: number;
  totalExplicitConstraints: number;
  constraintPreservationRate: number;
  assumptionsCount: number;
  assumptions: string[];
  unnecessaryAssumptionsCount: number;
  redundancyCount: number;
  ambiguitiesDetectedCount: number;
  ambiguitiesDetected: string[];
  unnecessaryExpansionCount: number;
  validationStatus: ValidationStatus | 'error';
  validationWarnings: string[];
  generationTimeMs: number;
  passed: boolean;
  failureReasons: string[];
}

export interface AggregatedMetricSummary {
  totalRuns: number;
  passedRuns: number;
  failedRuns: number;
  passRate: number;
  avgOriginalWords: number;
  avgGeneratedWords: number;
  avgExpansionPercentage: number;
  avgRequirementPreservationRate: number;
  avgConstraintPreservationRate: number;
  avgAssumptionsPerPrompt: number;
  avgUnnecessaryAssumptionsPerPrompt: number;
  avgRedundancyCount: number;
  ambiguityDetectionRate: number;
  avgUnnecessaryExpansionPerPrompt: number;
  avgGenerationTimeMs: number;
  p95GenerationTimeMs: number;
}
