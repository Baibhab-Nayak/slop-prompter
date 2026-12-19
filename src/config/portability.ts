import { createDefaultRuntimeConfig, mergeRuntimeConfig } from './defaults';
import {
  migrateRuntimeConfig,
  validateRuntimeConfigInput,
} from './migrations';
import type { PartialRuntimeConfigV2, RuntimeConfigV2 } from './types';

export interface ConfigDiffItem {
  path: string;
  before: unknown;
  after: unknown;
}

export interface ImportPreviewResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  migratedFromVersion?: number;
  diff: ConfigDiffItem[];
  proposedConfig?: RuntimeConfigV2;
}

const SENSITIVE_KEY_REGEX = /(?:token|secret|password|apikey|api_key|credential)/i;

export function stripSensitiveFields(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(stripSensitiveFields);
  }
  if (!obj || typeof obj !== 'object') return obj;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_REGEX.test(k)) continue;
    out[k] = stripSensitiveFields(v);
  }
  return out;
}

/**
 * Produces a portable JSON export stripped of any sensitive keys/tokens.
 */
export function exportCleanRuntimeConfig(
  config: RuntimeConfigV2
): RuntimeConfigV2 {
  return stripSensitiveFields(config) as RuntimeConfigV2;
}

function collectLeafDiff(
  beforeObj: unknown,
  afterObj: unknown,
  prefix: string,
  out: ConfigDiffItem[]
): void {
  if (
    beforeObj &&
    afterObj &&
    typeof beforeObj === 'object' &&
    typeof afterObj === 'object' &&
    !Array.isArray(beforeObj) &&
    !Array.isArray(afterObj)
  ) {
    const keys = new Set([
      ...Object.keys(beforeObj as Record<string, unknown>),
      ...Object.keys(afterObj as Record<string, unknown>),
    ]);
    for (const k of keys) {
      collectLeafDiff(
        (beforeObj as Record<string, unknown>)[k],
        (afterObj as Record<string, unknown>)[k],
        prefix ? `${prefix}.${k}` : k,
        out
      );
    }
    return;
  }

  if (JSON.stringify(beforeObj) !== JSON.stringify(afterObj)) {
    out.push({ path: prefix, before: beforeObj, after: afterObj });
  }
}

export function previewConfigImport(
  rawInput: unknown,
  currentConfig: RuntimeConfigV2
): ImportPreviewResult {
  let parsed: unknown = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      return {
        ok: false,
        errors: ['Malformed JSON syntax in imported configuration.'],
        warnings: [],
        diff: [],
      };
    }
  }

  const sanitized = stripSensitiveFields(parsed);
  if (!sanitized || typeof sanitized !== 'object' || Array.isArray(sanitized)) {
    return {
      ok: false,
      errors: ['Imported configuration must be a JSON object.'],
      warnings: [],
      diff: [],
    };
  }

  const migration = migrateRuntimeConfig(sanitized as Record<string, unknown>);
  const validation = validateRuntimeConfigInput(migration.patch);
  if (!validation.valid) {
    return {
      ok: false,
      errors: validation.errors,
      warnings: validation.warnings,
      diff: [],
    };
  }

  const proposedConfig = mergeRuntimeConfig(
    createDefaultRuntimeConfig(),
    validation.patch as PartialRuntimeConfigV2
  );
  const diff: ConfigDiffItem[] = [];
  collectLeafDiff(currentConfig, proposedConfig, '', diff);

  return {
    ok: true,
    errors: [],
    warnings: [...validation.warnings, ...migration.notes],
    migratedFromVersion: migration.migrated ? migration.fromVersion : undefined,
    diff,
    proposedConfig,
  };
}
