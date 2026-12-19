import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createDefaultRuntimeConfig, mergeRuntimeConfig } from './defaults';
import {
  migrateRuntimeConfig,
  validateRuntimeConfigInput,
} from './migrations';
import type {
  PartialRuntimeConfigV2,
  PlatformRuntimeConfig,
  RuntimeConfigV2,
} from './types';

export interface ConfigManagerOptions {
  globalConfigPath?: string;
  initialOverride?: PartialRuntimeConfigV2;
}

export interface LoadedConfigResult {
  config: RuntimeConfigV2;
  sources: {
    globalLoaded: boolean;
    projectLoaded: boolean;
    migratedFromVersion?: number;
    warnings: string[];
  };
}

function defaultGlobalConfigPath(): string {
  if (process.env.SLOP_PROMPTER_HOME?.trim()) {
    return join(process.env.SLOP_PROMPTER_HOME.trim(), 'config.json');
  }
  return join(homedir(), '.slop-prompter', 'config.json');
}

function readJsonSafely(filePath: string): {
  data: Record<string, unknown> | null;
  warning?: string;
} {
  if (!existsSync(filePath)) {
    return { data: null };
  }
  try {
    const raw = readFileSync(filePath, 'utf8');
    if (!raw.trim()) return { data: null };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        data: null,
        warning: `Ignored invalid config object at ${filePath}; using defaults.`,
      };
    }
    return { data: parsed as Record<string, unknown> };
  } catch {
    return {
      data: null,
      warning: `Failed to parse config at ${filePath}; using safe defaults.`,
    };
  }
}

export function atomicWriteJson(
  filePath: string,
  value: unknown,
  mode = 0o600
): void {
  const dir = dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(value, null, 2), {
    encoding: 'utf8',
    mode,
  });
  try {
    renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup errors
    }
    throw err;
  }
}

function deepMergePartial(
  base: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      out[k] &&
      typeof out[k] === 'object' &&
      !Array.isArray(out[k])
    ) {
      out[k] = deepMergePartial(
        out[k] as Record<string, unknown>,
        v as Record<string, unknown>
      );
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function pruneOverlappingKeys(
  target: Record<string, unknown>,
  written: Record<string, unknown>
): Record<string, unknown> | null {
  const out: Record<string, unknown> = { ...target };
  for (const [k, wVal] of Object.entries(written)) {
    if (!(k in out)) continue;
    const tVal = out[k];
    if (
      wVal &&
      typeof wVal === 'object' &&
      !Array.isArray(wVal) &&
      tVal &&
      typeof tVal === 'object' &&
      !Array.isArray(tVal)
    ) {
      const pruned = pruneOverlappingKeys(
        tVal as Record<string, unknown>,
        wVal as Record<string, unknown>
      );
      if (pruned === null) {
        delete out[k];
      } else {
        out[k] = pruned;
      }
    } else if (wVal !== undefined) {
      delete out[k];
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}
export class ConfigManager {
  private readonly globalConfigPath: string;
  private cachedGlobalConfig: RuntimeConfigV2;
  private sessionOverride: PartialRuntimeConfigV2 | null;

  constructor(options: ConfigManagerOptions = {}) {
    this.globalConfigPath =
      options.globalConfigPath ?? defaultGlobalConfigPath();
    this.sessionOverride = options.initialOverride ?? null;
    this.cachedGlobalConfig = this.load(undefined).config;
  }

  public getGlobalConfigPath(): string {
    return this.globalConfigPath;
  }

  public getBackupPath(): string {
    return join(dirname(this.globalConfigPath), 'backups', 'config-backup.json');
  }

  /**
   * Resolves effective configuration following strict precedence:
   * Built-in Defaults < Global < Platform Overrides < Project (.slop-prompter.json) < Session Override.
   */
  public load(projectRoot?: string, platformId?: string): LoadedConfigResult {
    const warnings: string[] = [];
    let config = createDefaultRuntimeConfig();
    let migratedFromVersion: number | undefined;

    // 1. Global config (+ migration if needed)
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

    // 2. Platform-specific overrides (isolated to platformId; never leaks across platforms)
    if (platformId && config.platforms[platformId]) {
      const pCfg: PlatformRuntimeConfig = config.platforms[platformId];
      config = mergeRuntimeConfig(config, {
        autoEnhance:
          typeof pCfg.autoEnhance === 'boolean'
            ? pCfg.autoEnhance
            : config.autoEnhance,
        defaultIntensity: pCfg.defaultIntensity ?? config.defaultIntensity,
        defaultPersonality: pCfg.defaultPersonality ?? config.defaultPersonality,
        maxGuidanceChars: pCfg.maxGuidanceChars ?? config.maxGuidanceChars,
      });
    }

    // 3. Project-specific config (<projectRoot>/.slop-prompter.json)
    let projectLoaded = false;
    if (projectRoot && typeof projectRoot === 'string' && projectRoot.trim()) {
      const projectConfigPath = join(
        resolve(projectRoot),
        '.slop-prompter.json'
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

    // 4. Current-session overrides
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
        warnings,
      },
    };
  }

  public getCurrent(projectRoot?: string, platformId?: string): RuntimeConfigV2 {
    if (projectRoot || platformId) {
      return this.load(projectRoot, platformId).config;
    }
    return this.cachedGlobalConfig;
  }

  public update(
    patch: PartialRuntimeConfigV2,
    options: { persistGlobal?: boolean } = {}
  ): RuntimeConfigV2 {
    const validation = validateRuntimeConfigInput(patch);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }

    if (options.persistGlobal) {
      const currentPersisted = this.loadGlobalOnlyWithoutSession();
      const nextPersisted = mergeRuntimeConfig(currentPersisted, validation.patch);
      atomicWriteJson(this.globalConfigPath, nextPersisted, 0o600);
      if (this.sessionOverride) {
        this.sessionOverride = pruneOverlappingKeys(
          this.sessionOverride as Record<string, unknown>,
          validation.patch as Record<string, unknown>
        ) as PartialRuntimeConfigV2 | null;
      }
      this.cachedGlobalConfig = this.load(undefined).config;
      return this.cachedGlobalConfig;
    }

    this.sessionOverride = deepMergePartial(
      (this.sessionOverride ?? {}) as Record<string, unknown>,
      validation.patch as Record<string, unknown>
    ) as PartialRuntimeConfigV2;
    return this.load(undefined).config;
  }

  public clearSessionOverride(): RuntimeConfigV2 {
    this.sessionOverride = null;
    return this.load(undefined).config;
  }

  public loadProjectOnly(projectRoot: string): PartialRuntimeConfigV2 | null {
    const projectConfigPath = join(resolve(projectRoot), '.slop-prompter.json');
    const read = readJsonSafely(projectConfigPath);
    return read.data as PartialRuntimeConfigV2 | null;
  }

  public saveProjectConfig(
    projectRoot: string,
    patch: PartialRuntimeConfigV2
  ): PartialRuntimeConfigV2 {
    const validation = validateRuntimeConfigInput(patch);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }
    const projectConfigPath = join(resolve(projectRoot), '.slop-prompter.json');
    atomicWriteJson(projectConfigPath, validation.patch, 0o644);
    return validation.patch;
  }

  public backupGlobalConfig(): string {
    const backupPath = this.getBackupPath();
    mkdirSync(dirname(backupPath), { recursive: true, mode: 0o700 });
    if (existsSync(this.globalConfigPath)) {
      copyFileSync(this.globalConfigPath, backupPath);
    } else {
      atomicWriteJson(backupPath, this.cachedGlobalConfig, 0o600);
    }
    return backupPath;
  }

  public restoreGlobalConfigBackup(): {
    ok: boolean;
    config: RuntimeConfigV2;
    message: string;
  } {
    const backupPath = this.getBackupPath();
    if (!existsSync(backupPath)) {
      return {
        ok: false,
        config: this.cachedGlobalConfig,
        message: 'No global configuration backup found.',
      };
    }
    const read = readJsonSafely(backupPath);
    if (!read.data) {
      return {
        ok: false,
        config: this.cachedGlobalConfig,
        message: 'Backup configuration is corrupted and could not be restored.',
      };
    }
    const migrated = migrateRuntimeConfig(read.data);
    const merged = mergeRuntimeConfig(
      createDefaultRuntimeConfig(),
      migrated.patch
    );
    atomicWriteJson(this.globalConfigPath, merged, 0o600);
    this.sessionOverride = null;
    this.cachedGlobalConfig = this.load(undefined).config;
    return {
      ok: true,
      config: this.cachedGlobalConfig,
      message: 'Restored configuration from backup.',
    };
  }

  public resetToDefaults(
    options: { persistGlobal?: boolean } = {}
  ): RuntimeConfigV2 {
    this.sessionOverride = null;
    const defaults = createDefaultRuntimeConfig();
    if (options.persistGlobal) {
      atomicWriteJson(this.globalConfigPath, defaults, 0o600);
    }
    this.cachedGlobalConfig = this.load(undefined).config;
    return this.cachedGlobalConfig;
  }

  private loadGlobalOnlyWithoutSession(): RuntimeConfigV2 {
    const read = readJsonSafely(this.globalConfigPath);
    if (!read.data) return createDefaultRuntimeConfig();
    const migrated = migrateRuntimeConfig(read.data);
    return mergeRuntimeConfig(createDefaultRuntimeConfig(), migrated.patch);
  }
}
