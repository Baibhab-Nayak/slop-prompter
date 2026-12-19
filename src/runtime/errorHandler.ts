import {
  RUNTIME_PROTOCOL_VERSION,
  type RuntimeErrorInfo,
  type UniversalEnhancementResponse,
} from '../shared/runtimeProtocol';

export class RuntimeTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Runtime enhancement exceeded timeout budget (${timeoutMs} ms).`);
    this.name = 'RuntimeTimeoutError';
  }
}

export class RuntimeErrorHandler {
  private readonly engineVersion: string;

  constructor(engineVersion: string) {
    this.engineVersion = engineVersion;
  }

  public buildFallbackResponse(params: {
    requestId: string;
    platform: string;
    originalPrompt: string;
    sessionId?: string;
    projectRoot?: string;
    error: RuntimeErrorInfo;
    durationMs: number;
    status?: 'fallback' | 'error';
  }): UniversalEnhancementResponse {
    return {
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId: params.requestId,
      status: params.status ?? 'fallback',
      originalPrompt: params.originalPrompt,
      enhancedGuidance: {
        text: '',
        items: [],
        phrasingStyle: 'structured_bullets',
        charCount: 0,
        truncated: false,
      },
      preservedRequirements: [],
      preservedConstraints: [],
      assumptions: [],
      ambiguities: [],
      warnings: [
        'Slop Prompter runtime returned fallback control so your coding agent can continue uninterrupted.',
      ],
      selectedIntensity: 'quick',
      selectedPersonality: 'direct',
      durationMs: params.durationMs,
      error: params.error,
      metadata: {
        platform: params.platform,
        sessionId: params.sessionId,
        engineVersion: this.engineVersion,
        duplicateDetected: false,
        projectRoot: params.projectRoot,
        timestamp: new Date().toISOString(),
      },
    };
  }

  public classifyUnknownError(err: unknown): RuntimeErrorInfo {
    if (err instanceof RuntimeTimeoutError) {
      return {
        code: 'TIMEOUT',
        message: err.message,
        retryable: false,
      };
    }
    const message =
      err instanceof Error ? err.message : 'Unexpected runtime processing error.';
    return {
      code: 'INTERNAL_ERROR',
      message,
      retryable: false,
    };
  }
}
