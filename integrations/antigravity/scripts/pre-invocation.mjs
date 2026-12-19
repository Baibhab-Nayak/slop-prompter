// src/integrations/shared/loopbackClient.ts
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
function resolveLoopbackServerInfo(overrides) {
  if (overrides?.runtimeUrl) {
    return { url: overrides.runtimeUrl, token: overrides.runtimeToken };
  }
  const statePath = join(homedir(), ".slop-prompter", "runtime.json");
  if (!existsSync(statePath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(statePath, "utf8"));
    if (typeof parsed.url === "string" && /^http:\/\/127\.0\.0\.1:\d+$/i.test(parsed.url) && typeof parsed.token === "string") {
      return { url: parsed.url, token: parsed.token };
    }
  } catch {
  }
  return {};
}
async function callLoopbackRuntimeIfRunning(request, url, token, timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}/v2/enhance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(request),
      signal: controller.signal
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function readAllStdin() {
  return new Promise((resolve3) => {
    const chunks = [];
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      resolve3(chunks.join(""));
    };
    try {
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", (chunk) => {
        chunks.push(chunk);
      });
      process.stdin.on("end", finish);
      process.stdin.on("error", finish);
    } catch {
      finish();
    }
  });
}

// src/config/configManager.ts
import {
  copyFileSync,
  existsSync as existsSync2,
  mkdirSync,
  readFileSync as readFileSync2,
  renameSync,
  unlinkSync,
  writeFileSync
} from "node:fs";
import { homedir as homedir2 } from "node:os";
import { dirname, join as join2, resolve } from "node:path";

// src/config/defaults.ts
var DEFAULT_PLATFORM_CAPABILITIES = {
  antigravity: {
    enabled: true,
    maxGuidanceChars: 1200,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: "structured_bullets",
      maxContextChars: 1200,
      firesPerModelCall: true
    }
  },
  "claude-code": {
    enabled: true,
    maxGuidanceChars: 1100,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: "factual_context",
      maxContextChars: 1100,
      firesPerModelCall: false
    }
  },
  codex: {
    enabled: true,
    maxGuidanceChars: 950,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: "compact_spec",
      maxContextChars: 950,
      firesPerModelCall: false
    }
  }
};
function createDefaultRuntimeConfig() {
  return {
    schemaVersion: 2,
    enabled: true,
    autoEnhance: true,
    defaultIntensity: "auto",
    defaultPersonality: "direct",
    requestTimeoutMs: 1500,
    dedupeWindowMs: 6e4,
    maxGuidanceChars: 1200,
    lifecycle: {
      autoStartRuntime: false,
      autoStartDashboard: false
    },
    enhancement: {
      adaptiveEnabled: true,
      ambiguityDetection: true,
      interpretSlangAndProfanity: true,
      injectionIntensity: "balanced",
      preserveOriginalPrompt: true
    },
    projectAwareness: {
      enabled: true,
      detectInstructions: true,
      analyzeRelevantFiles: true,
      detectConventions: true,
      detectTestAndBuild: true,
      maxRelevantFiles: 6,
      excludedDirs: [],
      excludedFiles: []
    },
    server: {
      host: "127.0.0.1",
      port: 4318,
      requireAuth: true
    },
    platforms: {
      antigravity: structuredClone(DEFAULT_PLATFORM_CAPABILITIES.antigravity),
      "claude-code": structuredClone(
        DEFAULT_PLATFORM_CAPABILITIES["claude-code"]
      ),
      codex: structuredClone(DEFAULT_PLATFORM_CAPABILITIES.codex)
    },
    exclusions: {
      skipSlashCommands: true,
      skipShortConfirmations: true,
      maxPromptLength: 2e4,
      ignoredPatterns: [],
      excludedPaths: []
    },
    logging: {
      enabled: true,
      level: "warn",
      localHistoryEnabled: true,
      logRawPrompts: false,
      historyRetentionDays: 14,
      maxEntries: 50,
      telemetryEnabled: false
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
      customGuidelines: []
    }
  };
}
var VALID_INTENSITIES = /* @__PURE__ */ new Set([
  "auto",
  "minimal",
  "focused",
  "quick",
  "detailed",
  "extreme"
]);
var VALID_PERSONALITIES = /* @__PURE__ */ new Set([
  "professional",
  "direct",
  "extremely_detailed",
  "aggressive_execution",
  "minimal_changes"
]);
var VALID_INJECTION_INTENSITIES = /* @__PURE__ */ new Set([
  "light",
  "balanced",
  "thorough"
]);
function clampInt(value, fallback, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}
function cleanStringArray(value) {
  if (!Array.isArray(value)) return void 0;
  return value.filter((v) => typeof v === "string" && v.trim().length > 0).map((v) => v.trim());
}
function mergeRuntimeConfig(base, patch) {
  const next = structuredClone(base);
  if (!patch || typeof patch !== "object") {
    return next;
  }
  if (typeof patch.enabled === "boolean") next.enabled = patch.enabled;
  if (typeof patch.autoEnhance === "boolean") {
    next.autoEnhance = patch.autoEnhance;
  }
  if (typeof patch.defaultIntensity === "string" && VALID_INTENSITIES.has(patch.defaultIntensity)) {
    next.defaultIntensity = patch.defaultIntensity;
  }
  if (typeof patch.defaultPersonality === "string" && VALID_PERSONALITIES.has(patch.defaultPersonality)) {
    next.defaultPersonality = patch.defaultPersonality;
  }
  next.requestTimeoutMs = clampInt(
    patch.requestTimeoutMs,
    next.requestTimeoutMs,
    50,
    3e4
  );
  next.dedupeWindowMs = clampInt(
    patch.dedupeWindowMs,
    next.dedupeWindowMs,
    0,
    36e5
  );
  next.maxGuidanceChars = clampInt(
    patch.maxGuidanceChars,
    next.maxGuidanceChars,
    120,
    8e3
  );
  if (patch.lifecycle && typeof patch.lifecycle === "object") {
    if (typeof patch.lifecycle.autoStartRuntime === "boolean") {
      next.lifecycle.autoStartRuntime = patch.lifecycle.autoStartRuntime;
    }
    if (typeof patch.lifecycle.autoStartDashboard === "boolean") {
      next.lifecycle.autoStartDashboard = patch.lifecycle.autoStartDashboard;
    }
  }
  if (patch.enhancement && typeof patch.enhancement === "object") {
    const e = patch.enhancement;
    if (typeof e.adaptiveEnabled === "boolean") {
      next.enhancement.adaptiveEnabled = e.adaptiveEnabled;
    }
    if (typeof e.ambiguityDetection === "boolean") {
      next.enhancement.ambiguityDetection = e.ambiguityDetection;
    }
    if (typeof e.interpretSlangAndProfanity === "boolean") {
      next.enhancement.interpretSlangAndProfanity = e.interpretSlangAndProfanity;
    }
    if (typeof e.injectionIntensity === "string" && VALID_INJECTION_INTENSITIES.has(e.injectionIntensity)) {
      next.enhancement.injectionIntensity = e.injectionIntensity;
    }
    if (typeof e.preserveOriginalPrompt === "boolean") {
      next.enhancement.preserveOriginalPrompt = e.preserveOriginalPrompt;
    }
  }
  if (patch.projectAwareness && typeof patch.projectAwareness === "object") {
    const pa = patch.projectAwareness;
    for (const flag of [
      "enabled",
      "detectInstructions",
      "analyzeRelevantFiles",
      "detectConventions",
      "detectTestAndBuild"
    ]) {
      if (typeof pa[flag] === "boolean") {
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
  if (patch.server && typeof patch.server === "object") {
    next.server.host = "127.0.0.1";
    if (typeof patch.server.port === "number" && patch.server.port === 0) {
      next.server.port = 0;
    } else if (typeof patch.server.port === "number") {
      next.server.port = clampInt(
        patch.server.port,
        next.server.port,
        1024,
        65535
      );
    }
    if (typeof patch.server.requireAuth === "boolean") {
      next.server.requireAuth = patch.server.requireAuth;
    }
  }
  if (patch.platforms && typeof patch.platforms === "object") {
    for (const [id, pPatch] of Object.entries(patch.platforms)) {
      if (!pPatch || typeof pPatch !== "object") continue;
      const existing = next.platforms[id] ?? {
        enabled: true,
        maxGuidanceChars: next.maxGuidanceChars,
        capabilities: {
          canRewritePrompt: false,
          canInjectContext: true,
          phrasingStyle: "structured_bullets",
          maxContextChars: next.maxGuidanceChars,
          firesPerModelCall: false
        }
      };
      next.platforms[id] = {
        enabled: typeof pPatch.enabled === "boolean" ? pPatch.enabled : existing.enabled,
        autoEnhance: typeof pPatch.autoEnhance === "boolean" ? pPatch.autoEnhance : existing.autoEnhance,
        defaultIntensity: typeof pPatch.defaultIntensity === "string" && VALID_INTENSITIES.has(pPatch.defaultIntensity) ? pPatch.defaultIntensity : existing.defaultIntensity,
        defaultPersonality: typeof pPatch.defaultPersonality === "string" && VALID_PERSONALITIES.has(pPatch.defaultPersonality) ? pPatch.defaultPersonality : existing.defaultPersonality,
        maxGuidanceChars: clampInt(
          pPatch.maxGuidanceChars,
          existing.maxGuidanceChars,
          120,
          8e3
        ),
        capabilities: {
          ...existing.capabilities,
          ...pPatch.capabilities ?? {}
        }
      };
    }
  }
  if (patch.exclusions && typeof patch.exclusions === "object") {
    if (typeof patch.exclusions.skipSlashCommands === "boolean") {
      next.exclusions.skipSlashCommands = patch.exclusions.skipSlashCommands;
    }
    if (typeof patch.exclusions.skipShortConfirmations === "boolean") {
      next.exclusions.skipShortConfirmations = patch.exclusions.skipShortConfirmations;
    }
    next.exclusions.maxPromptLength = clampInt(
      patch.exclusions.maxPromptLength,
      next.exclusions.maxPromptLength,
      200,
      5e4
    );
    const patterns = cleanStringArray(patch.exclusions.ignoredPatterns);
    if (patterns) next.exclusions.ignoredPatterns = patterns;
    const exPaths = cleanStringArray(patch.exclusions.excludedPaths);
    if (exPaths) next.exclusions.excludedPaths = exPaths;
  }
  if (patch.logging && typeof patch.logging === "object") {
    if (typeof patch.logging.enabled === "boolean") {
      next.logging.enabled = patch.logging.enabled;
    }
    if (patch.logging.level && ["silent", "error", "warn", "info", "debug"].includes(patch.logging.level)) {
      next.logging.level = patch.logging.level;
    }
    if (typeof patch.logging.localHistoryEnabled === "boolean") {
      next.logging.localHistoryEnabled = patch.logging.localHistoryEnabled;
    }
    if (typeof patch.logging.logRawPrompts === "boolean") {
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
    next.logging.telemetryEnabled = false;
  }
  if (patch.preferences && typeof patch.preferences === "object") {
    const prefs = next.preferences;
    const pPatch = patch.preferences;
    for (const key of [
      "dontBreakMyShit",
      "brutalMode",
      "zeroContextMode",
      "preferMinimalChanges",
      "preserveExistingArchitecture",
      "preserveExistingFunctionality",
      "followExistingConventions",
      "explainBeforeDeletingFiles",
      "runRelevantTests",
      "avoidUnnecessaryDependencies",
      "preserveBackwardCompatibility",
      "avoidUnrelatedEdits",
      "avoidUnrelatedRefactoring"
    ]) {
      if (typeof pPatch[key] === "boolean") {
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

// src/config/migrations.ts
function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function validateRuntimeConfigInput(raw) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(raw)) {
    return {
      valid: false,
      errors: ["Configuration must be a JSON object."],
      warnings: [],
      patch: {}
    };
  }
  if (raw.schemaVersion !== void 0 && (typeof raw.schemaVersion !== "number" || raw.schemaVersion < 1 || raw.schemaVersion > 2)) {
    errors.push(
      `Unsupported schemaVersion "${String(raw.schemaVersion)}". Supported versions: 1, 2.`
    );
  }
  if (raw.defaultIntensity !== void 0 && (typeof raw.defaultIntensity !== "string" || !VALID_INTENSITIES.has(raw.defaultIntensity))) {
    errors.push(`Invalid defaultIntensity "${String(raw.defaultIntensity)}".`);
  }
  if (raw.defaultPersonality !== void 0 && (typeof raw.defaultPersonality !== "string" || !VALID_PERSONALITIES.has(raw.defaultPersonality))) {
    errors.push(
      `Invalid defaultPersonality "${String(raw.defaultPersonality)}".`
    );
  }
  if (raw.requestTimeoutMs !== void 0 && (typeof raw.requestTimeoutMs !== "number" || raw.requestTimeoutMs < 50)) {
    errors.push("requestTimeoutMs must be a number >= 50.");
  }
  if (isPlainObject(raw.server)) {
    if (raw.server.host !== void 0 && raw.server.host !== "127.0.0.1") {
      warnings.push(
        `Non-loopback server.host "${String(raw.server.host)}" ignored; locked to 127.0.0.1.`
      );
    }
    if (raw.server.port !== void 0 && (typeof raw.server.port !== "number" || raw.server.port !== 0 && (raw.server.port < 1024 || raw.server.port > 65535))) {
      errors.push("server.port must be 0 or between 1024 and 65535.");
    }
  }
  if (isPlainObject(raw.enhancement)) {
    if (raw.enhancement.injectionIntensity !== void 0 && (typeof raw.enhancement.injectionIntensity !== "string" || !VALID_INJECTION_INTENSITIES.has(raw.enhancement.injectionIntensity))) {
      errors.push("enhancement.injectionIntensity must be light, balanced, or thorough.");
    }
  }
  if (isPlainObject(raw.platforms)) {
    for (const [id, pCfg] of Object.entries(raw.platforms)) {
      if (!isPlainObject(pCfg)) {
        errors.push(`platforms.${id} must be an object.`);
        continue;
      }
      if (pCfg.defaultIntensity !== void 0 && (typeof pCfg.defaultIntensity !== "string" || !VALID_INTENSITIES.has(pCfg.defaultIntensity))) {
        errors.push(`platforms.${id}.defaultIntensity is invalid.`);
      }
      if (pCfg.defaultPersonality !== void 0 && (typeof pCfg.defaultPersonality !== "string" || !VALID_PERSONALITIES.has(pCfg.defaultPersonality))) {
        errors.push(`platforms.${id}.defaultPersonality is invalid.`);
      }
    }
  }
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    patch: raw
  };
}
function migrateRuntimeConfig(raw) {
  const version = typeof raw.schemaVersion === "number" ? raw.schemaVersion : 1;
  const notes = [];
  if (version === 2) {
    return {
      migrated: false,
      fromVersion: 2,
      patch: raw,
      notes
    };
  }
  const migratedPatch = {
    ...raw,
    schemaVersion: 2
  };
  if (typeof raw.defaultMode === "string" && VALID_INTENSITIES.has(raw.defaultMode) && migratedPatch.defaultIntensity === void 0) {
    migratedPatch.defaultIntensity = raw.defaultMode;
    notes.push("Migrated V1 defaultMode -> defaultIntensity.");
  }
  const prefPatch = {
    ...migratedPatch.preferences ?? {}
  };
  if (typeof raw.defaultDontBreakMyShit === "boolean" && prefPatch.dontBreakMyShit === void 0) {
    prefPatch.dontBreakMyShit = raw.defaultDontBreakMyShit;
    notes.push("Migrated V1 defaultDontBreakMyShit -> preferences.dontBreakMyShit.");
  }
  if (typeof raw.defaultBrutalMode === "boolean" && prefPatch.brutalMode === void 0) {
    prefPatch.brutalMode = raw.defaultBrutalMode;
  }
  if (typeof raw.defaultZeroContextMode === "boolean" && prefPatch.zeroContextMode === void 0) {
    prefPatch.zeroContextMode = raw.defaultZeroContextMode;
  }
  migratedPatch.preferences = prefPatch;
  if (typeof raw.autoSaveHistory === "boolean") {
    migratedPatch.logging = {
      ...migratedPatch.logging ?? {},
      localHistoryEnabled: raw.autoSaveHistory
    };
    notes.push("Migrated V1 autoSaveHistory -> logging.localHistoryEnabled.");
  }
  notes.push(`Migrated configuration from schemaVersion ${version} to 2.`);
  return {
    migrated: true,
    fromVersion: version,
    patch: migratedPatch,
    notes
  };
}

// src/config/configManager.ts
function defaultGlobalConfigPath() {
  if (process.env.SLOP_PROMPTER_HOME?.trim()) {
    return join2(process.env.SLOP_PROMPTER_HOME.trim(), "config.json");
  }
  return join2(homedir2(), ".slop-prompter", "config.json");
}
function readJsonSafely(filePath) {
  if (!existsSync2(filePath)) {
    return { data: null };
  }
  try {
    const raw = readFileSync2(filePath, "utf8");
    if (!raw.trim()) return { data: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        data: null,
        warning: `Ignored invalid config object at ${filePath}; using defaults.`
      };
    }
    return { data: parsed };
  } catch {
    return {
      data: null,
      warning: `Failed to parse config at ${filePath}; using safe defaults.`
    };
  }
}
function atomicWriteJson(filePath, value, mode = 384) {
  const dir = dirname(filePath);
  if (!existsSync2(dir)) {
    mkdirSync(dir, { recursive: true, mode: 448 });
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(value, null, 2), {
    encoding: "utf8",
    mode
  });
  try {
    renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
}
function deepMergePartial(base, patch) {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) {
      out[k] = deepMergePartial(
        out[k],
        v
      );
    } else if (v !== void 0) {
      out[k] = v;
    }
  }
  return out;
}
function pruneOverlappingKeys(target, written) {
  const out = { ...target };
  for (const [k, wVal] of Object.entries(written)) {
    if (!(k in out)) continue;
    const tVal = out[k];
    if (wVal && typeof wVal === "object" && !Array.isArray(wVal) && tVal && typeof tVal === "object" && !Array.isArray(tVal)) {
      const pruned = pruneOverlappingKeys(
        tVal,
        wVal
      );
      if (pruned === null) {
        delete out[k];
      } else {
        out[k] = pruned;
      }
    } else if (wVal !== void 0) {
      delete out[k];
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}
var ConfigManager = class {
  globalConfigPath;
  cachedGlobalConfig;
  sessionOverride;
  constructor(options = {}) {
    this.globalConfigPath = options.globalConfigPath ?? defaultGlobalConfigPath();
    this.sessionOverride = options.initialOverride ?? null;
    this.cachedGlobalConfig = this.load(void 0).config;
  }
  getGlobalConfigPath() {
    return this.globalConfigPath;
  }
  getBackupPath() {
    return join2(dirname(this.globalConfigPath), "backups", "config-backup.json");
  }
  /**
   * Resolves effective configuration following strict precedence:
   * Built-in Defaults < Global < Platform Overrides < Project (.slop-prompter.json) < Session Override.
   */
  load(projectRoot, platformId) {
    const warnings = [];
    let config = createDefaultRuntimeConfig();
    let migratedFromVersion;
    const globalRead = readJsonSafely(this.globalConfigPath);
    if (globalRead.warning) warnings.push(globalRead.warning);
    const globalLoaded = Boolean(globalRead.data);
    if (globalRead.data) {
      const migrated = migrateRuntimeConfig(globalRead.data);
      if (migrated.migrated) {
        migratedFromVersion = migrated.fromVersion;
        warnings.push(...migrated.notes);
      }
      const validation = validateRuntimeConfigInput(migrated.patch);
      warnings.push(...validation.warnings);
      if (validation.valid) {
        config = mergeRuntimeConfig(config, validation.patch);
      } else {
        warnings.push(...validation.errors);
      }
    }
    if (platformId && config.platforms[platformId]) {
      const pCfg = config.platforms[platformId];
      config = mergeRuntimeConfig(config, {
        autoEnhance: typeof pCfg.autoEnhance === "boolean" ? pCfg.autoEnhance : config.autoEnhance,
        defaultIntensity: pCfg.defaultIntensity ?? config.defaultIntensity,
        defaultPersonality: pCfg.defaultPersonality ?? config.defaultPersonality,
        maxGuidanceChars: pCfg.maxGuidanceChars ?? config.maxGuidanceChars
      });
    }
    let projectLoaded = false;
    if (projectRoot && typeof projectRoot === "string" && projectRoot.trim()) {
      const projectConfigPath = join2(
        resolve(projectRoot),
        ".slop-prompter.json"
      );
      const projectRead = readJsonSafely(projectConfigPath);
      if (projectRead.warning) warnings.push(projectRead.warning);
      if (projectRead.data) {
        const migrated = migrateRuntimeConfig(projectRead.data);
        const validation = validateRuntimeConfigInput(migrated.patch);
        warnings.push(...validation.warnings);
        if (validation.valid) {
          projectLoaded = true;
          config = mergeRuntimeConfig(config, validation.patch);
        } else {
          warnings.push(...validation.errors);
        }
      }
    }
    if (this.sessionOverride) {
      config = mergeRuntimeConfig(config, this.sessionOverride);
    }
    if (!projectRoot && !platformId) {
      this.cachedGlobalConfig = config;
    }
    return {
      config,
      sources: {
        globalLoaded,
        projectLoaded,
        migratedFromVersion,
        warnings
      }
    };
  }
  getCurrent(projectRoot, platformId) {
    if (projectRoot || platformId) {
      return this.load(projectRoot, platformId).config;
    }
    return this.cachedGlobalConfig;
  }
  update(patch, options = {}) {
    const validation = validateRuntimeConfigInput(patch);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }
    if (options.persistGlobal) {
      const currentPersisted = this.loadGlobalOnlyWithoutSession();
      const nextPersisted = mergeRuntimeConfig(currentPersisted, validation.patch);
      atomicWriteJson(this.globalConfigPath, nextPersisted, 384);
      if (this.sessionOverride) {
        this.sessionOverride = pruneOverlappingKeys(
          this.sessionOverride,
          validation.patch
        );
      }
      this.cachedGlobalConfig = this.load(void 0).config;
      return this.cachedGlobalConfig;
    }
    this.sessionOverride = deepMergePartial(
      this.sessionOverride ?? {},
      validation.patch
    );
    return this.load(void 0).config;
  }
  clearSessionOverride() {
    this.sessionOverride = null;
    return this.load(void 0).config;
  }
  loadProjectOnly(projectRoot) {
    const projectConfigPath = join2(resolve(projectRoot), ".slop-prompter.json");
    const read = readJsonSafely(projectConfigPath);
    return read.data;
  }
  saveProjectConfig(projectRoot, patch) {
    const validation = validateRuntimeConfigInput(patch);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }
    const projectConfigPath = join2(resolve(projectRoot), ".slop-prompter.json");
    atomicWriteJson(projectConfigPath, validation.patch, 420);
    return validation.patch;
  }
  backupGlobalConfig() {
    const backupPath = this.getBackupPath();
    mkdirSync(dirname(backupPath), { recursive: true, mode: 448 });
    if (existsSync2(this.globalConfigPath)) {
      copyFileSync(this.globalConfigPath, backupPath);
    } else {
      atomicWriteJson(backupPath, this.cachedGlobalConfig, 384);
    }
    return backupPath;
  }
  restoreGlobalConfigBackup() {
    const backupPath = this.getBackupPath();
    if (!existsSync2(backupPath)) {
      return {
        ok: false,
        config: this.cachedGlobalConfig,
        message: "No global configuration backup found."
      };
    }
    const read = readJsonSafely(backupPath);
    if (!read.data) {
      return {
        ok: false,
        config: this.cachedGlobalConfig,
        message: "Backup configuration is corrupted and could not be restored."
      };
    }
    const migrated = migrateRuntimeConfig(read.data);
    const merged = mergeRuntimeConfig(
      createDefaultRuntimeConfig(),
      migrated.patch
    );
    atomicWriteJson(this.globalConfigPath, merged, 384);
    this.sessionOverride = null;
    this.cachedGlobalConfig = this.load(void 0).config;
    return {
      ok: true,
      config: this.cachedGlobalConfig,
      message: "Restored configuration from backup."
    };
  }
  resetToDefaults(options = {}) {
    this.sessionOverride = null;
    const defaults = createDefaultRuntimeConfig();
    if (options.persistGlobal) {
      atomicWriteJson(this.globalConfigPath, defaults, 384);
    }
    this.cachedGlobalConfig = this.load(void 0).config;
    return this.cachedGlobalConfig;
  }
  loadGlobalOnlyWithoutSession() {
    const read = readJsonSafely(this.globalConfigPath);
    if (!read.data) return createDefaultRuntimeConfig();
    const migrated = migrateRuntimeConfig(read.data);
    return mergeRuntimeConfig(createDefaultRuntimeConfig(), migrated.patch);
  }
};

// src/engine/modules/00-inputValidator.ts
var EngineValidationError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "EngineValidationError";
  }
};
var MAX_ENGINE_INPUT_CHARS = 24e3;
function validateInput(rawInput) {
  if (typeof rawInput !== "string") {
    throw new EngineValidationError("Input must be a text string.");
  }
  const cleanedControl = rawInput.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  if (cleanedControl.trim().length === 0) {
    throw new EngineValidationError(
      "Input cannot be empty. Provide at least a brief instruction or fragment."
    );
  }
  const originalLength = cleanedControl.length;
  const wasTruncated = originalLength > MAX_ENGINE_INPUT_CHARS;
  const sanitizedInput = wasTruncated ? cleanedControl.slice(0, MAX_ENGINE_INPUT_CHARS) : cleanedControl;
  return {
    sanitizedInput,
    wasTruncated,
    originalLength
  };
}

// src/engine/dictionaries/slang.ts
var CONTEXTUAL_SLANG_DICTIONARY = {
  bro: { term: "bro", role: "filler", defaultMeaning: "" },
  bruh: { term: "bruh", role: "filler", defaultMeaning: "" },
  tbh: { term: "tbh", role: "filler", defaultMeaning: "" },
  ngl: { term: "ngl", role: "filler", defaultMeaning: "" },
  fr: { term: "fr", role: "emphasis", defaultMeaning: "seriously" },
  lowkey: {
    term: "lowkey",
    role: "conservative_modifier",
    defaultMeaning: "subtly"
  },
  highkey: {
    term: "highkey",
    role: "emphasis",
    defaultMeaning: "strongly"
  },
  fire: {
    term: "fire",
    role: "quality_praise_or_goal",
    defaultMeaning: "high-craft and visually impressive",
    imperativeMeaning: "visually impressive and high quality",
    declarativePraiseMeaning: "performing or looking great"
  },
  sick: {
    term: "sick",
    role: "quality_praise_or_goal",
    defaultMeaning: "impressive and polished",
    imperativeMeaning: "impressive and well-crafted",
    declarativePraiseMeaning: "working or looking impressive"
  },
  insane: {
    term: "insane",
    role: "quality_praise_or_goal",
    defaultMeaning: "exceptionally high quality",
    imperativeMeaning: "exceptionally polished and impressive",
    declarativePraiseMeaning: "exceptionally impressive",
    failureMeaning: "erratic or broken"
  },
  goated: {
    term: "goated",
    role: "quality_praise_or_goal",
    defaultMeaning: "top-tier and reliable",
    imperativeMeaning: "top-tier in quality and ergonomics",
    declarativePraiseMeaning: "working exceptionally well"
  },
  cracked: {
    term: "cracked",
    role: "quality_praise_or_goal",
    defaultMeaning: "extremely capable and fast",
    imperativeMeaning: "highly capable and performant",
    declarativePraiseMeaning: "performing exceptionally well"
  },
  wild: {
    term: "wild",
    role: "quality_praise_or_goal",
    defaultMeaning: "ambitious and distinctive",
    imperativeMeaning: "ambitious and distinctive",
    failureMeaning: "unpredictable or unstable"
  },
  crazy: {
    term: "crazy",
    role: "quality_praise_or_goal",
    defaultMeaning: "ambitious and standout",
    imperativeMeaning: "ambitious and high-impact",
    failureMeaning: "erratic or out of control"
  },
  cooked: {
    term: "cooked",
    role: "broken_or_bad",
    defaultMeaning: "severely broken or failing"
  },
  busted: {
    term: "busted",
    role: "broken_or_bad",
    defaultMeaning: "broken or malfunctioning"
  },
  borked: {
    term: "borked",
    role: "broken_or_bad",
    defaultMeaning: "broken or misconfigured"
  },
  bricked: {
    term: "bricked",
    role: "broken_or_bad",
    defaultMeaning: "completely non-functional"
  },
  scuffed: {
    term: "scuffed",
    role: "broken_or_bad",
    defaultMeaning: "poorly implemented or rough"
  },
  janky: {
    term: "janky",
    role: "broken_or_bad",
    defaultMeaning: "unstable or rough"
  },
  mid: {
    term: "mid",
    role: "broken_or_bad",
    defaultMeaning: "visually or functionally underwhelming"
  },
  trash: {
    term: "trash",
    role: "broken_or_bad",
    defaultMeaning: "poor quality or broken"
  },
  garbage: {
    term: "garbage",
    role: "broken_or_bad",
    defaultMeaning: "poor quality or broken"
  },
  ass: {
    term: "ass",
    role: "broken_or_bad",
    defaultMeaning: "performing poorly"
  },
  clunky: {
    term: "clunky",
    role: "broken_or_bad",
    defaultMeaning: "unergonomic or sluggish"
  },
  laggy: {
    term: "laggy",
    role: "broken_or_bad",
    defaultMeaning: "experiencing latency or frame drops"
  },
  snappy: {
    term: "snappy",
    role: "quality_praise_or_goal",
    defaultMeaning: "fast and responsive"
  },
  spaghetti: {
    term: "spaghetti",
    role: "broken_or_bad",
    defaultMeaning: "poorly structured and tightly coupled"
  },
  idk: {
    term: "idk",
    role: "uncertainty",
    defaultMeaning: "with an unknown root cause"
  },
  wtf: {
    term: "wtf",
    role: "uncertainty",
    defaultMeaning: "unexpected broken behaviour"
  },
  rn: {
    term: "rn",
    role: "shorthand",
    defaultMeaning: "currently"
  },
  asap: {
    term: "asap",
    role: "urgency",
    defaultMeaning: "as a high priority"
  },
  af: {
    term: "af",
    role: "emphasis",
    defaultMeaning: "significantly"
  },
  fe: { term: "fe", role: "shorthand", defaultMeaning: "frontend" },
  be: { term: "be", role: "shorthand", defaultMeaning: "backend" },
  db: { term: "db", role: "shorthand", defaultMeaning: "database" },
  ui: {
    term: "ui",
    role: "shorthand",
    defaultMeaning: "UI",
    keepInNormalized: true
  },
  ux: {
    term: "ux",
    role: "shorthand",
    defaultMeaning: "UX",
    keepInNormalized: true
  },
  auth: { term: "auth", role: "shorthand", defaultMeaning: "authentication" },
  perf: { term: "perf", role: "shorthand", defaultMeaning: "performance" },
  deps: { term: "deps", role: "shorthand", defaultMeaning: "dependencies" },
  repo: { term: "repo", role: "shorthand", defaultMeaning: "repository" },
  prod: { term: "prod", role: "shorthand", defaultMeaning: "production" },
  env: { term: "env", role: "shorthand", defaultMeaning: "environment" },
  config: { term: "config", role: "shorthand", defaultMeaning: "configuration" },
  docs: { term: "docs", role: "shorthand", defaultMeaning: "documentation" },
  wrecking: {
    term: "wrecking",
    role: "broken_or_bad",
    defaultMeaning: "breaking"
  },
  sucks: {
    term: "sucks",
    role: "broken_or_bad",
    defaultMeaning: "performs poorly"
  }
};
var SAFE_TYPO_MAP = {
  teh: "the",
  websit: "website",
  webiste: "website",
  wepsite: "website",
  animatons: "animations",
  animtions: "animations",
  responsiv: "responsive",
  respnsive: "responsive",
  databse: "database",
  datbase: "database",
  authentcation: "authentication",
  authntication: "authentication",
  compnent: "component",
  componnt: "component",
  javascrpt: "javascript",
  typescrpt: "typescript",
  performnce: "performance",
  perfomance: "performance",
  refactr: "refactor",
  refacor: "refactor",
  documntation: "documentation",
  archtecture: "architecture",
  profesional: "professional",
  profeshonal: "professional",
  dashbord: "dashboard",
  dashbaord: "dashboard",
  brokn: "broken",
  borken: "broken",
  wont: "won't",
  doesnt: "doesn't",
  dont: "don't",
  cant: "can't",
  isnt: "isn't",
  arent: "aren't",
  somthing: "something",
  everythng: "everything",
  funtion: "function",
  functon: "function",
  buton: "button",
  buttn: "button",
  navgation: "navigation",
  setings: "settings",
  deploymnt: "deployment",
  optmize: "optimize",
  optimze: "optimize",
  improv: "improve",
  imprv: "improve",
  integraton: "integration",
  serach: "search",
  filtre: "filter",
  paginaton: "pagination",
  validaton: "validation",
  midleware: "middleware",
  endpont: "endpoint",
  servr: "server",
  clinet: "client",
  controllr: "controller",
  robtics: "robotics",
  firmwre: "firmware",
  microcontroler: "microcontroller",
  portfolo: "portfolio",
  protfolio: "portfolio",
  buidl: "build",
  buld: "build",
  mke: "make",
  plz: "please",
  pls: "please"
};
var SLANG_EXPANSIONS = Object.fromEntries(
  Object.entries(CONTEXTUAL_SLANG_DICTIONARY).map(([key, entry]) => [
    key,
    {
      meaning: entry.defaultMeaning,
      keepInNormalized: entry.keepInNormalized
    }
  ])
);
var PROFANITY_WORDS = /* @__PURE__ */ new Set([
  "fuck",
  "fucking",
  "fucked",
  "fucker",
  "shit",
  "shitty",
  "bullshit",
  "bs",
  "damn",
  "dammit",
  "hell",
  "crap",
  "crappy",
  "ass",
  "asshole",
  "wtf",
  "stfu",
  "bitch",
  "bastard",
  "badass"
]);
var VAGUE_TOKENS = /* @__PURE__ */ new Set([
  "thing",
  "things",
  "stuff",
  "something",
  "anything",
  "everything",
  "it",
  "this",
  "that",
  "better",
  "good",
  "nice",
  "cool",
  "bad",
  "weird",
  "broken",
  "fix",
  "make",
  "do",
  "help",
  "pls",
  "please",
  "idk",
  "whatever",
  "bro",
  "bruh"
]);

// src/engine/dictionaries/techStack.ts
var TECHNICAL_KEYWORDS = /* @__PURE__ */ new Set([
  "react",
  "vue",
  "svelte",
  "angular",
  "nextjs",
  "next.js",
  "vite",
  "webpack",
  "tailwind",
  "tailwindcss",
  "css",
  "html",
  "scss",
  "sass",
  "typescript",
  "javascript",
  "node",
  "nodejs",
  "express",
  "fastify",
  "python",
  "django",
  "flask",
  "fastapi",
  "rust",
  "go",
  "golang",
  "java",
  "spring",
  "c",
  "cpp",
  "c++",
  "csharp",
  "c#",
  "sql",
  "postgres",
  "postgresql",
  "mysql",
  "sqlite",
  "mongodb",
  "redis",
  "graphql",
  "rest",
  "api",
  "jwt",
  "oauth",
  "cors",
  "ssr",
  "dom",
  "websocket",
  "websockets",
  "docker",
  "kubernetes",
  "k8s",
  "git",
  "github",
  "ci",
  "cd",
  "vitest",
  "jest",
  "pytest",
  "playwright",
  "cypress",
  "eslint",
  "prettier",
  "linux",
  "bash",
  "powershell",
  "arduino",
  "esp32",
  "stm32",
  "rp2040",
  "raspberry",
  "fpga",
  "vhdl",
  "verilog",
  "i2c",
  "spi",
  "uart",
  "can",
  "pwm",
  "adc",
  "dac",
  "gpio",
  "rtos",
  "freertos",
  "firmware",
  "pcb",
  "kicad",
  "ros",
  "ros2",
  "gazebo",
  "urdf",
  "slam",
  "lidar",
  "imu",
  "pid",
  "kinematics",
  "odometry",
  "servo",
  "stepper",
  "actuator",
  "sensor",
  "localstorage",
  "sessionstorage",
  "indexeddb",
  "middleware",
  "webhook",
  "prisma",
  "drizzle",
  "supabase",
  "firebase",
  "aws",
  "gcp"
]);

// src/engine/modules/01-inputNormalizer.ts
var PROTECTED_PATTERNS = [
  /```[\s\S]*?```/g,
  /`[^`\n]+`/g,
  /https?:\/\/[^\s)]+/gi,
  /(?:[a-zA-Z0-9_.-]+\/)+[a-zA-Z0-9_.-]+(?:\.[a-zA-Z0-9]+)?/g,
  /\b[a-zA-Z0-9_-]+\.(?:ts|tsx|js|jsx|py|rs|go|css|html|json|md|sql|yaml|yml|toml|c|cpp|h)\b/gi
];
function restorePreserved(text, preservedTokens) {
  let out = text;
  for (const [token, original] of Object.entries(preservedTokens)) {
    out = out.split(token).join(original);
  }
  return out;
}
function normalizeInput(rawInput) {
  const preservedTokens = {};
  let tokenIndex = 0;
  let masked = rawInput;
  for (const pattern of PROTECTED_PATTERNS) {
    masked = masked.replace(pattern, (match) => {
      const placeholder = `__TOK_${tokenIndex++}__`;
      preservedTokens[placeholder] = match;
      return placeholder;
    });
  }
  const exclMatches = masked.match(/!+/g) ?? [];
  const questMatches = masked.match(/\?+/g) ?? [];
  const punctuationIntensity = exclMatches.reduce((acc, m) => acc + m.length, 0) + questMatches.reduce((acc, m) => acc + m.length, 0);
  masked = masked.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\r\n/g, "\n").replace(/!{2,}/g, "!").replace(/\?{2,}/g, "?").replace(/\.{4,}/g, "...").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const typoCorrections = [];
  const slopTranslations = [];
  let profanityCount = 0;
  let highUrgencyHits = 0;
  let criticalUrgencyHits = 0;
  const painTargets = [];
  const words = masked.split(/(\s+)/);
  const cleanTokens = [];
  const normalizedTokens = [];
  for (const part of words) {
    if (/^\s+$/.test(part) || part.includes("__TOK_")) {
      cleanTokens.push(part);
      normalizedTokens.push(part);
      continue;
    }
    const match = part.match(/^([^a-zA-Z0-9']*)([a-zA-Z0-9']+)([^a-zA-Z0-9']*)$/);
    if (!match) {
      cleanTokens.push(part);
      normalizedTokens.push(part);
      continue;
    }
    const [, prefix, core, suffix] = match;
    const lower = core.toLowerCase();
    if (TECHNICAL_KEYWORDS.has(lower)) {
      cleanTokens.push(part);
      normalizedTokens.push(part);
      continue;
    }
    if (lower === "prod" || lower === "production") {
      criticalUrgencyHits += 1;
    }
    if (lower === "asap" || lower === "urgent" || lower === "immediately") {
      highUrgencyHits += 1;
    }
    if (PROFANITY_WORDS.has(lower)) {
      profanityCount += 1;
      normalizedTokens.push(part);
      if (suffix) {
        cleanTokens.push(suffix);
      }
      continue;
    }
    let currentCore = core;
    if (SAFE_TYPO_MAP[lower]) {
      const corrected = SAFE_TYPO_MAP[lower];
      typoCorrections.push({ original: core, corrected });
      currentCore = corrected;
    }
    const currentLower = currentCore.toLowerCase();
    normalizedTokens.push(`${prefix}${currentCore}${suffix}`);
    const slang = SLANG_EXPANSIONS[currentLower];
    if (slang) {
      slopTranslations.push({ original: core, interpreted: slang.meaning });
      const expanded = slang.keepInNormalized ? currentCore : slang.meaning;
      cleanTokens.push(`${prefix}${expanded}${suffix}`);
    } else {
      cleanTokens.push(`${prefix}${currentCore}${suffix}`);
    }
  }
  const normalizedText = restorePreserved(
    normalizedTokens.join("").replace(/[ \t]+/g, " ").trim(),
    preservedTokens
  );
  const cleanWorkingText = restorePreserved(
    cleanTokens.join("").replace(/[ \t]+/g, " ").replace(/\s+([,.!?;:])/g, "$1").trim(),
    preservedTokens
  );
  const lowerWorking = cleanWorkingText.toLowerCase();
  if (/\b(auth|authentication|login|session)\b/.test(lowerWorking)) {
    painTargets.push("authentication");
  }
  if (/\b(db|database|sql|query)\b/.test(lowerWorking)) {
    painTargets.push("database");
  }
  if (/\b(ui|layout|mobile|card|cards|css)\b/.test(lowerWorking)) {
    painTargets.push("ui/layout");
  }
  let urgencySignal = "normal";
  if (criticalUrgencyHits > 0 && (profanityCount > 0 || highUrgencyHits > 0)) {
    urgencySignal = "critical";
  } else if (highUrgencyHits > 0 || profanityCount >= 2 || punctuationIntensity >= 4) {
    urgencySignal = "high";
  }
  return {
    rawInput,
    normalizedText,
    cleanWorkingText: cleanWorkingText || normalizedText,
    preservedTokens,
    typoCorrections,
    slopTranslations,
    profanityCount,
    urgencySignal,
    punctuationIntensity,
    painTargets
  };
}

// src/engine/modules/01b-slangRecognizer.ts
var IMPERATIVE_LEAD_REGEX = /\b(?:make|build|create|design|turn|upgrade|keep|get)\b/i;
var FAILURE_CONTEXT_REGEX = /\b(?:crash|crashed|crashing|broken|broke|error|fail|failing|bug|issue|not\s+working|doesn't\s+work|going)\b/i;
var COPULA_PRAISE_REGEX = /\b(?:is|looks|feels|seems|runs|works)\s+(?:so\s+|lowkey\s+|highkey\s+|pretty\s+|super\s+|really\s+|absolutely\s+)?(fire|sick|insane|goated|cracked|wild|crazy|snappy)\b/i;
function recognizeSlang(normalized) {
  const text = normalized.normalizedText;
  const lower = text.toLowerCase();
  const strippedNounDesign = lower.replace(
    /\b(?:this|the|that|my|your|our|its)\s+design\b/gi,
    ""
  );
  const hasImperative = IMPERATIVE_LEAD_REGEX.test(strippedNounDesign);
  const hasFailure = FAILURE_CONTEXT_REGEX.test(lower);
  const tokens = lower.split(/[^a-z0-9']+/).filter(Boolean);
  const detectedSet = /* @__PURE__ */ new Set();
  const matches = [];
  let hasConservativeModifier = false;
  let hasEmphasisSlang = false;
  let hasAmbitiousSlang = false;
  let hasBrokenSlang = false;
  let hasUncertaintySlang = false;
  let hasUrgencySlang = false;
  let praiseSignalCount = 0;
  for (const tok of tokens) {
    const entry = CONTEXTUAL_SLANG_DICTIONARY[tok];
    if (!entry) continue;
    detectedSet.add(entry.term);
    let context = "shorthand";
    let interpretedMeaning = entry.defaultMeaning;
    if (entry.role === "filler") {
      context = "filler";
    } else if (entry.role === "conservative_modifier") {
      context = "modifier";
      hasConservativeModifier = true;
    } else if (entry.role === "emphasis") {
      context = "modifier";
      hasEmphasisSlang = true;
    } else if (entry.role === "urgency") {
      context = "modifier";
      hasUrgencySlang = true;
    } else if (entry.role === "uncertainty") {
      context = "modifier";
      hasUncertaintySlang = true;
    } else if (entry.role === "broken_or_bad") {
      context = "failure_state";
      hasBrokenSlang = true;
    } else if (entry.role === "quality_praise_or_goal") {
      const copulaMatch = COPULA_PRAISE_REGEX.exec(lower);
      const isDeclarativePraise = Boolean(copulaMatch && copulaMatch[1] === tok) && !hasImperative && !hasFailure;
      if (isDeclarativePraise && entry.declarativePraiseMeaning) {
        context = "declarative_praise";
        interpretedMeaning = entry.declarativePraiseMeaning;
        praiseSignalCount += 1;
      } else if (hasFailure && entry.failureMeaning) {
        context = "failure_state";
        interpretedMeaning = entry.failureMeaning;
        hasBrokenSlang = true;
      } else {
        context = "imperative_goal";
        interpretedMeaning = entry.imperativeMeaning ?? entry.defaultMeaning;
        hasAmbitiousSlang = true;
      }
    }
    matches.push({
      term: entry.term,
      role: entry.role,
      interpretedMeaning,
      context
    });
  }
  const hasAnyActionVerb = /\b(?:fix|make|build|create|add|update|change|refactor|optimize|design|improve|remove|help|write|clean)\b/i.test(
    strippedNounDesign
  );
  const isPurePraiseStatement = praiseSignalCount > 0 && !hasAnyActionVerb && !hasBrokenSlang;
  return {
    detectedSlang: Array.from(detectedSet),
    matches,
    isPurePraiseStatement,
    hasConservativeModifier,
    hasEmphasisSlang,
    hasAmbitiousSlang,
    hasBrokenSlang,
    hasUncertaintySlang,
    hasUrgencySlang
  };
}

// src/engine/dictionaries/profanity.ts
var PROFANITY_LEXICON = {
  fuck: { term: "fuck", baseWeight: 0.75, defaultPolarity: "emphatic", canBePositive: true },
  fucking: { term: "fucking", baseWeight: 0.75, defaultPolarity: "emphatic", canBePositive: true },
  fucked: { term: "fucked", baseWeight: 0.85, defaultPolarity: "negative", canBePositive: false },
  fucker: { term: "fucker", baseWeight: 0.8, defaultPolarity: "negative", canBePositive: false },
  wtf: { term: "wtf", baseWeight: 0.65, defaultPolarity: "negative", canBePositive: false },
  shit: { term: "shit", baseWeight: 0.6, defaultPolarity: "neutral", canBePositive: true },
  shitty: { term: "shitty", baseWeight: 0.75, defaultPolarity: "negative", canBePositive: false },
  bullshit: { term: "bullshit", baseWeight: 0.8, defaultPolarity: "negative", canBePositive: false },
  bs: { term: "bs", baseWeight: 0.6, defaultPolarity: "negative", canBePositive: false },
  damn: { term: "damn", baseWeight: 0.4, defaultPolarity: "emphatic", canBePositive: true },
  dammit: { term: "dammit", baseWeight: 0.65, defaultPolarity: "negative", canBePositive: false },
  hell: { term: "hell", baseWeight: 0.35, defaultPolarity: "emphatic", canBePositive: true },
  crap: { term: "crap", baseWeight: 0.5, defaultPolarity: "negative", canBePositive: false },
  crappy: { term: "crappy", baseWeight: 0.6, defaultPolarity: "negative", canBePositive: false },
  ass: { term: "ass", baseWeight: 0.45, defaultPolarity: "emphatic", canBePositive: true },
  asshole: { term: "asshole", baseWeight: 0.8, defaultPolarity: "negative", canBePositive: false },
  stfu: { term: "stfu", baseWeight: 0.9, defaultPolarity: "negative", canBePositive: false },
  bitch: { term: "bitch", baseWeight: 0.7, defaultPolarity: "negative", canBePositive: false },
  bastard: { term: "bastard", baseWeight: 0.7, defaultPolarity: "negative", canBePositive: false },
  badass: { term: "badass", baseWeight: 0.4, defaultPolarity: "positive", canBePositive: true },
  af: { term: "af", baseWeight: 0.35, defaultPolarity: "emphatic", canBePositive: true }
};
var POSITIVE_PROFANITY_PHRASES = [
  /\b(?:cool|sick|clean|fast|good|great|awesome|insane|fire|dope|nice|solid)\s+as\s+(?:fuck|hell|shit)\b/i,
  /\bfuck\s+yeah\b/i,
  /\bhell\s+yeah\b/i,
  /\b(?:this|that)\s+shit\s+is\s+(?:fire|sick|clean|insane|goated|awesome|great|good|fast|working|solid)\b/i,
  /\bbadass\b/i
];
var SARCASM_PATTERNS = [
  /\b(?:oh\s+great|yeah\s+great|super\s+helpful|awesome|fantastic|love\s+that|wonderful)\b[^.!?\n]{0,40}\b(?:crash|crashed|broken|broke|error|failed|failing|again|shit|fuck|bug|500|404)\b/i,
  /\b(?:thanks|nice\s+job)\b[^.!?\n]{0,30}\b(?:breaking|broke|crashing|ruining)\b/i
];

// src/engine/modules/01c-profanityInterpreter.ts
var PRESERVE_PROFANITY_PATTERNS = [
  {
    regex: /\bdon't\s+(?:touch|break|change|modify|mess\s+with)\s+(?:the\s+)?(?:fucking\s+|damn\s+|shitty\s+)?([a-zA-Z0-9_-]+(?:\s+(?!just\b|only\b|and\b|but\b|or\b|then\b|please\b|simply\b)[a-zA-Z0-9_-]+)?)/i,
    buildConstraint: (m) => `Do not modify or break ${m[1].trim()}`
  },
  {
    regex: /\bdon't\s+(?:change|touch|break|remove)\s+(?:that|this)\s+(?:shit|crap)\b/i,
    buildConstraint: () => "Preserve the referenced component or existing behaviour"
  },
  {
    regex: /\bwithout\s+(?:destroying|wrecking|breaking|touching)\s+(?:the\s+)?(?:fucking\s+)?([^,.;\n]+)/i,
    buildConstraint: (m) => `Preserve ${m[1].trim()} and avoid breaking unrelated functionality`
  }
];
function interpretProfanity(normalized) {
  const text = normalized.normalizedText;
  const lower = text.toLowerCase();
  const tokens = lower.split(/[^a-z0-9']+/).filter(Boolean);
  const detectedSet = /* @__PURE__ */ new Set();
  let totalWeight = 0;
  let positiveMatches = 0;
  let negativeMatches = 0;
  for (const tok of tokens) {
    const entry = PROFANITY_LEXICON[tok];
    if (!entry) continue;
    detectedSet.add(entry.term);
    totalWeight += entry.baseWeight;
    if (entry.defaultPolarity === "positive") positiveMatches += 1;
    if (entry.defaultPolarity === "negative") negativeMatches += 1;
  }
  const sarcasmDetected = SARCASM_PATTERNS.some((p) => p.test(text));
  const hasPositivePhrase = !sarcasmDetected && POSITIVE_PROFANITY_PHRASES.some((p) => p.test(text));
  if (hasPositivePhrase) {
    positiveMatches += 2;
  }
  if (sarcasmDetected) {
    negativeMatches += 2;
  }
  const extractedConstraints = [];
  for (const rule of PRESERVE_PROFANITY_PATTERNS) {
    const match = text.match(rule.regex);
    if (match) {
      extractedConstraints.push(rule.buildConstraint(match));
    }
  }
  const inferredTargets = [];
  const taskHints = [];
  let scopeHint = "unspecified";
  let ambitiousCreationDetected = false;
  const adjTargetMatch = text.match(
    /\b(?:this|the|that|my)\s+(?:fucking|damn|shitty|crappy)\s+([a-zA-Z0-9_-]+)/i
  );
  if (adjTargetMatch) {
    const targetWord = adjTargetMatch[1].toLowerCase();
    if (!["shit", "crap", "thing", "stuff"].includes(targetWord)) {
      inferredTargets.push(targetWord);
    }
  }
  const hasFailureVerb = /\b(?:doesn't\s+work|not\s+working|broken|broke|crash|crashed|crashing|fix|error|fail|failing|wtf)\b/i.test(
    lower
  );
  if (hasFailureVerb && detectedSet.size > 0) {
    negativeMatches += 1;
    if (/\b(design|ui|ux|layout|css|interface|look|website)\b/i.test(lower)) {
      taskHints.push("ui_ux");
    } else {
      taskHints.push("debugging");
    }
    if (inferredTargets.length > 0 || /\bbutton|just\s+fix\b/i.test(lower)) {
      scopeHint = "localized";
    }
  }
  if (/\bmake\s+(?:this|that)\s+(?:shit|crap)\s+look\s+/i.test(lower) || /\blook\s+(?:cool|sick|insane|fire|professional)\s+as\s+(?:fuck|hell)\b/i.test(
    lower
  )) {
    if (/\b(?:website|site|webpage)\b/i.test(lower)) {
      taskHints.push("website_development");
    }
    taskHints.push("ui_ux");
    scopeHint = "broad";
  }
  if (/\b(?:build|create|make)\s+(?:some\s+)?(?:crazy|wild|insane|cool|sick)\s+(?:shit|stuff)\b/i.test(
    lower
  )) {
    ambitiousCreationDetected = true;
    taskHints.push("feature_implementation");
    scopeHint = "ambitious_unscoped";
  }
  if (/\bjust\s+fix\s+(?:the\s+)?frontend\b/i.test(lower)) {
    inferredTargets.push("frontend");
    scopeHint = "localized";
  }
  let contextuallyResolvedText = text;
  contextuallyResolvedText = contextuallyResolvedText.replace(
    /\bmake\s+(?:this|that)\s+(?:shit|crap)\s+look\b/gi,
    "make this interface look"
  ).replace(
    /\b(build|create|make)\s+(?:some\s+)?(crazy|wild|insane|cool|sick)\s+(?:shit|stuff)\b/gi,
    "$1 an ambitious $2 project"
  ).replace(/\b(is|looks|feels)\s+(?:shit|shitty|crappy|trash|ass)\b/gi, "$1 broken or low quality").replace(/\bfix\s+(?:this|that)\s+(?:shit|crap)\b/gi, "fix this issue").replace(
    /\b(cool|sick|clean|fast|good|great|insane|fire|awesome|nice)\s+as\s+(?:fuck|hell|shit)\b/gi,
    "exceptionally $1"
  ).replace(/\b(don't|do\s+not)\s+(change|touch|break|remove)\s+(?:that|this)\s+(?:shit|crap)\b/gi, "$1 $2 the referenced component").replace(/\bwtf\s+is\s+(?:this|that)\s+/gi, "inspect issues in this ").replace(
    /\b(?:fucking|fucked|fucker|fuck|shit|shitty|bullshit|bs|damn|dammit|crap|crappy|asshole|stfu|bitch|bastard)\b/gi,
    ""
  ).replace(/[ \t]+/g, " ").replace(/\s+([,.!?;:])/g, "$1").trim();
  let polarity = "neutral";
  if (positiveMatches > 0 && negativeMatches === 0) {
    polarity = "positive";
  } else if (negativeMatches > 0 && positiveMatches === 0) {
    polarity = "negative";
  } else if (positiveMatches > 0 && negativeMatches > 0) {
    polarity = "mixed";
  } else if (detectedSet.size > 0) {
    polarity = "emphatic";
  }
  const frustrationScore = polarity === "positive" ? 0 : Number(
    Math.min(
      1,
      (negativeMatches > 0 ? 0.35 : 0) + totalWeight * 0.35
    ).toFixed(2)
  );
  const emphasisBoost = Number(
    Math.min(1, detectedSet.size * 0.25 + (hasPositivePhrase ? 0.35 : 0)).toFixed(2)
  );
  return {
    detectedProfanity: Array.from(detectedSet),
    polarity,
    sarcasmDetected,
    frustrationScore,
    emphasisBoost,
    extractedConstraints,
    inferredTargets: Array.from(new Set(inferredTargets)),
    taskHints: Array.from(new Set(taskHints)),
    scopeHint,
    ambitiousCreationDetected,
    contextuallyResolvedText
  };
}

// src/engine/modules/01d-emotionalContextDetector.ts
var FRUSTRATION_WITHOUT_PROFANITY_PATTERNS = [
  /\bkeeps?\s+(?:failing|crashing|breaking|logging\s+out|hanging)\b/i,
  /\bnothing\s+works\b/i,
  /\bstill\s+(?:broken|failing|not\s+working)\b/i,
  /\bi(?:'ve|\s+have)\s+tried\s+everything\b/i,
  /\blosing\s+my\s+mind\b/i,
  /\bwhy\s+(?:does|won't|is)\s+(?:this|it)\b/i,
  /\bfor\s+hours\b/i
];
var CONSERVATIVE_INTENSITY_REGEX = /\b(?:slightly|subtle|subtly|minor|small|tiny|little|tweak|lowkey|conservative|minimal)\b/i;
var BROAD_INTENSITY_REGEX = /\b(?:completely\s+redesign|full\s+redesign|overhaul|rethink|every\s+page|across\s+the\s+app)\b/i;
var AMBITIOUS_INTENSITY_REGEX = /\b(?:best\s+looking|world[- ]class|absolutely\s+insane|expensive|next\s+level|mind[- ]blowing|insane|fire|goated|cool\s+as\s+(?:fuck|hell)|crazy\s+(?:shit|project))\b/i;
function computeNonTechCapsRatio(rawInput) {
  const words = rawInput.split(/[^A-Za-z0-9]+/).filter((w) => w.length >= 2);
  if (words.length === 0) return 0;
  let capsWords = 0;
  let eligibleWords = 0;
  for (const w of words) {
    const lower = w.toLowerCase();
    if (TECHNICAL_KEYWORDS.has(lower) || ["ui", "ux", "api", "sql", "db", "asap", "id", "url", "http", "https"].includes(
      lower
    )) {
      continue;
    }
    eligibleWords += 1;
    if (w === w.toUpperCase() && /[A-Z]/.test(w)) {
      capsWords += 1;
    }
  }
  if (eligibleWords === 0) return 0;
  return Number((capsWords / eligibleWords).toFixed(2));
}
function detectEmotionalContext(normalized, slang, profanity) {
  const text = normalized.normalizedText;
  const lower = text.toLowerCase();
  const capitalizationRatio = computeNonTechCapsRatio(normalized.rawInput);
  const highCaps = capitalizationRatio >= 0.45;
  const hasUrgencyWords = /\b(?:now|asap|immediately|urgent|urgently|right\s+now|prod\s+is\s+down|production\s+down)\b/i.test(
    lower
  ) || slang.hasUrgencySlang;
  const hasFrustrationPhrasing = FRUSTRATION_WITHOUT_PROFANITY_PATTERNS.some(
    (p) => p.test(lower)
  );
  const hasFailureSignal = /\b(?:broken|broke|crash|crashed|crashing|error|fail|failing|doesn't\s+work|not\s+working|wtf)\b/i.test(
    lower
  ) || slang.hasBrokenSlang;
  const hasPositiveSignal = profanity.polarity === "positive" || slang.isPurePraiseStatement || !hasFailureSignal && !profanity.sarcasmDetected && /\b(?:cool|awesome|fire|sick|insane|goated|expensive|amazing|love)\b/i.test(
    lower
  );
  let frustrationLevel = profanity.frustrationScore;
  if (hasFrustrationPhrasing) {
    frustrationLevel = Math.max(frustrationLevel, 0.55);
  }
  if (highCaps && hasFailureSignal && !hasPositiveSignal) {
    frustrationLevel = Math.min(1, frustrationLevel + 0.3);
  }
  if (normalized.punctuationIntensity >= 3 && hasFailureSignal) {
    frustrationLevel = Math.min(1, frustrationLevel + 0.15);
  }
  if (hasPositiveSignal && !hasFailureSignal && !profanity.sarcasmDetected) {
    frustrationLevel = 0;
  }
  frustrationLevel = Number(Math.min(1, frustrationLevel).toFixed(2));
  let urgencyLevel = 0.15;
  if (normalized.urgencySignal === "critical") urgencyLevel = 0.95;
  else if (normalized.urgencySignal === "high") urgencyLevel = 0.72;
  if (hasUrgencyWords) urgencyLevel = Math.max(urgencyLevel, 0.8);
  if (highCaps && hasUrgencyWords) urgencyLevel = Math.min(1, urgencyLevel + 0.15);
  urgencyLevel = Number(Math.min(1, urgencyLevel).toFixed(2));
  let emphasisLevel = 0.15;
  if (highCaps) emphasisLevel += 0.35;
  if (normalized.punctuationIntensity >= 2) emphasisLevel += 0.15;
  if (slang.hasEmphasisSlang) emphasisLevel += 0.25;
  if (/\b(?:absolutely|extremely|super|really|very|best)\b/i.test(lower)) {
    emphasisLevel += 0.2;
  }
  emphasisLevel = Math.min(1, emphasisLevel + profanity.emphasisBoost * 0.4);
  emphasisLevel = Number(emphasisLevel.toFixed(2));
  let emotionalTone = "Neutral";
  if (urgencyLevel >= 0.75 && !hasPositiveSignal) {
    emotionalTone = "Urgent";
  } else if (frustrationLevel >= 0.4 || profanity.sarcasmDetected) {
    emotionalTone = "Frustrated";
  } else if (hasPositiveSignal && (emphasisLevel >= 0.45 || slang.isPurePraiseStatement)) {
    emotionalTone = slang.isPurePraiseStatement ? "Excited" : "Highly Emphatic";
  } else if (emphasisLevel >= 0.5 || highCaps) {
    emotionalTone = "Highly Emphatic";
  } else if (hasPositiveSignal) {
    emotionalTone = "Excited";
  }
  let changeIntensity = "moderate";
  if (CONSERVATIVE_INTENSITY_REGEX.test(lower) || slang.hasConservativeModifier || profanity.scopeHint === "localized") {
    changeIntensity = "conservative";
  } else if (AMBITIOUS_INTENSITY_REGEX.test(lower) || slang.hasAmbitiousSlang || profanity.ambitiousCreationDetected) {
    changeIntensity = "ambitious";
  } else if (BROAD_INTENSITY_REGEX.test(lower) || profanity.scopeHint === "broad") {
    changeIntensity = "broad";
  }
  const isUrgentFixCommand = /\bfix\b/i.test(lower) && (hasUrgencyWords || profanity.detectedProfanity.length > 0);
  const isUrgentFixLocalized = (hasFailureSignal || isUrgentFixCommand) && (urgencyLevel >= 0.7 || frustrationLevel >= 0.4);
  if (isUrgentFixLocalized && changeIntensity === "moderate") {
    changeIntensity = "conservative";
  }
  return {
    emotionalTone,
    frustrationLevel,
    urgencyLevel,
    emphasisLevel,
    changeIntensity,
    isUrgentFixLocalized,
    capitalizationRatio
  };
}

// src/engine/modules/02-intentExtractor.ts
var CONSTRAINT_REGEX = /\b(without\s+[^,.;\n]+|don't\s+[^,.;\n]+|do\s+not\s+[^,.;\n]+|never\s+[^,.;\n]+|no\s+(?:new|external|breaking)\s+[^,.;\n]+|keep\s+[^,.;\n]+?\s+working|preserve\s+[^,.;\n]+|must\s+(?:not\s+)?[^,.;\n]+)\b/gi;
var EXISTING_REF_REGEX = /\b(existing\s+[a-zA-Z0-9_-]+(?:\s+[a-zA-Z0-9_-]+)?|current\s+[a-zA-Z0-9_-]+(?:\s+[a-zA-Z0-9_-]+)?|working\s+[a-zA-Z0-9_-]+)\b/gi;
var OUTCOME_PATTERNS = [
  {
    pattern: /\bmore\s+professional\b/i,
    label: "Professional, polished visual presentation"
  },
  {
    pattern: /\b(?:expensive|high[- ]craft)\b/i,
    label: "Refined, high-craft visual design with strong hierarchy and spacing"
  },
  {
    pattern: /\b(?:insane|fire|sick|goated)\b/i,
    label: "Standout visual polish and high-quality execution"
  },
  {
    pattern: /\bfast\s+and\s+responsive\b|\bsnappy\b/i,
    label: "Fast, responsive interaction without visible lag"
  },
  {
    pattern: /\bresponsive\b|\bon\s+mobile\b/i,
    label: "Clean responsive layout across desktop and mobile viewports"
  },
  {
    pattern: /\bclean(?:er)?\b/i,
    label: "Clean, uncluttered structure and visual clarity"
  },
  {
    pattern: /\bstabilit|\breliab|\bstop\s+crashing|\bkeep\s+getting\s+logged\s+out/i,
    label: "Stable, predictable runtime behaviour without unexpected failures"
  },
  {
    pattern: /\bperformance\b|\blatency\b|\bcpu\s+spikes|\blag/i,
    label: "Reduced latency and resource overhead under load"
  }
];
function capitalizeFirst(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
function uniqueStrings(items) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}
function stripConversationalFillers(text) {
  return text.replace(/^(?:hey|hi|yo|bro|bruh|ngl|tbh|fr|ok\s+so\s+basically|ok\s+so|so)\b[,\s]*/gi, "").replace(/\b(?:bro|bruh|ngl|tbh)\b[,\s]*/gi, " ").replace(/[ \t]+/g, " ").trim();
}
function refineClauseToObjective(clause, slang) {
  const trimmed = stripConversationalFillers(clause).replace(/^(?:but|yet|however|then)\s+/i, "").replace(/^(please|kindly|can you|could you|i need you to|i want to|help me|just)\s+/i, "").replace(/[.!?]+$/g, "").trim();
  if (!trimmed) return "";
  if (slang?.isPurePraiseStatement) {
    return `Preserve and build upon the existing praised behaviour (${trimmed})`;
  }
  if (/^make\s+(?:my\s+|the\s+|this\s+)?website\s+look\s+(?:more\s+)?professional$/i.test(trimmed)) {
    return "Improve the website visual design and layout for a more professional appearance";
  }
  const insaneDesignMatch = trimmed.match(
    /^make\s+(?:my\s+|the\s+|this\s+)?(website|site|ui|interface|design)\s+look\s+(?:absolutely\s+)?(?:insane|fire|sick|goated|expensive|exceptionally\s+cool)$/i
  );
  if (insaneDesignMatch) {
    const noun = /website|site/i.test(insaneDesignMatch[1]) ? "website" : "interface";
    return `Significantly elevate the visual quality, layout polish, and design craft of the ${noun}`;
  }
  if (/^(?:inspect\s+and\s+fix\s+this\s+design|fix\s+(?:this\s+)?design)$/i.test(trimmed)) {
    return "Inspect and fix visual, layout, and usability defects in the design";
  }
  if (/^add\s+animations?$/i.test(trimmed)) {
    return "Add smooth, purposeful UI animations";
  }
  if (/^fix\s+(?:the\s+)?(auth|authentication)$/i.test(trimmed)) {
    return "Diagnose and fix authentication behaviour";
  }
  if (/^make\s+(?:it|this)\s+better$/i.test(trimmed)) {
    return "Improve the quality, structure, and usability of the target code or interface";
  }
  if (/^make\s+(?:it|this)\s+faster$/i.test(trimmed)) {
    return "Identify bottlenecks and improve speed/performance of the target workflow";
  }
  return capitalizeFirst(trimmed);
}
function splitClauses(text) {
  return text.split(/(?:\n+|;\s*|\.\s+|\s+and\s+also\s+|\s+and\s+then\s+|\s+also\s+|\s+plus\s+|,\s+(?:and\s+)?|\s+and\s+)/i).map((s) => s.trim()).filter((s) => s.length > 0);
}
function extractIntent(normalized, injectedContext, slang, profanity) {
  const workingSource = profanity?.contextuallyResolvedText ?? normalized.cleanWorkingText;
  const working = stripConversationalFillers(workingSource);
  const rawConstraints = working.match(CONSTRAINT_REGEX) ?? [];
  const formattedConstraints = rawConstraints.map((c) => {
    const clean = c.trim().replace(
      /\s+just\s+(?:fix|update|change|improve|refactor|make|add|do|focus|work|keep|leave)\b.*$/i,
      ""
    ).trim();
    if (/^without\s+/i.test(clean)) {
      return `Avoid ${clean.replace(/^without\s+/i, "")}`;
    }
    if (/^don't\s+/i.test(clean) || /^do\s+not\s+/i.test(clean)) {
      return `Do not ${clean.replace(/^(?:don't|do\s+not)\s+/i, "")}`;
    }
    if (/^keep\s+/i.test(clean)) {
      return `Preserve ${clean.replace(/^keep\s+/i, "")}`;
    }
    return capitalizeFirst(clean);
  });
  if (profanity?.extractedConstraints.length) {
    formattedConstraints.push(...profanity.extractedConstraints);
  }
  if (injectedContext?.constraints.length) {
    formattedConstraints.push(...injectedContext.constraints);
  }
  const existingRefs = uniqueStrings([
    ...working.match(EXISTING_REF_REGEX) ?? []
  ]);
  const desiredOutcomes = [];
  if (!slang?.isPurePraiseStatement) {
    for (const entry of OUTCOME_PATTERNS) {
      if (entry.pattern.test(working) || entry.pattern.test(normalized.normalizedText)) {
        desiredOutcomes.push(entry.label);
      }
    }
  }
  const technicalKeywords = [];
  const tokens = working.toLowerCase().split(/[^a-z0-9.+_-]+/).filter(Boolean);
  for (const tok of tokens) {
    if (TECHNICAL_KEYWORDS.has(tok)) {
      technicalKeywords.push(tok);
    }
  }
  for (const preserved of Object.values(normalized.preservedTokens)) {
    if (!preserved.startsWith("```") && !/[/.]/.test(preserved)) {
      technicalKeywords.push(preserved.replace(/^`|`$/g, ""));
    }
  }
  if (injectedContext?.techStack.length) {
    technicalKeywords.push(...injectedContext.techStack);
  }
  const targets = uniqueStrings([
    ...injectedContext?.targetFiles ?? [],
    ...Object.values(normalized.preservedTokens).filter(
      (val) => /[/.]/.test(val)
    ),
    ...profanity?.inferredTargets ?? [],
    ...normalized.painTargets
  ]);
  const objectiveFriendlyText = working.replace(/\bbut\s+(?:keep|don't|do\s+not|without)\s+[^.;\n]+/gi, "").replace(/\bwithout\s+[^,.;\n]+/gi, "").replace(/\bdon't\s+(?:touch|change|break|modify)\s+[^,.;\n]+?(?=\s+just\b|[.;,\n]|$)/gi, "");
  const rawClauses = splitClauses(objectiveFriendlyText).map((c) => c.trim()).filter(
    (c) => c.length > 2 && !/^(?:honestly|candidly|to be honest|with an unknown root cause|as a high priority|please|idk)$/i.test(
      c
    )
  );
  const refinedObjectives = uniqueStrings(
    rawClauses.map((clause) => refineClauseToObjective(clause, slang)).filter((c) => c.length > 0)
  );
  const actionableFirst = [...refinedObjectives].sort((a, b) => {
    const aAction = /\b(fix|diagnose|improve|add|build|create|refactor|optimize|elevate|inspect|update|write|design)\b/i.test(a) ? 0 : 1;
    const bAction = /\b(fix|diagnose|improve|add|build|create|refactor|optimize|elevate|inspect|update|write|design)\b/i.test(b) ? 0 : 1;
    return aAction - bAction;
  });
  const primaryObjective = actionableFirst[0] ?? capitalizeFirst(normalized.normalizedText.slice(0, 140));
  const secondaryObjectives = actionableFirst.slice(1);
  const explicitRequirements = uniqueStrings([
    primaryObjective,
    ...secondaryObjectives
  ]);
  const requestedChanges = uniqueStrings(
    actionableFirst.filter(
      (item) => /\b(add|fix|improve|update|refactor|optimize|remove|build|create|implement|design|diagnose|redesign|document|test|write|elevate|inspect)\b/i.test(
        item
      )
    )
  );
  const hasExplicitAction = requestedChanges.length > 0;
  return {
    extractedIntent: {
      primaryObjective,
      secondaryObjectives,
      explicitRequirements,
      constraints: uniqueStrings(formattedConstraints),
      desiredOutcomes: uniqueStrings(desiredOutcomes),
      existingFunctionalityRefs: existingRefs,
      technicalKeywords: uniqueStrings(technicalKeywords),
      requestedChanges: requestedChanges.length > 0 ? requestedChanges : [primaryObjective]
    },
    targets,
    hasExplicitAction
  };
}

// src/engine/dictionaries/tasks.ts
var TASK_DEFINITIONS = [
  {
    category: "website_development",
    label: "Website Development",
    keywords: [
      { term: "website", weight: 4 },
      { term: "site", weight: 3 },
      { term: "webpage", weight: 4 },
      { term: "landing page", weight: 4 },
      { term: "portfolio", weight: 3.5 },
      { term: "homepage", weight: 3.5 },
      { term: "html", weight: 2.5 },
      { term: "css", weight: 2 },
      { term: "seo", weight: 3 },
      { term: "responsive", weight: 2.5 },
      { term: "navbar", weight: 2.5 },
      { term: "footer", weight: 2.5 },
      { term: "hero", weight: 2 },
      { term: "blog", weight: 2.5 }
    ],
    contextExpansions: [
      "Implement a responsive layout that adapts cleanly across desktop, tablet, and mobile viewports.",
      "Structure clear navigation, logical section hierarchy, and scannable typography.",
      "Follow semantic HTML and baseline accessibility standards (keyboard navigation, contrast, labels, ARIA where needed).",
      "Organize styles and UI sections into reusable, maintainable components.",
      "Optimize asset loading and rendering performance without layout shift.",
      "Provide clear hover, focus, active, and empty/error states for interactive elements."
    ],
    verificationCriteria: [
      "Verify responsive rendering across desktop and mobile viewport widths without horizontal overflow.",
      "Confirm keyboard navigation, focus visibility, and interactive states work as expected."
    ]
  },
  {
    category: "app_development",
    label: "Application Development",
    keywords: [
      { term: "app", weight: 3.5 },
      { term: "application", weight: 4 },
      { term: "webapp", weight: 4 },
      { term: "dashboard", weight: 3 },
      { term: "saas", weight: 3.5 },
      { term: "cli", weight: 3 },
      { term: "desktop", weight: 2.5 },
      { term: "mobile app", weight: 4 },
      { term: "backend", weight: 2.5 },
      { term: "frontend", weight: 2.5 },
      { term: "full stack", weight: 3.5 },
      { term: "crud", weight: 3 },
      { term: "database", weight: 2 }
    ],
    contextExpansions: [
      "Define clear state management, data flow, and boundary interfaces between UI and logic.",
      "Handle loading, empty, and error states gracefully across user workflows.",
      "Validate inputs and handle failure paths without silent crashes."
    ],
    verificationCriteria: [
      "Verify core user flows end-to-end, including validation and error-handling paths.",
      "Confirm state persistence and edge-case behaviour remain consistent."
    ]
  },
  {
    category: "ui_ux",
    label: "UI/UX Design",
    keywords: [
      { term: "ui", weight: 3.5 },
      { term: "ux", weight: 3.5 },
      { term: "design", weight: 3 },
      { term: "layout", weight: 3 },
      { term: "animations", weight: 3 },
      { term: "animation", weight: 3 },
      { term: "typography", weight: 3 },
      { term: "spacing", weight: 2.5 },
      { term: "dark mode", weight: 3 },
      { term: "theme", weight: 2.5 },
      { term: "cards", weight: 2 },
      { term: "overlap", weight: 2.5 },
      { term: "overlaps", weight: 2.5 },
      { term: "professional", weight: 2.5 },
      { term: "look", weight: 1.5 },
      { term: "clean", weight: 1.5 },
      { term: "visual", weight: 2.5 }
    ],
    contextExpansions: [
      "Establish strong visual hierarchy, consistent spacing, and readable typography.",
      "Keep animations subtle and hardware-accelerated, respecting reduced-motion preferences.",
      "Ensure interactive affordances, contrast ratios, and responsive alignment hold across screen sizes."
    ],
    verificationCriteria: [
      "Inspect alignment, spacing, contrast, and text wrapping across mobile and desktop viewports.",
      "Verify interactive transitions remain smooth and accessible."
    ]
  },
  {
    category: "debugging",
    label: "Debugging",
    keywords: [
      { term: "fix", weight: 3 },
      { term: "bug", weight: 4 },
      { term: "broken", weight: 3.5 },
      { term: "crash", weight: 4 },
      { term: "crashes", weight: 4 },
      { term: "crashing", weight: 4 },
      { term: "error", weight: 3.5 },
      { term: "exception", weight: 4 },
      { term: "fail", weight: 3 },
      { term: "failing", weight: 3.5 },
      { term: "fails", weight: 3.5 },
      { term: "debug", weight: 4 },
      { term: "issue", weight: 2.5 },
      { term: "logged out", weight: 3.5 },
      { term: "undefined", weight: 3 },
      { term: "null", weight: 2.5 },
      { term: "500", weight: 3 },
      { term: "404", weight: 3 },
      { term: "not working", weight: 3.5 },
      { term: "doesn't work", weight: 3.5 },
      { term: "won't", weight: 2 }
    ],
    contextExpansions: [
      "Inspect the relevant implementation and trace the failing execution path before making edits.",
      "Identify the root cause and briefly explain the underlying problem before patching.",
      "Implement the smallest appropriate fix that resolves the defect without masking symptoms.",
      "Avoid unrelated modifications to working code outside the failing path.",
      "Verify the correction against the failing scenario and existing tests."
    ],
    verificationCriteria: [
      "Reproduce or trace the failing scenario and verify the fix resolves it cleanly.",
      "Confirm existing tests and adjacent functionality continue to pass without regressions."
    ]
  },
  {
    category: "code_optimization",
    label: "Code Optimization",
    keywords: [
      { term: "optimize", weight: 4 },
      { term: "optimization", weight: 4 },
      { term: "performance", weight: 4 },
      { term: "slow", weight: 3.5 },
      { term: "lag", weight: 3.5 },
      { term: "lags", weight: 3.5 },
      { term: "latency", weight: 3.5 },
      { term: "cpu", weight: 3 },
      { term: "memory", weight: 3 },
      { term: "leak", weight: 3.5 },
      { term: "bottleneck", weight: 4 },
      { term: "speed up", weight: 3.5 },
      { term: "faster", weight: 3 },
      { term: "snappy", weight: 2.5 },
      { term: "spikes", weight: 3 }
    ],
    contextExpansions: [
      "Profile or inspect the hot path to pinpoint the actual bottleneck before optimizing.",
      "Preserve existing functional behaviour and output contracts while improving efficiency.",
      "Avoid premature or overly complex abstractions that hurt maintainability."
    ],
    verificationCriteria: [
      "Verify measurable improvement on the target workload (latency, CPU, memory, or render responsiveness).",
      "Confirm functional outputs and existing edge cases remain unchanged."
    ]
  },
  {
    category: "refactoring",
    label: "Refactoring",
    keywords: [
      { term: "refactor", weight: 4.5 },
      { term: "clean up", weight: 3.5 },
      { term: "cleanup", weight: 3.5 },
      { term: "restructure", weight: 4 },
      { term: "modularize", weight: 4 },
      { term: "decouple", weight: 4 },
      { term: "simplify", weight: 3 },
      { term: "spaghetti", weight: 3.5 },
      { term: "technical debt", weight: 4 },
      { term: "reorganize", weight: 3.5 }
    ],
    contextExpansions: [
      "Inspect existing interfaces, callers, and dependencies before restructuring code.",
      "Preserve external contracts and observable behaviour throughout the refactor.",
      "Keep changes modular, incremental, and easy to review."
    ],
    verificationCriteria: [
      "Confirm type checks, linters, and existing test suites pass with identical external behaviour."
    ]
  },
  {
    category: "feature_implementation",
    label: "Feature Implementation",
    keywords: [
      { term: "add", weight: 2.5 },
      { term: "implement", weight: 3.5 },
      { term: "create", weight: 2.5 },
      { term: "build", weight: 2.5 },
      { term: "feature", weight: 4 },
      { term: "support", weight: 2.5 },
      { term: "integrate", weight: 3 },
      { term: "integration", weight: 3 },
      { term: "enable", weight: 2 },
      { term: "toggle", weight: 2.5 },
      { term: "export", weight: 2.5 },
      { term: "filter", weight: 2 },
      { term: "search", weight: 2 },
      { term: "authentication", weight: 2.5 }
    ],
    contextExpansions: [
      "Integrate cleanly with existing project patterns, types, and module boundaries.",
      "Account for edge cases, invalid inputs, and state persistence if applicable."
    ],
    verificationCriteria: [
      "Verify the new feature meets all stated requirements and handles boundary/error inputs.",
      "Run relevant unit or integration checks to confirm no regressions were introduced."
    ]
  },
  {
    category: "documentation",
    label: "Documentation",
    keywords: [
      { term: "document", weight: 4 },
      { term: "documentation", weight: 4.5 },
      { term: "readme", weight: 4.5 },
      { term: "guide", weight: 3 },
      { term: "changelog", weight: 4 },
      { term: "docstring", weight: 4 },
      { term: "docstrings", weight: 4 },
      { term: "comments", weight: 3 },
      { term: "explain", weight: 3 },
      { term: "architecture doc", weight: 4 }
    ],
    contextExpansions: [
      "Verify every documented API, file path, flag, and behaviour against the actual codebase.",
      "Structure documentation with clear headings, concise examples, and accurate prerequisites."
    ],
    verificationCriteria: [
      "Confirm all commands, file references, and examples in the documentation match the current implementation."
    ]
  },
  {
    category: "research",
    label: "Research & Investigation",
    keywords: [
      { term: "research", weight: 4.5 },
      { term: "compare", weight: 3.5 },
      { term: "comparison", weight: 3.5 },
      { term: "evaluate", weight: 3.5 },
      { term: "investigate", weight: 3.5 },
      { term: "tradeoffs", weight: 4 },
      { term: "trade-offs", weight: 4 },
      { term: "pros and cons", weight: 4 },
      { term: "which is better", weight: 3.5 },
      { term: "benchmark", weight: 3 },
      { term: "analyze", weight: 3 }
    ],
    contextExpansions: [
      "Compare options across concrete criteria (complexity, maintainability, performance, constraints).",
      "Distinguish verified facts from assumptions and clearly state open unknowns."
    ],
    verificationCriteria: [
      "Ensure recommendations are backed by clear reasoning and directly address the stated constraints."
    ]
  },
  {
    category: "general_programming",
    label: "General Programming",
    keywords: [
      { term: "script", weight: 3.5 },
      { term: "function", weight: 3 },
      { term: "algorithm", weight: 4 },
      { term: "class", weight: 2.5 },
      { term: "module", weight: 2.5 },
      { term: "parser", weight: 3.5 },
      { term: "test", weight: 3 },
      { term: "tests", weight: 3 },
      { term: "unit test", weight: 4 },
      { term: "regex", weight: 3.5 },
      { term: "data structure", weight: 4 },
      { term: "python", weight: 2 },
      { term: "typescript", weight: 2 },
      { term: "rust", weight: 2 }
    ],
    contextExpansions: [
      "Write clean, typed, modular code with explicit handling of edge cases and invalid inputs.",
      "Follow the repository or language conventions without introducing unnecessary dependencies."
    ],
    verificationCriteria: [
      "Verify correctness with representative inputs, boundary cases, and automated tests."
    ]
  },
  {
    category: "hardware_embedded",
    label: "Hardware & Embedded Systems",
    keywords: [
      { term: "embedded", weight: 4.5 },
      { term: "firmware", weight: 4.5 },
      { term: "microcontroller", weight: 4.5 },
      { term: "arduino", weight: 4 },
      { term: "esp32", weight: 4.5 },
      { term: "stm32", weight: 4.5 },
      { term: "rp2040", weight: 4.5 },
      { term: "gpio", weight: 4 },
      { term: "i2c", weight: 4 },
      { term: "spi", weight: 4 },
      { term: "uart", weight: 4 },
      { term: "pwm", weight: 4 },
      { term: "interrupt", weight: 3.5 },
      { term: "isr", weight: 4 },
      { term: "pcb", weight: 4 },
      { term: "pinout", weight: 4 },
      { term: "rtos", weight: 4 },
      { term: "hardware", weight: 3.5 }
    ],
    contextExpansions: [
      "Account for hardware constraints: pin assignments, voltage/logic levels, memory footprint, and interrupt safety.",
      "Avoid blocking delays inside critical loops or interrupt service routines.",
      "Specify communication protocol parameters (baud rate, bus address, pull-ups, timing tolerances)."
    ],
    verificationCriteria: [
      "Verify pin mappings, timing budgets, error recovery on bus faults, and compile cleanly for the target MCU."
    ]
  },
  {
    category: "robotics_engineering",
    label: "Robotics & Engineering",
    keywords: [
      { term: "robot", weight: 4.5 },
      { term: "robotics", weight: 4.5 },
      { term: "ros", weight: 4.5 },
      { term: "ros2", weight: 4.5 },
      { term: "gazebo", weight: 4 },
      { term: "urdf", weight: 4.5 },
      { term: "slam", weight: 4.5 },
      { term: "lidar", weight: 4 },
      { term: "imu", weight: 4 },
      { term: "pid", weight: 4 },
      { term: "kinematics", weight: 4.5 },
      { term: "odometry", weight: 4.5 },
      { term: "servo", weight: 3.5 },
      { term: "stepper", weight: 3.5 },
      { term: "actuator", weight: 4 },
      { term: "motor", weight: 3.5 },
      { term: "control loop", weight: 4.5 },
      { term: "trajectory", weight: 4 }
    ],
    contextExpansions: [
      "Define the overall system architecture separating mechanical, electrical, control, and software layers.",
      "Specify mechanical constraints (kinematics, payload, mounting, and actuator tolerances).",
      "Specify electronics, sensor interfaces, and power distribution/budget requirements.",
      "Define control system behaviour (loop frequency, coordinate frames, SI units, feedback stabilization).",
      "Structure modular software architecture separating estimation/perception, planning, and actuation.",
      "Include safety considerations: emergency stop handling, boundary clamping, and sensor-loss watchdogs."
    ],
    verificationCriteria: [
      "Verify control stability, unit consistency, boundary clamping, and simulation or bench-test behaviour."
    ]
  },
  {
    category: "creative_tasks",
    label: "Creative Tasks",
    keywords: [
      { term: "story", weight: 4 },
      { term: "write a", weight: 2.5 },
      { term: "copywriting", weight: 4 },
      { term: "tagline", weight: 4 },
      { term: "slogan", weight: 4 },
      { term: "brainstorm", weight: 4 },
      { term: "ideas", weight: 3 },
      { term: "naming", weight: 3.5 },
      { term: "brand", weight: 3 },
      { term: "poem", weight: 4 },
      { term: "scriptwriting", weight: 4 },
      { term: "creative", weight: 3.5 }
    ],
    contextExpansions: [
      "Clarify target audience, tone, format constraints, and desired length.",
      "Provide focused, original options without generic filler."
    ],
    verificationCriteria: [
      "Check that tone, format, and constraints match the requested creative direction."
    ]
  },
  {
    category: "general_instructions",
    label: "General Instructions",
    keywords: [
      { term: "help", weight: 1 },
      { term: "plan", weight: 2.5 },
      { term: "checklist", weight: 3 },
      { term: "workflow", weight: 2.5 },
      { term: "steps", weight: 2 },
      { term: "organize", weight: 2.5 }
    ],
    contextExpansions: [
      "Inspect available context and clarify missing details before executing irreversible actions.",
      "Break work into clear, verifiable steps."
    ],
    verificationCriteria: [
      "Confirm all requested deliverables are complete and clearly summarized."
    ]
  },
  {
    category: "security",
    label: "Security Improvements",
    keywords: [
      { term: "security", weight: 4.5 },
      { term: "vulnerability", weight: 4.5 },
      { term: "xss", weight: 4.5 },
      { term: "csrf", weight: 4.5 },
      { term: "sql injection", weight: 4.5 },
      { term: "sanitize", weight: 4 },
      { term: "rate limit", weight: 4 },
      { term: "rbac", weight: 3.5 },
      { term: "permissions", weight: 3 },
      { term: "encrypt", weight: 4 },
      { term: "harden", weight: 4 }
    ],
    contextExpansions: [
      "Validate and sanitize untrusted inputs at boundaries and verify authorization checks on affected paths.",
      "Avoid introducing breaking auth contract changes or leaking secrets in logs or error messages."
    ],
    verificationCriteria: [
      "Verify negative and unauthorized test cases fail safely alongside happy-path checks."
    ]
  },
  {
    category: "testing",
    label: "Testing & Verification",
    keywords: [
      { term: "unit test", weight: 4.5 },
      { term: "unit tests", weight: 4.5 },
      { term: "integration test", weight: 4.5 },
      { term: "e2e", weight: 4 },
      { term: "vitest", weight: 4 },
      { term: "jest", weight: 4 },
      { term: "playwright", weight: 4 },
      { term: "pytest", weight: 4 },
      { term: "coverage", weight: 3.5 },
      { term: "regression test", weight: 4 }
    ],
    contextExpansions: [
      "Cover boundary conditions, failure paths, and regression cases alongside happy paths.",
      "Keep tests deterministic, isolated, and aligned with existing suite conventions."
    ],
    verificationCriteria: [
      "Run the full relevant test suite and confirm zero skipped or relaxed assertions."
    ]
  }
];
var TASK_DEFINITION_MAP = Object.fromEntries(TASK_DEFINITIONS.map((def) => [def.category, def]));

// src/engine/modules/03-taskClassifier.ts
function escapeRegex(term) {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function classifyTask(normalized, intent, profanity) {
  const haystack = `${normalized.cleanWorkingText} ${profanity?.contextuallyResolvedText ?? ""} ${intent.extractedIntent.technicalKeywords.join(" ")}`.toLowerCase();
  const scores = {};
  const ranked = [];
  for (const def of TASK_DEFINITIONS) {
    let score = 0;
    for (const kw of def.keywords) {
      const pattern = new RegExp(`\\b${escapeRegex(kw.term)}\\b`, "i");
      if (pattern.test(haystack)) {
        score += kw.weight;
      }
    }
    if (profanity?.taskHints.includes(def.category)) {
      score += 3;
    }
    if (score > 0) {
      scores[def.category] = Number(score.toFixed(2));
      ranked.push({ category: def.category, score });
    }
  }
  ranked.sort((a, b) => b.score - a.score);
  if (ranked.length === 0) {
    return {
      primary: "general_instructions",
      categories: ["general_instructions"],
      confidence: 0.35,
      scores: { general_instructions: 1 }
    };
  }
  const primary = ranked[0].category;
  const topScore = ranked[0].score;
  const categories = [primary];
  for (let i = 1; i < ranked.length && categories.length < 4; i++) {
    const candidate = ranked[i];
    if (candidate.score >= Math.max(3, topScore * 0.45)) {
      categories.push(candidate.category);
    }
  }
  const secondary = categories[1];
  const confidence = Number(
    Math.min(0.96, 0.42 + topScore / 14).toFixed(2)
  );
  return {
    primary,
    secondary,
    categories,
    confidence,
    scores
  };
}

// src/engine/modules/04-contextExpander.ts
function makeId(prefix, index) {
  return `${prefix}-${index + 1}`;
}
function expandContext(normalized, intent, classification, config) {
  const addedRequirements = [];
  const nonFunctionalRequirements = [];
  const errorHandlingGuidance = [];
  const completionConditions = [];
  const preservationConstraints = [];
  const verificationSteps = [];
  const projectContextNotes = [];
  const lower = normalized.cleanWorkingText.toLowerCase();
  const categories = classification.categories;
  const isDashboard = /\bdashboard\b/i.test(lower);
  const isPortfolio = /\bportfolio\b/i.test(lower);
  const maxPerCategory = config.mode === "quick" ? 2 : config.mode === "detailed" ? 4 : 6;
  const seenReq = /* @__PURE__ */ new Set();
  const seenVerify = /* @__PURE__ */ new Set();
  const pushExpanded = (text, source) => {
    const key = text.toLowerCase();
    if (seenReq.has(key)) return;
    seenReq.add(key);
    addedRequirements.push({
      id: makeId("exp", addedRequirements.length),
      text,
      provenance: "inferred",
      sourceFragment: source
    });
  };
  for (const category of categories.slice(0, 2)) {
    const def = TASK_DEFINITION_MAP[category];
    if (!def) continue;
    for (const item of def.contextExpansions.slice(0, maxPerCategory)) {
      pushExpanded(item, category);
    }
    const verifyLimit = config.mode === "quick" ? 1 : 2;
    for (const check of def.verificationCriteria.slice(0, verifyLimit)) {
      const key = check.toLowerCase();
      if (!seenVerify.has(key)) {
        seenVerify.add(key);
        verificationSteps.push({
          id: makeId("ver", verificationSteps.length),
          text: check,
          provenance: "inferred",
          sourceFragment: category
        });
      }
    }
  }
  if (isDashboard) {
    pushExpanded(
      "Structure layout with clear navigation, modular cards/widgets, and scannable data presentation.",
      "dashboard"
    );
    pushExpanded(
      "Support clear interactive states (loading, empty, error, filter/selection feedback) without visual clutter.",
      "dashboard"
    );
  }
  if (isPortfolio) {
    pushExpanded(
      "Include clear navigation structure and a structured project showcase section without inventing personal history.",
      "portfolio"
    );
  }
  const isWebOrUi = categories.includes("website_development") || categories.includes("ui_ux") || categories.includes("app_development");
  if (config.mode !== "quick" || config.personality === "extremely_detailed") {
    if (isWebOrUi) {
      nonFunctionalRequirements.push({
        id: makeId("nfr", nonFunctionalRequirements.length),
        text: "Responsiveness & mobile compatibility: ensure clean layout adaptation across desktop, tablet, and mobile screens.",
        provenance: "inferred"
      });
      nonFunctionalRequirements.push({
        id: makeId("nfr", nonFunctionalRequirements.length),
        text: "Accessibility: preserve keyboard navigation, visible focus states, semantic landmarks, and sufficient contrast.",
        provenance: "inferred"
      });
    }
    if (categories.includes("code_optimization") || isWebOrUi || config.mode === "extreme") {
      nonFunctionalRequirements.push({
        id: makeId("nfr", nonFunctionalRequirements.length),
        text: "Performance & maintainability: avoid unnecessary re-renders, blocking work, or duplicated logic.",
        provenance: "inferred"
      });
    }
  }
  const needsErrorHandling = categories.includes("debugging") || categories.includes("app_development") || categories.includes("feature_implementation") || categories.includes("general_programming") || categories.includes("hardware_embedded") || categories.includes("robotics_engineering");
  if (needsErrorHandling && (config.mode !== "quick" || config.personality === "extremely_detailed")) {
    errorHandlingGuidance.push({
      id: makeId("err", errorHandlingGuidance.length),
      text: "Validate boundary inputs and handle failure paths explicitly with clear, recoverable error states instead of silent failures.",
      provenance: "inferred"
    });
    if (config.mode === "extreme") {
      errorHandlingGuidance.push({
        id: makeId("err", errorHandlingGuidance.length),
        text: "Ensure asynchronous or external operations handle timeouts, null/empty payloads, and partial failures safely.",
        provenance: "inferred"
      });
    }
  }
  completionConditions.push({
    id: makeId("done", completionConditions.length),
    text: "All explicit requirements are implemented and verified without breaking existing behaviour.",
    provenance: "inferred"
  });
  if (config.mode === "extreme" || config.personality === "aggressive_execution") {
    completionConditions.push({
      id: makeId("done", completionConditions.length),
      text: "Type checking, relevant tests, and edge-case verification pass with any unresolved items explicitly reported.",
      provenance: "inferred"
    });
  }
  const ctx = config.injectedContext;
  if (ctx.techStack.length > 0) {
    projectContextNotes.push(`Target stack: ${ctx.techStack.join(", ")}.`);
  } else if (intent.extractedIntent.technicalKeywords.length > 0) {
    projectContextNotes.push(
      `Detected technical terms: ${intent.extractedIntent.technicalKeywords.join(", ")}.`
    );
  }
  if (ctx.targetFiles.length > 0) {
    projectContextNotes.push(`Target files/paths: ${ctx.targetFiles.join(", ")}.`);
  }
  if (ctx.additionalNotes.trim()) {
    projectContextNotes.push(`Project notes: ${ctx.additionalNotes.trim()}`);
  }
  const hasInjectedContext = ctx.techStack.length > 0 || ctx.targetFiles.length > 0 || ctx.constraints.length > 0 || ctx.additionalNotes.trim().length > 0;
  const rawWordCount = normalized.rawInput.trim().split(/\s+/).filter(Boolean).length;
  const isLowSpecificity = intent.extractedIntent.technicalKeywords.length === 0 && intent.targets.length === 0 && rawWordCount <= 12;
  const zeroContextActive = config.zeroContextMode || !hasInjectedContext && isLowSpecificity;
  if (zeroContextActive) {
    projectContextNotes.push(
      "Minimal technical context was provided; inspect the existing repository structure, package manifests, and conventions before implementing changes."
    );
  }
  const explicitCompleteRewrite = /\b(?:complete(?:ly)?\s+rewrite|rewrite\s+(?:this|it|everything)\s+from\s+scratch|start\s+from\s+scratch|build\s+from\s+scratch)\b/i.test(
    normalized.rawInput
  ) && intent.extractedIntent.existingFunctionalityRefs.length === 0;
  const hasPreservationLanguage = intent.extractedIntent.existingFunctionalityRefs.length > 0 || intent.extractedIntent.constraints.some((c) => /preserve|avoid|do not/i.test(c));
  const shouldEnforcePreservation = hasPreservationLanguage || (config.dontBreakMyShit || config.personality === "minimal_changes") && !explicitCompleteRewrite;
  if (shouldEnforcePreservation) {
    preservationConstraints.push({
      id: makeId("pres", preservationConstraints.length),
      text: "Inspect the existing project structure, architecture, and relevant dependencies before modifying any code.",
      provenance: config.dontBreakMyShit ? "inferred" : "explicit"
    });
    preservationConstraints.push({
      id: makeId("pres", preservationConstraints.length),
      text: "Preserve existing working functionality, public contracts, and project conventions.",
      provenance: config.dontBreakMyShit ? "inferred" : "explicit"
    });
    preservationConstraints.push({
      id: makeId("pres", preservationConstraints.length),
      text: "Avoid unnecessary rewrites, unrelated changes, or unrequested dependencies.",
      provenance: "inferred"
    });
    const mentionsFrontendOnly = /\bfrontend\b/i.test(lower) && !/\bbackend\b/i.test(lower) ? true : isWebOrUi && /\b(ui|css|layout|card|button)\b/i.test(lower);
    const mentionsBackendOnly = /\bbackend\b|\bapi\b|\bdatabase\b|\bsql\b/i.test(lower) && !/\bfrontend\b|\bui\b/i.test(lower);
    if (mentionsFrontendOnly) {
      preservationConstraints.push({
        id: makeId("pres", preservationConstraints.length),
        text: "Keep changes scoped to the frontend/UI layer and avoid modifying unrelated backend endpoints or data schemas.",
        provenance: "inferred"
      });
    } else if (mentionsBackendOnly) {
      preservationConstraints.push({
        id: makeId("pres", preservationConstraints.length),
        text: "Preserve existing API contracts and avoid breaking frontend consumers or unrelated modules.",
        provenance: "inferred"
      });
    }
    if (config.mode !== "quick" || config.personality === "minimal_changes") {
      preservationConstraints.push({
        id: makeId("pres", preservationConstraints.length),
        text: "Check for regressions, run relevant tests, and explicitly report anything that remains unresolved.",
        provenance: "inferred"
      });
    }
  }
  if (intent.extractedIntent.existingFunctionalityRefs.length > 0) {
    preservationConstraints.push({
      id: makeId("pres", preservationConstraints.length),
      text: `Explicitly protect referenced existing behaviour: ${intent.extractedIntent.existingFunctionalityRefs.join(", ")}.`,
      provenance: "explicit"
    });
  }
  return {
    addedRequirements,
    nonFunctionalRequirements,
    errorHandlingGuidance,
    completionConditions,
    preservationConstraints,
    verificationSteps,
    projectContextNotes,
    zeroContextActive
  };
}

// src/engine/modules/05b-contextualDisambiguator.ts
function disambiguateContext(normalized, slang, profanity, intent, classification, config) {
  const lower = normalized.normalizedText.toLowerCase();
  const candidates = [];
  const unresolved = [];
  const pushCandidate = (c) => {
    if (!candidates.some((existing) => existing.id === c.id)) {
      candidates.push(c);
    }
  };
  const pushUnresolved = (text, sourceFragment) => {
    if (!unresolved.some((u) => u.text.toLowerCase() === text.toLowerCase())) {
      unresolved.push({
        id: `unr-${unresolved.length + 1}`,
        text,
        provenance: "unresolved",
        sourceFragment
      });
    }
  };
  const hasSpecificFileOrTech = intent.targets.some((t) => /[/.]/.test(t)) || config.injectedContext.targetFiles.length > 0 || intent.extractedIntent.technicalKeywords.length >= 2;
  if (/\b(?:make\s+(?:it|this|things)\s+faster|speed\s+(?:it|this)\s+up)\b/i.test(lower) && !hasSpecificFileOrTech) {
    const reason = '"Faster" can refer to runtime execution speed, page/asset loading time, UI animation timing, or a specific slow operation.';
    pushUnresolved(
      "The target performance dimension (runtime speed, load time, animation speed, or a specific query/operation) is unspecified.",
      "vague-faster"
    );
    pushCandidate({
      id: "amb-fast-runtime",
      title: "Improve Application Runtime Performance",
      description: "Profile render loops, state updates, or algorithmic bottlenecks causing sluggish execution.",
      reason,
      impliedCategory: "code_optimization",
      injectedRequirement: "Focus on runtime CPU/memory bottlenecks and optimize slow computations or render cycles."
    });
    pushCandidate({
      id: "amb-fast-load",
      title: "Reduce Initial Load & Network Time",
      description: "Optimize bundle size, asset loading, caching, or API payload size to speed up startup.",
      reason,
      impliedCategory: "website_development",
      injectedRequirement: "Reduce initial page load time, bundle weight, and data-fetching latency."
    });
    pushCandidate({
      id: "amb-fast-anim",
      title: "Increase UI Animation / Transition Speed",
      description: "Shorten transition durations and tighten interaction feedback so the UI feels snappier.",
      reason,
      impliedCategory: "ui_ux",
      injectedRequirement: "Tighten UI animation durations and interaction transitions for snappier responsiveness."
    });
    pushCandidate({
      id: "amb-fast-op",
      title: "Speed Up a Specific Operation",
      description: "Inspect the codebase to locate and optimize the slowest endpoint, query, or handler.",
      reason,
      impliedCategory: "code_optimization",
      injectedRequirement: "Identify the primary slow operation or data query in the workspace and optimize its execution path."
    });
  }
  if (profanity.ambitiousCreationDetected || /\b(?:build|create|make)\s+(?:me\s+)?something\s+(?:cool|sick|insane|fire|wild|crazy)\b/i.test(
    lower
  )) {
    const reason = "The instruction expresses high creative ambition, but does not specify what product, tool, or feature to build.";
    pushUnresolved(
      "No concrete deliverable type (web app, CLI utility, component, or showcase site) was specified.",
      "open-creation"
    );
    pushCandidate({
      id: "amb-build-webapp",
      title: "Interactive Web Application / Tool",
      description: "Build a focused, interactive frontend utility with polished UX and practical state handling.",
      reason,
      impliedCategory: "app_development",
      injectedRequirement: "Deliver a focused interactive web application with strong visual craft and clear user utility."
    });
    pushCandidate({
      id: "amb-build-site",
      title: "High-Craft Showcase / Landing Experience",
      description: "Build a responsive, visually distinctive website with sharp typography and purposeful motion.",
      reason,
      impliedCategory: "website_development",
      injectedRequirement: "Deliver a visually distinctive, responsive showcase website with refined typography and layout."
    });
    pushCandidate({
      id: "amb-build-cli",
      title: "Developer Utility / Script",
      description: "Build a clean, modular developer tool or automation script in the workspace.",
      reason,
      impliedCategory: "general_programming",
      injectedRequirement: "Deliver a practical, modular developer utility with clear CLI/API usage."
    });
  }
  if (/\b(auth|authentication|login|logged\s*out)\b/.test(lower) && !hasSpecificFileOrTech) {
    const reason = "Authentication failures commonly stem from either session/token expiration or request validation/CORS rejections.";
    pushCandidate({
      id: "amb-auth-session",
      title: "Session / Token Expiration Bug",
      description: "Investigate JWT/cookie expiry, refresh token rotation, or session storage invalidation.",
      reason,
      impliedCategory: "debugging",
      injectedRequirement: "Focus debugging on session persistence, token expiration, and refresh-flow edge cases."
    });
    pushCandidate({
      id: "amb-auth-validation",
      title: "Login Validation or Middleware Rejections",
      description: "Inspect auth middleware, CORS headers, or credential validation returning unexpected 401/403 responses.",
      reason,
      impliedCategory: "debugging",
      injectedRequirement: "Inspect authentication middleware, request headers/CORS, and error responses causing unexpected logouts."
    });
  }
  if ((/\bmake\s+(?:it|this)\s+better\b|\bfix\s+(?:it|this|stuff|things)\b/i.test(lower) || slang.hasBrokenSlang && intent.targets.length === 0 && !hasSpecificFileOrTech) && candidates.length === 0) {
    const reason = 'The prompt uses vague references ("it"/"this"/"stuff") without naming a specific file, symptom, or component.';
    pushUnresolved(
      "The target component, file, or specific failure symptom is unspecified.",
      "vague-target"
    );
    pushCandidate({
      id: "amb-fix-bug",
      title: "Fix Broken Behaviour",
      description: "Inspect the active files for runtime bugs, console errors, or failing edge cases.",
      reason,
      impliedCategory: "debugging",
      injectedRequirement: "Inspect the active files for runtime errors or broken behaviour and resolve the root cause."
    });
    pushCandidate({
      id: "amb-improve-ux",
      title: "Improve Structure & Usability",
      description: "Refactor code structure and polish layout, spacing, or interaction ergonomics.",
      reason,
      impliedCategory: "ui_ux",
      injectedRequirement: "Improve code clarity and visual/interaction usability without changing core functionality."
    });
  }
  if (/\blook\s+(?:expensive|insane|fire|sick)\b/i.test(lower) && candidates.length === 0 && !hasSpecificFileOrTech) {
    const reason = "High-craft visual polish can emphasize restrained editorial minimalism or rich interactive motion.";
    pushCandidate({
      id: "amb-style-minimal",
      title: "Editorial Minimalism & Precision Typography",
      description: "Focus on crisp spacing, restrained contrast, strong hierarchy, and zero visual clutter.",
      reason,
      impliedCategory: "ui_ux",
      injectedRequirement: "Prioritize precision typography, balanced whitespace, restrained color contrast, and crisp grid alignment."
    });
    pushCandidate({
      id: "amb-style-motion",
      title: "Rich Interactive Polish & Micro-Animations",
      description: "Focus on purposeful transitions, hover/focus feedback, and dynamic visual depth.",
      reason,
      impliedCategory: "ui_ux",
      injectedRequirement: "Prioritize smooth micro-interactions, responsive layout transitions, and tactile UI state feedback."
    });
  }
  if (classification.primary === "refactoring" && hasSpecificFileOrTech && candidates.length === 0) {
    return { ambiguityCandidates: [], unresolvedAmbiguities: [] };
  }
  let selectedAmbiguityRequirement;
  if (config.selectedAmbiguityId) {
    const match = candidates.find((c) => c.id === config.selectedAmbiguityId);
    if (match) {
      selectedAmbiguityRequirement = match.injectedRequirement;
    }
  }
  if (unresolved.length === 0 && candidates.length > 0 && !selectedAmbiguityRequirement) {
    pushUnresolved(
      "Multiple plausible interpretations exist; clarify which scope takes priority or proceed with the default assumption.",
      "multi-interpretation"
    );
  }
  return {
    ambiguityCandidates: candidates.slice(0, 4),
    unresolvedAmbiguities: unresolved,
    selectedAmbiguityRequirement
  };
}

// src/engine/modules/05-assumptionEngine.ts
function identifyAssumptions(normalized, intent, classification, config, slang, profanity) {
  const lower = normalized.cleanWorkingText.toLowerCase();
  const assumptions = [];
  const unresolvedAmbiguities = [];
  const pushAssumption = (text, sourceFragment) => {
    if (assumptions.some((a) => a.text.toLowerCase() === text.toLowerCase())) {
      return;
    }
    assumptions.push({
      id: `asm-${assumptions.length + 1}`,
      text,
      provenance: "assumed",
      sourceFragment
    });
  };
  const pushUnresolved = (text, sourceFragment) => {
    if (unresolvedAmbiguities.some(
      (u) => u.text.toLowerCase() === text.toLowerCase()
    )) {
      return;
    }
    unresolvedAmbiguities.push({
      id: `unr-${unresolvedAmbiguities.length + 1}`,
      text,
      provenance: "unresolved",
      sourceFragment
    });
  };
  if (/\bportfolio\b/.test(lower)) {
    pushAssumption("Include a responsive layout across desktop, tablet, and mobile.", "portfolio");
    pushAssumption("Use clean, modern typography and clear visual hierarchy.", "portfolio");
    pushAssumption("Include standard site navigation and a structured project showcase section.", "portfolio");
    pushAssumption(
      "Use clearly marked placeholder entries for bio, work history, and project details\u2014do not invent user identity, employment history, or personal achievements.",
      "portfolio-safety"
    );
  }
  const hasFrontendFileTarget = intent.targets.some(
    (t) => /\.(?:tsx|jsx|ts|js|vue|svelte|html|css|scss)$/i.test(t)
  );
  if ((classification.categories.includes("website_development") || classification.categories.includes("ui_ux")) && config.injectedContext.techStack.length === 0 && intent.extractedIntent.technicalKeywords.length === 0 && !hasFrontendFileTarget) {
    pushAssumption(
      "Follow the repository\u2019s existing frontend stack and styling conventions without assuming an unstated framework.",
      "stack-gap"
    );
  }
  if (/\bdark\s*mode\b/.test(lower) && /\bsave\b|\bpersist\b/.test(lower)) {
    pushAssumption(
      "Persist theme preference locally (e.g., localStorage) and respect initial system preference if unset.",
      "persistence"
    );
  }
  if (/\b(lag|lags|slow|perf|performance|cpu)\b/.test(lower) && intent.targets.length === 0) {
    pushUnresolved(
      "Target module, dataset size, or bottleneck metric is not explicitly quantified.",
      "perf-metric-gap"
    );
  }
  if (config.injectedContext.targetFiles.length === 0 && intent.targets.length === 0 && classification.primary !== "creative_tasks" && classification.primary !== "research") {
    pushAssumption(
      "Discover exact target files and entry points by inspecting the workspace before modifying code.",
      "target-discovery"
    );
  }
  const disambiguation = slang && profanity ? disambiguateContext(
    normalized,
    slang,
    profanity,
    intent,
    classification,
    config
  ) : {
    ambiguityCandidates: [],
    unresolvedAmbiguities: [],
    selectedAmbiguityRequirement: void 0
  };
  for (const item of disambiguation.unresolvedAmbiguities) {
    pushUnresolved(item.text, item.sourceFragment);
  }
  return {
    assumptions,
    unresolvedAmbiguities,
    ambiguityCandidates: disambiguation.ambiguityCandidates,
    selectedAmbiguityRequirement: disambiguation.selectedAmbiguityRequirement
  };
}

// src/engine/modules/06-instructionArchitect.ts
function roleLineFor(category, personality) {
  const roleByCategory = {
    website_development: "Act as a senior frontend web engineer.",
    app_development: "Act as a senior full-stack software engineer.",
    ui_ux: "Act as a senior UI/UX engineer focused on clarity and usability.",
    debugging: "Act as a senior debugging and reliability engineer.",
    code_optimization: "Act as a senior performance engineering specialist.",
    refactoring: "Act as a principal software engineer focused on clean architecture.",
    feature_implementation: "Act as a senior software engineer.",
    documentation: "Act as a staff technical writer and software engineer.",
    research: "Act as a principal engineering researcher.",
    hardware_embedded: "Act as a senior embedded systems and firmware engineer.",
    robotics_engineering: "Act as a senior robotics and control systems engineer.",
    creative_tasks: "Act as a sharp technical creative director.",
    general_programming: "Act as a senior software engineer.",
    general_instructions: "Act as a senior engineering assistant."
  };
  const base = roleByCategory[category] ?? "Act as a senior software engineer.";
  switch (personality) {
    case "professional":
      return `${base} Deliver a well-structured, maintainable, production-grade solution.`;
    case "direct":
      return `${base} Focus on direct, actionable execution.`;
    case "extremely_detailed":
      return `${base} Provide thorough technical reasoning, modular implementation steps, and comprehensive edge-case coverage.`;
    case "aggressive_execution":
      return `${base} Execute decisively, resolve all stated requirements completely, and verify every deliverable without leaving half-finished work.`;
    case "minimal_changes":
      return `${base} Prioritize minimal, surgical diffs that preserve existing architecture and working behaviour.`;
  }
}
function uniqueItems(items) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}
function splitConstraintsAndRestrictions(constraints) {
  const technicalConstraints = [];
  const restrictions = [];
  for (const c of constraints) {
    if (/^(?:do not|avoid|never|preserve|keep|explicitly protect)/i.test(c.text)) {
      restrictions.push(c.text);
    } else {
      technicalConstraints.push(c.text);
    }
  }
  return { technicalConstraints, restrictions };
}
function buildInstructionBlueprint(ir, config, projectContextNotes, selectedAmbiguityRequirement) {
  const sections = [];
  const primaryCat = ir.taskClassification.primary;
  const categories = ir.taskClassification.categories;
  const isUiOrWeb = categories.includes("website_development") || categories.includes("ui_ux");
  const isDashboard = /\bdashboard\b/i.test(ir.rawInput);
  const personality = config.personality;
  const isDetailedDepth = config.mode !== "quick" || personality === "extremely_detailed";
  const isExtremeDepth = config.mode === "extreme";
  const categoryLabels = categories.map((c) => TASK_DEFINITION_MAP[c]?.label ?? c).join(", ");
  const objectiveItems = [];
  if (personality !== "direct" || config.mode !== "quick") {
    objectiveItems.push(roleLineFor(primaryCat, personality));
  }
  objectiveItems.push(`Primary objective: ${ir.extractedIntent.primaryObjective}.`);
  for (const sec of ir.extractedIntent.secondaryObjectives) {
    objectiveItems.push(`Secondary objective: ${sec}.`);
  }
  if (selectedAmbiguityRequirement) {
    objectiveItems.push(`Clarified priority: ${selectedAmbiguityRequirement}`);
  }
  const intensity = ir.intentAnalysis?.changeIntensity;
  if (personality === "minimal_changes") {
    objectiveItems.push(
      "Execution stance: Keep the change footprint minimal and strictly localized to existing module boundaries."
    );
  } else if (personality === "aggressive_execution") {
    objectiveItems.push(
      "Execution stance: Complete the full implementation end-to-end and verify every path before reporting done."
    );
  } else if (intensity === "conservative") {
    objectiveItems.push(
      "Change scope: Apply a targeted, conservative modification without expanding into unrelated refactoring."
    );
  } else if (intensity === "ambitious") {
    objectiveItems.push(
      "Quality expectation: Aim for high-craft execution and standout polish while respecting existing constraints."
    );
  } else if (intensity === "broad") {
    objectiveItems.push(
      "Change scope: Broad structural/visual improvements are requested; preserve working behaviour where constrained."
    );
  }
  if (config.brutalMode && ir.emotionalContext.urgency !== "normal") {
    objectiveItems.push(
      `Priority note: Treat this as ${ir.emotionalContext.urgency}-urgency remediation without expanding into unrequested destructive rewrites.`
    );
  }
  sections.push({
    id: "objective",
    heading: config.mode === "quick" && personality === "direct" ? "Objective" : "Role & Objective",
    items: uniqueItems(objectiveItems),
    priority: 1
  });
  if (projectContextNotes.length > 0 || ir.targets.length > 0 || isExtremeDepth) {
    const contextItems = [...projectContextNotes];
    if (ir.targets.length > 0) {
      contextItems.push(
        `Identified target areas: ${ir.targets.map((t) => t.text).join(", ")}.`
      );
    }
    if (isExtremeDepth) {
      contextItems.push(`Task classification: ${categoryLabels}.`);
    }
    if (contextItems.length > 0) {
      sections.push({
        id: "context",
        heading: "Project Context",
        items: uniqueItems(contextItems),
        priority: 2
      });
    }
  }
  const functionalItems = [];
  for (const req of ir.extractedIntent.explicitRequirements) {
    functionalItems.push(`[Explicit] ${req}`);
  }
  const expansionLimit = config.mode === "quick" ? personality === "extremely_detailed" ? 4 : 2 : config.mode === "detailed" ? 4 : 6;
  for (const exp of ir.addedRequirements.slice(0, expansionLimit)) {
    functionalItems.push(exp.text);
  }
  sections.push({
    id: "requirements",
    heading: isExtremeDepth || personality === "professional" ? "Functional Requirements" : "Requirements",
    items: uniqueItems(functionalItems),
    priority: 3
  });
  const nfrs = ir.nonFunctionalRequirements ?? [];
  if (nfrs.length > 0 && (isExtremeDepth || config.mode === "detailed" && (personality === "professional" || personality === "extremely_detailed"))) {
    sections.push({
      id: "non-functional",
      heading: "Non-Functional Requirements",
      items: uniqueItems(nfrs.map((n) => n.text)),
      priority: 4
    });
  }
  if ((isUiOrWeb || isDashboard) && isDetailedDepth) {
    const designItems = isDashboard ? [
      "Visual direction: Establish a crisp visual hierarchy, restrained contrast, and readable typography without decorative clutter.",
      "Layout & navigation: Structure clear navigation, grid alignment, and scannable panel grouping.",
      "Components & data presentation: Design modular cards/tables/charts with clear labels, units, and empty/loading states.",
      "Interactions & responsiveness: Provide subtle, responsive transitions and clean adaptation across desktop, tablet, and mobile."
    ] : [
      "Maintain clean visual hierarchy, consistent spacing, and legible typography.",
      "Ensure responsive alignment across mobile, tablet, and desktop viewports.",
      ...ir.desiredOutcomes.map((d) => d.text)
    ];
    sections.push({
      id: "design",
      heading: isExtremeDepth ? "Design Direction" : "Design Requirements",
      items: uniqueItems(designItems),
      priority: 5
    });
  } else if (ir.desiredOutcomes.length > 0 && isDetailedDepth) {
    sections.push({
      id: "expected-behaviour",
      heading: "Expected Behaviour",
      items: uniqueItems(ir.desiredOutcomes.map((d) => d.text)),
      priority: 5
    });
  }
  if (isDetailedDepth || personality === "minimal_changes") {
    const implSteps = [];
    if (config.dontBreakMyShit || ir.zeroContextActive || personality === "minimal_changes") {
      implSteps.push(
        "Inspect relevant files, existing abstractions, and configuration before editing."
      );
    }
    if (personality === "minimal_changes") {
      implSteps.push(
        "Make the smallest targeted change necessary to satisfy the objective; avoid touching unrelated files."
      );
    } else {
      implSteps.push(
        "Implement changes cleanly within existing module boundaries without introducing unnecessary complexity."
      );
    }
    if (isExtremeDepth || personality === "extremely_detailed") {
      implSteps.push(
        "Break the solution into focused, single-purpose helpers and avoid duplicating existing repo utilities."
      );
      implSteps.push(
        "Document non-obvious invariants briefly while preserving existing comments and docstrings."
      );
    }
    sections.push({
      id: "implementation",
      heading: isExtremeDepth ? "Implementation Approach" : "Implementation Instructions",
      items: uniqueItems(implSteps),
      priority: personality === "minimal_changes" ? 7 : 6
    });
  }
  const { technicalConstraints, restrictions } = splitConstraintsAndRestrictions(
    ir.constraints
  );
  if (technicalConstraints.length > 0) {
    sections.push({
      id: "constraints",
      heading: "Technical Constraints",
      items: uniqueItems(technicalConstraints),
      priority: personality === "minimal_changes" ? 5 : 7
    });
  }
  if (restrictions.length > 0) {
    sections.push({
      id: "restrictions",
      heading: isExtremeDepth || personality === "minimal_changes" ? "Restrictions & Preservation Guardrails" : "Constraints & Restrictions",
      items: uniqueItems(restrictions),
      priority: personality === "minimal_changes" ? 4 : 8
    });
  }
  const errGuidance = ir.errorHandlingGuidance ?? [];
  if (errGuidance.length > 0 && (isExtremeDepth || personality === "extremely_detailed")) {
    sections.push({
      id: "error-handling",
      heading: "Error Handling & Edge Cases",
      items: uniqueItems(errGuidance.map((e) => e.text)),
      priority: 9
    });
  }
  if (ir.assumptions.length > 0) {
    sections.push({
      id: "assumptions",
      heading: "Assumptions (Adjustable)",
      items: uniqueItems(ir.assumptions.map((a) => a.text)),
      priority: 10
    });
  }
  if (ir.unresolvedAmbiguities.length > 0 && config.mode !== "quick") {
    sections.push({
      id: "ambiguities",
      heading: "Unresolved Questions",
      items: uniqueItems(ir.unresolvedAmbiguities.map((u) => u.text)),
      priority: 11
    });
  }
  const verifyItems = ir.verificationSteps.map((v) => v.text);
  if (isExtremeDepth || personality === "aggressive_execution") {
    verifyItems.push(
      "Run type checking, linters, and relevant automated tests after all edits and confirm zero regressions."
    );
  }
  if (verifyItems.length > 0) {
    sections.push({
      id: "verification",
      heading: "Verification Criteria",
      items: uniqueItems(verifyItems),
      priority: personality === "aggressive_execution" ? 6 : 12
    });
  }
  const completion = ir.completionConditions ?? [];
  if (completion.length > 0 && (isExtremeDepth || personality === "aggressive_execution" || config.mode === "detailed" && personality === "professional")) {
    sections.push({
      id: "completion",
      heading: "Completion Conditions",
      items: uniqueItems(completion.map((c) => c.text)),
      priority: 13
    });
  }
  return sections.sort((a, b) => a.priority - b.priority);
}

// src/engine/adapters/shared.ts
function dedupeStrings(items) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase().replace(/[.\s]+$/g, "");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}
function formatContextItems(items, style) {
  if (style !== "key_value") return items;
  return items.map((item) => {
    if (item.startsWith("Target stack:")) {
      return `Stack: ${item.replace(/^Target stack:\s*/i, "")}`;
    }
    if (item.startsWith("Target files/paths:")) {
      return `Relevant Files: ${item.replace(/^Target files\/paths:\s*/i, "")}`;
    }
    if (item.startsWith("Detected technical terms:")) {
      return `Tech Signals: ${item.replace(/^Detected technical terms:\s*/i, "")}`;
    }
    if (item.startsWith("Identified target areas:")) {
      const val = item.replace(/^Identified target areas:\s*/i, "");
      return /[/.]/.test(val) ? `Relevant Files: ${val}` : `Target Areas: ${val}`;
    }
    if (item.startsWith("Task classification:")) {
      return `Classification: ${item.replace(/^Task classification:\s*/i, "")}`;
    }
    if (item.startsWith("Project notes:")) {
      return `Notes: ${item.replace(/^Project notes:\s*/i, "")}`;
    }
    return item;
  });
}
function isSimpleQuickTask(ir, config) {
  return config.mode === "quick" && ir.goals.length <= 1 && ir.extractedIntent.constraints.length <= 1 && config.personality !== "extremely_detailed";
}
function renderWithPlatformConfig(sections, ir, config, platformConfig) {
  const cloned = sections.map((s) => ({
    ...s,
    items: [...s.items]
  }));
  const sectionMap = /* @__PURE__ */ new Map();
  for (const sec of cloned) {
    sectionMap.set(sec.id, sec);
  }
  const adaptationNotes = [];
  const simpleQuick = isSimpleQuickTask(ir, config);
  const hasExplicitTargets = ir.targets.length > 0 || config.injectedContext.targetFiles.length > 0;
  if (platformConfig.explorationGuidance) {
    const exp = platformConfig.explorationGuidance;
    const shouldSkip = exp.skipWhenQuickWithTargets && config.mode === "quick" && hasExplicitTargets;
    if (!shouldSkip) {
      const existing = sectionMap.get(exp.sectionId);
      if (existing) {
        existing.items = dedupeStrings([...exp.items, ...existing.items]);
      } else {
        sectionMap.set(exp.sectionId, {
          id: exp.sectionId,
          heading: platformConfig.sectionHeadingOverrides[exp.sectionId] ?? "Repository Context",
          items: [...exp.items],
          priority: 2
        });
      }
      adaptationNotes.push(
        `Included ${platformConfig.displayName} exploration guidance.`
      );
    }
  }
  if (platformConfig.planningGuidance) {
    const plan = platformConfig.planningGuidance;
    if (plan.includeWhenQuickSimple || !simpleQuick) {
      const existing = sectionMap.get(plan.sectionId);
      if (existing) {
        existing.items = dedupeStrings([...plan.items, ...existing.items]);
      } else if (config.mode !== "quick" || config.personality === "extremely_detailed") {
        sectionMap.set(plan.sectionId, {
          id: plan.sectionId,
          heading: platformConfig.sectionHeadingOverrides[plan.sectionId] ?? "Implementation Approach",
          items: [...plan.items],
          priority: 5
        });
      }
      adaptationNotes.push(
        `Applied ${platformConfig.displayName} planning & workflow framing.`
      );
    } else {
      adaptationNotes.push(
        `Skipped heavy planning overhead for simple quick task on ${platformConfig.displayName}.`
      );
    }
  }
  const verifySection = sectionMap.get("verification");
  if (verifySection) {
    const extras = config.mode === "quick" ? platformConfig.verificationGuidance.slice(0, 1) : platformConfig.verificationGuidance;
    verifySection.items = dedupeStrings([...verifySection.items, ...extras]);
  }
  if (platformConfig.reportingGuidance && platformConfig.reportingGuidance.length > 0 && config.mode !== "quick") {
    const targetSec = sectionMap.get("completion") ?? sectionMap.get("verification");
    if (targetSec) {
      targetSec.items = dedupeStrings([
        ...targetSec.items,
        ...platformConfig.reportingGuidance
      ]);
    }
  }
  const orderIndex = /* @__PURE__ */ new Map();
  platformConfig.sectionOrder.forEach((id, idx) => orderIndex.set(id, idx));
  const orderedSections = Array.from(sectionMap.values()).filter((s) => s.items.length > 0).sort((a, b) => {
    if (config.personality === "minimal_changes") {
      if (a.id === "restrictions" && b.id !== "objective") return -1;
      if (b.id === "restrictions" && a.id !== "objective") return 1;
    }
    if (config.personality === "aggressive_execution") {
      if (a.id === "verification" && b.id === "assumptions") return -1;
      if (b.id === "verification" && a.id === "assumptions") return 1;
    }
    const idxA = orderIndex.get(a.id) ?? 100 + a.priority;
    const idxB = orderIndex.get(b.id) ?? 100 + b.priority;
    return idxA - idxB;
  }).map((sec) => {
    const heading = platformConfig.sectionHeadingOverrides[sec.id] ?? sec.heading;
    const formattedItems = sec.id === "context" ? formatContextItems(sec.items, platformConfig.contextFormatStyle) : sec.items;
    return {
      ...sec,
      heading,
      items: dedupeStrings(formattedItems)
    };
  });
  const blocks = [];
  for (const section of orderedSections) {
    const useNumbered = platformConfig.bulletStyle === "numbered_steps_for_impl" && (section.id === "implementation" || section.id === "verification");
    const lines = section.items.map(
      (item, index) => useNumbered ? `${index + 1}. ${item}` : `- ${item}`
    );
    blocks.push(`## ${section.heading}
${lines.join("\n")}`);
  }
  return {
    platform: platformConfig.id,
    displayName: platformConfig.displayName,
    formattedPrompt: blocks.join("\n\n").trim(),
    sections: orderedSections,
    adaptationNotes
  };
}

// src/engine/adapters/antigravity/config.ts
var ANTIGRAVITY_CONFIG = {
  id: "antigravity",
  displayName: "Google Antigravity",
  environmentSummary: "Agentic development environment suited to inspect-plan-implement-verify workflows.",
  defaultVerbosity: "structured",
  bulletStyle: "numbered_steps_for_impl",
  contextFormatStyle: "bullets",
  sectionOrder: [
    "objective",
    "context",
    "requirements",
    "non-functional",
    "design",
    "expected-behaviour",
    "implementation",
    "constraints",
    "restrictions",
    "error-handling",
    "assumptions",
    "ambiguities",
    "verification",
    "completion"
  ],
  sectionHeadingOverrides: {
    objective: "Task Understanding & Objective",
    context: "Project Inspection & Context",
    requirements: "Requirements",
    implementation: "Planning & Implementation Workflow",
    verification: "Verification & Reporting"
  },
  planningGuidance: {
    includeWhenQuickSimple: false,
    sectionId: "implementation",
    items: [
      "Inspect relevant project files and dependencies before making edits; outline a brief implementation plan for multi-file changes.",
      "Use available workspace file, search, and terminal tools directly to verify assumptions against the codebase."
    ]
  },
  verificationGuidance: [
    "Run relevant type checks, tests, or build commands after final edits and verify the observed outcome."
  ],
  reportingGuidance: [
    "Report modified file paths, implemented behaviour, exact checks run, and any unresolved items."
  ]
};

// src/engine/adapters/antigravity/index.ts
var antigravityAdapter = {
  id: ANTIGRAVITY_CONFIG.id,
  config: ANTIGRAVITY_CONFIG,
  adapt(sections, ir, config) {
    return renderWithPlatformConfig(sections, ir, config, ANTIGRAVITY_CONFIG);
  }
};

// src/engine/adapters/claude-code/config.ts
var CLAUDE_CODE_CONFIG = {
  id: "claude-code",
  displayName: "Claude Code",
  environmentSummary: "Terminal-based coding agent suited to codebase exploration, controlled edits, and test verification.",
  defaultVerbosity: "balanced",
  bulletStyle: "dash",
  contextFormatStyle: "bullets",
  sectionOrder: [
    "objective",
    "context",
    "restrictions",
    "constraints",
    "requirements",
    "non-functional",
    "design",
    "expected-behaviour",
    "implementation",
    "error-handling",
    "assumptions",
    "ambiguities",
    "verification",
    "completion"
  ],
  sectionHeadingOverrides: {
    objective: "Task",
    context: "Repository Exploration & Existing Architecture",
    requirements: "Implementation Requirements",
    constraints: "Technical Constraints",
    restrictions: "Constraints & Preservation Rules",
    implementation: "Controlled Implementation",
    verification: "Testing & Verification",
    completion: "Final Reporting"
  },
  explorationGuidance: {
    skipWhenQuickWithTargets: true,
    sectionId: "context",
    items: [
      "Explore the relevant repository directories and inspect existing architecture before editing files.",
      "Follow existing codebase patterns and conventions rather than introducing parallel abstractions."
    ]
  },
  verificationGuidance: [
    "Execute the project test suite and type checks for affected modules and summarize modified files and outcomes."
  ],
  reportingGuidance: [
    "Provide a concise summary of changes, commands run, and any remaining edge cases."
  ]
};

// src/engine/adapters/claude-code/index.ts
var claudeCodeAdapter = {
  id: CLAUDE_CODE_CONFIG.id,
  config: CLAUDE_CODE_CONFIG,
  adapt(sections, ir, config) {
    return renderWithPlatformConfig(sections, ir, config, CLAUDE_CODE_CONFIG);
  }
};

// src/engine/adapters/codex/config.ts
var CODEX_CONFIG = {
  id: "codex",
  displayName: "OpenAI Codex",
  environmentSummary: "Repository-oriented coding agent suited to task decomposition, scoped code patches, and test verification.",
  defaultVerbosity: "compact",
  bulletStyle: "dash",
  contextFormatStyle: "key_value",
  sectionOrder: [
    "objective",
    "context",
    "constraints",
    "restrictions",
    "requirements",
    "non-functional",
    "design",
    "expected-behaviour",
    "implementation",
    "error-handling",
    "assumptions",
    "ambiguities",
    "verification",
    "completion"
  ],
  sectionHeadingOverrides: {
    objective: "Task Objective",
    context: "Repository Context & Relevant Files",
    requirements: "Expected Code Changes",
    constraints: "Implementation Constraints",
    restrictions: "Scope Restrictions & Preservation",
    design: "UI / Design Specification",
    implementation: "Task Decomposition & Patch Plan",
    verification: "Testing & Verification",
    completion: "Completion Criteria"
  },
  planningGuidance: {
    includeWhenQuickSimple: false,
    sectionId: "implementation",
    items: [
      "Decompose the task into scoped, reviewable file edits aligned with existing repository interfaces."
    ]
  },
  verificationGuidance: [
    "Verify the applied patch with automated tests/checks and confirm all acceptance criteria are met."
  ]
};

// src/engine/adapters/codex/index.ts
var codexAdapter = {
  id: CODEX_CONFIG.id,
  config: CODEX_CONFIG,
  adapt(sections, ir, config) {
    return renderWithPlatformConfig(sections, ir, config, CODEX_CONFIG);
  }
};

// src/engine/adapters/registry.ts
var registry = /* @__PURE__ */ new Map([
  [antigravityAdapter.id, antigravityAdapter],
  [claudeCodeAdapter.id, claudeCodeAdapter],
  [codexAdapter.id, codexAdapter]
]);
function getAdapter(platform) {
  return registry.get(platform) ?? antigravityAdapter;
}

// src/engine/modules/08-qualityValidator.ts
function extractForbiddenDirectives(ir) {
  const combined = [
    ir.rawInput,
    ...ir.extractedIntent.constraints,
    ...ir.constraints.map((c) => c.text)
  ].join("\n").toLowerCase();
  const forbidAnimations = /\b(?:don't|do\s+not|no|without|never|avoid)\s+(?:use\s+|add\s+|include\s+)?animations?\b/i.test(
    combined
  );
  const forbidNewDependencies = /\b(?:no|without|don't|do\s+not|avoid)\s+(?:adding\s+|installing\s+)?(?:new|external)\s+(?:deps|dependencies|packages|libraries)\b/i.test(
    combined
  );
  const forbiddenLayers = [];
  const layerMatch = combined.matchAll(
    /\b(?:don't|do\s+not|never|avoid)\s+(?:touch|modify|change|edit|refactor|break)(?:ing)?\s+(?:the\s+)?(backend|frontend|database|db|api|auth|authentication|pagination|routing|schema)\b/gi
  );
  for (const m of layerMatch) {
    const layer = m[1].toLowerCase();
    if (!forbiddenLayers.includes(layer)) {
      forbiddenLayers.push(layer);
    }
  }
  return {
    forbidAnimations,
    forbidNewDependencies,
    forbiddenLayers
  };
}
function isPreservationBullet(text) {
  return /^(?:do not|avoid|never|preserve|keep|explicitly protect|inspect)\b/i.test(
    text.trim()
  );
}
function validateQuality(sections, ir, config) {
  const issues = [];
  const seenBullets = /* @__PURE__ */ new Set();
  const validatedSections = [];
  const forbidden = extractForbiddenDirectives(ir);
  const lowerRaw = ir.rawInput.toLowerCase();
  for (const section of sections) {
    if (section.items.length === 0) {
      issues.push({
        id: `q-empty-${section.id}`,
        axis: "organization",
        severity: "info",
        message: `Pruned empty section "${section.heading}".`,
        autoFixed: true
      });
      continue;
    }
    const dedupedItems = [];
    for (const item of section.items) {
      const trimmed = item.trim();
      const lowerItem = trimmed.toLowerCase();
      const isExplicit = trimmed.startsWith("[Explicit]");
      if (forbidden.forbidAnimations && !isExplicit && !isPreservationBullet(trimmed) && /\b(?:animations?|transitions?|motion)\b/i.test(lowerItem)) {
        issues.push({
          id: `q-forbid-anim-${section.id}-${dedupedItems.length}`,
          axis: "contradiction",
          severity: "info",
          message: `Removed default instruction referencing animations because animations are explicitly disabled.`,
          autoFixed: true
        });
        continue;
      }
      if (forbidden.forbiddenLayers.length > 0 && !isExplicit && !isPreservationBullet(trimmed)) {
        const violatedLayer = forbidden.forbiddenLayers.find(
          (layer) => new RegExp(
            `\\b(?:modify|refactor|change|update|rewrite|restructure|optimize)\\b[^.\\n]{0,35}\\b${layer}\\b`,
            "i"
          ).test(lowerItem)
        );
        if (violatedLayer) {
          issues.push({
            id: `q-forbid-layer-${section.id}-${dedupedItems.length}`,
            axis: "contradiction",
            severity: "info",
            message: `Removed instruction affecting restricted "${violatedLayer}" layer.`,
            autoFixed: true
          });
          continue;
        }
      }
      if (forbidden.forbidNewDependencies && !isExplicit && !isPreservationBullet(trimmed) && /\b(?:install|add)\s+(?:a\s+|new\s+)?(?:package|library|dependency)\b/i.test(
        lowerItem
      )) {
        issues.push({
          id: `q-forbid-dep-${section.id}-${dedupedItems.length}`,
          axis: "contradiction",
          severity: "info",
          message: "Removed suggestion to add external dependencies.",
          autoFixed: true
        });
        continue;
      }
      const normalizedKey = lowerItem.replace(/[.\s]+$/g, "");
      if (seenBullets.has(normalizedKey)) {
        issues.push({
          id: `q-dup-${section.id}-${dedupedItems.length}`,
          axis: "unnecessary",
          severity: "info",
          message: `Removed duplicate instruction: "${trimmed}"`,
          autoFixed: true
        });
        continue;
      }
      seenBullets.add(normalizedKey);
      dedupedItems.push(trimmed);
    }
    if (dedupedItems.length > 0) {
      validatedSections.push({
        ...section,
        items: dedupedItems
      });
    }
  }
  const objectiveSection = validatedSections.find((s) => s.id === "objective");
  const primaryText = ir.extractedIntent.primaryObjective.trim();
  if (!primaryText) {
    issues.push({
      id: "q-missing-obj",
      axis: "missing_requirement",
      severity: "error",
      message: "Could not identify a primary objective from input.",
      autoFixed: false
    });
  } else if (objectiveSection && !objectiveSection.items.some(
    (item) => item.toLowerCase().includes(primaryText.toLowerCase())
  )) {
    objectiveSection.items.unshift(`Primary objective: ${primaryText}.`);
    issues.push({
      id: "q-restored-obj",
      axis: "missing_requirement",
      severity: "info",
      message: "Restored missing primary objective during validation.",
      autoFixed: true
    });
  }
  const allOutputText = validatedSections.flatMap((s) => s.items).join("\n").toLowerCase();
  for (const constraint of ir.extractedIntent.constraints) {
    if (!allOutputText.includes(constraint.toLowerCase())) {
      let targetSec = validatedSections.find((s) => s.id === "restrictions") ?? validatedSections.find((s) => s.id === "constraints");
      if (!targetSec) {
        targetSec = {
          id: "constraints",
          heading: "Technical Constraints",
          items: [],
          priority: 7
        };
        validatedSections.push(targetSec);
      }
      targetSec.items.push(constraint);
      issues.push({
        id: `q-restored-con-${targetSec.items.length}`,
        axis: "missing_requirement",
        severity: "info",
        message: `Restored explicit constraint "${constraint}" to preserve user boundaries.`,
        autoFixed: true
      });
    }
  }
  if (ir.assumptions.length > 0 && !validatedSections.some((s) => s.id === "assumptions")) {
    validatedSections.push({
      id: "assumptions",
      heading: "Assumptions (Adjustable)",
      items: ir.assumptions.map((a) => a.text),
      priority: 10
    });
    issues.push({
      id: "q-restored-assumptions",
      axis: "unsupported_assumption",
      severity: "info",
      message: "Added explicit Assumptions section so assumptions stay distinct from explicit requirements.",
      autoFixed: true
    });
  }
  const hasRewrite = /\b(?:complete(?:ly)?\s+rewrite|rewrite\s+(?:the\s+entire\s+project|everything|this|it)\s+from\s+scratch|start\s+from\s+scratch|nuke)\b/i.test(
    lowerRaw
  );
  const hasPreserveInRaw = /\b(?:don't\s+break|do\s+not\s+break|keep\s+.*\s+working|without\s+breaking|preserve)\b/i.test(
    lowerRaw
  );
  const hasPreserve = hasPreserveInRaw || ir.constraints.some(
    (c) => /preserve|do not break|keep|avoid unnecessary rewrites/i.test(c.text)
  );
  if (hasRewrite && hasPreserve) {
    issues.push({
      id: "q-contradiction-scope",
      axis: "contradiction",
      severity: "warning",
      message: "Potential conflict: the request asks for a full rewrite from scratch while also requiring existing working behaviour to stay intact.",
      autoFixed: false
    });
  }
  const wantsMinimal = /\b(?:minimal|minimalist|barebones|simple\s+and\s+clean|understated)\b/i.test(
    lowerRaw
  );
  const wantsHeavyEffects = /\b(?:lots\s+of\s+animations|heavy\s+animations|crazy\s+animations|as\s+many\s+animations(?:\s+as\s+possible)?|visual\s+effects|flashy|elaborate\s+effects)\b/i.test(
    lowerRaw
  );
  if (wantsMinimal && wantsHeavyEffects) {
    issues.push({
      id: "q-contradiction-design",
      axis: "contradiction",
      severity: "warning",
      message: 'Possible design conflict: "minimal" appearance vs. heavy animations/visual effects may pull in opposite directions\u2014clarify which takes priority.',
      autoFixed: false
    });
  }
  const forbidsFileEdits = /\b(?:don't|do\s+not|never|avoid)\s+(?:modify|edit|change|touch)(?:ing)?\s+(?:any\s+)?existing\s+files?\b/i.test(
    lowerRaw
  );
  const requestsInPlaceChange = /\b(?:implement|add|build|update|modify|fix)\b[^.\n]{0,60}\b(?:in\s+the\s+current|in\s+the\s+existing|in\s+this)\b/i.test(
    lowerRaw
  );
  if (forbidsFileEdits && requestsInPlaceChange) {
    issues.push({
      id: "q-contradiction-immutable-files",
      axis: "contradiction",
      severity: "warning",
      message: "Genuine contradiction: the request forbids modifying existing files while asking to implement changes inside the current application.",
      autoFixed: false
    });
  }
  if (forbidden.forbidAnimations && /\b(?:add|include|with)\s+animations?\b/i.test(lowerRaw)) {
    issues.push({
      id: "q-contradiction-anim-explicit",
      axis: "contradiction",
      severity: "warning",
      message: "Explicit conflict: the input both requests animations and forbids using animations.",
      autoFixed: false
    });
  }
  if (config?.personality === "minimal_changes") {
    const objSec = validatedSections.find((s) => s.id === "objective");
    if (objSec) {
      const beforeLen = objSec.items.length;
      objSec.items = objSec.items.filter(
        (item) => !/Broad structural\/visual improvements/i.test(item)
      );
      if (objSec.items.length < beforeLen) {
        issues.push({
          id: "q-resolve-personality-conflict",
          axis: "contradiction",
          severity: "info",
          message: "Resolved tension between broad-change phrasing and Minimal Changes personality.",
          autoFixed: true
        });
      }
    }
  }
  if (!validatedSections.some((s) => s.id === "verification")) {
    validatedSections.push({
      id: "verification",
      heading: "Verification Criteria",
      items: ["Verify all requested changes work as expected without regressions."],
      priority: 12
    });
    issues.push({
      id: "q-added-verify",
      axis: "missing_requirement",
      severity: "info",
      message: "Added baseline verification criteria so completion can be checked.",
      autoFixed: true
    });
  }
  if (ir.unresolvedAmbiguities.length > 0) {
    issues.push({
      id: "q-ambiguity",
      axis: "ambiguity",
      severity: "warning",
      message: `${ir.unresolvedAmbiguities.length} unresolved ambiguity item(s) flagged for clarification.`,
      autoFixed: false
    });
  }
  validatedSections.sort((a, b) => a.priority - b.priority);
  return {
    validatedSections,
    issues
  };
}

// src/engine/modules/09-qualityController.ts
var MAX_REPAIR_PASSES = 2;
var INTERNAL_LEAK_PATTERNS = [
  /\bPromptIR\b/,
  /\bInstructionSection\b/,
  /\bslopPrompterEngine\b/,
  /\b0[0-9]-[a-zA-Z]+\b/
];
var UNREQUESTED_TECH_CANDIDATES = [
  "react",
  "vue",
  "angular",
  "svelte",
  "next.js",
  "django",
  "flask",
  "fastapi",
  "express",
  "postgresql",
  "postgres",
  "mysql",
  "mongodb",
  "redis",
  "python",
  "rust",
  "golang"
];
function checkIntentPreservation(formattedPrompt, ir) {
  const lowerOut = formattedPrompt.toLowerCase();
  const missingItems = [];
  const primary = ir.extractedIntent.primaryObjective.trim();
  if (primary && !lowerOut.includes(primary.toLowerCase())) {
    missingItems.push(primary);
  }
  for (const sec of ir.extractedIntent.secondaryObjectives) {
    if (sec.trim() && !lowerOut.includes(sec.trim().toLowerCase())) {
      missingItems.push(sec);
    }
  }
  for (const constraint of ir.extractedIntent.constraints) {
    if (constraint.trim() && !lowerOut.includes(constraint.trim().toLowerCase())) {
      missingItems.push(constraint);
    }
  }
  for (const target of ir.targets) {
    if (/[/.]/.test(target.text) && !lowerOut.includes(target.text.toLowerCase())) {
      missingItems.push(target.text);
    }
  }
  return {
    preserved: missingItems.length === 0,
    missingItems
  };
}
function classifyAssumptions(ir, config) {
  return ir.assumptions.map((assumption) => {
    const lower = assumption.text.toLowerCase();
    let category = "low_risk_default";
    if (assumption.sourceFragment === "target-discovery" || config.injectedContext.techStack.length > 0) {
      category = "supported";
    } else if (assumption.sourceFragment === "portfolio-safety" || assumption.sourceFragment === "portfolio" || assumption.sourceFragment === "persistence") {
      category = "low_risk_default";
    } else if (assumption.sourceFragment === "stack-gap" && ir.zeroContextActive && ir.unresolvedAmbiguities.length > 0) {
      category = "uncertain";
    }
    if (/\bdo not invent\b/.test(lower) === false && ir.unresolvedAmbiguities.length > 0 && ir.targets.length === 0 && category === "uncertain") {
      category = "critical_missing";
    }
    return {
      id: assumption.id,
      text: assumption.text,
      category
    };
  });
}
function detectUnrequestedFabricatedTech(formattedPrompt, ir, config) {
  const allowedSource = [
    ir.rawInput,
    ...config.injectedContext.techStack,
    ...config.injectedContext.targetFiles,
    config.injectedContext.additionalNotes,
    ...ir.extractedIntent.technicalKeywords
  ].join(" ").toLowerCase();
  const lowerOut = formattedPrompt.toLowerCase();
  const fabricated = [];
  for (const tech of UNREQUESTED_TECH_CANDIDATES) {
    const regex = new RegExp(`\\b${tech.replace(".", "\\.")}\\b`, "i");
    if (regex.test(lowerOut) && !regex.test(allowedSource)) {
      fabricated.push(tech);
    }
  }
  return fabricated;
}
function scrubPostAdaptationViolations(sections, ir, fabricatedTech) {
  const forbidden = extractForbiddenDirectives(ir);
  const repairs = [];
  const updatedSections = sections.map((sec) => {
    const nextItems = sec.items.filter((item) => {
      const lower = item.toLowerCase();
      const isExplicit = item.startsWith("[Explicit]");
      if (isExplicit) return true;
      if (forbidden.forbidAnimations && !/^(?:do not|avoid|never|preserve)/i.test(lower) && /\b(?:animations?|transitions?|motion)\b/i.test(lower)) {
        repairs.push("Removed animation suggestion that violated explicit restriction.");
        return false;
      }
      if (fabricatedTech.some((tech) => new RegExp(`\\b${tech}\\b`, "i").test(lower))) {
        repairs.push("Removed unrequested technology reference not present in user context.");
        return false;
      }
      if (INTERNAL_LEAK_PATTERNS.some((pattern) => pattern.test(item))) {
        repairs.push("Removed internal implementation identifier from user-facing prompt.");
        return false;
      }
      return true;
    });
    return {
      ...sec,
      items: nextItems
    };
  });
  return { updatedSections, repairs };
}
function runQualityController(initialSections, ir, config) {
  const adapter = getAdapter(config.platform);
  const allIssues = [];
  const autoCorrections = [];
  let currentSections = initialSections.map((s) => ({
    ...s,
    items: [...s.items]
  }));
  let repairPassesUsed = 0;
  let adapted = adapter.adapt(currentSections, ir, config);
  let validatedSections = currentSections;
  for (let pass = 1; pass <= MAX_REPAIR_PASSES; pass++) {
    const validation = validateQuality(currentSections, ir, config);
    validatedSections = validation.validatedSections;
    for (const issue of validation.issues) {
      if (!allIssues.some((i) => i.message === issue.message)) {
        allIssues.push(issue);
      }
      if (issue.autoFixed && !autoCorrections.includes(issue.message)) {
        autoCorrections.push(issue.message);
      }
    }
    adapted = adapter.adapt(validatedSections, ir, config);
    const fabricatedTech = detectUnrequestedFabricatedTech(
      adapted.formattedPrompt,
      ir,
      config
    );
    const forbidden = extractForbiddenDirectives(ir);
    const leakedForbiddenAnimation = forbidden.forbidAnimations && adapted.sections.some(
      (sec) => sec.items.some(
        (it) => !it.startsWith("[Explicit]") && !/^(?:do not|avoid|never|preserve)/i.test(it) && /\b(?:animations?|transitions?|motion)\b/i.test(it)
      )
    );
    const internalLeakFound = INTERNAL_LEAK_PATTERNS.some(
      (p) => p.test(adapted.formattedPrompt)
    );
    if ((fabricatedTech.length > 0 || leakedForbiddenAnimation || internalLeakFound) && pass < MAX_REPAIR_PASSES) {
      const scrubbed = scrubPostAdaptationViolations(
        validatedSections,
        ir,
        fabricatedTech
      );
      currentSections = scrubbed.updatedSections;
      for (const msg of scrubbed.repairs) {
        if (!autoCorrections.includes(msg)) autoCorrections.push(msg);
      }
      repairPassesUsed = pass;
      continue;
    }
    if (autoCorrections.length > 0 && repairPassesUsed === 0) {
      repairPassesUsed = pass;
    }
    break;
  }
  const intentCheck = checkIntentPreservation(adapted.formattedPrompt, ir);
  const internalLeaks = INTERNAL_LEAK_PATTERNS.some(
    (p) => p.test(adapted.formattedPrompt)
  );
  const classifiedAssumptions = classifyAssumptions(ir, config);
  const unresolvedContradictions = allIssues.filter(
    (i) => i.axis === "contradiction" && !i.autoFixed
  );
  const dimensions = {
    intentFidelity: intentCheck.preserved ? "pass" : "fail",
    clarity: adapted.formattedPrompt.trim().length > 0 && !internalLeaks ? ir.unresolvedAmbiguities.length > 0 && !config.selectedAmbiguityId ? "warn" : "pass" : "fail",
    completeness: validatedSections.some((s) => s.id === "objective") && validatedSections.some((s) => s.id === "requirements") ? "pass" : "warn",
    actionability: validatedSections.some((s) => s.id === "verification") ? "pass" : "warn",
    consistency: unresolvedContradictions.length === 0 ? "pass" : "warn",
    relevance: internalLeaks ? "fail" : "pass",
    constraintPreservation: ir.extractedIntent.constraints.every(
      (c) => adapted.formattedPrompt.toLowerCase().includes(c.toLowerCase())
    ) ? "pass" : "fail",
    platformCompatibility: adapted.platform === config.platform && adapted.sections.length > 0 ? "pass" : "fail"
  };
  const warnings = [];
  if (!intentCheck.preserved) {
    warnings.push(
      `Some explicit details could not be verified in the final prompt: ${intentCheck.missingItems.join(", ")}.`
    );
  }
  for (const c of unresolvedContradictions) {
    warnings.push(c.message);
  }
  if (ir.unresolvedAmbiguities.length > 0 && !config.selectedAmbiguityId) {
    warnings.push(
      'Some parts of your request have multiple interpretations\u2014review "What Did You Mean?" or adjust the listed assumptions.'
    );
  }
  if (classifiedAssumptions.some(
    (a) => a.category === "uncertain" || a.category === "critical_missing"
  )) {
    warnings.push(
      "Missing technical context required conservative assumptions; verify them before running your coding agent."
    );
  }
  const hasCriticalMissingInformation = classifiedAssumptions.some((a) => a.category === "critical_missing") || ir.zeroContextActive && ir.unresolvedAmbiguities.length > 0 && ir.targets.length === 0 && !config.selectedAmbiguityId;
  let status = "ready";
  if (!intentCheck.preserved || dimensions.constraintPreservation === "fail" || unresolvedContradictions.length > 0 || hasCriticalMissingInformation && !config.selectedAmbiguityId) {
    status = "needs_clarification";
  } else if (warnings.length > 0 || classifiedAssumptions.some((a) => a.category !== "supported")) {
    status = "ready_with_warnings";
  }
  const statusLabel = status === "ready" ? "Ready" : status === "ready_with_warnings" ? "Ready with warnings" : "Needs clarification";
  return {
    validatedSections,
    adaptedPrompt: adapted.formattedPrompt,
    displayName: adapted.displayName,
    adaptationNotes: adapted.adaptationNotes,
    issues: allIssues,
    validationReport: {
      status,
      statusLabel,
      warnings,
      autoCorrections,
      repairPassesUsed,
      dimensions,
      classifiedAssumptions,
      intentPreserved: intentCheck.preserved
    }
  };
}

// src/engine/modules/07-finalPromptComposer.ts
function composeFinalPrompt(sections, ir, config) {
  const controlled = runQualityController(sections, ir, config);
  const finalPrompt = controlled.adaptedPrompt;
  const changes = [];
  changes.push({
    id: "chg-objective",
    category: "objective",
    title: "Identified actual objective",
    detail: ir.extractedIntent.secondaryObjectives.length > 0 ? `Separated primary objective ("${ir.extractedIntent.primaryObjective}") and ${ir.extractedIntent.secondaryObjectives.length} secondary objective(s).` : `Extracted primary objective: "${ir.extractedIntent.primaryObjective}".`
  });
  const catLabels = ir.taskClassification.categories.map((c) => TASK_DEFINITION_MAP[c]?.label ?? c).join(" + ");
  changes.push({
    id: "chg-classification",
    category: "requirements",
    title: `Classified task (${catLabels})`,
    detail: `Applied ${config.mode} generation depth with task-specific context expansion (${ir.addedRequirements.length} contextual item(s)).`
  });
  if (ir.typoCorrections.length > 0 || ir.slopTranslations.length > 0) {
    changes.push({
      id: "chg-normalization",
      category: "implementation",
      title: "Normalized slang and spelling",
      detail: `Resolved ${ir.typoCorrections.length} typo(s) and ${ir.slopTranslations.length} slang/shorthand term(s) while preserving technical terms.`
    });
  }
  if (ir.assumptions.length > 0) {
    changes.push({
      id: "chg-assumptions",
      category: "requirements",
      title: "Separated assumptions from explicit requirements",
      detail: `Listed ${ir.assumptions.length} explicit assumption(s) separately so they can be verified or adjusted.`
    });
  }
  if (config.dontBreakMyShit || ir.constraints.length > 0) {
    changes.push({
      id: "chg-preservation",
      category: "preservation",
      title: "Added preservation & constraint guardrails",
      detail: config.dontBreakMyShit ? "Included inspect-first and non-regression rules via Don\u2019t Break My Shit mode." : `Included ${ir.constraints.length} explicit constraint(s).`
    });
  }
  if (ir.verificationSteps.length > 0) {
    changes.push({
      id: "chg-verification",
      category: "verification",
      title: "Added verification criteria",
      detail: `Added ${ir.verificationSteps.length} actionable completion check(s).`
    });
  }
  changes.push({
    id: "chg-platform-adapter",
    category: "platform_adaptation",
    title: `Adapted structure for ${controlled.displayName}`,
    detail: controlled.adaptationNotes.length > 0 ? controlled.adaptationNotes.join(" ") : `Structured sections and workflow framing for ${controlled.displayName}.`
  });
  if (controlled.validationReport.autoCorrections.length > 0) {
    changes.push({
      id: "chg-quality-repair",
      category: "preservation",
      title: `Quality Controller applied ${controlled.validationReport.autoCorrections.length} automatic correction(s)`,
      detail: controlled.validationReport.autoCorrections.join(" ")
    });
  }
  return {
    finalPrompt,
    changes,
    issues: controlled.issues,
    validationReport: controlled.validationReport
  };
}

// src/engine/scoring/slopScore.ts
function gradeForScore(score) {
  if (score >= 80) return { grade: "PURE_SLOP", label: "Pure Slop" };
  if (score >= 60) return { grade: "CHAOTIC", label: "Chaotic" };
  if (score >= 40) return { grade: "ROUGH", label: "Rough Draft" };
  if (score >= 20) return { grade: "DECENT", label: "Decent" };
  return { grade: "CLEAN", label: "Suspiciously Clean" };
}
function computeSlopScore(normalized, intent, config, finalPromptLength) {
  const words = normalized.rawInput.toLowerCase().split(/[^a-z0-9']+/i).filter(Boolean);
  const wordCount = Math.max(1, words.length);
  const vagueCount = words.filter((w) => VAGUE_TOKENS.has(w)).length;
  const vagueRatio = vagueCount / wordCount;
  let vaguenessPenalty = Math.round(vagueRatio * 24);
  if (wordCount <= 4) vaguenessPenalty += 12;
  else if (wordCount <= 8) vaguenessPenalty += 6;
  vaguenessPenalty = Math.min(30, vaguenessPenalty);
  const slangHits = normalized.slopTranslations.length + normalized.typoCorrections.length;
  const slangDensity = Math.min(
    20,
    Math.round(slangHits / Math.max(3, wordCount) * 45)
  );
  const profanityIntensity = Math.min(
    15,
    normalized.profanityCount * 5 + Math.min(5, Math.floor(normalized.punctuationIntensity / 2))
  );
  const hasTech = intent.extractedIntent.technicalKeywords.length > 0 || config.injectedContext.techStack.length > 0;
  const hasFiles = intent.targets.length > 0 || config.injectedContext.targetFiles.length > 0;
  const hasConstraints = intent.extractedIntent.constraints.length > 0;
  let missingContextPenalty = 0;
  if (!hasTech) missingContextPenalty += 8;
  if (!hasFiles) missingContextPenalty += 6;
  if (!hasConstraints) missingContextPenalty += 6;
  const hasLineBreaksOrBullets = /\n/.test(normalized.rawInput) || /[-*•]\s/.test(normalized.rawInput);
  const hasMultipleClauses = intent.extractedIntent.secondaryObjectives.length > 0 || /[.;:]/.test(normalized.rawInput);
  let structuralDeficit = 15;
  if (hasLineBreaksOrBullets) structuralDeficit -= 8;
  if (hasMultipleClauses) structuralDeficit -= 4;
  if (wordCount >= 18) structuralDeficit -= 3;
  structuralDeficit = Math.max(0, structuralDeficit);
  const inputScore = Math.max(
    0,
    Math.min(
      100,
      vaguenessPenalty + slangDensity + profanityIntensity + missingContextPenalty + structuralDeficit
    )
  );
  const { grade, label } = gradeForScore(inputScore);
  return {
    inputScore,
    outputClarityScore: finalPromptLength > 0 ? Math.min(98, 70 + Math.floor(finalPromptLength / 200)) : null,
    grade,
    label,
    isHeuristic: true,
    factors: {
      vaguenessPenalty,
      slangDensity,
      profanityIntensity,
      missingContextPenalty,
      structuralDeficit
    }
  };
}

// src/engine/core/pipeline.ts
function timed(trace, stage, fn, summarize) {
  const start = performance.now();
  const result = fn();
  const durationMs = Number((performance.now() - start).toFixed(2));
  trace.push({
    stage,
    durationMs,
    summary: summarize(result)
  });
  return result;
}
function runPromptPipeline(request) {
  const trace = [];
  const config = structuredClone(request.config);
  const validated = timed(
    trace,
    "input_validation",
    () => validateInput(request.rawInput),
    (v) => v.wasTruncated ? `Validated and truncated input from ${v.originalLength} chars.` : `Validated ${v.originalLength} chars.`
  );
  const normalized = timed(
    trace,
    "input_normalization",
    () => normalizeInput(validated.sanitizedInput),
    (n) => `Normalized text (${n.typoCorrections.length} typos, ${n.slopTranslations.length} slang terms).`
  );
  const slang = timed(
    trace,
    "slang_recognition",
    () => recognizeSlang(normalized),
    (s) => `Recognized ${s.detectedSlang.length} slang expression(s) (praiseOnly=${s.isPurePraiseStatement}).`
  );
  const profanity = timed(
    trace,
    "profanity_interpretation",
    () => interpretProfanity(normalized),
    (p) => `Analyzed ${p.detectedProfanity.length} profanity token(s) (polarity=${p.polarity}, sarcasm=${p.sarcasmDetected}).`
  );
  const emotion = timed(
    trace,
    "emotional_context_detection",
    () => detectEmotionalContext(normalized, slang, profanity),
    (e) => `Tone=${e.emotionalTone}, intensity=${e.changeIntensity}, frustration=${e.frustrationLevel}.`
  );
  const intent = timed(
    trace,
    "intent_extraction",
    () => extractIntent(normalized, config.injectedContext, slang, profanity),
    (i) => `Primary objective: "${i.extractedIntent.primaryObjective}" (+${i.extractedIntent.secondaryObjectives.length} secondary).`
  );
  const classification = timed(
    trace,
    "task_classification",
    () => classifyTask(normalized, intent, profanity),
    (c) => `Classified as ${c.categories.join(", ")} (confidence ${c.confidence}).`
  );
  const expansion = timed(
    trace,
    "context_expansion",
    () => expandContext(normalized, intent, classification, config),
    (e) => `Added ${e.addedRequirements.length} functional, ${e.nonFunctionalRequirements.length} non-functional, ${e.verificationSteps.length} checks.`
  );
  const assumptionOut = timed(
    trace,
    "assumption_and_disambiguation",
    () => identifyAssumptions(
      normalized,
      intent,
      classification,
      config,
      slang,
      profanity
    ),
    (a) => `Identified ${a.assumptions.length} assumptions, ${a.ambiguityCandidates.length} ambiguity candidates.`
  );
  const combinedConstraints = [
    ...intent.extractedIntent.constraints.map((text, idx) => ({
      id: `con-exp-${idx + 1}`,
      text,
      provenance: "explicit"
    })),
    ...expansion.preservationConstraints
  ];
  let ruleConfidence = classification.confidence;
  if (intent.hasExplicitAction) ruleConfidence += 0.1;
  if (intent.targets.length > 0) ruleConfidence += 0.08;
  if (assumptionOut.unresolvedAmbiguities.length > 0) ruleConfidence -= 0.18;
  if (slang.hasUncertaintySlang && !assumptionOut.selectedAmbiguityRequirement) {
    ruleConfidence -= 0.08;
  }
  ruleConfidence = Number(Math.max(0.2, Math.min(0.95, ruleConfidence)).toFixed(2));
  const intentAnalysis = {
    primaryIntent: intent.extractedIntent.primaryObjective,
    secondaryIntents: intent.extractedIntent.secondaryObjectives,
    taskCategory: classification.primary,
    emotionalTone: emotion.emotionalTone,
    frustrationLevel: emotion.frustrationLevel,
    urgencyLevel: emotion.urgencyLevel,
    emphasisLevel: emotion.emphasisLevel,
    changeIntensity: emotion.changeIntensity,
    detectedSlang: slang.detectedSlang,
    detectedProfanity: profanity.detectedProfanity,
    explicitConstraints: intent.extractedIntent.constraints,
    ambiguities: assumptionOut.unresolvedAmbiguities.map((a) => a.text),
    confidence: ruleConfidence
  };
  const ir = {
    rawInput: request.rawInput,
    normalizedText: normalized.normalizedText,
    preservedTokens: normalized.preservedTokens,
    slopTranslations: normalized.slopTranslations,
    typoCorrections: normalized.typoCorrections,
    extractedIntent: intent.extractedIntent,
    emotionalContext: {
      frustrationLevel: emotion.frustrationLevel,
      urgency: normalized.urgencySignal,
      profanityDetected: profanity.detectedProfanity.length > 0,
      painTargets: normalized.painTargets
    },
    taskClassification: {
      primary: classification.primary,
      secondary: classification.secondary,
      categories: classification.categories,
      confidence: classification.confidence
    },
    goals: [
      {
        id: "goal-primary",
        text: intent.extractedIntent.primaryObjective,
        provenance: "explicit"
      },
      ...intent.extractedIntent.secondaryObjectives.map((text, idx) => ({
        id: `goal-sec-${idx + 1}`,
        text,
        provenance: "explicit"
      }))
    ],
    targets: intent.targets.map((text, idx) => ({
      id: `tgt-${idx + 1}`,
      text,
      provenance: "explicit"
    })),
    constraints: combinedConstraints,
    desiredOutcomes: intent.extractedIntent.desiredOutcomes.map((text, idx) => ({
      id: `out-${idx + 1}`,
      text,
      provenance: "inferred"
    })),
    existingFunctionality: intent.extractedIntent.existingFunctionalityRefs.map(
      (text, idx) => ({
        id: `ext-${idx + 1}`,
        text,
        provenance: "explicit"
      })
    ),
    addedRequirements: expansion.addedRequirements,
    nonFunctionalRequirements: expansion.nonFunctionalRequirements,
    errorHandlingGuidance: expansion.errorHandlingGuidance,
    completionConditions: expansion.completionConditions,
    assumptions: assumptionOut.assumptions,
    unresolvedAmbiguities: assumptionOut.unresolvedAmbiguities,
    verificationSteps: expansion.verificationSteps,
    ambiguityCandidates: assumptionOut.ambiguityCandidates,
    zeroContextActive: expansion.zeroContextActive,
    intentAnalysis
  };
  const blueprint = timed(
    trace,
    "instruction_architecture",
    () => buildInstructionBlueprint(
      ir,
      config,
      expansion.projectContextNotes,
      assumptionOut.selectedAmbiguityRequirement
    ),
    (sections) => `Built ${sections.length} instruction sections (${config.mode} / ${config.personality}).`
  );
  const composed = timed(
    trace,
    "quality_controller_and_assembly",
    () => composeFinalPrompt(blueprint, ir, config),
    (c) => `Status=${c.validationReport.statusLabel}, assembled ${c.finalPrompt.length} char prompt.`
  );
  const slopScore = computeSlopScore(
    normalized,
    intent,
    config,
    composed.finalPrompt.length
  );
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  const id = `prompt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    createdAt,
    status: "completed",
    rawInput: request.rawInput,
    enhancedPrompt: composed.finalPrompt,
    config,
    ir,
    slopScore,
    changes: composed.changes,
    assumptions: ir.assumptions,
    ambiguities: ir.ambiguityCandidates,
    critique: composed.issues,
    validationReport: composed.validationReport,
    intentAnalysis,
    revisions: [
      {
        id: `rev-1-${Date.now()}`,
        label: `Initial (${config.mode} \xB7 ${config.personality})`,
        createdAt,
        enhancedPrompt: composed.finalPrompt,
        config: structuredClone(config)
      }
    ],
    trace
  };
}
function buildProjectContextNotesFromConfig(ir, config) {
  const notes = [];
  const ctx = config.injectedContext;
  if (ctx.techStack.length > 0) {
    notes.push(`Target stack: ${ctx.techStack.join(", ")}.`);
  } else if (ir.extractedIntent.technicalKeywords.length > 0) {
    notes.push(
      `Detected technical terms: ${ir.extractedIntent.technicalKeywords.join(", ")}.`
    );
  }
  if (ctx.targetFiles.length > 0) {
    notes.push(`Target files/paths: ${ctx.targetFiles.join(", ")}.`);
  }
  if (ctx.additionalNotes.trim()) {
    notes.push(`Project notes: ${ctx.additionalNotes.trim()}`);
  }
  if (ir.zeroContextActive) {
    notes.push(
      "Minimal technical context was provided; inspect the existing repository structure, package manifests, and conventions before implementing changes."
    );
  }
  return notes;
}
function renderFromIR(ir, config, projectContextNotes, selectedAmbiguityRequirement) {
  const blueprint = buildInstructionBlueprint(
    ir,
    config,
    projectContextNotes,
    selectedAmbiguityRequirement
  );
  const composed = composeFinalPrompt(blueprint, ir, config);
  return { blueprint, composed };
}
function rebuildWithAssumptions(previousResult, nextAssumptions) {
  if (!previousResult.ir) return previousResult;
  const updatedIr = {
    ...previousResult.ir,
    assumptions: nextAssumptions
  };
  const projectContextNotes = buildProjectContextNotesFromConfig(
    updatedIr,
    previousResult.config
  );
  const { composed } = renderFromIR(
    updatedIr,
    previousResult.config,
    projectContextNotes
  );
  const nextRevisions = [
    ...previousResult.revisions ?? [],
    {
      id: `rev-asm-${Date.now()}`,
      label: `Updated assumptions (${nextAssumptions.length})`,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      enhancedPrompt: composed.finalPrompt,
      config: structuredClone(previousResult.config)
    }
  ];
  return {
    ...previousResult,
    enhancedPrompt: composed.finalPrompt,
    ir: updatedIr,
    assumptions: nextAssumptions,
    changes: composed.changes,
    critique: composed.issues,
    validationReport: composed.validationReport,
    revisions: nextRevisions
  };
}
function switchPlatformFromResult(previousResult, platform) {
  const nextConfig = {
    ...structuredClone(previousResult.config),
    platform
  };
  if (!previousResult.ir) {
    return runPromptPipeline({
      rawInput: previousResult.rawInput,
      config: nextConfig
    });
  }
  const projectContextNotes = buildProjectContextNotesFromConfig(
    previousResult.ir,
    nextConfig
  );
  let selectedAmbiguityRequirement;
  if (nextConfig.selectedAmbiguityId) {
    selectedAmbiguityRequirement = previousResult.ambiguities.find(
      (a) => a.id === nextConfig.selectedAmbiguityId
    )?.injectedRequirement;
  }
  const { composed } = renderFromIR(
    previousResult.ir,
    nextConfig,
    projectContextNotes,
    selectedAmbiguityRequirement
  );
  return {
    ...previousResult,
    config: nextConfig,
    enhancedPrompt: composed.finalPrompt,
    changes: composed.changes,
    critique: composed.issues,
    validationReport: composed.validationReport,
    revisions: [
      ...previousResult.revisions ?? [],
      {
        id: `rev-plat-${Date.now()}`,
        label: `Switched platform (${platform})`,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        enhancedPrompt: composed.finalPrompt,
        config: structuredClone(nextConfig)
      }
    ]
  };
}

// src/engine/core/iterator.ts
var ACTION_LABELS = {
  more_detailed: "More detailed",
  shorter: "Shorter",
  focus_design: "Focus on design",
  focus_performance: "Prioritize performance",
  lock_architecture: "Lock architecture",
  add_error_handling: "Add error handling",
  simpler_implementation: "Simpler implementation",
  specific_testing: "Specific testing",
  more_specific: "More specific",
  custom: "Custom refinement"
};
function iteratePrompt(request) {
  const { previousResult, action, customInstruction } = request;
  const nextConfig = structuredClone(previousResult.config);
  const addConstraint = (constraint) => {
    if (!nextConfig.injectedContext.constraints.includes(constraint)) {
      nextConfig.injectedContext.constraints.push(constraint);
    }
  };
  switch (action) {
    case "more_detailed":
      if (nextConfig.mode === "quick") {
        nextConfig.mode = "detailed";
      } else if (nextConfig.mode === "detailed") {
        nextConfig.mode = "extreme";
      } else {
        nextConfig.personality = "extremely_detailed";
      }
      break;
    case "shorter":
      nextConfig.mode = nextConfig.mode === "extreme" ? "detailed" : "quick";
      if (nextConfig.personality === "extremely_detailed") {
        nextConfig.personality = "direct";
      }
      break;
    case "focus_design":
      addConstraint(
        "Prioritize visual hierarchy, typography, spacing, responsive layout, and subtle accessible interactions."
      );
      break;
    case "focus_performance":
      addConstraint(
        "Prioritize runtime performance, minimize unnecessary allocations/re-renders, and verify bottleneck impact."
      );
      break;
    case "lock_architecture":
      nextConfig.dontBreakMyShit = true;
      nextConfig.personality = "minimal_changes";
      addConstraint(
        "Do not change the existing architecture, module boundaries, or public interfaces."
      );
      break;
    case "add_error_handling":
      addConstraint(
        "Add explicit input validation, null/boundary checks, and clear recoverable error handling for failure paths."
      );
      break;
    case "simpler_implementation":
      addConstraint(
        "Prefer the simplest modular implementation using existing project utilities; avoid unnecessary abstractions or dependencies."
      );
      break;
    case "specific_testing":
      addConstraint(
        "Include specific unit and edge-case verification steps covering happy paths, invalid inputs, and regression checks."
      );
      break;
    case "more_specific":
      addConstraint(
        "Specify exact file paths, interfaces, and concrete acceptance criteria before modifying code."
      );
      break;
    case "custom":
      if (customInstruction?.trim()) {
        addConstraint(customInstruction.trim());
      }
      break;
  }
  const nextResult = runPromptPipeline({
    rawInput: previousResult.rawInput,
    config: nextConfig
  });
  const label = action === "custom" && customInstruction?.trim() ? `Custom: ${customInstruction.trim().slice(0, 32)}` : ACTION_LABELS[action];
  const previousRevisions = previousResult.revisions ?? [
    {
      id: `rev-0-${Date.now()}`,
      label: "Previous version",
      createdAt: previousResult.createdAt,
      enhancedPrompt: previousResult.enhancedPrompt,
      config: structuredClone(previousResult.config)
    }
  ];
  return {
    ...nextResult,
    revisions: [
      ...previousRevisions,
      {
        id: `rev-${previousRevisions.length + 1}-${Date.now()}`,
        label,
        createdAt: nextResult.createdAt,
        enhancedPrompt: nextResult.enhancedPrompt,
        config: structuredClone(nextResult.config)
      }
    ]
  };
}

// src/engine/core/repair.ts
var UNREALISTIC_PATTERNS = [
  { pattern: /\b100%\s*bug[- ]?free\b/i, phrase: "100% bug-free" },
  { pattern: /\bzero\s+(?:bugs|latency|errors)\b/i, phrase: "zero bugs/latency" },
  { pattern: /\bnever\s+fail(?:s)?\b/i, phrase: "never fail" },
  { pattern: /\bperfect\s+everything\b/i, phrase: "perfect everything" },
  { pattern: /\bsolve\s+everything\b/i, phrase: "solve everything" }
];
function deduplicateLines(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const seen = /* @__PURE__ */ new Set();
  const kept = [];
  let removedCount = 0;
  for (const line of lines) {
    const key = line.toLowerCase().replace(/^[-*•\d.)\s]+/, "").replace(/[.!?\s]+$/g, "");
    if (!key) continue;
    if (seen.has(key)) {
      removedCount += 1;
      continue;
    }
    seen.add(key);
    kept.push(line);
  }
  return {
    dedupedText: kept.join("\n"),
    removedCount
  };
}
function repairPrompt(rawExistingPrompt, config) {
  const validated = validateInput(rawExistingPrompt);
  const original = validated.sanitizedInput;
  const lower = original.toLowerCase();
  const diagnostics = [];
  const { dedupedText, removedCount } = deduplicateLines(original);
  if (removedCount > 0) {
    diagnostics.push({
      id: "rep-duplication",
      category: "unnecessary_repetition",
      severity: "warning",
      title: `Removed ${removedCount} duplicate instruction line(s)`,
      detail: "Repeated instructions dilute signal and increase the risk of conflicting edits."
    });
  }
  const hasStructure = /(?:^|\n)\s*(?:#{1,3}\s|[-*•]\s|\d+\.\s)/m.test(original);
  if (original.length > 160 && !hasStructure) {
    diagnostics.push({
      id: "rep-hierarchy",
      category: "poor_hierarchy",
      severity: "warning",
      title: "Unstructured wall of text",
      detail: "Long prompt lacked clear sections for Objective, Requirements, Constraints, and Verification."
    });
  }
  const hasVerification = /\b(verify|verification|test|tests|unit test|check|confirm|acceptance|criteria|assert|ensure)\b/i.test(
    lower
  );
  if (!hasVerification) {
    diagnostics.push({
      id: "rep-completion",
      category: "missing_completion_criteria",
      severity: "warning",
      title: "Missing completion & verification criteria",
      detail: "Original prompt did not tell the coding agent how to verify the work is done."
    });
  }
  const hasConstraints = /\b(without|don't|do not|never|avoid|preserve|keep|constraint|must not|limit)\b/i.test(
    lower
  );
  if (!hasConstraints) {
    diagnostics.push({
      id: "rep-constraints",
      category: "missing_constraints",
      severity: "info",
      title: "Missing scope & safety constraints",
      detail: "Added non-regression boundaries so the agent does not touch unrelated working code."
    });
  }
  const unrealisticHits = UNREALISTIC_PATTERNS.filter(
    (u) => u.pattern.test(original)
  ).map((u) => u.phrase);
  if (unrealisticHits.length > 0) {
    diagnostics.push({
      id: "rep-unrealistic",
      category: "unrealistic_expectations",
      severity: "warning",
      title: "Unrealistic or unverifiable absolutes",
      detail: `Replaced absolute expectations (${unrealisticHits.join(", ")}) with concrete, testable verification steps.`
    });
  }
  const hasRewrite = /\b(rewrite\s+everything|start\s+from\s+scratch|nuke)\b/i.test(lower);
  const hasKeep = /\b(preserve|keep\s+everything|don't\s+change\s+anything|without\s+changing\s+anything|without\s+modifying|without\s+breaking)\b/i.test(
    lower
  );
  if (hasRewrite && hasKeep) {
    diagnostics.push({
      id: "rep-contradiction",
      category: "contradictions",
      severity: "error",
      title: "Contradictory scope directives",
      detail: "Prompt requests both a full rewrite and preserving existing code; prioritized safe preservation unless explicitly scoped."
    });
  }
  let cleanedForPipeline = dedupedText;
  for (const entry of UNREALISTIC_PATTERNS) {
    cleanedForPipeline = cleanedForPipeline.replace(entry.pattern, "reliable and tested");
  }
  const transformationResult = runPromptPipeline({
    rawInput: cleanedForPipeline,
    config
  });
  if ((transformationResult.ambiguities.length ?? 0) > 0) {
    diagnostics.push({
      id: "rep-ambiguity",
      category: "ambiguous_instructions",
      severity: "warning",
      title: "Ambiguous instructions detected",
      detail: transformationResult.ir?.unresolvedAmbiguities[0]?.text ?? "Prompt leaves multiple plausible interpretations."
    });
  }
  if (!transformationResult.ir?.targets.length && transformationResult.ir?.zeroContextActive) {
    diagnostics.push({
      id: "rep-missing-req",
      category: "missing_requirements",
      severity: "info",
      title: "Missing target files or technical context",
      detail: "Added workspace inspection instructions and explicitly labeled assumptions."
    });
  }
  const whatChanged = [
    ...diagnostics.map((d, idx) => ({
      id: `rep-chg-${idx + 1}`,
      category: "requirements",
      title: d.title,
      detail: d.detail
    })),
    ...transformationResult.changes
  ];
  return {
    originalPrompt: rawExistingPrompt,
    repairedPrompt: transformationResult.enhancedPrompt,
    diagnostics,
    whatChanged,
    transformationResult: {
      ...transformationResult,
      rawInput: rawExistingPrompt,
      changes: whatChanged
    }
  };
}

// src/engine/index.ts
var slopPrompterEngine = {
  isAvailable: true,
  version: "1.0.0",
  transform(request) {
    return runPromptPipeline(request);
  },
  iterate(request) {
    return iteratePrompt(request);
  },
  repair(rawExistingPrompt, config) {
    return repairPrompt(rawExistingPrompt, config);
  },
  updateAssumptions(result, assumptions) {
    return rebuildWithAssumptions(result, assumptions);
  },
  switchPlatform(result, platform) {
    return switchPlatformFromResult(result, platform);
  }
};

// src/shared/runtimeProtocol.ts
var RUNTIME_PROTOCOL_VERSION = "2.0";

// src/context/projectScanner.ts
import {
  existsSync as existsSync3,
  readdirSync,
  readFileSync as readFileSync3,
  realpathSync,
  statSync
} from "node:fs";
import { basename, dirname as dirname2, join as join3, relative, resolve as resolve2 } from "node:path";
var IGNORED_DIRS = /* @__PURE__ */ new Set([
  "node_modules",
  ".git",
  "dist",
  "dist-runtime",
  "dist-ssr",
  "build",
  "target",
  ".venv",
  "venv",
  "coverage",
  ".next",
  ".turbo"
]);
var SECRET_FILE_REGEX = /^(?:\.env(?:\..+)?|\.npmrc|\.pypirc|id_rsa.*|credentials.*|secrets.*)$|\.(?:pem|key|pfx|p12)$/i;
var KNOWN_FRAMEWORKS = [
  "react",
  "next",
  "vue",
  "svelte",
  "astro",
  "vite",
  "tailwindcss",
  "express",
  "fastify",
  "nestjs",
  "prisma",
  "drizzle-orm",
  "vitest",
  "jest",
  "playwright",
  "zod",
  "typescript"
];
var STOP_WORDS = /* @__PURE__ */ new Set([
  "the",
  "this",
  "that",
  "with",
  "from",
  "into",
  "make",
  "build",
  "fix",
  "add",
  "update",
  "change",
  "existing",
  "file",
  "files",
  "app",
  "code",
  "please",
  "help",
  "without",
  "touch"
]);
function uniqueStrings2(values) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const val of values) {
    const clean = val.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}
function isSafePathInsideRoot(resolvedRoot, candidatePath) {
  try {
    const realTarget = realpathSync(candidatePath);
    const rel = relative(resolvedRoot, realTarget);
    return !rel.startsWith("..") && !relative(resolvedRoot, resolvedRoot).startsWith("..");
  } catch {
    return false;
  }
}
function findProjectRoot(startPath) {
  let current = resolve2(startPath);
  for (let depth = 0; depth < 5; depth++) {
    try {
      if (!existsSync3(current) || !statSync(current).isDirectory()) {
        const parent2 = dirname2(current);
        if (parent2 === current) return null;
        current = parent2;
        continue;
      }
      if (existsSync3(join3(current, "package.json")) || existsSync3(join3(current, ".git")) || existsSync3(join3(current, "pyproject.toml")) || existsSync3(join3(current, "Cargo.toml")) || existsSync3(join3(current, "go.mod"))) {
        return realpathSync(current);
      }
    } catch {
      return null;
    }
    const parent = dirname2(current);
    if (parent === current) break;
    current = parent;
  }
  try {
    const resolved = realpathSync(resolve2(startPath));
    return statSync(resolved).isDirectory() ? resolved : null;
  } catch {
    return null;
  }
}
function extractInstructionHeadings(filePath, maxItems = 15) {
  if (SECRET_FILE_REGEX.test(basename(filePath))) return [];
  try {
    const content = readFileSync3(filePath, "utf8").slice(0, 12e3);
    const lines = content.split(/\r?\n/);
    const extracted = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^#{1,3}\s+/.test(trimmed)) {
        extracted.push(trimmed.replace(/^#{1,3}\s+/, "").trim());
      } else if (/^[-*]\s+/.test(trimmed) && trimmed.length <= 140) {
        extracted.push(trimmed.replace(/^[-*]\s+/, "").trim());
      }
      if (extracted.length >= maxItems) break;
    }
    return uniqueStrings2(extracted);
  } catch {
    return [];
  }
}
function matchRelevantFiles(resolvedRoot, prompt, maxMatches = 6, extraExcludedDirs = [], extraExcludedFiles = []) {
  if (!prompt.trim() || maxMatches <= 0) return [];
  const rawTokens = prompt.toLowerCase().split(/[^a-z0-9._/-]+/).filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  if (rawTokens.length === 0) return [];
  const userExcludedDirs = new Set(extraExcludedDirs.map((d) => d.toLowerCase()));
  const userExcludedFiles = new Set(
    extraExcludedFiles.map((f) => f.toLowerCase())
  );
  const matches = [];
  const queue = [
    { dir: resolvedRoot, depth: 0 }
  ];
  while (queue.length > 0 && matches.length < maxMatches) {
    const item = queue.shift();
    let entries;
    try {
      entries = readdirSync(item.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (matches.length >= maxMatches) break;
      if (entry.isSymbolicLink()) continue;
      if (IGNORED_DIRS.has(entry.name) || SECRET_FILE_REGEX.test(entry.name) || userExcludedDirs.has(entry.name.toLowerCase()) || userExcludedFiles.has(entry.name.toLowerCase())) {
        continue;
      }
      const fullPath = join3(item.dir, entry.name);
      const relPath = relative(resolvedRoot, fullPath).replace(/\\/g, "/");
      if (userExcludedFiles.has(relPath.toLowerCase()) || userExcludedDirs.has(relPath.toLowerCase())) {
        continue;
      }
      if (entry.isDirectory()) {
        if (item.depth < 2) {
          queue.push({ dir: fullPath, depth: item.depth + 1 });
        }
      } else if (entry.isFile()) {
        const lowerRel = relPath.toLowerCase();
        if (rawTokens.some(
          (tok) => lowerRel.includes(tok) || entry.name.toLowerCase() === tok
        )) {
          matches.push(relPath);
        }
      }
    }
  }
  return uniqueStrings2(matches);
}
var ProjectAwarenessScanner = class {
  cache = /* @__PURE__ */ new Map();
  cacheTtlMs;
  constructor(options = {}) {
    this.cacheTtlMs = options.cacheTtlMs ?? 6e4;
  }
  clearCache() {
    this.cache.clear();
  }
  scan(projectRootInput, prompt = "", awarenessCfg) {
    const started = performance.now();
    if (awarenessCfg?.enabled === false) return null;
    const resolvedRoot = findProjectRoot(projectRootInput);
    if (!resolvedRoot) return null;
    const detectInstructions = awarenessCfg?.detectInstructions !== false;
    const analyzeFiles = awarenessCfg?.analyzeRelevantFiles !== false;
    const detectConventions = awarenessCfg?.detectConventions !== false;
    const detectTestAndBuild = awarenessCfg?.detectTestAndBuild !== false;
    const maxRelevantFiles = awarenessCfg?.maxRelevantFiles ?? 6;
    const excludedDirs = awarenessCfg?.excludedDirs ?? [];
    const excludedFiles = awarenessCfg?.excludedFiles ?? [];
    const optsKey = `${detectInstructions}:${detectConventions}:${detectTestAndBuild}:${excludedDirs.join(",")}`;
    const pkgPath = join3(resolvedRoot, "package.json");
    let manifestMtimeMs = 0;
    try {
      if (existsSync3(pkgPath)) {
        manifestMtimeMs = statSync(pkgPath).mtimeMs;
      }
    } catch {
      manifestMtimeMs = 0;
    }
    const now = Date.now();
    const cached = this.cache.get(`${resolvedRoot}::${optsKey}`);
    if (cached && cached.manifestMtimeMs === manifestMtimeMs && now - cached.cachedAt <= this.cacheTtlMs) {
      const relevantFiles2 = analyzeFiles ? matchRelevantFiles(
        resolvedRoot,
        prompt,
        maxRelevantFiles,
        excludedDirs,
        excludedFiles
      ) : [];
      return {
        ...cached.value,
        relevantFiles: relevantFiles2,
        cacheHit: true,
        scanDurationMs: Number((performance.now() - started).toFixed(2))
      };
    }
    const languages = [];
    const frameworks = [];
    const conventions = [];
    const topLevelDirs = [];
    const documentationFiles = [];
    const instructionFiles = [];
    const existingRuleHeadings = [];
    let projectName = basename(resolvedRoot);
    let testCommand;
    let buildCommand;
    let typecheckCommand;
    let lintCommand;
    if (existsSync3(pkgPath) && isSafePathInsideRoot(resolvedRoot, pkgPath)) {
      try {
        const parsed = JSON.parse(readFileSync3(pkgPath, "utf8"));
        if (typeof parsed.name === "string" && parsed.name.trim()) {
          projectName = parsed.name.trim();
        }
        if (parsed.type === "module") conventions.push("ES Modules");
        const depNames = /* @__PURE__ */ new Set([
          ...Object.keys(parsed.dependencies ?? {}),
          ...Object.keys(parsed.devDependencies ?? {})
        ]);
        for (const fw of KNOWN_FRAMEWORKS) {
          if (depNames.has(fw)) frameworks.push(fw);
        }
        if (depNames.has("typescript") || existsSync3(join3(resolvedRoot, "tsconfig.json"))) {
          languages.push("TypeScript");
        } else {
          languages.push("JavaScript");
        }
        const scripts = parsed.scripts ?? {};
        if (scripts.test) testCommand = "npm test";
        if (scripts.build) buildCommand = "npm run build";
        if (scripts.typecheck) typecheckCommand = "npm run typecheck";
        if (scripts.lint) lintCommand = "npm run lint";
      } catch {
      }
    }
    const tsconfigPath = join3(resolvedRoot, "tsconfig.json");
    if (existsSync3(tsconfigPath) && isSafePathInsideRoot(resolvedRoot, tsconfigPath)) {
      try {
        const tsconfig = JSON.parse(readFileSync3(tsconfigPath, "utf8"));
        if (tsconfig.compilerOptions?.strict) {
          conventions.push("TypeScript strict mode");
        }
      } catch {
      }
    }
    if (existsSync3(join3(resolvedRoot, "pyproject.toml"))) {
      languages.push("Python");
      if (!testCommand) testCommand = "pytest";
    }
    if (existsSync3(join3(resolvedRoot, "requirements.txt"))) {
      languages.push("Python");
    }
    if (existsSync3(join3(resolvedRoot, "Cargo.toml"))) {
      languages.push("Rust");
      if (!testCommand) testCommand = "cargo test";
    }
    if (existsSync3(join3(resolvedRoot, "go.mod"))) {
      languages.push("Go");
      if (!testCommand) testCommand = "go test ./...";
    }
    if (existsSync3(join3(resolvedRoot, "platformio.ini")) || existsSync3(join3(resolvedRoot, "CMakeLists.txt"))) {
      languages.push("C/C++");
    }
    try {
      const rootEntries = readdirSync(resolvedRoot, { withFileTypes: true });
      for (const entry of rootEntries) {
        if (entry.isSymbolicLink()) continue;
        if (IGNORED_DIRS.has(entry.name) || SECRET_FILE_REGEX.test(entry.name)) {
          continue;
        }
        if (entry.isDirectory()) {
          if (!entry.name.startsWith(".")) {
            topLevelDirs.push(entry.name);
          }
          if (entry.name.toLowerCase() === "docs") {
            documentationFiles.push("docs/");
          }
        } else if (entry.isFile()) {
          if (/^(?:README|CONTRIBUTING|ARCHITECTURE)\.md$/i.test(entry.name)) {
            documentationFiles.push(entry.name);
          }
        }
      }
    } catch {
    }
    if (detectInstructions) {
      for (const candidate of ["AGENTS.md", "GEMINI.md", "CLAUDE.md"]) {
        const p = join3(resolvedRoot, candidate);
        if (existsSync3(p) && isSafePathInsideRoot(resolvedRoot, p)) {
          instructionFiles.push(candidate);
          existingRuleHeadings.push(...extractInstructionHeadings(p, 12));
        }
      }
    }
    const baseContext = {
      resolvedRoot,
      projectName,
      languages: uniqueStrings2(languages),
      frameworks: uniqueStrings2(frameworks),
      topLevelDirs: topLevelDirs.slice(0, 12),
      conventions: detectConventions ? uniqueStrings2(conventions) : [],
      documentationFiles: uniqueStrings2(documentationFiles),
      instructionFiles: uniqueStrings2(instructionFiles),
      existingRuleHeadings: uniqueStrings2(existingRuleHeadings).slice(0, 24),
      testCommand: detectTestAndBuild ? testCommand : void 0,
      buildCommand: detectTestAndBuild ? buildCommand : void 0,
      typecheckCommand: detectTestAndBuild ? typecheckCommand : void 0,
      lintCommand: detectTestAndBuild ? lintCommand : void 0,
      relevantFiles: [],
      cacheHit: false,
      scanDurationMs: Number((performance.now() - started).toFixed(2))
    };
    this.cache.set(`${resolvedRoot}::${optsKey}`, {
      resolvedRoot,
      manifestMtimeMs,
      cachedAt: now,
      value: baseContext
    });
    const relevantFiles = analyzeFiles ? matchRelevantFiles(
      resolvedRoot,
      prompt,
      maxRelevantFiles,
      excludedDirs,
      excludedFiles
    ) : [];
    return {
      ...baseContext,
      relevantFiles,
      scanDurationMs: Number((performance.now() - started).toFixed(2))
    };
  }
};

// src/runtime/contextProvider.ts
function uniqueStrings3(values) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const val of values) {
    const clean = val.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}
var ContextProvider = class {
  scanner = new ProjectAwarenessScanner();
  clearCache() {
    this.scanner.clearCache();
  }
  resolve(request, preferences, options = {}) {
    const contextWarnings = [];
    const supplied = request.projectContext ?? {};
    const allowScan = options.projectAwareness?.enabled !== false;
    let scanned = null;
    if (allowScan && request.projectRoot && request.projectRoot.trim()) {
      try {
        scanned = this.scanner.scan(
          request.projectRoot,
          request.prompt,
          options.projectAwareness
        );
      } catch {
        contextWarnings.push(
          "Could not inspect projectRoot safely; continuing with supplied context."
        );
      }
    }
    const languages = uniqueStrings3([
      ...supplied.languages ?? [],
      ...scanned?.languages ?? [],
      ...preferences.preferredLanguages ?? []
    ]);
    const frameworks = uniqueStrings3([
      ...supplied.frameworks ?? [],
      ...scanned?.frameworks ?? []
    ]);
    const relevantFiles = uniqueStrings3([
      ...supplied.relevantFiles ?? [],
      ...scanned?.relevantFiles ?? []
    ]);
    const existingRuleHeadings = uniqueStrings3([
      ...supplied.existingRuleHeadings ?? [],
      ...scanned?.existingRuleHeadings ?? []
    ]);
    const projectName = supplied.projectName ?? scanned?.projectName;
    const testCommand = supplied.testCommand ?? scanned?.testCommand;
    const buildCommand = supplied.buildCommand ?? scanned?.buildCommand;
    const typecheckCommand = supplied.typecheckCommand ?? scanned?.typecheckCommand;
    const mergedScanned = scanned ? {
      ...scanned,
      projectName,
      languages,
      frameworks,
      relevantFiles,
      existingRuleHeadings,
      testCommand,
      buildCommand,
      typecheckCommand
    } : languages.length > 0 || frameworks.length > 0 || relevantFiles.length > 0 || testCommand || existingRuleHeadings.length > 0 ? {
      resolvedRoot: request.projectRoot ?? "",
      projectName,
      languages,
      frameworks,
      topLevelDirs: [],
      conventions: [],
      documentationFiles: [],
      instructionFiles: [],
      relevantFiles,
      existingRuleHeadings,
      testCommand,
      buildCommand,
      typecheckCommand,
      cacheHit: false,
      scanDurationMs: 0
    } : null;
    const techStack = uniqueStrings3([...languages, ...frameworks]);
    const constraints = [];
    for (const protectedPath of preferences.protectedPaths) {
      constraints.push(`Do not modify protected path: ${protectedPath}`);
    }
    const noteParts = [];
    if (supplied.notes?.trim()) noteParts.push(supplied.notes.trim());
    if (testCommand && preferences.runRelevantTests) {
      noteParts.push(`Verification command: ${testCommand}`);
    }
    if (typecheckCommand) {
      noteParts.push(`Typecheck command: ${typecheckCommand}`);
    }
    const snapshot = {
      projectName,
      languages,
      frameworks,
      testCommand,
      buildCommand,
      typecheckCommand,
      relevantFiles,
      existingRuleHeadings,
      notes: noteParts.join(" \xB7 ") || void 0
    };
    const injectedContext = {
      techStack,
      targetFiles: relevantFiles,
      constraints: uniqueStrings3(constraints),
      additionalNotes: noteParts.join(". ")
    };
    return { snapshot, scanned: mergedScanned, injectedContext, contextWarnings };
  }
};

// src/engine/v2/adaptivePolicy.ts
var OPTIMIZATION_TRADEOFF_REGEX = /\b(?:faster|optimize|speed\s+up|reduce\s+latency)\b.*\bwithout\s+(?:changing|breaking|altering)\s+(?:its\s+|the\s+|existing\s+)?(?:behaviou?r|output|api|contract)\b/i;
function classifyAmbiguityAndContradictions(ir, critique) {
  const contradictions = critique.filter((i) => i.axis === "contradiction");
  const warningContradictions = contradictions.filter(
    (c) => c.severity === "warning" || !c.autoFixed
  );
  if (warningContradictions.length > 0) {
    return {
      kind: "genuine_contradiction",
      clarifyingQuestions: warningContradictions.map((c) => c.message)
    };
  }
  if (OPTIMIZATION_TRADEOFF_REGEX.test(ir.rawInput)) {
    return {
      kind: "reasonable_tradeoff",
      clarifyingQuestions: [],
      tradeoffNote: "Performance optimization constrained to preserve observable behaviour and public outputs."
    };
  }
  const wordCount = ir.rawInput.trim().split(/\s+/).filter(Boolean).length;
  const hasSpecificTargetNoun = ir.targets.length > 0 || /\b(?:login|auth|authentication|navbar|header|footer|button|sidebar|modal|form|api|route|database|db|schema|dashboard|table|filtering|performance|test|tests|export|csv|pdf)\b/i.test(
    ir.rawInput
  );
  const isVagueShort = ir.zeroContextActive && wordCount <= 4 && !hasSpecificTargetNoun || wordCount <= 3 && !hasSpecificTargetNoun && ir.unresolvedAmbiguities.length > 0;
  if (isVagueShort && (ir.ambiguityCandidates.length > 0 || ir.unresolvedAmbiguities.length > 0)) {
    const questions = [...ir.unresolvedAmbiguities.map((u) => u.text)];
    if (ir.ambiguityCandidates.length > 0) {
      questions.push(
        `Choose priority scope: ${ir.ambiguityCandidates.slice(0, 3).map((a) => a.title).join(" vs. ")}.`
      );
    }
    return {
      kind: "missing_information",
      clarifyingQuestions: questions
    };
  }
  if (ir.ambiguityCandidates.length > 0) {
    return {
      kind: "harmless_ambiguity",
      clarifyingQuestions: []
    };
  }
  return {
    kind: "none",
    clarifyingQuestions: []
  };
}
function decideAdaptiveLevel(params) {
  const { ir, slopScore, critique, requestedMode, hasProjectTargets } = params;
  const ambiguity = classifyAmbiguityAndContradictions(ir, critique);
  if (requestedMode === "quick") {
    return {
      level: ambiguity.kind === "genuine_contradiction" ? "clarification_required" : "minimal",
      mappedEngineMode: "quick",
      reason: "User/runtime configured Quick (Minimal) enhancement mode.",
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote
    };
  }
  if (requestedMode === "extreme") {
    return {
      level: ambiguity.kind === "genuine_contradiction" ? "clarification_required" : "detailed",
      mappedEngineMode: "extreme",
      reason: "User/runtime configured Extreme (Detailed) enhancement mode.",
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote
    };
  }
  if (requestedMode === "detailed") {
    return {
      level: ambiguity.kind === "genuine_contradiction" || ambiguity.kind === "missing_information" ? "clarification_required" : "detailed",
      mappedEngineMode: "detailed",
      reason: "User/runtime configured Detailed enhancement mode.",
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote
    };
  }
  if (ambiguity.kind === "genuine_contradiction" || ambiguity.kind === "missing_information") {
    return {
      level: "clarification_required",
      mappedEngineMode: "detailed",
      reason: ambiguity.kind === "genuine_contradiction" ? "Genuine conflicting instructions require clarification rather than guessing." : "Essential target or scope details are missing.",
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote
    };
  }
  const wordCount = ir.rawInput.trim().split(/\s+/).filter(Boolean).length;
  const secondaryCount = ir.extractedIntent.secondaryObjectives.length;
  const hasExplicitAction = /\b(?:change|rename|set|update|color|colour|move|hide|show|remove|toggle|fix|add|build|refactor|optimize)\b/i.test(
    ir.rawInput
  );
  const inputSlop = slopScore?.inputScore ?? 50;
  if (secondaryCount >= 2 || wordCount >= 18 || ir.extractedIntent.constraints.length >= 2 || /\b(?:dashboard|architecture|authentication|export\s+functionality|full[- ]stack|pipeline|system)\b/i.test(
    ir.rawInput
  )) {
    return {
      level: "detailed",
      mappedEngineMode: "detailed",
      reason: "Multi-requirement or complex engineering request; structured breakdown selected.",
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote
    };
  }
  const hasClearExplicitTarget = hasProjectTargets || /\b(?:button|colour|color|label|text|font|padding|margin|title|typo|icon)\b/i.test(
    ir.rawInput
  );
  const isClearTargetedEdit = wordCount <= 12 && secondaryCount === 0 && hasExplicitAction && !ir.emotionalContext.profanityDetected && ir.taskClassification.primary !== "debugging" && ir.taskClassification.primary !== "bugfix" && ir.taskClassification.primary !== "security" && (!ir.zeroContextActive && inputSlop <= 42 || hasClearExplicitTarget);
  if (isClearTargetedEdit) {
    return {
      level: "minimal",
      mappedEngineMode: "quick",
      reason: "Clear, specific instruction; minimal enhancement avoids bloat.",
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote
    };
  }
  return {
    level: "focused",
    mappedEngineMode: "detailed",
    reason: "Focused enhancement selected for standard development, debugging, or informal task.",
    ambiguityKind: ambiguity.kind,
    clarifyingQuestions: ambiguity.clarifyingQuestions,
    tradeoffNote: ambiguity.tradeoffNote
  };
}

// src/engine/v2/injectionManager.ts
function normKey(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function toFactualStatement(line) {
  const clean = line.trim().replace(/\.$/, "");
  if (/^Do not\s+/i.test(clean)) {
    return `Constraint active: ${clean.replace(/^Do not\s+/i, "avoid ")}.`;
  }
  if (/^Avoid\s+/i.test(clean)) {
    return `Scope boundary: ${clean.charAt(0).toLowerCase()}${clean.slice(1)}.`;
  }
  if (/^Preserve\s+|^Limit\s+|^Follow\s+|^Run\s+|^Verify\s+/i.test(clean)) {
    return `Project preference: ${clean.charAt(0).toLowerCase()}${clean.slice(1)}.`;
  }
  return `${clean}.`;
}
function formatLineForPlatform(line, style) {
  if (style === "factual_context") return toFactualStatement(line);
  if (style === "compact_spec") return line.trim().replace(/\.$/, "");
  return line.trim();
}
function buildContextInjection(params) {
  const {
    ir,
    engineResult,
    adaptive,
    preservation,
    projectContext,
    phrasingStyle,
    maxCharsBudget,
    existingRuleHeadings = [],
    injectionIntensity = "balanced",
    preserveOriginalPrompt = true
  } = params;
  const existingRuleSet = new Set(
    [
      ...existingRuleHeadings,
      ...projectContext?.existingRuleHeadings ?? []
    ].map(normKey)
  );
  const seenGlobal = /* @__PURE__ */ new Set();
  let dedupedExistingRulesCount = 0;
  const filterNew = (rawItems) => {
    const accepted = [];
    for (const item of rawItems) {
      const key = normKey(item);
      if (!key) continue;
      if (existingRuleSet.has(key)) {
        dedupedExistingRulesCount += 1;
        continue;
      }
      if (seenGlobal.has(key)) continue;
      seenGlobal.add(key);
      accepted.push(item.trim());
    }
    return accepted;
  };
  const essentialRaw = [];
  if (adaptive.level === "clarification_required") {
    for (const q of adaptive.clarifyingQuestions.slice(0, 3)) {
      essentialRaw.push(`Clarification needed: ${q}`);
    }
    essentialRaw.push(
      `Interpreted objective (${adaptive.ambiguityKind}): ${ir.extractedIntent.primaryObjective}`
    );
  } else if (adaptive.level === "minimal") {
    essentialRaw.push(
      preserveOriginalPrompt ? `Preserve exact request: ${ir.extractedIntent.primaryObjective}` : `Objective: ${ir.extractedIntent.primaryObjective}`
    );
  } else {
    essentialRaw.push(
      `Primary objective: ${ir.extractedIntent.primaryObjective}`
    );
    if (ir.extractedIntent.secondaryObjectives.length > 0) {
      essentialRaw.push(
        `Secondary objectives: ${ir.extractedIntent.secondaryObjectives.join("; ")}`
      );
    }
    if (adaptive.tradeoffNote) {
      essentialRaw.push(adaptive.tradeoffNote);
    }
  }
  const contextRaw = [];
  if (projectContext) {
    if (projectContext.relevantFiles && projectContext.relevantFiles.length > 0) {
      contextRaw.push(
        `Relevant project files: ${projectContext.relevantFiles.join(", ")}`
      );
    }
    if (adaptive.level !== "minimal") {
      const stack = [
        ...projectContext.languages ?? [],
        ...projectContext.frameworks ?? []
      ];
      if (stack.length > 0) {
        contextRaw.push(`Detected stack: ${stack.join(", ")}`);
      }
      if (projectContext.testCommand) {
        contextRaw.push(`Test command: ${projectContext.testCommand}`);
      }
    }
  }
  const guardrailLimit = injectionIntensity === "light" ? 2 : injectionIntensity === "thorough" ? 8 : 4;
  const constraintsRaw = filterNew([
    ...preservation.explicitConstraints,
    ...adaptive.level === "minimal" ? [] : preservation.preferenceGuardrails.slice(0, guardrailLimit)
  ]);
  const assumptionsRaw = adaptive.level === "minimal" ? [] : filterNew(engineResult.assumptions.slice(0, 2).map((a) => a.text));
  const optionalRaw = adaptive.level === "minimal" || adaptive.level === "clarification_required" || injectionIntensity === "light" ? [] : filterNew([
    ...ir.addedRequirements.slice(0, injectionIntensity === "thorough" ? 5 : 3).map((r) => r.text),
    ...ir.verificationSteps.slice(0, injectionIntensity === "thorough" ? 3 : 2).map((v) => v.text)
  ]);
  const buckets = {
    essentialInstructions: filterNew(essentialRaw),
    relevantProjectContext: filterNew(contextRaw),
    explicitConstraints: constraintsRaw,
    importantAssumptions: assumptionsRaw,
    optionalRecommendations: optionalRaw
  };
  const prioritized = [
    ...buckets.essentialInstructions,
    ...buckets.explicitConstraints,
    ...buckets.relevantProjectContext,
    ...buckets.importantAssumptions,
    ...buckets.optionalRecommendations
  ].map((line) => formatLineForPlatform(line, phrasingStyle));
  const header = phrasingStyle === "factual_context" ? "[Slop Prompter Context]" : phrasingStyle === "compact_spec" ? "Slop Prompter Guidance:" : "## Slop Prompter Context Guidance";
  let runningChars = header.length + 1;
  const finalItems = [];
  let truncated = false;
  for (const item of prioritized) {
    const bullet = `- ${item}`;
    if (runningChars + bullet.length + 1 > maxCharsBudget) {
      truncated = true;
      break;
    }
    finalItems.push(item);
    runningChars += bullet.length + 1;
  }
  const text = finalItems.length > 0 ? `${header}
${finalItems.map((i) => `- ${i}`).join("\n")}` : header;
  return {
    buckets,
    items: finalItems,
    text,
    truncated,
    dedupedExistingRulesCount
  };
}

// src/engine/v2/preservationPolicy.ts
function uniqueStrings4(items) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}
function buildPreservationPolicy(params) {
  const { ir, preferences, projectContext, isMinimalLevel } = params;
  const lowerRaw = ir.rawInput.toLowerCase();
  const explicitConstraints = [...ir.extractedIntent.constraints];
  const preferenceGuardrails = [];
  const feasibilityWarnings = [];
  const isExplicitRewrite = /\b(?:complete(?:ly)?\s+rewrite|rewrite\s+.*\s+from\s+scratch|start\s+from\s+scratch)\b/i.test(
    lowerRaw
  );
  const strictScopeLock = /\b(?:don't|do\s+not|without)\s+(?:change|chang(?:ing)|touch|touching|modify|modifying)\s+anything\s+else\b/i.test(
    lowerRaw
  );
  if (strictScopeLock) {
    const targetNoun = ir.targets[0]?.text;
    if (targetNoun) {
      explicitConstraints.push(
        `Limit edits strictly to ${targetNoun} and preserve unrelated components.`
      );
    } else {
      explicitConstraints.push(
        "Limit edits strictly to the explicitly requested component and avoid touching unrelated files."
      );
    }
  }
  const forbidsDatabase = /\b(?:don't|do\s+not|never|avoid|without)\s+(?:touch|modify|change|alter)(?:ing)?\s+(?:the\s+)?(?:database|db|schema|migrations?)\b/i.test(
    lowerRaw
  );
  if (forbidsDatabase) {
    explicitConstraints.push(
      "Preserve the database schema and avoid database migrations."
    );
    if (/\b(?:auth|authentication|login|session|user|token|migration)\b/i.test(lowerRaw)) {
      explicitConstraints.push(
        "Identify and report any requirement that genuinely cannot be satisfied without database changes rather than modifying the schema."
      );
    }
  }
  for (const path of preferences.protectedPaths) {
    explicitConstraints.push(`Do not modify protected path: ${path}`);
  }
  const promptRequestsNewDep = /\b(?:install|add\s+(?:package|library|dependency)|use\s+npm|pip\s+install)\b/i.test(
    lowerRaw
  );
  if (!isMinimalLevel && preferences.dontBreakMyShit) {
    if (preferences.preserveExistingFunctionality) {
      preferenceGuardrails.push(
        "Preserve existing working functionality across affected workflows."
      );
    }
    if (preferences.avoidUnrelatedEdits) {
      preferenceGuardrails.push(
        "Avoid unrelated file modifications outside the requested task scope."
      );
    }
    if (preferences.preserveExistingArchitecture && !isExplicitRewrite) {
      preferenceGuardrails.push(
        "Preserve existing architecture and module boundaries."
      );
    }
    if (preferences.avoidUnrelatedRefactoring && !isExplicitRewrite) {
      preferenceGuardrails.push(
        "Avoid unnecessary refactoring of working code."
      );
    }
    if (preferences.followExistingConventions) {
      preferenceGuardrails.push(
        projectContext?.conventions.length ? `Follow existing repository conventions (${projectContext.conventions.join(", ")}).` : "Follow existing repository coding conventions."
      );
    }
    if (preferences.explainBeforeDeletingFiles) {
      preferenceGuardrails.push(
        "Explain destructive changes before deleting any existing files."
      );
    }
    if (preferences.avoidUnnecessaryDependencies && !promptRequestsNewDep) {
      preferenceGuardrails.push("Avoid adding unnecessary dependencies.");
    }
    if (preferences.preserveBackwardCompatibility && !isExplicitRewrite) {
      preferenceGuardrails.push(
        "Preserve backward compatibility for existing public interfaces."
      );
    }
    if (preferences.runRelevantTests) {
      const testCmd = projectContext?.testCommand;
      preferenceGuardrails.push(
        testCmd ? `Run relevant verification (${testCmd}) after modifications.` : "Verify changes with relevant tests after modifications."
      );
    }
  }
  for (const preferredLang of preferences.preferredLanguages) {
    preferenceGuardrails.push(`Prefer ${preferredLang} where compatible with the repository.`);
  }
  for (const custom of preferences.customGuidelines) {
    preferenceGuardrails.push(custom);
  }
  return {
    explicitConstraints: uniqueStrings4(explicitConstraints),
    preferenceGuardrails: uniqueStrings4(preferenceGuardrails),
    feasibilityWarnings
  };
}

// src/runtime/enhancementCoordinator.ts
function mapEnginePlatform(platform) {
  if (platform === "claude-code") return "claude-code";
  if (platform === "codex") return "codex";
  return "antigravity";
}
function mapModeOverride(mode) {
  if (mode === "minimal") return "quick";
  if (mode === "focused") return "detailed";
  return mode;
}
function mergeRequestPreferences(base, patch) {
  if (!patch) return base;
  return {
    ...base,
    dontBreakMyShit: patch.dontBreakMyShit ?? base.dontBreakMyShit,
    brutalMode: patch.brutalMode ?? base.brutalMode,
    zeroContextMode: patch.zeroContextMode ?? base.zeroContextMode,
    preferMinimalChanges: patch.preferMinimalChanges ?? base.preferMinimalChanges,
    avoidUnrelatedEdits: patch.avoidUnrelatedEdits ?? base.avoidUnrelatedEdits,
    preserveExistingArchitecture: patch.preserveExistingArchitecture ?? base.preserveExistingArchitecture,
    avoidUnrelatedRefactoring: patch.avoidUnrelatedRefactoring ?? base.avoidUnrelatedRefactoring,
    explainBeforeDeletingFiles: patch.explainBeforeDeletingFiles ?? base.explainBeforeDeletingFiles,
    avoidUnnecessaryDependencies: patch.avoidUnnecessaryDependencies ?? base.avoidUnnecessaryDependencies,
    preserveBackwardCompatibility: patch.preserveBackwardCompatibility ?? base.preserveBackwardCompatibility,
    followExistingConventions: patch.followExistingConventions ?? base.followExistingConventions,
    runRelevantTests: patch.runRelevantTests ?? base.runRelevantTests,
    protectedPaths: patch.protectedPaths ?? base.protectedPaths
  };
}
var EnhancementCoordinator = class {
  coordinate(request, config, project, maxCharsBudget) {
    const platformCfg = config.platforms[request.platform];
    const requestedIntensity = mapModeOverride(
      request.enhancementMode ?? request.preferences?.defaultIntensity ?? config.defaultIntensity
    );
    const effectivePrefs = mergeRequestPreferences(
      config.preferences,
      request.preferences
    );
    const selectedPersonality = request.personality ?? request.preferences?.defaultPersonality ?? (effectivePrefs.preferMinimalChanges && !request.personality ? "minimal_changes" : config.defaultPersonality);
    const initialMode = requestedIntensity === "auto" ? "detailed" : requestedIntensity;
    const interpretSlang = config.enhancement.interpretSlangAndProfanity;
    const userConfig = {
      platform: mapEnginePlatform(request.platform),
      mode: initialMode,
      personality: selectedPersonality,
      dontBreakMyShit: effectivePrefs.dontBreakMyShit,
      brutalMode: interpretSlang ? effectivePrefs.brutalMode : false,
      zeroContextMode: effectivePrefs.zeroContextMode,
      injectedContext: project.injectedContext
    };
    let engineResult = slopPrompterEngine.transform({
      rawInput: request.prompt,
      config: userConfig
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
            profanityDetected: false
          },
          ...existingAnalysis ? {
            intentAnalysis: {
              ...existingAnalysis,
              detectedSlang: [],
              detectedProfanity: [],
              emotionalTone: "Neutral",
              frustrationLevel: 0,
              emphasisLevel: 0,
              changeIntensity: existingAnalysis.changeIntensity === "ambitious" ? "moderate" : existingAnalysis.changeIntensity
            }
          } : {}
        }
      };
    }
    const hasProjectTargets = (project.snapshot.relevantFiles?.length ?? 0) > 0 || /[/.]/.test(request.prompt);
    const shouldAdapt = config.enhancement.adaptiveEnabled && (requestedIntensity === "auto" || request.enhancementMode === "minimal" || request.enhancementMode === "focused");
    let adaptive = engineResult.ir ? decideAdaptiveLevel({
      ir: engineResult.ir,
      slopScore: engineResult.slopScore,
      critique: engineResult.critique,
      requestedMode: shouldAdapt ? "auto" : initialMode,
      hasProjectTargets
    }) : {
      level: "focused",
      mappedEngineMode: initialMode,
      reason: "Fallback focused mode.",
      ambiguityKind: "none",
      clarifyingQuestions: []
    };
    if (!config.enhancement.ambiguityDetection && adaptive.level === "clarification_required" && adaptive.ambiguityKind === "missing_information") {
      adaptive = {
        ...adaptive,
        level: "focused",
        reason: "Ambiguity interruption disabled in configuration; proceeding with focused assumptions."
      };
    }
    if (request.enhancementMode === "minimal") {
      adaptive.level = "minimal";
      adaptive.mappedEngineMode = "quick";
      adaptive.reason = "Explicit minimal enhancement mode requested.";
    } else if (request.enhancementMode === "focused") {
      adaptive.level = "focused";
      adaptive.mappedEngineMode = "detailed";
      adaptive.reason = "Explicit focused enhancement mode requested.";
    }
    if (adaptive.mappedEngineMode !== initialMode) {
      engineResult = slopPrompterEngine.transform({
        rawInput: request.prompt,
        config: {
          ...userConfig,
          mode: adaptive.mappedEngineMode
        }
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
              profanityDetected: false
            },
            ...existingAnalysis ? {
              intentAnalysis: {
                ...existingAnalysis,
                detectedSlang: [],
                detectedProfanity: [],
                emotionalTone: "Neutral",
                frustrationLevel: 0,
                emphasisLevel: 0,
                changeIntensity: existingAnalysis.changeIntensity === "ambitious" ? "moderate" : existingAnalysis.changeIntensity
              }
            } : {}
          }
        };
      }
    }
    const phrasingStyle = request.capabilities?.phrasingStyle ?? platformCfg?.capabilities.phrasingStyle ?? "structured_bullets";
    const ir = engineResult.ir;
    const preservation = buildPreservationPolicy({
      ir,
      preferences: effectivePrefs,
      projectContext: project.scanned,
      isMinimalLevel: adaptive.level === "minimal"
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
      preserveOriginalPrompt: config.enhancement.preserveOriginalPrompt
    });
    const warnings = [
      ...project.contextWarnings,
      ...preservation.feasibilityWarnings,
      ...engineResult.validationReport?.warnings ?? []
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
      warnings
    };
  }
};

// src/runtime/errorHandler.ts
var RuntimeTimeoutError = class extends Error {
  constructor(timeoutMs) {
    super(`Runtime enhancement exceeded timeout budget (${timeoutMs} ms).`);
    this.name = "RuntimeTimeoutError";
  }
};
var RuntimeErrorHandler = class {
  engineVersion;
  constructor(engineVersion) {
    this.engineVersion = engineVersion;
  }
  buildFallbackResponse(params) {
    return {
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId: params.requestId,
      status: params.status ?? "fallback",
      originalPrompt: params.originalPrompt,
      enhancedGuidance: {
        text: "",
        items: [],
        phrasingStyle: "structured_bullets",
        charCount: 0,
        truncated: false
      },
      preservedRequirements: [],
      preservedConstraints: [],
      assumptions: [],
      ambiguities: [],
      warnings: [
        "Slop Prompter runtime returned fallback control so your coding agent can continue uninterrupted."
      ],
      selectedIntensity: "quick",
      selectedPersonality: "direct",
      durationMs: params.durationMs,
      error: params.error,
      metadata: {
        platform: params.platform,
        sessionId: params.sessionId,
        engineVersion: this.engineVersion,
        duplicateDetected: false,
        projectRoot: params.projectRoot,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      }
    };
  }
  classifyUnknownError(err) {
    if (err instanceof RuntimeTimeoutError) {
      return {
        code: "TIMEOUT",
        message: err.message,
        retryable: false
      };
    }
    const message = err instanceof Error ? err.message : "Unexpected runtime processing error.";
    return {
      code: "INTERNAL_ERROR",
      message,
      retryable: false
    };
  }
};

// src/runtime/logger.ts
var LEVEL_WEIGHT = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4
};
var RuntimeLogger = class {
  records = [];
  config;
  writeStderr;
  constructor(config, options = {}) {
    this.config = { ...config };
    this.writeStderr = options.writeStderr ?? false;
  }
  updateConfig(config) {
    this.config = { ...config };
    if (this.records.length > this.config.maxEntries) {
      this.records = this.records.slice(
        this.records.length - this.config.maxEntries
      );
    }
  }
  log(level, event, message, meta) {
    if (!this.config.enabled || this.config.level === "silent") return;
    if (LEVEL_WEIGHT[level] > LEVEL_WEIGHT[this.config.level]) return;
    const record = {
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      level,
      event,
      message,
      meta
    };
    this.records.push(record);
    if (this.records.length > this.config.maxEntries) {
      this.records.shift();
    }
    if (this.writeStderr && (level === "error" || level === "warn")) {
      try {
        process.stderr.write(
          `[slop-prompter-runtime:${level}] ${event}: ${message}
`
        );
      } catch {
      }
    }
  }
  getRecords() {
    return [...this.records];
  }
  clear() {
    this.records = [];
  }
};

// src/runtime/requestValidator.ts
import { randomUUID } from "node:crypto";
var KNOWN_PLATFORMS = /* @__PURE__ */ new Set(["antigravity", "claude-code", "codex"]);
var VALID_MODES = /* @__PURE__ */ new Set([
  "auto",
  "minimal",
  "focused",
  "quick",
  "detailed",
  "extreme"
]);
var VALID_PERSONALITIES2 = /* @__PURE__ */ new Set([
  "professional",
  "direct",
  "extremely_detailed",
  "aggressive_execution",
  "minimal_changes"
]);
function isPlainObject2(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function validateEnhancementRequest(raw, maxPromptLength = 2e4) {
  if (!isPlainObject2(raw)) {
    return {
      valid: false,
      code: "VALIDATION_ERROR",
      message: "Request body must be a JSON object.",
      details: ["Expected non-null object payload."]
    };
  }
  const errors = [];
  if (raw.protocolVersion !== void 0 && raw.protocolVersion !== RUNTIME_PROTOCOL_VERSION) {
    errors.push(
      `Unsupported protocolVersion "${String(raw.protocolVersion)}". Expected "${RUNTIME_PROTOCOL_VERSION}".`
    );
  }
  const platform = typeof raw.platform === "string" ? raw.platform.trim().toLowerCase() : "";
  if (!platform) {
    errors.push('Field "platform" is required and must be a non-empty string.');
  } else if (platform.length > 64 || !/^[a-z0-9_-]+$/.test(platform)) {
    errors.push('Field "platform" contains invalid characters.');
  }
  if (typeof raw.prompt !== "string") {
    errors.push('Field "prompt" is required and must be a string.');
  } else if (raw.prompt.trim().length === 0) {
    errors.push('Field "prompt" must not be empty or whitespace-only.');
  } else if (raw.prompt.length > maxPromptLength) {
    errors.push(
      `Field "prompt" exceeds max allowed length (${maxPromptLength} characters).`
    );
  }
  if (raw.sessionId !== void 0 && typeof raw.sessionId !== "string") {
    errors.push('Optional field "sessionId" must be a string when provided.');
  }
  if (raw.invocationNum !== void 0 && (typeof raw.invocationNum !== "number" || !Number.isInteger(raw.invocationNum) || raw.invocationNum < 0)) {
    errors.push('Optional field "invocationNum" must be a non-negative integer.');
  }
  if (raw.projectRoot !== void 0 && typeof raw.projectRoot !== "string") {
    errors.push('Optional field "projectRoot" must be a string.');
  }
  if (raw.enhancementMode !== void 0 && (typeof raw.enhancementMode !== "string" || !VALID_MODES.has(raw.enhancementMode))) {
    errors.push(
      'Optional field "enhancementMode" must be one of: auto, quick, detailed, extreme.'
    );
  }
  if (raw.personality !== void 0 && (typeof raw.personality !== "string" || !VALID_PERSONALITIES2.has(raw.personality))) {
    errors.push(
      'Optional field "personality" must be a valid PersonalityMode.'
    );
  }
  if (raw.projectContext !== void 0 && !isPlainObject2(raw.projectContext)) {
    errors.push('Optional field "projectContext" must be an object.');
  }
  if (raw.preferences !== void 0 && !isPlainObject2(raw.preferences)) {
    errors.push('Optional field "preferences" must be an object.');
  }
  if (raw.processingConfig !== void 0 && !isPlainObject2(raw.processingConfig)) {
    errors.push('Optional field "processingConfig" must be an object.');
  } else if (isPlainObject2(raw.processingConfig)) {
    const pc = raw.processingConfig;
    if (pc.timeoutMs !== void 0 && (typeof pc.timeoutMs !== "number" || pc.timeoutMs <= 0)) {
      errors.push("processingConfig.timeoutMs must be a positive number.");
    }
    if (pc.maxGuidanceChars !== void 0 && (typeof pc.maxGuidanceChars !== "number" || pc.maxGuidanceChars < 64)) {
      errors.push("processingConfig.maxGuidanceChars must be >= 64.");
    }
  }
  if (errors.length > 0) {
    return {
      valid: false,
      code: "VALIDATION_ERROR",
      message: errors[0],
      details: errors
    };
  }
  const normalizedPlatform = KNOWN_PLATFORMS.has(platform) ? platform : platform;
  const requestId = typeof raw.requestId === "string" && raw.requestId.trim() ? raw.requestId.trim() : `req-${randomUUID()}`;
  const timestamp = typeof raw.timestamp === "string" && raw.timestamp.trim() ? raw.timestamp.trim() : (/* @__PURE__ */ new Date()).toISOString();
  return {
    valid: true,
    request: {
      ...raw,
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId,
      timestamp,
      platform: normalizedPlatform,
      prompt: raw.prompt,
      enhancementMode: raw.enhancementMode
    }
  };
}

// src/runtime/transparencyBuilder.ts
var SECRET_VALUE_PATTERNS = [
  { regex: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: "Bearer [REDACTED]" },
  { regex: /\bsk-[A-Za-z0-9]{12,}\b/g, replacement: "[REDACTED_KEY]" },
  { regex: /\bgh[pousr]_[A-Za-z0-9]{12,}\b/g, replacement: "[REDACTED_GH_TOKEN]" },
  { regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g, replacement: "[REDACTED_API_KEY]" },
  {
    regex: /(\b(?:API_KEY|SECRET|TOKEN|PASSWORD|AUTH_TOKEN|ACCESS_KEY)\s*[:=]\s*["']?)[^\s"';]+(["']?)/gi,
    replacement: "$1[REDACTED]$2"
  }
];
function redactTextSecrets(input) {
  let out = input;
  let count = 0;
  for (const rule of SECRET_VALUE_PATTERNS) {
    out = out.replace(rule.regex, (...args) => {
      count += 1;
      if (rule.replacement.includes("$1") && args.length >= 3) {
        return `${String(args[1])}[REDACTED]${String(args[2] ?? "")}`;
      }
      return rule.replacement;
    });
  }
  return { text: out, redactedCount: count };
}
function buildSlopScoreTransparency(report, buckets) {
  if (!report) return void 0;
  const detectedProblems = [];
  if (report.factors.vaguenessPenalty >= 10) {
    detectedProblems.push(
      `High vagueness penalty (${report.factors.vaguenessPenalty}/30): brief or underspecified action verbs.`
    );
  }
  if (report.factors.slangDensity >= 6) {
    detectedProblems.push(
      `Informal slang/typo density (${report.factors.slangDensity}/20) required deterministic normalization.`
    );
  }
  if (report.factors.profanityIntensity >= 5) {
    detectedProblems.push(
      `Emotional emphasis or profanity (${report.factors.profanityIntensity}/15) normalized without expanding scope.`
    );
  }
  if (report.factors.missingContextPenalty >= 12) {
    detectedProblems.push(
      `Missing context penalty (${report.factors.missingContextPenalty}/20): omitted explicit stack, target files, or constraints.`
    );
  }
  if (report.factors.structuralDeficit >= 8) {
    detectedProblems.push(
      `Structural deficit (${report.factors.structuralDeficit}/15): single-block input lacked explicit sections or clauses.`
    );
  }
  if (detectedProblems.length === 0) {
    detectedProblems.push(
      "Original input showed clear structure and minimal ambiguity under heuristic factors."
    );
  }
  const suggestedImprovements = [];
  if (buckets) {
    if (buckets.essentialInstructions.length > 0) {
      suggestedImprovements.push(
        `Added ${buckets.essentialInstructions.length} structured action/verification instruction(s).`
      );
    }
    if (buckets.explicitConstraints.length > 0) {
      suggestedImprovements.push(
        `Pinned ${buckets.explicitConstraints.length} explicit boundary or preservation constraint(s).`
      );
    }
    if (buckets.relevantProjectContext.length > 0) {
      suggestedImprovements.push(
        `Grounded request with ${buckets.relevantProjectContext.length} repository context item(s).`
      );
    }
    if (buckets.importantAssumptions.length > 0) {
      suggestedImprovements.push(
        `Surfaced ${buckets.importantAssumptions.length} explicit assumption(s) or clarifying question(s).`
      );
    }
  }
  if (suggestedImprovements.length === 0) {
    suggestedImprovements.push(
      "Retained direct instruction without adding extraneous scaffolding."
    );
  }
  const scoreChangeExplanation = report.outputClarityScore !== null ? `Heuristic input score (${report.inputScore}/100, "${report.label}") measures raw vagueness, slang/profanity density, missing context, and structure; post-structuring clarity heuristic (${report.outputClarityScore}/100) reflects structured guidance framing. Not an objective intelligence metric.` : `Heuristic input score (${report.inputScore}/100, "${report.label}") is a deterministic indicator of raw prompt structure and specificity, not an objective quality guarantee.`;
  return {
    inputScore: report.inputScore,
    outputClarityScore: report.outputClarityScore,
    grade: report.grade,
    label: report.label,
    isHeuristic: true,
    factors: { ...report.factors },
    detectedProblems,
    suggestedImprovements,
    scoreChangeExplanation
  };
}
function buildDecisionExplanations(params) {
  const { request, config, coordinated, project } = params;
  const explanations = [];
  const ir = coordinated.engineResult.ir;
  const taskCat = ir?.taskClassification.primary ?? "unknown";
  if (taskCat === "debugging" || taskCat === "bugfix") {
    explanations.push(
      `Detected a debugging/bug-fixing request (${taskCat}), so unrelated redesign instructions were avoided.`
    );
  } else if (taskCat !== "unknown") {
    explanations.push(
      `Classified primary task category as "${taskCat}" and scoped guidance to matching engineering checks.`
    );
  }
  if (coordinated.adaptive.level === "minimal") {
    explanations.push(
      `Kept enhancement minimal (${coordinated.adaptive.reason})`
    );
  } else if (coordinated.adaptive.level === "clarification_required") {
    explanations.push(
      `Flagged ambiguity or conflict (${coordinated.adaptive.ambiguityKind}) instead of inventing missing requirements.`
    );
  } else {
    explanations.push(
      `Selected "${coordinated.adaptive.level}" enhancement depth (${coordinated.adaptive.reason})`
    );
  }
  if (coordinated.explicitConstraints.length > 0) {
    explanations.push(
      `Preserved ${coordinated.explicitConstraints.length} explicit constraint(s) and protection boundaries.`
    );
  } else if (config.preferences.dontBreakMyShit) {
    explanations.push(
      "Applied Don't Break My Shit preservation preferences while keeping your original request as authority."
    );
  }
  const slangCount = ir?.intentAnalysis?.detectedSlang.length ?? 0;
  const profanityCount = ir?.intentAnalysis?.detectedProfanity.length ?? 0;
  if (config.enhancement.interpretSlangAndProfanity && (slangCount > 0 || profanityCount > 0)) {
    explanations.push(
      "Interpreted informal/emphatic wording into literal engineering intent without automatically expanding change scope."
    );
  } else if (!config.enhancement.interpretSlangAndProfanity) {
    explanations.push(
      "Slang/profanity interpretation disabled by configuration; processed prompt literally."
    );
  }
  const scanned = project.scanned;
  const scannedLangs = scanned?.languages ?? [];
  const scannedFrameworks = scanned?.frameworks ?? [];
  const scannedFiles = scanned?.relevantFiles ?? [];
  const hasScannedData = Boolean(
    scanned && (scannedLangs.length > 0 || scannedFrameworks.length > 0 || scannedFiles.length > 0 || scanned.testCommand)
  );
  if (hasScannedData && scanned) {
    const parts = [];
    if (scannedLangs.length > 0) {
      parts.push(`stack (${scannedLangs.join(", ")})`);
    }
    if (scannedFiles.length > 0) {
      parts.push(`${scannedFiles.length} relevant file(s)`);
    }
    if (scanned.testCommand) {
      parts.push(`test command (${scanned.testCommand})`);
    }
    explanations.push(
      `Used bounded repository context [${parts.join(", ")}] to ground guidance.`
    );
  } else if (!config.projectAwareness.enabled) {
    explanations.push(
      "Project awareness disabled in configuration; generated repository-neutral guidance."
    );
  } else if (!request.projectRoot) {
    explanations.push(
      "No repository root supplied by caller; generated project-neutral guidance without guessing stack details."
    );
  }
  return explanations;
}
function computeDeliveryInfo(params) {
  const { request, status, skipReason, guidanceText, error } = params;
  if (status === "skipped") {
    return {
      deliveryStatus: "skipped",
      deliveryMode: "skipped",
      deliveryNote: `Enhancement skipped (${skipReason ?? "policy"}); original prompt passed through unchanged.`
    };
  }
  if (status === "fallback" || status === "error") {
    if (error?.code === "TIMEOUT") {
      return {
        deliveryStatus: "timed_out",
        deliveryMode: "skipped",
        deliveryNote: "Runtime timed out before guidance completed; failed open so agent continues uninterrupted."
      };
    }
    if (error?.code === "VALIDATION_ERROR" || error?.code === "MALFORMED_JSON") {
      return {
        deliveryStatus: "rejected",
        deliveryMode: "skipped",
        deliveryNote: `Request rejected (${error.code}): ${error.message}`
      };
    }
    return {
      deliveryStatus: "not_attempted",
      deliveryMode: "skipped",
      deliveryNote: error?.message ?? "Enhancement failed open without injecting guidance."
    };
  }
  if (request.capabilities?.canInjectContext === false) {
    return {
      deliveryStatus: "unsupported",
      deliveryMode: "not_supported",
      deliveryNote: "Caller capabilities reported context injection unsupported for this event."
    };
  }
  if (!guidanceText.trim()) {
    return {
      deliveryStatus: "skipped",
      deliveryMode: "skipped",
      deliveryNote: "No supplementary guidance generated."
    };
  }
  return {
    deliveryStatus: "delivered",
    deliveryMode: "supplementary_context",
    deliveryNote: "Returned supplementary context guidance to caller (original user prompt preserved unmodified)."
  };
}
function buildPromptProcessingRecord(params) {
  const {
    request,
    config,
    coordinated,
    project,
    status,
    skipReason,
    guidanceText,
    durationMs,
    timestamp,
    error,
    includeRawPrompt = true
  } = params;
  const platformCfg = config.platforms[request.platform];
  const phrasingStyle = coordinated?.phrasingStyle ?? request.capabilities?.phrasingStyle ?? platformCfg?.capabilities.phrasingStyle ?? "structured_bullets";
  const ir = coordinated?.engineResult.ir;
  const scanned = project?.scanned;
  const scannedLangs = scanned?.languages ?? [];
  const scannedFrameworks = scanned?.frameworks ?? [];
  const scannedFiles = scanned?.relevantFiles ?? [];
  const hasProjectCtx = Boolean(
    scanned && (scannedLangs.length > 0 || scannedFrameworks.length > 0 || scannedFiles.length > 0)
  );
  const preferencesApplied = [];
  if (config.preferences.dontBreakMyShit) preferencesApplied.push("dontBreakMyShit");
  if (config.preferences.preferMinimalChanges) preferencesApplied.push("preferMinimalChanges");
  if (config.preferences.avoidUnrelatedEdits) preferencesApplied.push("avoidUnrelatedEdits");
  if (config.preferences.preserveExistingArchitecture) {
    preferencesApplied.push("preserveExistingArchitecture");
  }
  if (config.preferences.preserveExistingFunctionality) {
    preferencesApplied.push("preserveExistingFunctionality");
  }
  if (config.preferences.avoidUnnecessaryDependencies) {
    preferencesApplied.push("avoidUnnecessaryDependencies");
  }
  if (config.preferences.preserveBackwardCompatibility) {
    preferencesApplied.push("preserveBackwardCompatibility");
  }
  if (config.preferences.runRelevantTests) preferencesApplied.push("runRelevantTests");
  if (config.preferences.preferredLanguages.length > 0) {
    preferencesApplied.push(
      `preferredLanguages(${config.preferences.preferredLanguages.join(",")})`
    );
  }
  const delivery = computeDeliveryInfo({
    request,
    status,
    skipReason,
    guidanceText,
    error
  });
  const decisionExplanations = coordinated && project ? buildDecisionExplanations({
    request,
    config,
    coordinated,
    project
  }) : [
    delivery.deliveryNote
  ];
  const hasPromptText = Boolean(request.prompt && request.prompt.length > 0);
  return {
    requestId: request.requestId,
    timestamp,
    platform: request.platform,
    sessionId: request.sessionId,
    projectRoot: request.projectRoot,
    originalPrompt: includeRawPrompt ? request.prompt : void 0,
    originalPromptRedacted: hasPromptText && !includeRawPrompt,
    dataProvenance: {
      originalPrompt: hasPromptText ? "received" : "unavailable",
      sessionId: request.sessionId ? "received" : "unavailable",
      projectContext: hasProjectCtx ? "received" : request.projectContext ? "received" : "unavailable",
      intentAnalysis: ir ? "inferred" : "unavailable",
      delivery: delivery.deliveryStatus === "not_attempted" ? "unavailable" : "received"
    },
    detectedIntent: ir ? {
      primaryObjective: ir.extractedIntent.primaryObjective,
      secondaryObjectives: ir.extractedIntent.secondaryObjectives,
      taskCategory: ir.taskClassification.primary,
      changeIntensity: ir.intentAnalysis?.changeIntensity ?? "moderate",
      emotionalTone: ir.intentAnalysis?.emotionalTone ?? "Neutral"
    } : void 0,
    selectedEnhancementMode: request.enhancementMode ?? config.defaultIntensity,
    selectedIntensity: coordinated?.selectedIntensity ?? (config.defaultIntensity === "minimal" || config.defaultIntensity === "quick" ? "quick" : config.defaultIntensity === "extreme" ? "extreme" : "detailed"),
    adaptiveLevel: coordinated?.adaptive.level,
    selectedPersonality: coordinated?.selectedPersonality ?? config.defaultPersonality,
    detectedConstraints: coordinated?.explicitConstraints ?? (ir ? ir.constraints.map((c) => c.text) : []),
    detectedAmbiguities: coordinated?.engineResult.ambiguities.map((a) => a.title) ?? [],
    projectContextUsed: {
      used: hasProjectCtx,
      projectName: scanned?.projectName ?? request.projectContext?.projectName,
      languages: scanned?.languages ?? request.projectContext?.languages ?? [],
      frameworks: scanned?.frameworks ?? request.projectContext?.frameworks ?? [],
      relevantFiles: scanned?.relevantFiles ?? request.projectContext?.relevantFiles ?? [],
      existingRulesDeduped: coordinated?.dedupedExistingRulesCount ?? 0
    },
    preferencesApplied,
    generatedGuidance: {
      text: guidanceText,
      charCount: guidanceText.length,
      phrasingStyle,
      truncated: coordinated?.truncated ?? false
    },
    decisionExplanations,
    slopScoreTransparency: buildSlopScoreTransparency(
      coordinated?.engineResult.slopScore,
      coordinated?.guidanceBuckets
    ),
    durationMs,
    runtimeStatus: status,
    skipReason,
    deliveryStatus: delivery.deliveryStatus,
    deliveryMode: delivery.deliveryMode,
    deliveryNote: delivery.deliveryNote,
    warnings: coordinated?.warnings ?? [],
    error
  };
}

// src/runtime/responseFormatter.ts
var ResponseFormatter = class {
  engineVersion;
  constructor(engineVersion) {
    this.engineVersion = engineVersion;
  }
  formatEnhanced(request, coordinated, durationMs, options = {}) {
    const { engineResult } = coordinated;
    const ir = engineResult.ir;
    const needsClarification = coordinated.adaptive.level === "clarification_required";
    const status = needsClarification ? "needs_clarification" : "enhanced";
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    const processingRecord = options.config ? buildPromptProcessingRecord({
      request,
      config: options.config,
      coordinated,
      project: options.project,
      status,
      guidanceText: coordinated.guidanceText,
      durationMs,
      timestamp,
      includeRawPrompt: true
    }) : void 0;
    return {
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId: request.requestId,
      status,
      originalPrompt: request.prompt,
      detectedIntent: ir ? {
        primaryObjective: ir.extractedIntent.primaryObjective,
        secondaryObjectives: ir.extractedIntent.secondaryObjectives,
        taskCategory: ir.taskClassification.primary,
        changeIntensity: ir.intentAnalysis?.changeIntensity ?? "moderate",
        emotionalTone: ir.intentAnalysis?.emotionalTone ?? "Neutral",
        slopScore: engineResult.slopScore ?? void 0
      } : void 0,
      enhancedGuidance: {
        text: coordinated.guidanceText,
        items: coordinated.guidanceItems,
        phrasingStyle: coordinated.phrasingStyle,
        charCount: coordinated.guidanceText.length,
        truncated: coordinated.truncated,
        buckets: coordinated.guidanceBuckets
      },
      preservedRequirements: ir ? ir.extractedIntent.explicitRequirements : [],
      preservedConstraints: coordinated.explicitConstraints.length > 0 ? coordinated.explicitConstraints : ir ? ir.constraints.map((c) => c.text) : [],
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
        timestamp
      }
    };
  }
  formatSkipped(request, skipReason, phrasingStyle, selectedIntensity, selectedPersonality, durationMs, cachedResponse, config) {
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    const processingRecord = config ? buildPromptProcessingRecord({
      request,
      config,
      status: "skipped",
      skipReason,
      guidanceText: "",
      durationMs,
      timestamp,
      includeRawPrompt: true
    }) : void 0;
    if (cachedResponse) {
      return {
        ...cachedResponse,
        requestId: request.requestId,
        status: "skipped",
        skipReason,
        enhancedGuidance: {
          text: "",
          items: [],
          phrasingStyle,
          charCount: 0,
          truncated: false
        },
        durationMs,
        processingRecord,
        metadata: {
          ...cachedResponse.metadata,
          duplicateDetected: true,
          timestamp
        }
      };
    }
    return {
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      requestId: request.requestId,
      status: "skipped",
      skipReason,
      originalPrompt: request.prompt,
      enhancedGuidance: {
        text: "",
        items: [],
        phrasingStyle,
        charCount: 0,
        truncated: false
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
        duplicateDetected: skipReason === "duplicate_request",
        projectRoot: request.projectRoot,
        timestamp
      }
    };
  }
};

// src/runtime/sessionManager.ts
import { createHash } from "node:crypto";
var SessionManager = class {
  sessions = /* @__PURE__ */ new Map();
  dedupeCache = /* @__PURE__ */ new Map();
  history = [];
  activityRecords = [];
  platformTelemetry = /* @__PURE__ */ new Map();
  recentErrors = [];
  processedCount = 0;
  activeRequests = 0;
  completedRequests = 0;
  failedRequests = 0;
  skippedRequests = 0;
  timeoutCount = 0;
  totalDurationMs = 0;
  durationSamples = 0;
  maxHistoryEntries;
  maxDedupeEntries;
  constructor(options = {}) {
    this.maxHistoryEntries = options.maxHistoryEntries ?? 100;
    this.maxDedupeEntries = options.maxDedupeEntries ?? 256;
  }
  computeIdempotencyKey(request) {
    if (request.idempotencyKey && request.idempotencyKey.trim()) {
      return request.idempotencyKey.trim();
    }
    const normalizedPrompt = request.prompt.trim().replace(/\s+/g, " ");
    const base = `${request.platform}::${request.sessionId ?? "anonymous"}::${request.enhancementMode ?? "default"}::${normalizedPrompt}`;
    return createHash("sha256").update(base).digest("hex");
  }
  touchSession(request) {
    const id = request.sessionId?.trim();
    if (!id) return;
    const now = Date.now();
    const existing = this.sessions.get(id);
    if (existing) {
      existing.lastSeenAt = now;
      existing.turnCount += 1;
    } else {
      this.sessions.set(id, {
        sessionId: id,
        platform: request.platform,
        lastSeenAt: now,
        turnCount: 1
      });
      if (this.sessions.size > 512) {
        this.getActiveSessionCount();
      }
    }
  }
  findDuplicate(key, dedupeWindowMs) {
    if (dedupeWindowMs <= 0) return null;
    this.pruneExpired(dedupeWindowMs);
    const hit = this.dedupeCache.get(key);
    if (!hit) return null;
    if (Date.now() - hit.createdAt > dedupeWindowMs) {
      this.dedupeCache.delete(key);
      return null;
    }
    return hit.response;
  }
  recordCompletion(key, response, options = {}) {
    this.processedCount += 1;
    this.recordPlatformOutcome(response);
    if (options.storeForDedupe !== false && (response.status === "enhanced" || response.status === "needs_clarification")) {
      this.dedupeCache.set(key, {
        key,
        createdAt: Date.now(),
        response
      });
      if (this.dedupeCache.size > this.maxDedupeEntries) {
        const oldestKey = this.dedupeCache.keys().next().value;
        if (oldestKey) this.dedupeCache.delete(oldestKey);
      }
    }
    if (options.saveHistory === false) {
      return;
    }
    const entry = {
      requestId: response.requestId,
      timestamp: response.metadata.timestamp,
      platform: response.metadata.platform,
      sessionId: response.metadata.sessionId,
      status: response.status,
      selectedIntensity: response.selectedIntensity,
      durationMs: response.durationMs,
      taskCategory: response.detectedIntent?.taskCategory,
      duplicateDetected: response.metadata.duplicateDetected,
      guidanceCharCount: response.enhancedGuidance.charCount,
      promptPreview: options.logRawPrompt ? response.originalPrompt.slice(0, 140) : void 0
    };
    this.history.unshift(entry);
    if (this.history.length > this.maxHistoryEntries) {
      this.history.length = this.maxHistoryEntries;
    }
    if (response.processingRecord) {
      const sanitizedRecord = options.logRawPrompt ? structuredClone(response.processingRecord) : {
        ...structuredClone(response.processingRecord),
        originalPrompt: void 0,
        originalPromptRedacted: Boolean(response.originalPrompt),
        dataProvenance: {
          ...response.processingRecord.dataProvenance,
          originalPrompt: "unavailable"
        }
      };
      this.activityRecords.unshift(sanitizedRecord);
      if (this.activityRecords.length > this.maxHistoryEntries) {
        this.activityRecords.length = this.maxHistoryEntries;
      }
    }
    if (typeof options.retentionDays === "number" && options.retentionDays > 0) {
      this.pruneHistoryByRetention(options.retentionDays);
    }
  }
  recordRequestStart() {
    this.activeRequests += 1;
  }
  recordRequestEnd() {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
  }
  recordPlatformOutcome(response) {
    const platform = response.metadata.platform;
    const prev = this.platformTelemetry.get(platform) ?? {
      platform,
      processedCount: 0,
      consecutiveFailures: 0,
      totalFailures: 0
    };
    this.totalDurationMs += response.durationMs;
    this.durationSamples += 1;
    if (response.status === "enhanced" || response.status === "needs_clarification") {
      this.completedRequests += 1;
    } else if (response.status === "skipped") {
      this.skippedRequests += 1;
    } else {
      this.failedRequests += 1;
      if (response.error?.code === "TIMEOUT") {
        this.timeoutCount += 1;
      }
      const redactedMsg = redactTextSecrets(
        response.error?.message ?? "Runtime processing failure."
      ).text;
      this.recentErrors.unshift({
        timestamp: response.metadata.timestamp,
        code: response.error?.code ?? "INTERNAL_ERROR",
        message: redactedMsg,
        platform
      });
      if (this.recentErrors.length > 25) {
        this.recentErrors.length = 25;
      }
    }
    const next = {
      ...prev,
      processedCount: prev.processedCount + 1,
      lastStatus: response.status,
      lastDeliveryStatus: response.processingRecord?.deliveryStatus,
      lastWarning: response.warnings.length > 0 ? response.warnings[0] : prev.lastWarning
    };
    if (response.status === "enhanced" || response.status === "needs_clarification") {
      next.lastSuccessAt = response.metadata.timestamp;
      next.consecutiveFailures = 0;
      next.lastError = void 0;
    } else if (response.status === "error" || response.status === "fallback") {
      next.lastErrorAt = response.metadata.timestamp;
      next.consecutiveFailures = prev.consecutiveFailures + 1;
      next.totalFailures = prev.totalFailures + 1;
      next.lastError = response.error ? redactTextSecrets(response.error.message).text : prev.lastError;
    }
    this.platformTelemetry.set(platform, next);
  }
  getPlatformTelemetry(platform) {
    return this.platformTelemetry.get(platform) ?? {
      platform,
      processedCount: 0,
      consecutiveFailures: 0,
      totalFailures: 0
    };
  }
  getAllPlatformTelemetry() {
    const out = {};
    for (const [k, v] of this.platformTelemetry.entries()) {
      out[k] = { ...v };
    }
    return out;
  }
  pruneHistoryByRetention(retentionDays) {
    if (retentionDays <= 0) return 0;
    const cutoff = Date.now() - retentionDays * 864e5;
    const before = this.history.length;
    for (let i = this.history.length - 1; i >= 0; i -= 1) {
      const ts = Date.parse(this.history[i].timestamp);
      if (Number.isFinite(ts) && ts < cutoff) {
        this.history.splice(i, 1);
      }
    }
    for (let i = this.activityRecords.length - 1; i >= 0; i -= 1) {
      const ts = Date.parse(this.activityRecords[i].timestamp);
      if (Number.isFinite(ts) && ts < cutoff) {
        this.activityRecords.splice(i, 1);
      }
    }
    return before - this.history.length;
  }
  getActivityRecords(filter = {}) {
    const q = filter.query?.trim().toLowerCase();
    const fromMs = filter.from ? Date.parse(filter.from) : NaN;
    const toMs = filter.to ? Date.parse(filter.to) : NaN;
    const filtered = this.activityRecords.filter((rec) => {
      if (filter.platform && rec.platform !== filter.platform) return false;
      if (filter.status && rec.runtimeStatus !== filter.status) return false;
      const recMs = Date.parse(rec.timestamp);
      if (Number.isFinite(fromMs) && recMs < fromMs) return false;
      if (Number.isFinite(toMs) && recMs > toMs) return false;
      if (q) {
        const haystack = [
          rec.requestId,
          rec.platform,
          rec.originalPrompt ?? "",
          rec.detectedIntent?.primaryObjective ?? "",
          rec.detectedIntent?.taskCategory ?? "",
          rec.generatedGuidance.text,
          ...rec.decisionExplanations
        ].join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    const limit = typeof filter.limit === "number" && filter.limit > 0 ? filter.limit : filtered.length;
    return filtered.slice(0, limit).map((item) => structuredClone(item));
  }
  getActivityRecord(requestId) {
    const hit = this.activityRecords.find((r) => r.requestId === requestId);
    return hit ? structuredClone(hit) : void 0;
  }
  deleteActivityRecord(requestId) {
    const actIdx = this.activityRecords.findIndex((r) => r.requestId === requestId);
    const histIdx = this.history.findIndex((h) => h.requestId === requestId);
    if (actIdx >= 0) this.activityRecords.splice(actIdx, 1);
    if (histIdx >= 0) this.history.splice(histIdx, 1);
    return actIdx >= 0 || histIdx >= 0;
  }
  updateDeliveryStatus(requestId, deliveryStatus, deliveryNote) {
    const rec = this.activityRecords.find((r) => r.requestId === requestId);
    if (!rec) return false;
    rec.deliveryStatus = deliveryStatus;
    if (deliveryNote) rec.deliveryNote = deliveryNote;
    const prev = this.platformTelemetry.get(rec.platform);
    if (prev) {
      prev.lastDeliveryStatus = deliveryStatus;
    }
    return true;
  }
  getRuntimeStats(uptimeMs, enabled, runtimeVersion) {
    let memoryUsage;
    try {
      const memFn = process.memoryUsage;
      if (typeof memFn === "function") {
        const mem = memFn();
        memoryUsage = {
          rssBytes: mem.rss,
          heapUsedBytes: mem.heapUsed,
          heapTotalBytes: mem.heapTotal
        };
      }
    } catch {
      memoryUsage = void 0;
    }
    return {
      runtimeVersion,
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      enabled,
      uptimeMs,
      activeRequests: this.activeRequests,
      completedRequests: this.completedRequests,
      failedRequests: this.failedRequests,
      skippedRequests: this.skippedRequests,
      timeoutCount: this.timeoutCount,
      averageDurationMs: this.durationSamples > 0 ? Number((this.totalDurationMs / this.durationSamples).toFixed(2)) : 0,
      recentErrors: [...this.recentErrors],
      memoryUsage
    };
  }
  getActiveSessionCount(staleMs = 36e5) {
    const cutoff = Date.now() - staleMs;
    let count = 0;
    for (const [id, rec] of this.sessions.entries()) {
      if (rec.lastSeenAt < cutoff) {
        this.sessions.delete(id);
      } else {
        count += 1;
      }
    }
    return count;
  }
  getProcessedCount() {
    return this.processedCount;
  }
  getHistory() {
    return [...this.history];
  }
  clearHistory() {
    this.history.length = 0;
    this.activityRecords.length = 0;
    this.dedupeCache.clear();
  }
  pruneExpired(windowMs) {
    const now = Date.now();
    for (const [key, entry] of this.dedupeCache.entries()) {
      if (now - entry.createdAt > windowMs) {
        this.dedupeCache.delete(key);
      }
    }
  }
};

// src/runtime/runtimeCore.ts
var SHORT_CONFIRMATION_REGEX = /^(?:y|yes|yeah|yep|ok|okay|sure|k|kk|thanks|thank you|thx|cool|nice|lgtm|proceed|continue|go ahead|sounds good)[.!]?$/i;
function isProjectPathExcluded(projectRoot, excludedPaths) {
  if (!projectRoot || excludedPaths.length === 0) return false;
  const normalizedRoot = projectRoot.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return excludedPaths.some((entry) => {
    const clean = entry.trim().replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
    if (!clean) return false;
    return normalizedRoot === clean || normalizedRoot.startsWith(`${clean}/`) || normalizedRoot.includes(`/${clean}`);
  });
}
var SlopPrompterRuntime = class {
  configManager;
  logger;
  sessionManager;
  contextProvider;
  coordinator;
  formatter;
  errorHandler;
  startedAtMs;
  beforeEnhanceHook;
  constructor(options = {}) {
    this.configManager = new ConfigManager({
      globalConfigPath: options.globalConfigPath,
      initialOverride: options.initialConfig
    });
    const current = this.configManager.getCurrent();
    this.logger = new RuntimeLogger(current.logging, {
      writeStderr: options.writeStderr
    });
    this.sessionManager = new SessionManager({
      maxHistoryEntries: Math.max(50, current.logging.maxEntries)
    });
    this.contextProvider = new ContextProvider();
    this.coordinator = new EnhancementCoordinator();
    this.formatter = new ResponseFormatter(slopPrompterEngine.version);
    this.errorHandler = new RuntimeErrorHandler(slopPrompterEngine.version);
    this.startedAtMs = Date.now();
    this.beforeEnhanceHook = options.beforeEnhanceHook;
  }
  getConfig(projectRoot, platformId) {
    return this.configManager.getCurrent(projectRoot, platformId);
  }
  getConfigWithSources(projectRoot, platformId) {
    return this.configManager.load(projectRoot, platformId);
  }
  getGlobalConfigPath() {
    return this.configManager.getGlobalConfigPath();
  }
  updateConfig(patch, options = {}) {
    const updated = this.configManager.update(patch, options);
    this.refreshAfterConfigChange(updated);
    this.logger.log("info", "config_updated", "Runtime configuration updated.");
    return updated;
  }
  loadProjectConfig(projectRoot) {
    return this.configManager.loadProjectOnly(projectRoot);
  }
  saveProjectConfig(projectRoot, patch) {
    const saved = this.configManager.saveProjectConfig(projectRoot, patch);
    this.contextProvider.clearCache();
    this.logger.log(
      "info",
      "project_config_updated",
      `Updated project configuration at ${projectRoot}.`
    );
    return saved;
  }
  backupConfig() {
    const path = this.configManager.backupGlobalConfig();
    this.logger.log("info", "config_backed_up", `Saved config backup to ${path}.`);
    return path;
  }
  restoreConfig() {
    const result = this.configManager.restoreGlobalConfigBackup();
    if (result.ok) {
      this.refreshAfterConfigChange(result.config);
      this.logger.log("info", "config_restored", result.message);
    }
    return result;
  }
  resetConfig(options = {}) {
    const reset = this.configManager.resetToDefaults(options);
    this.refreshAfterConfigChange(reset);
    this.logger.log("info", "config_reset", "Configuration reset to defaults.");
    return reset;
  }
  clearSessionOverride() {
    this.configManager.clearSessionOverride();
    this.contextProvider.clearCache();
  }
  getPlatformTelemetry() {
    return this.sessionManager.getAllPlatformTelemetry();
  }
  getPlatformTelemetryFor(platform) {
    return this.sessionManager.getPlatformTelemetry(platform);
  }
  refreshAfterConfigChange(cfg) {
    this.logger.updateConfig(cfg.logging);
    this.contextProvider.clearCache();
    if (cfg.logging.historyRetentionDays > 0) {
      this.sessionManager.pruneHistoryByRetention(cfg.logging.historyRetentionDays);
    }
  }
  setEnabled(enabled) {
    return this.updateConfig({ enabled });
  }
  getHealth() {
    const cfg = this.configManager.getCurrent();
    return {
      ok: true,
      status: cfg.enabled ? "ready" : "disabled",
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      engineVersion: slopPrompterEngine.version,
      uptimeMs: Math.max(0, Date.now() - this.startedAtMs)
    };
  }
  getStatus(boundPort) {
    const cfg = this.configManager.getCurrent();
    return {
      enabled: cfg.enabled,
      host: cfg.server.host,
      port: boundPort ?? cfg.server.port,
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      engineVersion: slopPrompterEngine.version,
      activeSessions: this.sessionManager.getActiveSessionCount(),
      processedCount: this.sessionManager.getProcessedCount(),
      defaultIntensity: cfg.defaultIntensity,
      defaultPersonality: cfg.defaultPersonality
    };
  }
  getHistory() {
    return this.sessionManager.getHistory();
  }
  clearHistory() {
    this.sessionManager.clearHistory();
  }
  getLogs() {
    return this.logger.getRecords();
  }
  getRuntimeStats() {
    const cfg = this.configManager.getCurrent();
    return this.sessionManager.getRuntimeStats(
      Math.max(0, Date.now() - this.startedAtMs),
      cfg.enabled,
      slopPrompterEngine.version
    );
  }
  getActivityRecords(filter = {}) {
    return this.sessionManager.getActivityRecords(filter);
  }
  getActivityRecord(requestId) {
    return this.sessionManager.getActivityRecord(requestId);
  }
  deleteActivityRecord(requestId) {
    return this.sessionManager.deleteActivityRecord(requestId);
  }
  recordDeliveryStatus(requestId, deliveryStatus, deliveryNote) {
    return this.sessionManager.updateDeliveryStatus(
      requestId,
      deliveryStatus,
      deliveryNote
    );
  }
  async enhance(rawPayload) {
    const started = performance.now();
    const baseCfg = this.configManager.getCurrent();
    const validation = validateEnhancementRequest(
      rawPayload,
      baseCfg.exclusions.maxPromptLength
    );
    if (!validation.valid) {
      const rawObj = rawPayload && typeof rawPayload === "object" ? rawPayload : {};
      const requestId = typeof rawObj.requestId === "string" && rawObj.requestId.trim() ? rawObj.requestId : `req-invalid-${Date.now()}`;
      const platform = typeof rawObj.platform === "string" && rawObj.platform.trim() ? rawObj.platform : "unknown";
      const originalPrompt = typeof rawObj.prompt === "string" ? rawObj.prompt : "";
      this.logger.log(
        "warn",
        "validation_failed",
        redactTextSecrets(validation.message).text
      );
      const errResp = this.errorHandler.buildFallbackResponse({
        requestId,
        platform,
        originalPrompt,
        status: "error",
        durationMs: Number((performance.now() - started).toFixed(2)),
        error: {
          code: validation.code,
          message: validation.message,
          retryable: false,
          details: validation.details
        }
      });
      errResp.processingRecord = buildPromptProcessingRecord({
        request: {
          requestId,
          platform,
          prompt: originalPrompt
        },
        config: baseCfg,
        status: "error",
        guidanceText: "",
        durationMs: errResp.durationMs,
        timestamp: errResp.metadata.timestamp,
        error: errResp.error,
        includeRawPrompt: baseCfg.logging.logRawPrompts
      });
      this.sessionManager.recordPlatformOutcome(errResp);
      return {
        httpStatus: 400,
        response: errResp
      };
    }
    const req = validation.request;
    const loaded = this.configManager.load(req.projectRoot, req.platform);
    const cfg = loaded.config;
    this.logger.updateConfig(cfg.logging);
    const platformCfg = cfg.platforms[req.platform];
    const phrasingStyle = req.capabilities?.phrasingStyle ?? platformCfg?.capabilities.phrasingStyle ?? "structured_bullets";
    const fallbackIntensity = cfg.defaultIntensity === "auto" || cfg.defaultIntensity === "focused" ? "detailed" : cfg.defaultIntensity === "minimal" ? "quick" : cfg.defaultIntensity;
    if (!cfg.enabled || !cfg.autoEnhance || platformCfg && (!platformCfg.enabled || platformCfg.autoEnhance === false)) {
      const res = this.formatter.formatSkipped(
        req,
        "disabled",
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      this.sessionManager.recordPlatformOutcome(res);
      return { httpStatus: 200, response: res };
    }
    if (typeof req.invocationNum === "number" && req.invocationNum > 0) {
      const res = this.formatter.formatSkipped(
        req,
        "non_initial_invocation",
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      return { httpStatus: 200, response: res };
    }
    const trimmedPrompt = req.prompt.trim();
    if (cfg.exclusions.skipSlashCommands && trimmedPrompt.startsWith("/")) {
      const res = this.formatter.formatSkipped(
        req,
        "slash_command",
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      return { httpStatus: 200, response: res };
    }
    if (cfg.exclusions.skipShortConfirmations && SHORT_CONFIRMATION_REGEX.test(trimmedPrompt)) {
      const res = this.formatter.formatSkipped(
        req,
        "short_confirmation",
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      return { httpStatus: 200, response: res };
    }
    if (isProjectPathExcluded(req.projectRoot, cfg.exclusions.excludedPaths) || cfg.exclusions.ignoredPatterns.some((pattern) => {
      if (!pattern || pattern.length > 200) return false;
      try {
        return new RegExp(pattern, "i").test(trimmedPrompt);
      } catch {
        return false;
      }
    })) {
      const res = this.formatter.formatSkipped(
        req,
        "excluded_pattern",
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      this.sessionManager.recordCompletion(`excl-${req.requestId}`, res, {
        logRawPrompt: cfg.logging.logRawPrompts,
        storeForDedupe: false,
        saveHistory: cfg.logging.localHistoryEnabled,
        retentionDays: cfg.logging.historyRetentionDays
      });
      return { httpStatus: 200, response: res };
    }
    this.sessionManager.touchSession(req);
    const idempotencyKey = this.sessionManager.computeIdempotencyKey(req);
    if (!req.processingConfig?.bypassDedupe) {
      const cached = this.sessionManager.findDuplicate(
        idempotencyKey,
        cfg.dedupeWindowMs
      );
      if (cached) {
        const dupRes = this.formatter.formatSkipped(
          req,
          "duplicate_request",
          phrasingStyle,
          cached.selectedIntensity,
          cached.selectedPersonality,
          Number((performance.now() - started).toFixed(2)),
          cached,
          cfg
        );
        this.sessionManager.recordCompletion(idempotencyKey, dupRes, {
          logRawPrompt: cfg.logging.logRawPrompts,
          storeForDedupe: false,
          saveHistory: cfg.logging.localHistoryEnabled,
          retentionDays: cfg.logging.historyRetentionDays
        });
        return { httpStatus: 200, response: dupRes };
      }
    }
    const timeoutMs = req.processingConfig?.timeoutMs ?? cfg.requestTimeoutMs;
    const maxGuidanceChars = req.processingConfig?.maxGuidanceChars ?? req.capabilities?.maxContextChars ?? platformCfg?.maxGuidanceChars ?? cfg.maxGuidanceChars;
    this.sessionManager.recordRequestStart();
    let timer;
    try {
      const work = (async () => {
        if (this.beforeEnhanceHook) {
          await this.beforeEnhanceHook(req);
        }
        const projectCtx = this.contextProvider.resolve(req, cfg.preferences, {
          projectAwareness: cfg.projectAwareness
        });
        const coordinated = this.coordinator.coordinate(
          req,
          cfg,
          projectCtx,
          maxGuidanceChars
        );
        if (loaded.sources.warnings.length > 0) {
          coordinated.warnings.push(...loaded.sources.warnings);
        }
        const durationMs = Number((performance.now() - started).toFixed(2));
        return this.formatter.formatEnhanced(req, coordinated, durationMs, {
          config: cfg,
          project: projectCtx
        });
      })();
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new RuntimeTimeoutError(timeoutMs));
        }, timeoutMs);
      });
      const response = await Promise.race([work, timeoutPromise]);
      this.sessionManager.recordCompletion(idempotencyKey, response, {
        logRawPrompt: cfg.logging.logRawPrompts,
        saveHistory: cfg.logging.localHistoryEnabled,
        retentionDays: cfg.logging.historyRetentionDays
      });
      this.logger.log(
        "info",
        "enhance_completed",
        `Processed ${req.platform} prompt (${response.status}) in ${response.durationMs}ms.`
      );
      return { httpStatus: 200, response };
    } catch (err) {
      const errorInfo = this.errorHandler.classifyUnknownError(err);
      const safeMessage = redactTextSecrets(errorInfo.message).text;
      this.logger.log("error", errorInfo.code, safeMessage);
      const durationMs = Number((performance.now() - started).toFixed(2));
      const fallback = this.errorHandler.buildFallbackResponse({
        requestId: req.requestId,
        platform: req.platform,
        originalPrompt: req.prompt,
        sessionId: req.sessionId,
        projectRoot: req.projectRoot,
        error: { ...errorInfo, message: safeMessage },
        durationMs,
        status: "fallback"
      });
      fallback.processingRecord = buildPromptProcessingRecord({
        request: req,
        config: cfg,
        status: "fallback",
        guidanceText: "",
        durationMs,
        timestamp: fallback.metadata.timestamp,
        error: fallback.error,
        includeRawPrompt: true
      });
      this.sessionManager.recordCompletion(idempotencyKey, fallback, {
        logRawPrompt: cfg.logging.logRawPrompts,
        storeForDedupe: false,
        saveHistory: cfg.logging.localHistoryEnabled,
        retentionDays: cfg.logging.historyRetentionDays
      });
      return {
        httpStatus: errorInfo.code === "TIMEOUT" ? 504 : 500,
        response: fallback
      };
    } finally {
      this.sessionManager.recordRequestEnd();
      if (timer !== void 0) clearTimeout(timer);
    }
  }
};

// src/integrations/antigravity/scratchState.ts
import { createHash as createHash2 } from "node:crypto";
import { existsSync as existsSync4, readFileSync as readFileSync4 } from "node:fs";
import { join as join4 } from "node:path";
var MAX_TRACKED_CONVERSATIONS = 32;
var STATE_TTL_MS = 24 * 60 * 60 * 1e3;
function hashPromptInput(prompt) {
  const normalized = prompt.trim().replace(/\s+/g, " ");
  return createHash2("sha256").update(normalized).digest("hex");
}
function getScratchFilePath(artifactDirectoryPath) {
  if (!artifactDirectoryPath || !artifactDirectoryPath.trim()) return null;
  return join4(artifactDirectoryPath, "scratch", ".slop-prompter-state.json");
}
function readScratchState(filePath) {
  if (!existsSync4(filePath)) {
    return { schemaVersion: 1, conversations: {} };
  }
  try {
    const parsed = JSON.parse(
      readFileSync4(filePath, "utf8")
    );
    if (parsed && typeof parsed === "object" && parsed.conversations && typeof parsed.conversations === "object") {
      return {
        schemaVersion: 1,
        conversations: parsed.conversations
      };
    }
  } catch {
  }
  return { schemaVersion: 1, conversations: {} };
}
function hasAlreadyInjectedPrompt(artifactDirectoryPath, conversationId, prompt) {
  const filePath = getScratchFilePath(artifactDirectoryPath);
  if (!filePath || !conversationId) return false;
  const state = readScratchState(filePath);
  const entry = state.conversations[conversationId];
  if (!entry) return false;
  if (Date.now() - entry.updatedAt > STATE_TTL_MS) {
    return false;
  }
  return entry.lastPromptHash === hashPromptInput(prompt);
}
function recordInjectedPrompt(artifactDirectoryPath, conversationId, prompt) {
  const filePath = getScratchFilePath(artifactDirectoryPath);
  if (!filePath || !conversationId) return;
  try {
    const state = readScratchState(filePath);
    const now = Date.now();
    state.conversations[conversationId] = {
      lastPromptHash: hashPromptInput(prompt),
      updatedAt: now
    };
    const entries = Object.entries(state.conversations).filter(([, v]) => now - v.updatedAt <= STATE_TTL_MS).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, MAX_TRACKED_CONVERSATIONS);
    state.conversations = Object.fromEntries(entries);
    atomicWriteJson(filePath, state, 384);
  } catch {
  }
}

// src/integrations/antigravity/adapter.ts
function emptyAntigravityOutput() {
  return {
    injectSteps: [],
    terminationBehavior: ""
  };
}
function parseAntigravityInput(rawStdin) {
  const trimmed = rawStdin.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function buildAntigravityRequest(payload) {
  if (payload.hookEventName && payload.hookEventName !== "PreInvocation") {
    return null;
  }
  const rawPrompt = typeof payload.lastUserInput === "string" ? payload.lastUserInput : "";
  if (!rawPrompt.trim()) {
    return null;
  }
  const projectRoot = Array.isArray(payload.workspacePaths) && typeof payload.workspacePaths[0] === "string" && payload.workspacePaths[0] || typeof payload.cwd === "string" && payload.cwd || void 0;
  return {
    protocolVersion: "2.0",
    platform: "antigravity",
    prompt: rawPrompt,
    sessionId: payload.conversationId,
    invocationNum: typeof payload.invocationNum === "number" ? payload.invocationNum : void 0,
    projectRoot,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: "structured_bullets",
      maxContextChars: 1200,
      firesPerModelCall: true
    }
  };
}
function serializeAntigravityOutput(response) {
  if (response.status !== "enhanced" && response.status !== "needs_clarification" || !response.enhancedGuidance.text.trim()) {
    return emptyAntigravityOutput();
  }
  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: response.enhancedGuidance.text
        }
      }
    ],
    terminationBehavior: ""
  };
}
function resolveAdapterDeliveryStatus(output, response) {
  if (!response) return "not_attempted";
  if (output.injectSteps.length > 0) return "delivered";
  if (response.processingRecord?.deliveryStatus) {
    return response.processingRecord.deliveryStatus;
  }
  return response.status === "skipped" ? "skipped" : "not_attempted";
}
async function executeAntigravityHook(rawStdin, options = {}, runtimeInstance) {
  try {
    const parsed = parseAntigravityInput(rawStdin);
    if (!parsed) {
      return { output: emptyAntigravityOutput(), source: "fail_open" };
    }
    if (typeof parsed.invocationNum === "number" && parsed.invocationNum > 0) {
      return { output: emptyAntigravityOutput(), source: "gated_or_skipped" };
    }
    const request = buildAntigravityRequest(parsed);
    if (!request) {
      return { output: emptyAntigravityOutput(), source: "gated_or_skipped" };
    }
    if (request.prompt.trim().startsWith("## Slop Prompter Context Guidance")) {
      return { output: emptyAntigravityOutput(), source: "gated_or_skipped" };
    }
    const useScratch = options.useScratchState !== false;
    if (useScratch && hasAlreadyInjectedPrompt(
      parsed.artifactDirectoryPath,
      parsed.conversationId,
      request.prompt
    )) {
      return { output: emptyAntigravityOutput(), source: "gated_or_skipped" };
    }
    const loopback = resolveLoopbackServerInfo(options);
    if (loopback.url && loopback.token && !runtimeInstance) {
      const remoteResp = await callLoopbackRuntimeIfRunning(
        request,
        loopback.url,
        loopback.token
      );
      if (remoteResp) {
        if (useScratch && (remoteResp.status === "enhanced" || remoteResp.status === "needs_clarification")) {
          recordInjectedPrompt(
            parsed.artifactDirectoryPath,
            parsed.conversationId,
            request.prompt
          );
        }
        const output2 = serializeAntigravityOutput(remoteResp);
        return {
          output: output2,
          response: remoteResp,
          source: "loopback",
          deliveryStatus: resolveAdapterDeliveryStatus(output2, remoteResp)
        };
      }
    }
    const runtime = runtimeInstance ?? new SlopPrompterRuntime({
      globalConfigPath: options.globalConfigPath
    });
    const { response } = await runtime.enhance(request);
    if (useScratch && (response.status === "enhanced" || response.status === "needs_clarification")) {
      recordInjectedPrompt(
        parsed.artifactDirectoryPath,
        parsed.conversationId,
        request.prompt
      );
    }
    const output = serializeAntigravityOutput(response);
    return {
      output,
      response,
      source: response.status === "fallback" || response.status === "error" ? "fail_open" : "in_process",
      deliveryStatus: resolveAdapterDeliveryStatus(output, response)
    };
  } catch {
    return {
      output: emptyAntigravityOutput(),
      source: "fail_open"
    };
  }
}

// src/integrations/antigravity/entry.ts
async function main() {
  try {
    const rawStdin = await readAllStdin();
    const result = await executeAntigravityHook(rawStdin);
    process.stdout.write(`${JSON.stringify(result.output)}
`);
  } catch (err) {
    try {
      const msg = err instanceof Error ? err.message : "Unknown hook error";
      process.stderr.write(`[slop-prompter:antigravity] fail-open: ${msg}
`);
      process.stdout.write(`${JSON.stringify(emptyAntigravityOutput())}
`);
    } catch {
    }
  }
  process.exit(0);
}
void main();
