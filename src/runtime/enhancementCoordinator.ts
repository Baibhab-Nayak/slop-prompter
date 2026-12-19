import type { ProjectPreferencesConfig, RuntimeConfigV2 } from '../config/types';
import { slopPrompterEngine } from '../engine';
import type {
  GenerationMode,
  PersonalityMode,
  PlatformTarget,
  TransformationResult,
  UserConfig,
} from '../engine/core/types';
import {
  decideAdaptiveLevel,
  type AdaptiveDecision,
} from '../engine/v2/adaptivePolicy';
import {
  buildContextInjection,
  type StructuredGuidanceBuckets,
} from '../engine/v2/injectionManager';
import { buildPreservationPolicy } from '../engine/v2/preservationPolicy';
import type {
  AdaptiveEnhancementMode,
  PhrasingStyle,
  UniversalEnhancementRequest,
} from '../shared/runtimeProtocol';
import type { ResolvedProjectContext } from './contextProvider';

export interface CoordinatedEnhancement {
  engineResult: TransformationResult;
  adaptive: AdaptiveDecision;
  selectedIntensity: GenerationMode;
  selectedPersonality: PersonalityMode;
  phrasingStyle: PhrasingStyle;
  guidanceBuckets: StructuredGuidanceBuckets;
  guidanceItems: string[];
  guidanceText: string;
  explicitConstraints: string[];
  truncated: boolean;
  dedupedExistingRulesCount: number;
  warnings: string[];
}

function mapEnginePlatform(platform: string): PlatformTarget {
  if (platform === 'claude-code') return 'claude-code';
  if (platform === 'codex') return 'codex';
  return 'antigravity';
}

function mapModeOverride(mode: AdaptiveEnhancementMode): AdaptiveEnhancementMode {
  if (mode === 'minimal') return 'quick';
  if (mode === 'focused') return 'detailed';
  return mode;
}

function mergeRequestPreferences(
  base: ProjectPreferencesConfig,
  patch?: UniversalEnhancementRequest['preferences']
): ProjectPreferencesConfig {
  if (!patch) return base;
  return {
    ...base,
    dontBreakMyShit: patch.dontBreakMyShit ?? base.dontBreakMyShit,
    brutalMode: patch.brutalMode ?? base.brutalMode,
    zeroContextMode: patch.zeroContextMode ?? base.zeroContextMode,
    preferMinimalChanges: patch.preferMinimalChanges ?? base.preferMinimalChanges,
    avoidUnrelatedEdits: patch.avoidUnrelatedEdits ?? base.avoidUnrelatedEdits,
    preserveExistingArchitecture:
      patch.preserveExistingArchitecture ?? base.preserveExistingArchitecture,
    avoidUnrelatedRefactoring:
      patch.avoidUnrelatedRefactoring ?? base.avoidUnrelatedRefactoring,
    explainBeforeDeletingFiles:
      patch.explainBeforeDeletingFiles ?? base.explainBeforeDeletingFiles,
    avoidUnnecessaryDependencies:
      patch.avoidUnnecessaryDependencies ?? base.avoidUnnecessaryDependencies,
    preserveBackwardCompatibility:
      patch.preserveBackwardCompatibility ?? base.preserveBackwardCompatibility,
    followExistingConventions:
      patch.followExistingConventions ?? base.followExistingConventions,
    runRelevantTests: patch.runRelevantTests ?? base.runRelevantTests,
    protectedPaths: patch.protectedPaths ?? base.protectedPaths,
  };
}

export class EnhancementCoordinator {
  public coordinate(
    request: UniversalEnhancementRequest,
    config: RuntimeConfigV2,
    project: ResolvedProjectContext,
    maxCharsBudget: number
  ): CoordinatedEnhancement {
    const platformCfg = config.platforms[request.platform];
    const requestedIntensity = mapModeOverride(
      request.enhancementMode ??
        request.preferences?.defaultIntensity ??
        config.defaultIntensity
    );

    const effectivePrefs = mergeRequestPreferences(
      config.preferences,
      request.preferences
    );

    const selectedPersonality: PersonalityMode =
      request.personality ??
      request.preferences?.defaultPersonality ??
      (effectivePrefs.preferMinimalChanges && !request.personality
        ? 'minimal_changes'
        : config.defaultPersonality);

    // 1. Run core V1 deterministic engine in `quick` or configured initial mode to extract full IR
    const initialMode: GenerationMode =
      requestedIntensity === 'auto' ? 'detailed' : (requestedIntensity as GenerationMode);

    const interpretSlang = config.enhancement.interpretSlangAndProfanity;
    const userConfig: UserConfig = {
      platform: mapEnginePlatform(request.platform),
      mode: initialMode,
      personality: selectedPersonality,
      dontBreakMyShit: effectivePrefs.dontBreakMyShit,
      brutalMode: interpretSlang ? effectivePrefs.brutalMode : false,
      zeroContextMode: effectivePrefs.zeroContextMode,
      injectedContext: project.injectedContext,
    };

    let engineResult = slopPrompterEngine.transform({
      rawInput: request.prompt,
      config: userConfig,
    });

    if (!interpretSlang && engineResult.ir) {
      const existingAnalysis = engineResult.ir.intentAnalysis;
      engineResult = {
        ...engineResult,
        ir: {
          ...engineResult.ir,
          slopTranslations: [],
          emotionalContext: {
            ...engineResult.ir.emotionalContext,
            frustrationLevel: 0,
            profanityDetected: false,
          },
          ...(existingAnalysis
            ? {
                intentAnalysis: {
                  ...existingAnalysis,
                  detectedSlang: [],
                  detectedProfanity: [],
                  emotionalTone: 'Neutral',
                  frustrationLevel: 0,
                  emphasisLevel: 0,
                  changeIntensity:
                    existingAnalysis.changeIntensity === 'ambitious'
                      ? 'moderate'
                      : existingAnalysis.changeIntensity,
                },
              }
            : {}),
        },
      };
    }

    const hasProjectTargets =
      (project.snapshot.relevantFiles?.length ?? 0) > 0 ||
      /[/.]/.test(request.prompt);

    // 2. Respect enhancement.adaptiveEnabled & ambiguityDetection controls
    const shouldAdapt =
      config.enhancement.adaptiveEnabled &&
      (requestedIntensity === 'auto' ||
        request.enhancementMode === 'minimal' ||
        request.enhancementMode === 'focused');

    let adaptive = engineResult.ir
      ? decideAdaptiveLevel({
          ir: engineResult.ir,
          slopScore: engineResult.slopScore,
          critique: engineResult.critique,
          requestedMode: shouldAdapt
            ? 'auto'
            : (initialMode as GenerationMode),
          hasProjectTargets,
        })
      : {
          level: 'focused' as const,
          mappedEngineMode: initialMode,
          reason: 'Fallback focused mode.',
          ambiguityKind: 'none' as const,
          clarifyingQuestions: [],
        };

    if (!config.enhancement.ambiguityDetection && adaptive.level === 'clarification_required' && adaptive.ambiguityKind === 'missing_information') {
      adaptive = {
        ...adaptive,
        level: 'focused',
        reason: 'Ambiguity interruption disabled in configuration; proceeding with focused assumptions.',
      };
    }

    // Honor explicit V2 level overrides ('minimal' / 'focused') when supplied directly
    if (request.enhancementMode === 'minimal') {
      adaptive.level = 'minimal';
      adaptive.mappedEngineMode = 'quick';
      adaptive.reason = 'Explicit minimal enhancement mode requested.';
    } else if (request.enhancementMode === 'focused') {
      adaptive.level = 'focused';
      adaptive.mappedEngineMode = 'detailed';
      adaptive.reason = 'Explicit focused enhancement mode requested.';
    }

    // Re-render engine mode if auto chose a different depth than initial pass
    if (adaptive.mappedEngineMode !== initialMode) {
      engineResult = slopPrompterEngine.transform({
        rawInput: request.prompt,
        config: {
          ...userConfig,
          mode: adaptive.mappedEngineMode,
        },
      });
      if (!interpretSlang && engineResult.ir) {
        const existingAnalysis = engineResult.ir.intentAnalysis;
        engineResult = {
          ...engineResult,
          ir: {
            ...engineResult.ir,
            slopTranslations: [],
            emotionalContext: {
              ...engineResult.ir.emotionalContext,
              frustrationLevel: 0,
              profanityDetected: false,
            },
            ...(existingAnalysis
              ? {
                  intentAnalysis: {
                    ...existingAnalysis,
                    detectedSlang: [],
                    detectedProfanity: [],
                    emotionalTone: 'Neutral',
                    frustrationLevel: 0,
                    emphasisLevel: 0,
                    changeIntensity:
                      existingAnalysis.changeIntensity === 'ambitious'
                        ? 'moderate'
                        : existingAnalysis.changeIntensity,
                  },
                }
              : {}),
          },
        };
      }
    }

    const phrasingStyle: PhrasingStyle =
      request.capabilities?.phrasingStyle ??
      platformCfg?.capabilities.phrasingStyle ??
      'structured_bullets';

    const ir = engineResult.ir!;
    const preservation = buildPreservationPolicy({
      ir,
      preferences: effectivePrefs,
      projectContext: project.scanned,
      isMinimalLevel: adaptive.level === 'minimal',
    });

    const injection = buildContextInjection({
      ir,
      engineResult,
      adaptive,
      preservation,
      projectContext: project.scanned,
      phrasingStyle,
      maxCharsBudget,
      existingRuleHeadings: project.snapshot.existingRuleHeadings,
      injectionIntensity: config.enhancement.injectionIntensity,
      preserveOriginalPrompt: config.enhancement.preserveOriginalPrompt,
    });

    const warnings = [
      ...project.contextWarnings,
      ...preservation.feasibilityWarnings,
      ...(engineResult.validationReport?.warnings ?? []),
    ];

    return {
      engineResult,
      adaptive,
      selectedIntensity: adaptive.mappedEngineMode,
      selectedPersonality,
      phrasingStyle,
      guidanceBuckets: injection.buckets,
      guidanceItems: injection.items,
      guidanceText: injection.text,
      explicitConstraints: preservation.explicitConstraints,
      truncated: injection.truncated,
      dedupedExistingRulesCount: injection.dedupedExistingRulesCount,
      warnings,
    };
  }
}
