import type {
  PartialRuntimeConfigV2,
  PlatformRuntimeConfig,
  RuntimeConfigV2,
} from './types';

export const DEFAULT_PLATFORM_CAPABILITIES: Record<
  'antigravity' | 'claude-code' | 'codex',
  PlatformRuntimeConfig
> = {
  antigravity: {
    enabled: true,
    maxGuidanceChars: 1200,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: 'structured_bullets',
      maxContextChars: 1200,
      firesPerModelCall: true,
    },
  },
  'claude-code': {
    enabled: true,
    maxGuidanceChars: 1100,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: 'factual_context',
      maxContextChars: 1100,
      firesPerModelCall: false,
    },
  },
  codex: {
    enabled: true,
    maxGuidanceChars: 950,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: 'compact_spec',
      maxContextChars: 950,
      firesPerModelCall: false,
    },
  },
};

export function createDefaultRuntimeConfig(): RuntimeConfigV2 {
  return {
    schemaVersion: 2,
    enabled: true,
    autoEnhance: true,
    defaultIntensity: 'auto',
    defaultPersonality: 'direct',
    requestTimeoutMs: 1500,
    dedupeWindowMs: 60_000,
    maxGuidanceChars: 1200,
    lifecycle: {
      autoStartRuntime: false,
      autoStartDashboard: false,
    },
    enhancement: {
      adaptiveEnabled: true,
      ambiguityDetection: true,
      interpretSlangAndProfanity: true,
      injectionIntensity: 'balanced',
      preserveOriginalPrompt: true,
    },
    projectAwareness: {
      enabled: true,
      detectInstructions: true,
      analyzeRelevantFiles: true,
      detectConventions: true,
      detectTestAndBuild: true,
      maxRelevantFiles: 6,
      excludedDirs: [],
      excludedFiles: [],
    },
    server: {
      host: '127.0.0.1',
      port: 4318,
      requireAuth: true,
    },
    platforms: {
      antigravity: structuredClone(DEFAULT_PLATFORM_CAPABILITIES.antigravity),
      'claude-code': structuredClone(
        DEFAULT_PLATFORM_CAPABILITIES['claude-code']
      ),
      codex: structuredClone(DEFAULT_PLATFORM_CAPABILITIES.codex),
    },
    exclusions: {
      skipSlashCommands: true,
      skipShortConfirmations: true,
      maxPromptLength: 20_000,
      ignoredPatterns: [],
      excludedPaths: [],
    },
    logging: {
      enabled: true,
      level: 'warn',
      localHistoryEnabled: true,
      logRawPrompts: false,
      historyRetentionDays: 14,
      maxEntries: 50,
      telemetryEnabled: false,
    },
    preferences: {
      dontBreakMyShit: true,
      brutalMode: false,
      zeroContextMode: false,
      preferMinimalChanges: true,
      preserveExistingArchitecture: true,
      preserveExistingFunctionality: true,
      followExistingConventions: true,
      explainBeforeDeletingFiles: true,
      runRelevantTests: true,
      avoidUnnecessaryDependencies: true,
      preserveBackwardCompatibility: true,
      avoidUnrelatedEdits: true,
      avoidUnrelatedRefactoring: true,
      protectedPaths: [],
      preferredLanguages: [],
      customGuidelines: [],
    },
  };
}

export const VALID_INTENSITIES = new Set([
  'auto',
  'minimal',
  'focused',
  'quick',
  'detailed',
  'extreme',
]);

export const VALID_PERSONALITIES = new Set([
  'professional',
  'direct',
  'extremely_detailed',
  'aggressive_execution',
  'minimal_changes',
]);

export const VALID_INJECTION_INTENSITIES = new Set([
  'light',
  'balanced',
  'thorough',
]);

function clampInt(
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function cleanStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());
}

/**
 * Safely merges partial user/project configuration onto base config.
 * Enforces loopback-only binding (`127.0.0.1`), `telemetryEnabled: false`, and safe numeric bounds.
 */
export function mergeRuntimeConfig(
  base: RuntimeConfigV2,
  patch?: PartialRuntimeConfigV2 | null
): RuntimeConfigV2 {
  const next = structuredClone(base);
  if (!patch || typeof patch !== 'object') {
    return next;
  }

  if (typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
  if (typeof patch.autoEnhance === 'boolean') {
    next.autoEnhance = patch.autoEnhance;
  }
  if (
    typeof patch.defaultIntensity === 'string' &&
    VALID_INTENSITIES.has(patch.defaultIntensity)
  ) {
    next.defaultIntensity = patch.defaultIntensity;
  }
  if (
    typeof patch.defaultPersonality === 'string' &&
    VALID_PERSONALITIES.has(patch.defaultPersonality)
  ) {
    next.defaultPersonality = patch.defaultPersonality;
  }

  next.requestTimeoutMs = clampInt(
    patch.requestTimeoutMs,
    next.requestTimeoutMs,
    50,
    30_000
  );
  next.dedupeWindowMs = clampInt(
    patch.dedupeWindowMs,
    next.dedupeWindowMs,
    0,
    3_600_000
  );
  next.maxGuidanceChars = clampInt(
    patch.maxGuidanceChars,
    next.maxGuidanceChars,
    120,
    8000
  );

  if (patch.lifecycle && typeof patch.lifecycle === 'object') {
    if (typeof patch.lifecycle.autoStartRuntime === 'boolean') {
      next.lifecycle.autoStartRuntime = patch.lifecycle.autoStartRuntime;
    }
    if (typeof patch.lifecycle.autoStartDashboard === 'boolean') {
      next.lifecycle.autoStartDashboard = patch.lifecycle.autoStartDashboard;
    }
  }

  if (patch.enhancement && typeof patch.enhancement === 'object') {
    const e = patch.enhancement;
    if (typeof e.adaptiveEnabled === 'boolean') {
      next.enhancement.adaptiveEnabled = e.adaptiveEnabled;
    }
    if (typeof e.ambiguityDetection === 'boolean') {
      next.enhancement.ambiguityDetection = e.ambiguityDetection;
    }
    if (typeof e.interpretSlangAndProfanity === 'boolean') {
      next.enhancement.interpretSlangAndProfanity = e.interpretSlangAndProfanity;
    }
    if (
      typeof e.injectionIntensity === 'string' &&
      VALID_INJECTION_INTENSITIES.has(e.injectionIntensity)
    ) {
      next.enhancement.injectionIntensity = e.injectionIntensity;
    }
    if (typeof e.preserveOriginalPrompt === 'boolean') {
      next.enhancement.preserveOriginalPrompt = e.preserveOriginalPrompt;
    }
  }

  if (patch.projectAwareness && typeof patch.projectAwareness === 'object') {
    const pa = patch.projectAwareness;
    for (const flag of [
      'enabled',
      'detectInstructions',
      'analyzeRelevantFiles',
      'detectConventions',
      'detectTestAndBuild',
    ] as const) {
      if (typeof pa[flag] === 'boolean') {
        next.projectAwareness[flag] = pa[flag];
      }
    }
    next.projectAwareness.maxRelevantFiles = clampInt(
      pa.maxRelevantFiles,
      next.projectAwareness.maxRelevantFiles,
      1,
      20
    );
    const exDirs = cleanStringArray(pa.excludedDirs);
    if (exDirs) next.projectAwareness.excludedDirs = exDirs;
    const exFiles = cleanStringArray(pa.excludedFiles);
    if (exFiles) next.projectAwareness.excludedFiles = exFiles;
  }

  if (patch.server && typeof patch.server === 'object') {
    next.server.host = '127.0.0.1';
    if (typeof patch.server.port === 'number' && patch.server.port === 0) {
      next.server.port = 0;
    } else if (typeof patch.server.port === 'number') {
      next.server.port = clampInt(
        patch.server.port,
        next.server.port,
        1024,
        65535
      );
    }
    if (typeof patch.server.requireAuth === 'boolean') {
      next.server.requireAuth = patch.server.requireAuth;
    }
  }

  if (patch.platforms && typeof patch.platforms === 'object') {
    for (const [id, pPatch] of Object.entries(patch.platforms)) {
      if (!pPatch || typeof pPatch !== 'object') continue;
      const existing = next.platforms[id] ?? {
        enabled: true,
        maxGuidanceChars: next.maxGuidanceChars,
        capabilities: {
          canRewritePrompt: false,
          canInjectContext: true,
          phrasingStyle: 'structured_bullets' as const,
          maxContextChars: next.maxGuidanceChars,
          firesPerModelCall: false,
        },
      };
      next.platforms[id] = {
        enabled:
          typeof pPatch.enabled === 'boolean'
            ? pPatch.enabled
            : existing.enabled,
        autoEnhance:
          typeof pPatch.autoEnhance === 'boolean'
            ? pPatch.autoEnhance
            : existing.autoEnhance,
        defaultIntensity:
          typeof pPatch.defaultIntensity === 'string' &&
          VALID_INTENSITIES.has(pPatch.defaultIntensity)
            ? pPatch.defaultIntensity
            : existing.defaultIntensity,
        defaultPersonality:
          typeof pPatch.defaultPersonality === 'string' &&
          VALID_PERSONALITIES.has(pPatch.defaultPersonality)
            ? pPatch.defaultPersonality
            : existing.defaultPersonality,
        maxGuidanceChars: clampInt(
          pPatch.maxGuidanceChars,
          existing.maxGuidanceChars,
          120,
          8000
        ),
        capabilities: {
          ...existing.capabilities,
          ...(pPatch.capabilities ?? {}),
        },
      };
    }
  }

  if (patch.exclusions && typeof patch.exclusions === 'object') {
    if (typeof patch.exclusions.skipSlashCommands === 'boolean') {
      next.exclusions.skipSlashCommands = patch.exclusions.skipSlashCommands;
    }
    if (typeof patch.exclusions.skipShortConfirmations === 'boolean') {
      next.exclusions.skipShortConfirmations =
        patch.exclusions.skipShortConfirmations;
    }
    next.exclusions.maxPromptLength = clampInt(
      patch.exclusions.maxPromptLength,
      next.exclusions.maxPromptLength,
      200,
      50_000
    );
    const patterns = cleanStringArray(patch.exclusions.ignoredPatterns);
    if (patterns) next.exclusions.ignoredPatterns = patterns;
    const exPaths = cleanStringArray(patch.exclusions.excludedPaths);
    if (exPaths) next.exclusions.excludedPaths = exPaths;
  }

  if (patch.logging && typeof patch.logging === 'object') {
    if (typeof patch.logging.enabled === 'boolean') {
      next.logging.enabled = patch.logging.enabled;
    }
    if (
      patch.logging.level &&
      ['silent', 'error', 'warn', 'info', 'debug'].includes(patch.logging.level)
    ) {
      next.logging.level = patch.logging.level;
    }
    if (typeof patch.logging.localHistoryEnabled === 'boolean') {
      next.logging.localHistoryEnabled = patch.logging.localHistoryEnabled;
    }
    if (typeof patch.logging.logRawPrompts === 'boolean') {
      next.logging.logRawPrompts = patch.logging.logRawPrompts;
    }
    next.logging.historyRetentionDays = clampInt(
      patch.logging.historyRetentionDays,
      next.logging.historyRetentionDays,
      1,
      365
    );
    next.logging.maxEntries = clampInt(
      patch.logging.maxEntries,
      next.logging.maxEntries,
      5,
      500
    );
    // Zero telemetry invariant
    next.logging.telemetryEnabled = false;
  }

  if (patch.preferences && typeof patch.preferences === 'object') {
    const prefs = next.preferences;
    const pPatch = patch.preferences;
    for (const key of [
      'dontBreakMyShit',
      'brutalMode',
      'zeroContextMode',
      'preferMinimalChanges',
      'preserveExistingArchitecture',
      'preserveExistingFunctionality',
      'followExistingConventions',
      'explainBeforeDeletingFiles',
      'runRelevantTests',
      'avoidUnnecessaryDependencies',
      'preserveBackwardCompatibility',
      'avoidUnrelatedEdits',
      'avoidUnrelatedRefactoring',
    ] as const) {
      if (typeof pPatch[key] === 'boolean') {
        prefs[key] = pPatch[key];
      }
    }
    const protectedPaths = cleanStringArray(pPatch.protectedPaths);
    if (protectedPaths) prefs.protectedPaths = protectedPaths;
    const preferredLanguages = cleanStringArray(pPatch.preferredLanguages);
    if (preferredLanguages) prefs.preferredLanguages = preferredLanguages;
    const customGuidelines = cleanStringArray(pPatch.customGuidelines);
    if (customGuidelines) prefs.customGuidelines = customGuidelines;
  }

  return next;
}
