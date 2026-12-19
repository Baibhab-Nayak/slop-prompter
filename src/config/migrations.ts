import {
  VALID_INJECTION_INTENSITIES,
  VALID_INTENSITIES,
  VALID_PERSONALITIES,
} from './defaults';
import type { PartialRuntimeConfigV2 } from './types';

export interface ConfigValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  patch: PartialRuntimeConfigV2;
}

export interface ConfigMigrationResult {
  migrated: boolean;
  fromVersion: number;
  patch: PartialRuntimeConfigV2;
  notes: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates raw configuration JSON strictly before merging or importing.
 */
export function validateRuntimeConfigInput(raw: unknown): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(raw)) {
    return {
      valid: false,
      errors: ['Configuration must be a JSON object.'],
      warnings: [],
      patch: {},
    };
  }

  if (
    raw.schemaVersion !== undefined &&
    (typeof raw.schemaVersion !== 'number' ||
      raw.schemaVersion < 1 ||
      raw.schemaVersion > 2)
  ) {
    errors.push(
      `Unsupported schemaVersion "${String(raw.schemaVersion)}". Supported versions: 1, 2.`
    );
  }

  if (
    raw.defaultIntensity !== undefined &&
    (typeof raw.defaultIntensity !== 'string' ||
      !VALID_INTENSITIES.has(raw.defaultIntensity))
  ) {
    errors.push(`Invalid defaultIntensity "${String(raw.defaultIntensity)}".`);
  }

  if (
    raw.defaultPersonality !== undefined &&
    (typeof raw.defaultPersonality !== 'string' ||
      !VALID_PERSONALITIES.has(raw.defaultPersonality))
  ) {
    errors.push(
      `Invalid defaultPersonality "${String(raw.defaultPersonality)}".`
    );
  }

  if (
    raw.requestTimeoutMs !== undefined &&
    (typeof raw.requestTimeoutMs !== 'number' || raw.requestTimeoutMs < 50)
  ) {
    errors.push('requestTimeoutMs must be a number >= 50.');
  }

  if (isPlainObject(raw.server)) {
    if (raw.server.host !== undefined && raw.server.host !== '127.0.0.1') {
      warnings.push(
        `Non-loopback server.host "${String(raw.server.host)}" ignored; locked to 127.0.0.1.`
      );
    }
    if (
      raw.server.port !== undefined &&
      (typeof raw.server.port !== 'number' ||
        (raw.server.port !== 0 &&
          (raw.server.port < 1024 || raw.server.port > 65535)))
    ) {
      errors.push('server.port must be 0 or between 1024 and 65535.');
    }
  }

  if (isPlainObject(raw.enhancement)) {
    if (
      raw.enhancement.injectionIntensity !== undefined &&
      (typeof raw.enhancement.injectionIntensity !== 'string' ||
        !VALID_INJECTION_INTENSITIES.has(raw.enhancement.injectionIntensity))
    ) {
      errors.push('enhancement.injectionIntensity must be light, balanced, or thorough.');
    }
  }

  if (isPlainObject(raw.platforms)) {
    for (const [id, pCfg] of Object.entries(raw.platforms)) {
      if (!isPlainObject(pCfg)) {
        errors.push(`platforms.${id} must be an object.`);
        continue;
      }
      if (
        pCfg.defaultIntensity !== undefined &&
        (typeof pCfg.defaultIntensity !== 'string' ||
          !VALID_INTENSITIES.has(pCfg.defaultIntensity))
      ) {
        errors.push(`platforms.${id}.defaultIntensity is invalid.`);
      }
      if (
        pCfg.defaultPersonality !== undefined &&
        (typeof pCfg.defaultPersonality !== 'string' ||
          !VALID_PERSONALITIES.has(pCfg.defaultPersonality))
      ) {
        errors.push(`platforms.${id}.defaultPersonality is invalid.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    patch: raw as PartialRuntimeConfigV2,
  };
}

/**
 * Safely migrates V1 preferences JSON or schemaVersion 1/unversioned V2-alpha JSON
 * to schemaVersion 2 without losing existing user preferences.
 */
export function migrateRuntimeConfig(raw: Record<string, unknown>): ConfigMigrationResult {
  const version =
    typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
  const notes: string[] = [];

  if (version === 2) {
    return {
      migrated: false,
      fromVersion: 2,
      patch: raw as PartialRuntimeConfigV2,
      notes,
    };
  }

  // Handle V1 UserPreferences shape (defaultMode, defaultPersonality, defaultDontBreakMyShit, autoSaveHistory...)
  const migratedPatch: PartialRuntimeConfigV2 = {
    ...(raw as PartialRuntimeConfigV2),
    schemaVersion: 2,
  };

  if (
    typeof raw.defaultMode === 'string' &&
    VALID_INTENSITIES.has(raw.defaultMode) &&
    migratedPatch.defaultIntensity === undefined
  ) {
    migratedPatch.defaultIntensity =
      raw.defaultMode as PartialRuntimeConfigV2['defaultIntensity'];
    notes.push('Migrated V1 defaultMode -> defaultIntensity.');
  }

  const prefPatch: NonNullable<PartialRuntimeConfigV2['preferences']> = {
    ...(migratedPatch.preferences ?? {}),
  };

  if (
    typeof raw.defaultDontBreakMyShit === 'boolean' &&
    prefPatch.dontBreakMyShit === undefined
  ) {
    prefPatch.dontBreakMyShit = raw.defaultDontBreakMyShit;
    notes.push('Migrated V1 defaultDontBreakMyShit -> preferences.dontBreakMyShit.');
  }
  if (
    typeof raw.defaultBrutalMode === 'boolean' &&
    prefPatch.brutalMode === undefined
  ) {
    prefPatch.brutalMode = raw.defaultBrutalMode;
  }
  if (
    typeof raw.defaultZeroContextMode === 'boolean' &&
    prefPatch.zeroContextMode === undefined
  ) {
    prefPatch.zeroContextMode = raw.defaultZeroContextMode;
  }
  migratedPatch.preferences = prefPatch;

  if (typeof raw.autoSaveHistory === 'boolean') {
    migratedPatch.logging = {
      ...(migratedPatch.logging ?? {}),
      localHistoryEnabled: raw.autoSaveHistory,
    };
    notes.push('Migrated V1 autoSaveHistory -> logging.localHistoryEnabled.');
  }

  notes.push(`Migrated configuration from schemaVersion ${version} to 2.`);

  return {
    migrated: true,
    fromVersion: version,
    patch: migratedPatch,
    notes,
  };
}
