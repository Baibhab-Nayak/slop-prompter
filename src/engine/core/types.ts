export type PlatformTarget = 'antigravity' | 'claude-code' | 'codex';

export type GenerationMode = 'quick' | 'detailed' | 'extreme';

export type PersonalityMode =
  | 'professional'
  | 'direct'
  | 'extremely_detailed'
  | 'aggressive_execution'
  | 'minimal_changes';

export type Provenance = 'explicit' | 'inferred' | 'assumed' | 'unresolved';

export type TaskCategory =
  | 'website_development'
  | 'app_development'
  | 'ui_ux'
  | 'debugging'
  | 'code_optimization'
  | 'refactoring'
  | 'feature_implementation'
  | 'documentation'
  | 'research'
  | 'general_programming'
  | 'hardware_embedded'
  | 'robotics_engineering'
  | 'creative_tasks'
  | 'general_instructions'
  | 'bugfix'
  | 'feature'
  | 'performance'
  | 'security'
  | 'testing'
  | 'architecture'
  | 'devops_config'
  | 'unknown';

export interface InjectedContext {
  techStack: string[];
  targetFiles: string[];
  constraints: string[];
  additionalNotes: string;
}

export interface UserConfig {
  platform: PlatformTarget;
  mode: GenerationMode;
  personality: PersonalityMode;
  dontBreakMyShit: boolean;
  brutalMode: boolean;
  zeroContextMode: boolean;
  injectedContext: InjectedContext;
  selectedPresetId?: string;
  selectedAmbiguityId?: string;
}

export interface TaggedItem {
  id: string;
  text: string;
  provenance: Provenance;
  sourceFragment?: string;
}

export interface AmbiguityCandidate {
  id: string;
  title: string;
  description: string;
  reason?: string;
  impliedCategory?: TaskCategory;
  injectedRequirement: string;
}

export type EmotionalTone =
  | 'Neutral'
  | 'Excited'
  | 'Frustrated'
  | 'Urgent'
  | 'Highly Emphatic';

export type ChangeIntensity =
  | 'conservative'
  | 'moderate'
  | 'broad'
  | 'ambitious';

export interface IntentAnalysis {
  primaryIntent: string;
  secondaryIntents: string[];
  taskCategory: string;
  emotionalTone: EmotionalTone;
  frustrationLevel: number;
  urgencyLevel: number;
  emphasisLevel: number;
  changeIntensity: ChangeIntensity;
  detectedSlang: string[];
  detectedProfanity: string[];
  explicitConstraints: string[];
  ambiguities: string[];
  confidence: number;
}

export type SlopGrade = 'PURE_SLOP' | 'CHAOTIC' | 'ROUGH' | 'DECENT' | 'CLEAN';

export interface SlopScoreReport {
  inputScore: number;
  outputClarityScore: number | null;
  grade: SlopGrade;
  label: string;
  isHeuristic: true;
  factors: {
    vaguenessPenalty: number;
    slangDensity: number;
    profanityIntensity: number;
    missingContextPenalty: number;
    structuralDeficit: number;
  };
}

export interface ChangeSummaryItem {
  id: string;
  category:
    | 'objective'
    | 'requirements'
    | 'implementation'
    | 'preservation'
    | 'verification'
    | 'platform_adaptation';
  title: string;
  detail: string;
}

export interface CritiqueIssue {
  id: string;
  axis:
    | 'missing_requirement'
    | 'contradiction'
    | 'unnecessary'
    | 'ambiguity'
    | 'unsupported_assumption'
    | 'organization';
  severity: 'info' | 'warning' | 'error';
  message: string;
  autoFixed: boolean;
}

export interface ExtractedIntent {
  primaryObjective: string;
  secondaryObjectives: string[];
  explicitRequirements: string[];
  constraints: string[];
  desiredOutcomes: string[];
  existingFunctionalityRefs: string[];
  technicalKeywords: string[];
  requestedChanges: string[];
}

export interface InstructionSection {
  id: string;
  heading: string;
  items: string[];
  priority: number;
}

export interface PipelineStageTrace {
  stage: string;
  durationMs: number;
  summary: string;
}

export interface PromptIR {
  rawInput: string;
  normalizedText: string;
  preservedTokens: Record<string, string>;
  slopTranslations: Array<{ original: string; interpreted: string }>;
  typoCorrections: Array<{ original: string; corrected: string }>;
  extractedIntent: ExtractedIntent;
  emotionalContext: {
    frustrationLevel: number;
    urgency: 'low' | 'normal' | 'high' | 'critical';
    profanityDetected: boolean;
    painTargets: string[];
  };
  taskClassification: {
    primary: TaskCategory;
    secondary?: TaskCategory;
    categories: TaskCategory[];
    confidence: number;
  };
  goals: TaggedItem[];
  targets: TaggedItem[];
  constraints: TaggedItem[];
  desiredOutcomes: TaggedItem[];
  existingFunctionality: TaggedItem[];
  addedRequirements: TaggedItem[];
  nonFunctionalRequirements?: TaggedItem[];
  errorHandlingGuidance?: TaggedItem[];
  completionConditions?: TaggedItem[];
  assumptions: TaggedItem[];
  unresolvedAmbiguities: TaggedItem[];
  verificationSteps: TaggedItem[];
  ambiguityCandidates: AmbiguityCandidate[];
  zeroContextActive: boolean;
  intentAnalysis?: IntentAnalysis;
}

export type IterationAction =
  | 'more_detailed'
  | 'shorter'
  | 'focus_design'
  | 'focus_performance'
  | 'lock_architecture'
  | 'add_error_handling'
  | 'simpler_implementation'
  | 'specific_testing'
  | 'more_specific'
  | 'custom';

export interface RevisionSnapshot {
  id: string;
  label: string;
  createdAt: string;
  enhancedPrompt: string;
  config: UserConfig;
}

export type RepairIssueCategory =
  | 'ambiguous_instructions'
  | 'missing_requirements'
  | 'contradictions'
  | 'unnecessary_repetition'
  | 'missing_constraints'
  | 'poor_hierarchy'
  | 'unrealistic_expectations'
  | 'missing_completion_criteria';

export interface RepairDiagnostic {
  id: string;
  category: RepairIssueCategory;
  severity: 'info' | 'warning' | 'error';
  title: string;
  detail: string;
}

export interface RepairResult {
  originalPrompt: string;
  repairedPrompt: string;
  diagnostics: RepairDiagnostic[];
  whatChanged: ChangeSummaryItem[];
  transformationResult: TransformationResult;
}

export interface TransformationRequest {
  rawInput: string;
  config: UserConfig;
}

export interface IterationRequest {
  previousResult: TransformationResult;
  action: IterationAction;
  customInstruction?: string;
}

export type ValidationStatus =
  | 'ready'
  | 'ready_with_warnings'
  | 'needs_clarification';

export type AssumptionCategory =
  | 'supported'
  | 'low_risk_default'
  | 'uncertain'
  | 'critical_missing';

export interface ClassifiedAssumption {
  id: string;
  text: string;
  category: AssumptionCategory;
}

export type QualityDimensionStatus = 'pass' | 'warn' | 'fail';

export interface QualityDimensions {
  intentFidelity: QualityDimensionStatus;
  clarity: QualityDimensionStatus;
  completeness: QualityDimensionStatus;
  actionability: QualityDimensionStatus;
  consistency: QualityDimensionStatus;
  relevance: QualityDimensionStatus;
  constraintPreservation: QualityDimensionStatus;
  platformCompatibility: QualityDimensionStatus;
}

export interface ValidationReport {
  status: ValidationStatus;
  statusLabel: 'Ready' | 'Ready with warnings' | 'Needs clarification';
  warnings: string[];
  autoCorrections: string[];
  repairPassesUsed: number;
  dimensions: QualityDimensions;
  classifiedAssumptions: ClassifiedAssumption[];
  intentPreserved: boolean;
}

export interface TransformationResult {
  id: string;
  createdAt: string;
  status: 'completed' | 'engine_pending';
  rawInput: string;
  enhancedPrompt: string;
  config: UserConfig;
  ir: PromptIR | null;
  slopScore: SlopScoreReport | null;
  changes: ChangeSummaryItem[];
  assumptions: TaggedItem[];
  ambiguities: AmbiguityCandidate[];
  critique: CritiqueIssue[];
  validationReport?: ValidationReport;
  intentAnalysis?: IntentAnalysis;
  revisions?: RevisionSnapshot[];
  trace?: PipelineStageTrace[];
}

export interface HistoryEntry {
  schemaVersion?: number;
  id: string;
  createdAt: string;
  rawInput: string;
  enhancedPrompt: string;
  config: UserConfig;
  slopScore: SlopScoreReport | null;
  taskCategory: TaskCategory;
  assumptions?: TaggedItem[];
  validationWarnings?: string[];
  validationStatus?: ValidationStatus;
}

export interface UserPreferences {
  schemaVersion?: number;
  defaultPlatform: PlatformTarget;
  defaultMode: GenerationMode;
  defaultPersonality: PersonalityMode;
  defaultDontBreakMyShit: boolean;
  defaultBrutalMode: boolean;
  defaultZeroContextMode: boolean;
  autoSaveHistory: boolean;
  showContextualHints: boolean;
}

export type PresetCategory =
  | 'software_development'
  | 'web_development'
  | 'engineering_technical'
  | 'custom';

export interface PromptPreset {
  id: string;
  name: string;
  description: string;
  category: PresetCategory;
  sampleInput: string;
  recommendedMode?: GenerationMode;
  recommendedToggles?: Partial<
    Pick<UserConfig, 'dontBreakMyShit' | 'brutalMode' | 'zeroContextMode'>
  >;
  isCustom?: boolean;
  createdAt?: string;
}

export interface PrompterEngine {
  readonly isAvailable: boolean;
  readonly version: string;
  readonly pendingReason?: string;
  transform(request: TransformationRequest): TransformationResult;
  iterate(request: IterationRequest): TransformationResult;
  repair?(rawExistingPrompt: string, config: UserConfig): RepairResult;
  updateAssumptions?(
    result: TransformationResult,
    assumptions: TaggedItem[]
  ): TransformationResult;
  switchPlatform(
    result: TransformationResult,
    platform: PlatformTarget
  ): TransformationResult;
}
