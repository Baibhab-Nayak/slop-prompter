import { randomUUID } from 'node:crypto';
import type { GenerationMode, PersonalityMode } from '../engine/core/types';
import {
  RUNTIME_PROTOCOL_VERSION,
  type RuntimePlatformId,
  type UniversalEnhancementRequest,
} from '../shared/runtimeProtocol';

export interface ValidationFailure {
  valid: false;
  code: 'VALIDATION_ERROR' | 'MALFORMED_JSON';
  message: string;
  details: string[];
}

export interface ValidationSuccess {
  valid: true;
  request: UniversalEnhancementRequest & {
    requestId: string;
    protocolVersion: typeof RUNTIME_PROTOCOL_VERSION;
    timestamp: string;
  };
}

export type RequestValidationResult = ValidationSuccess | ValidationFailure;

const KNOWN_PLATFORMS = new Set(['antigravity', 'claude-code', 'codex']);
const VALID_MODES = new Set<string>([
  'auto',
  'minimal',
  'focused',
  'quick',
  'detailed',
  'extreme',
]);
const VALID_PERSONALITIES = new Set<PersonalityMode>([
  'professional',
  'direct',
  'extremely_detailed',
  'aggressive_execution',
  'minimal_changes',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateEnhancementRequest(
  raw: unknown,
  maxPromptLength = 20_000
): RequestValidationResult {
  if (!isPlainObject(raw)) {
    return {
      valid: false,
      code: 'VALIDATION_ERROR',
      message: 'Request body must be a JSON object.',
      details: ['Expected non-null object payload.'],
    };
  }

  const errors: string[] = [];

  if (
    raw.protocolVersion !== undefined &&
    raw.protocolVersion !== RUNTIME_PROTOCOL_VERSION
  ) {
    errors.push(
      `Unsupported protocolVersion "${String(raw.protocolVersion)}". Expected "${RUNTIME_PROTOCOL_VERSION}".`
    );
  }

  const platform =
    typeof raw.platform === 'string' ? raw.platform.trim().toLowerCase() : '';
  if (!platform) {
    errors.push('Field "platform" is required and must be a non-empty string.');
  } else if (platform.length > 64 || !/^[a-z0-9_-]+$/.test(platform)) {
    errors.push('Field "platform" contains invalid characters.');
  }

  if (typeof raw.prompt !== 'string') {
    errors.push('Field "prompt" is required and must be a string.');
  } else if (raw.prompt.trim().length === 0) {
    errors.push('Field "prompt" must not be empty or whitespace-only.');
  } else if (raw.prompt.length > maxPromptLength) {
    errors.push(
      `Field "prompt" exceeds max allowed length (${maxPromptLength} characters).`
    );
  }

  if (raw.sessionId !== undefined && typeof raw.sessionId !== 'string') {
    errors.push('Optional field "sessionId" must be a string when provided.');
  }

  if (
    raw.invocationNum !== undefined &&
    (typeof raw.invocationNum !== 'number' ||
      !Number.isInteger(raw.invocationNum) ||
      raw.invocationNum < 0)
  ) {
    errors.push('Optional field "invocationNum" must be a non-negative integer.');
  }

  if (raw.projectRoot !== undefined && typeof raw.projectRoot !== 'string') {
    errors.push('Optional field "projectRoot" must be a string.');
  }

  if (
    raw.enhancementMode !== undefined &&
    (typeof raw.enhancementMode !== 'string' ||
      !VALID_MODES.has(raw.enhancementMode))
  ) {
    errors.push(
      'Optional field "enhancementMode" must be one of: auto, quick, detailed, extreme.'
    );
  }

  if (
    raw.personality !== undefined &&
    (typeof raw.personality !== 'string' ||
      !VALID_PERSONALITIES.has(raw.personality as PersonalityMode))
  ) {
    errors.push(
      'Optional field "personality" must be a valid PersonalityMode.'
    );
  }

  if (
    raw.projectContext !== undefined &&
    !isPlainObject(raw.projectContext)
  ) {
    errors.push('Optional field "projectContext" must be an object.');
  }

  if (raw.preferences !== undefined && !isPlainObject(raw.preferences)) {
    errors.push('Optional field "preferences" must be an object.');
  }

  if (
    raw.processingConfig !== undefined &&
    !isPlainObject(raw.processingConfig)
  ) {
    errors.push('Optional field "processingConfig" must be an object.');
  } else if (isPlainObject(raw.processingConfig)) {
    const pc = raw.processingConfig;
    if (
      pc.timeoutMs !== undefined &&
      (typeof pc.timeoutMs !== 'number' || pc.timeoutMs <= 0)
    ) {
      errors.push('processingConfig.timeoutMs must be a positive number.');
    }
    if (
      pc.maxGuidanceChars !== undefined &&
      (typeof pc.maxGuidanceChars !== 'number' || pc.maxGuidanceChars < 64)
    ) {
      errors.push('processingConfig.maxGuidanceChars must be >= 64.');
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      code: 'VALIDATION_ERROR',
      message: errors[0],
      details: errors,
    };
  }

  const normalizedPlatform: RuntimePlatformId = KNOWN_PLATFORMS.has(platform)
    ? platform
    : platform;

  const requestId =
    typeof raw.requestId === 'string' && raw.requestId.trim()
      ? raw.requestId.trim()
      : `req-${randomUUID()}`;

  const timestamp =
    typeof raw.timestamp === 'string' && raw.timestamp.trim()
      ? raw.timestamp.trim()
      : new Date().toISOString();

  return {
    valid: true,
    request: {
      ...(raw as unknown as UniversalEnhancementRequest),
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId,
      timestamp,
      platform: normalizedPlatform,
      prompt: raw.prompt as string,
      enhancementMode: raw.enhancementMode as GenerationMode | 'auto' | undefined,
    },
  };
}
