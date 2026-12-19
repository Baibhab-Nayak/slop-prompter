import type { PersonalityMode } from '../engine/core/types';
import type {
  AdaptiveEnhancementMode,
  PlatformCapabilitiesDescriptor,
} from '../shared/runtimeProtocol';

export type LogLevel = 'silent' | 'error' | 'warn' | 'info' | 'debug';
export type InjectionIntensity = 'light' | 'balanced' | 'thorough';

export interface PlatformRuntimeConfig {
  enabled: boolean;
  autoEnhance?: boolean;
  defaultIntensity?: AdaptiveEnhancementMode;
  defaultPersonality?: PersonalityMode;
  maxGuidanceChars: number;
  capabilities: PlatformCapabilitiesDescriptor;
}

export interface LifecycleConfig {
  autoStartRuntime: boolean;
  autoStartDashboard: boolean;
}

export interface EnhancementBehaviourConfig {
  adaptiveEnabled: boolean;
  ambiguityDetection: boolean;
  interpretSlangAndProfanity: boolean;
  injectionIntensity: InjectionIntensity;
  preserveOriginalPrompt: boolean;
}

export interface ExclusionConfig {
  skipSlashCommands: boolean;
  skipShortConfirmations: boolean;
  maxPromptLength: number;
  ignoredPatterns: string[];
  excludedPaths: string[];
}

export interface LoggingConfig {
  enabled: boolean;
  level: LogLevel;
  localHistoryEnabled: boolean;
  logRawPrompts: boolean;
  historyRetentionDays: number;
  maxEntries: number;
  telemetryEnabled: false;
}

export interface ProjectPreferencesConfig {
  dontBreakMyShit: boolean;
  brutalMode: boolean;
  zeroContextMode: boolean;
  preferMinimalChanges: boolean;
  preserveExistingArchitecture: boolean;
  preserveExistingFunctionality: boolean;
  followExistingConventions: boolean;
  explainBeforeDeletingFiles: boolean;
  runRelevantTests: boolean;
  avoidUnnecessaryDependencies: boolean;
  preserveBackwardCompatibility: boolean;
  avoidUnrelatedEdits: boolean;
  avoidUnrelatedRefactoring: boolean;
  protectedPaths: string[];
  preferredLanguages: string[];
  customGuidelines: string[];
}

export interface ProjectAwarenessConfig {
  enabled: boolean;
  detectInstructions: boolean;
  analyzeRelevantFiles: boolean;
  detectConventions: boolean;
  detectTestAndBuild: boolean;
  maxRelevantFiles: number;
  excludedDirs: string[];
  excludedFiles: string[];
}

export interface RuntimeConfigV2 {
  schemaVersion: 2;
  enabled: boolean;
  autoEnhance: boolean;
  defaultIntensity: AdaptiveEnhancementMode;
  defaultPersonality: PersonalityMode;
  requestTimeoutMs: number;
  dedupeWindowMs: number;
  maxGuidanceChars: number;
  lifecycle: LifecycleConfig;
  enhancement: EnhancementBehaviourConfig;
  projectAwareness: ProjectAwarenessConfig;
  server: {
    host: '127.0.0.1';
    port: number;
    requireAuth: boolean;
  };
  platforms: {
    antigravity: PlatformRuntimeConfig;
    'claude-code': PlatformRuntimeConfig;
    codex: PlatformRuntimeConfig;
    [key: string]: PlatformRuntimeConfig;
  };
  exclusions: ExclusionConfig;
  logging: LoggingConfig;
  preferences: ProjectPreferencesConfig;
}

export type PartialRuntimeConfigV2 = {
  schemaVersion?: number;
  enabled?: boolean;
  autoEnhance?: boolean;
  defaultIntensity?: AdaptiveEnhancementMode;
  defaultPersonality?: PersonalityMode;
  requestTimeoutMs?: number;
  dedupeWindowMs?: number;
  maxGuidanceChars?: number;
  lifecycle?: Partial<LifecycleConfig>;
  enhancement?: Partial<EnhancementBehaviourConfig>;
  projectAwareness?: Partial<ProjectAwarenessConfig>;
  server?: Partial<RuntimeConfigV2['server']>;
  platforms?: Record<string, Partial<PlatformRuntimeConfig>>;
  exclusions?: Partial<ExclusionConfig>;
  logging?: Partial<LoggingConfig>;
  preferences?: Partial<ProjectPreferencesConfig>;
};
