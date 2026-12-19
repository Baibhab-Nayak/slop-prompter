import type {
  GenerationMode,
  PersonalityMode,
  PlatformTarget,
  SlopScoreReport,
  ValidationStatus,
} from '../engine/core/types';

export const RUNTIME_PROTOCOL_VERSION = '2.0' as const;

export type RuntimePlatformId = PlatformTarget | (string & {});
export type AdaptiveEnhancementMode =
  | GenerationMode
  | 'auto'
  | 'minimal'
  | 'focused';
export type AdaptiveLevelName =
  | 'minimal'
  | 'focused'
  | 'detailed'
  | 'clarification_required';
export type RuntimeProcessingStatus =
  | 'enhanced'
  | 'skipped'
  | 'needs_clarification'
  | 'fallback'
  | 'error';

export type RuntimeSkipReason =
  | 'disabled'
  | 'non_initial_invocation'
  | 'duplicate_request'
  | 'slash_command'
  | 'short_confirmation'
  | 'excluded_pattern'
  | 'already_clear';

export type PhrasingStyle =
  | 'structured_bullets'
  | 'factual_context'
  | 'compact_spec';

export interface PlatformCapabilitiesDescriptor {
  canRewritePrompt: boolean;
  canInjectContext: boolean;
  phrasingStyle: PhrasingStyle;
  maxContextChars: number;
  firesPerModelCall: boolean;
}

export interface ProjectContextInput {
  projectName?: string;
  languages?: string[];
  frameworks?: string[];
  testCommand?: string;
  buildCommand?: string;
  typecheckCommand?: string;
  relevantFiles?: string[];
  existingRuleHeadings?: string[];
  notes?: string;
}

export interface RuntimeUserPreferencesPatch {
  defaultIntensity?: AdaptiveEnhancementMode;
  defaultPersonality?: PersonalityMode;
  dontBreakMyShit?: boolean;
  brutalMode?: boolean;
  zeroContextMode?: boolean;
  preferMinimalChanges?: boolean;
  avoidUnrelatedEdits?: boolean;
  preserveExistingArchitecture?: boolean;
  avoidUnrelatedRefactoring?: boolean;
  explainBeforeDeletingFiles?: boolean;
  avoidUnnecessaryDependencies?: boolean;
  preserveBackwardCompatibility?: boolean;
  followExistingConventions?: boolean;
  runRelevantTests?: boolean;
  protectedPaths?: string[];
}

export interface UniversalEnhancementRequest {
  protocolVersion?: typeof RUNTIME_PROTOCOL_VERSION;
  requestId?: string;
  idempotencyKey?: string;
  timestamp?: string;
  platform: RuntimePlatformId;
  prompt: string;
  sessionId?: string;
  invocationNum?: number;
  projectRoot?: string;
  projectContext?: ProjectContextInput;
  preferences?: RuntimeUserPreferencesPatch;
  enhancementMode?: AdaptiveEnhancementMode;
  personality?: PersonalityMode;
  processingConfig?: {
    timeoutMs?: number;
    maxGuidanceChars?: number;
    bypassDedupe?: boolean;
  };
  capabilities?: Partial<PlatformCapabilitiesDescriptor>;
}

export interface RuntimeErrorInfo {
  code:
    | 'VALIDATION_ERROR'
    | 'MALFORMED_JSON'
    | 'UNAUTHORIZED'
    | 'TIMEOUT'
    | 'ENGINE_ERROR'
    | 'INTERNAL_ERROR';
  message: string;
  retryable: boolean;
  details?: string[];
}

export type DeliveryStatus =
  | 'delivered'
  | 'rejected'
  | 'skipped'
  | 'timed_out'
  | 'unsupported'
  | 'not_attempted';

export type FieldProvenance = 'received' | 'inferred' | 'unavailable';

export interface SlopScoreTransparency {
  inputScore: number;
  outputClarityScore: number | null;
  grade: string;
  label: string;
  isHeuristic: true;
  factors: SlopScoreReport['factors'];
  detectedProblems: string[];
  suggestedImprovements: string[];
  scoreChangeExplanation: string;
}

export interface PromptProcessingRecord {
  requestId: string;
  timestamp: string;
  platform: RuntimePlatformId;
  sessionId?: string;
  projectRoot?: string;
  originalPrompt?: string;
  originalPromptRedacted?: boolean;
  dataProvenance: {
    originalPrompt: FieldProvenance;
    sessionId: FieldProvenance;
    projectContext: FieldProvenance;
    intentAnalysis: FieldProvenance;
    delivery: FieldProvenance;
  };
  detectedIntent?: {
    primaryObjective: string;
    secondaryObjectives: string[];
    taskCategory: string;
    changeIntensity: 'conservative' | 'moderate' | 'broad' | 'ambitious';
    emotionalTone: string;
  };
  selectedEnhancementMode: AdaptiveEnhancementMode;
  selectedIntensity: GenerationMode;
  adaptiveLevel?: AdaptiveLevelName;
  selectedPersonality: PersonalityMode;
  detectedConstraints: string[];
  detectedAmbiguities: string[];
  projectContextUsed: {
    used: boolean;
    projectName?: string;
    languages: string[];
    frameworks: string[];
    relevantFiles: string[];
    existingRulesDeduped: number;
  };
  preferencesApplied: string[];
  generatedGuidance: {
    text: string;
    charCount: number;
    phrasingStyle: PhrasingStyle;
    truncated: boolean;
  };
  decisionExplanations: string[];
  slopScoreTransparency?: SlopScoreTransparency;
  durationMs: number;
  runtimeStatus: RuntimeProcessingStatus;
  skipReason?: RuntimeSkipReason;
  deliveryStatus: DeliveryStatus;
  deliveryMode: 'supplementary_context' | 'not_supported' | 'skipped';
  deliveryNote: string;
  warnings: string[];
  error?: RuntimeErrorInfo;
}

export type IntegrationHealthStatus =
  | 'healthy'
  | 'degraded'
  | 'disconnected'
  | 'disabled'
  | 'unsupported'
  | 'unknown';

export interface IntegrationHealthRecord {
  id: 'runtime' | 'antigravity' | 'claude-code' | 'codex' | string;
  displayName: string;
  status: IntegrationHealthStatus;
  statusReason: string;
  installed?: boolean;
  enabled: boolean;
  adapterAvailable: boolean;
  runtimeConnected: boolean;
  configValid: boolean;
  communicationVerified: boolean;
  lastSuccessAt?: string;
  lastErrorAt?: string;
  recentFailures: number;
  warnings: string[];
}

export interface RuntimeStatsSnapshot {
  runtimeVersion: string;
  protocolVersion: typeof RUNTIME_PROTOCOL_VERSION;
  enabled: boolean;
  uptimeMs: number;
  activeRequests: number;
  completedRequests: number;
  failedRequests: number;
  skippedRequests: number;
  timeoutCount: number;
  averageDurationMs: number;
  recentErrors: Array<{
    timestamp: string;
    code: string;
    message: string;
    platform?: string;
  }>;
  memoryUsage?: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
  };
}

export interface DiagnosticCheckRecord {
  id: string;
  label: string;
  category:
    | 'connectivity'
    | 'configuration'
    | 'adapter'
    | 'communication'
    | 'dependencies'
    | 'port'
    | 'errors';
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  recommendation?: string;
}

export interface RedactedDiagnosticReport {
  generatedAt: string;
  runtimeVersion: string;
  protocolVersion: typeof RUNTIME_PROTOCOL_VERSION;
  platformOs: string;
  nodeVersion: string;
  overallStatus: 'healthy' | 'degraded' | 'unhealthy';
  redactedSecretsCount: number;
  privacyNotice: string;
  checks: DiagnosticCheckRecord[];
  integrationHealth: IntegrationHealthRecord[];
  runtimeStats: RuntimeStatsSnapshot;
}

export interface UniversalEnhancementResponse {
  protocolVersion: typeof RUNTIME_PROTOCOL_VERSION;
  requestId: string;
  status: RuntimeProcessingStatus;
  skipReason?: RuntimeSkipReason;
  originalPrompt: string;
  detectedIntent?: {
    primaryObjective: string;
    secondaryObjectives: string[];
    taskCategory: string;
    changeIntensity: 'conservative' | 'moderate' | 'broad' | 'ambitious';
    emotionalTone: string;
    slopScore?: SlopScoreReport;
  };
  enhancedGuidance: {
    text: string;
    items: string[];
    phrasingStyle: PhrasingStyle;
    charCount: number;
    truncated: boolean;
    buckets?: {
      essentialInstructions: string[];
      relevantProjectContext: string[];
      explicitConstraints: string[];
      importantAssumptions: string[];
      optionalRecommendations: string[];
    };
  };
  preservedRequirements: string[];
  preservedConstraints: string[];
  assumptions: string[];
  ambiguities: string[];
  warnings: string[];
  selectedIntensity: GenerationMode;
  adaptiveLevel?: AdaptiveLevelName;
  adaptiveReason?: string;
  ambiguityClassification?:
    | 'none'
    | 'harmless_ambiguity'
    | 'reasonable_tradeoff'
    | 'missing_information'
    | 'genuine_contradiction';
  selectedPersonality: PersonalityMode;
  durationMs: number;
  processingRecord?: PromptProcessingRecord;
  error?: RuntimeErrorInfo;
  metadata: {
    platform: RuntimePlatformId;
    sessionId?: string;
    engineVersion: string;
    validationStatus?: ValidationStatus;
    duplicateDetected: boolean;
    projectRoot?: string;
    timestamp: string;
  };
}

export interface RuntimeHealthPayload {
  ok: boolean;
  status: 'ready' | 'disabled';
  protocolVersion: typeof RUNTIME_PROTOCOL_VERSION;
  engineVersion: string;
  uptimeMs: number;
}

export interface RuntimeHistoryEntry {
  requestId: string;
  timestamp: string;
  platform: RuntimePlatformId;
  sessionId?: string;
  status: RuntimeProcessingStatus;
  selectedIntensity: GenerationMode;
  durationMs: number;
  taskCategory?: string;
  duplicateDetected: boolean;
  guidanceCharCount: number;
  promptPreview?: string;
}

export interface RuntimeStatusPayload {
  enabled: boolean;
  port: number;
  host: string;
  protocolVersion: typeof RUNTIME_PROTOCOL_VERSION;
  engineVersion: string;
  activeSessions: number;
  processedCount: number;
  defaultIntensity: AdaptiveEnhancementMode;
  defaultPersonality: PersonalityMode;
}
