import type { RuntimeConfigV2 } from '../config/types';
import type { GenerationMode, PersonalityMode } from '../engine/core/types';
import {
  RUNTIME_PROTOCOL_VERSION,
  type PhrasingStyle,
  type RuntimeSkipReason,
  type UniversalEnhancementRequest,
  type UniversalEnhancementResponse,
} from '../shared/runtimeProtocol';
import type { ResolvedProjectContext } from './contextProvider';
import type { CoordinatedEnhancement } from './enhancementCoordinator';
import { buildPromptProcessingRecord } from './transparencyBuilder';

export class ResponseFormatter {
  private readonly engineVersion: string;

  constructor(engineVersion: string) {
    this.engineVersion = engineVersion;
  }

  public formatEnhanced(
    request: UniversalEnhancementRequest & { requestId: string },
    coordinated: CoordinatedEnhancement,
    durationMs: number,
    options: {
      duplicateDetected?: boolean;
      config?: RuntimeConfigV2;
      project?: ResolvedProjectContext;
    } = {}
  ): UniversalEnhancementResponse {
    const { engineResult } = coordinated;
    const ir = engineResult.ir;

    const needsClarification =
      coordinated.adaptive.level === 'clarification_required';
    const status = needsClarification ? 'needs_clarification' : 'enhanced';
    const timestamp = new Date().toISOString();

    const processingRecord = options.config
      ? buildPromptProcessingRecord({
          request,
          config: options.config,
          coordinated,
          project: options.project,
          status,
          guidanceText: coordinated.guidanceText,
          durationMs,
          timestamp,
          includeRawPrompt: true,
        })
      : undefined;

    return {
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId: request.requestId,
      status,
      originalPrompt: request.prompt,
      detectedIntent: ir
        ? {
            primaryObjective: ir.extractedIntent.primaryObjective,
            secondaryObjectives: ir.extractedIntent.secondaryObjectives,
            taskCategory: ir.taskClassification.primary,
            changeIntensity:
              ir.intentAnalysis?.changeIntensity ?? 'moderate',
            emotionalTone:
              ir.intentAnalysis?.emotionalTone ?? 'Neutral',
            slopScore: engineResult.slopScore ?? undefined,
          }
        : undefined,
      enhancedGuidance: {
        text: coordinated.guidanceText,
        items: coordinated.guidanceItems,
        phrasingStyle: coordinated.phrasingStyle,
        charCount: coordinated.guidanceText.length,
        truncated: coordinated.truncated,
        buckets: coordinated.guidanceBuckets,
      },
      preservedRequirements: ir
        ? ir.extractedIntent.explicitRequirements
        : [],
      preservedConstraints:
        coordinated.explicitConstraints.length > 0
          ? coordinated.explicitConstraints
          : ir
            ? ir.constraints.map((c) => c.text)
            : [],
      assumptions: engineResult.assumptions.map((a) => a.text),
      ambiguities: engineResult.ambiguities.map((a) => a.title),
      warnings: coordinated.warnings,
      selectedIntensity: coordinated.selectedIntensity,
      adaptiveLevel: coordinated.adaptive.level,
      adaptiveReason: coordinated.adaptive.reason,
      ambiguityClassification: coordinated.adaptive.ambiguityKind,
      selectedPersonality: coordinated.selectedPersonality,
      durationMs,
      processingRecord,
      metadata: {
        platform: request.platform,
        sessionId: request.sessionId,
        engineVersion: this.engineVersion,
        validationStatus: engineResult.validationReport?.status,
        duplicateDetected: options.duplicateDetected ?? false,
        projectRoot: request.projectRoot,
        timestamp,
      },
    };
  }

  public formatSkipped(
    request: UniversalEnhancementRequest & { requestId: string },
    skipReason: RuntimeSkipReason,
    phrasingStyle: PhrasingStyle,
    selectedIntensity: GenerationMode,
    selectedPersonality: PersonalityMode,
    durationMs: number,
    cachedResponse?: UniversalEnhancementResponse | null,
    config?: RuntimeConfigV2
  ): UniversalEnhancementResponse {
    const timestamp = new Date().toISOString();
    const processingRecord = config
      ? buildPromptProcessingRecord({
          request,
          config,
          status: 'skipped',
          skipReason,
          guidanceText: '',
          durationMs,
          timestamp,
          includeRawPrompt: true,
        })
      : undefined;

    if (cachedResponse) {
      return {
        ...cachedResponse,
        requestId: request.requestId,
        status: 'skipped',
        skipReason,
        enhancedGuidance: {
          text: '',
          items: [],
          phrasingStyle,
          charCount: 0,
          truncated: false,
        },
        durationMs,
        processingRecord,
        metadata: {
          ...cachedResponse.metadata,
          duplicateDetected: true,
          timestamp,
        },
      };
    }

    return {
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId: request.requestId,
      status: 'skipped',
      skipReason,
      originalPrompt: request.prompt,
      enhancedGuidance: {
        text: '',
        items: [],
        phrasingStyle,
        charCount: 0,
        truncated: false,
      },
      preservedRequirements: [],
      preservedConstraints: [],
      assumptions: [],
      ambiguities: [],
      warnings: [],
      selectedIntensity,
      selectedPersonality,
      durationMs,
      processingRecord,
      metadata: {
        platform: request.platform,
        sessionId: request.sessionId,
        engineVersion: this.engineVersion,
        duplicateDetected: skipReason === 'duplicate_request',
        projectRoot: request.projectRoot,
        timestamp,
      },
    };
  }
}
