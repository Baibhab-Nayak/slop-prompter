import {
  ConfigManager,
  type LoadedConfigResult,
} from '../config/configManager';
import type { PartialRuntimeConfigV2, RuntimeConfigV2 } from '../config/types';
import { slopPrompterEngine } from '../engine';
import type { GenerationMode } from '../engine/core/types';
import {
  RUNTIME_PROTOCOL_VERSION,
  type DeliveryStatus,
  type PromptProcessingRecord,
  type RuntimeHealthPayload,
  type RuntimeHistoryEntry,
  type RuntimeStatsSnapshot,
  type RuntimeStatusPayload,
  type UniversalEnhancementRequest,
  type UniversalEnhancementResponse,
} from '../shared/runtimeProtocol';
import { ContextProvider } from './contextProvider';
import { EnhancementCoordinator } from './enhancementCoordinator';
import { RuntimeErrorHandler, RuntimeTimeoutError } from './errorHandler';
import { RuntimeLogger, type RuntimeLogRecord } from './logger';
import { validateEnhancementRequest } from './requestValidator';
import { ResponseFormatter } from './responseFormatter';
import {
  SessionManager,
  type ActivityQueryFilter,
  type PlatformTelemetry,
} from './sessionManager';
import {
  buildPromptProcessingRecord,
  redactTextSecrets,
} from './transparencyBuilder';

const SHORT_CONFIRMATION_REGEX =
  /^(?:y|yes|yeah|yep|ok|okay|sure|k|kk|thanks|thank you|thx|cool|nice|lgtm|proceed|continue|go ahead|sounds good)[.!]?$/i;

function isProjectPathExcluded(
  projectRoot: string | undefined,
  excludedPaths: string[]
): boolean {
  if (!projectRoot || excludedPaths.length === 0) return false;
  const normalizedRoot = projectRoot
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
  return excludedPaths.some((entry) => {
    const clean = entry
      .trim()
      .replace(/\\/g, '/')
      .replace(/\/+$/, '')
      .toLowerCase();
    if (!clean) return false;
    return (
      normalizedRoot === clean ||
      normalizedRoot.startsWith(`${clean}/`) ||
      normalizedRoot.includes(`/${clean}`)
    );
  });
}

export interface SlopPrompterRuntimeOptions {
  globalConfigPath?: string;
  initialConfig?: PartialRuntimeConfigV2;
  writeStderr?: boolean;
  /** Optional test/extension hook executed inside enhancement race */
  beforeEnhanceHook?: (
    request: UniversalEnhancementRequest
  ) => Promise<void> | void;
}

export class SlopPrompterRuntime {
  private readonly configManager: ConfigManager;
  private readonly logger: RuntimeLogger;
  private readonly sessionManager: SessionManager;
  private readonly contextProvider: ContextProvider;
  private readonly coordinator: EnhancementCoordinator;
  private readonly formatter: ResponseFormatter;
  private readonly errorHandler: RuntimeErrorHandler;
  private readonly startedAtMs: number;
  private readonly beforeEnhanceHook?: (
    request: UniversalEnhancementRequest
  ) => Promise<void> | void;

  constructor(options: SlopPrompterRuntimeOptions = {}) {
    this.configManager = new ConfigManager({
      globalConfigPath: options.globalConfigPath,
      initialOverride: options.initialConfig,
    });
    const current = this.configManager.getCurrent();
    this.logger = new RuntimeLogger(current.logging, {
      writeStderr: options.writeStderr,
    });
    this.sessionManager = new SessionManager({
      maxHistoryEntries: Math.max(50, current.logging.maxEntries),
    });
    this.contextProvider = new ContextProvider();
    this.coordinator = new EnhancementCoordinator();
    this.formatter = new ResponseFormatter(slopPrompterEngine.version);
    this.errorHandler = new RuntimeErrorHandler(slopPrompterEngine.version);
    this.startedAtMs = Date.now();
    this.beforeEnhanceHook = options.beforeEnhanceHook;
  }

  public getConfig(projectRoot?: string, platformId?: string): RuntimeConfigV2 {
    return this.configManager.getCurrent(projectRoot, platformId);
  }

  public getConfigWithSources(
    projectRoot?: string,
    platformId?: string
  ): LoadedConfigResult {
    return this.configManager.load(projectRoot, platformId);
  }

  public getGlobalConfigPath(): string {
    return this.configManager.getGlobalConfigPath();
  }

  public updateConfig(
    patch: PartialRuntimeConfigV2,
    options: { persistGlobal?: boolean } = {}
  ): RuntimeConfigV2 {
    const updated = this.configManager.update(patch, options);
    this.refreshAfterConfigChange(updated);
    this.logger.log('info', 'config_updated', 'Runtime configuration updated.');
    return updated;
  }

  public loadProjectConfig(projectRoot: string): PartialRuntimeConfigV2 | null {
    return this.configManager.loadProjectOnly(projectRoot);
  }

  public saveProjectConfig(
    projectRoot: string,
    patch: PartialRuntimeConfigV2
  ): PartialRuntimeConfigV2 {
    const saved = this.configManager.saveProjectConfig(projectRoot, patch);
    this.contextProvider.clearCache();
    this.logger.log(
      'info',
      'project_config_updated',
      `Updated project configuration at ${projectRoot}.`
    );
    return saved;
  }

  public backupConfig(): string {
    const path = this.configManager.backupGlobalConfig();
    this.logger.log('info', 'config_backed_up', `Saved config backup to ${path}.`);
    return path;
  }

  public restoreConfig(): {
    ok: boolean;
    config: RuntimeConfigV2;
    message: string;
  } {
    const result = this.configManager.restoreGlobalConfigBackup();
    if (result.ok) {
      this.refreshAfterConfigChange(result.config);
      this.logger.log('info', 'config_restored', result.message);
    }
    return result;
  }

  public resetConfig(
    options: { persistGlobal?: boolean } = {}
  ): RuntimeConfigV2 {
    const reset = this.configManager.resetToDefaults(options);
    this.refreshAfterConfigChange(reset);
    this.logger.log('info', 'config_reset', 'Configuration reset to defaults.');
    return reset;
  }

  public clearSessionOverride(): void {
    this.configManager.clearSessionOverride();
    this.contextProvider.clearCache();
  }

  public getPlatformTelemetry(): Record<string, PlatformTelemetry> {
    return this.sessionManager.getAllPlatformTelemetry();
  }

  public getPlatformTelemetryFor(platform: string): PlatformTelemetry {
    return this.sessionManager.getPlatformTelemetry(platform);
  }

  private refreshAfterConfigChange(cfg: RuntimeConfigV2): void {
    this.logger.updateConfig(cfg.logging);
    this.contextProvider.clearCache();
    if (cfg.logging.historyRetentionDays > 0) {
      this.sessionManager.pruneHistoryByRetention(cfg.logging.historyRetentionDays);
    }
  }

  public setEnabled(enabled: boolean): RuntimeConfigV2 {
    return this.updateConfig({ enabled });
  }

  public getHealth(): RuntimeHealthPayload {
    const cfg = this.configManager.getCurrent();
    return {
      ok: true,
      status: cfg.enabled ? 'ready' : 'disabled',
      protocolVersion: RUNTIME_PROTOCOL_VERSION,
      engineVersion: slopPrompterEngine.version,
      uptimeMs: Math.max(0, Date.now() - this.startedAtMs),
    };
  }

  public getStatus(boundPort?: number): RuntimeStatusPayload {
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
      defaultPersonality: cfg.defaultPersonality,
    };
  }

  public getHistory(): RuntimeHistoryEntry[] {
    return this.sessionManager.getHistory();
  }

  public clearHistory(): void {
    this.sessionManager.clearHistory();
  }

  public getLogs(): RuntimeLogRecord[] {
    return this.logger.getRecords();
  }

  public getRuntimeStats(): RuntimeStatsSnapshot {
    const cfg = this.configManager.getCurrent();
    return this.sessionManager.getRuntimeStats(
      Math.max(0, Date.now() - this.startedAtMs),
      cfg.enabled,
      slopPrompterEngine.version
    );
  }

  public getActivityRecords(
    filter: ActivityQueryFilter = {}
  ): PromptProcessingRecord[] {
    return this.sessionManager.getActivityRecords(filter);
  }

  public getActivityRecord(requestId: string): PromptProcessingRecord | undefined {
    return this.sessionManager.getActivityRecord(requestId);
  }

  public deleteActivityRecord(requestId: string): boolean {
    return this.sessionManager.deleteActivityRecord(requestId);
  }

  public recordDeliveryStatus(
    requestId: string,
    deliveryStatus: DeliveryStatus,
    deliveryNote?: string
  ): boolean {
    return this.sessionManager.updateDeliveryStatus(
      requestId,
      deliveryStatus,
      deliveryNote
    );
  }

  public async enhance(rawPayload: unknown): Promise<{
    httpStatus: number;
    response: UniversalEnhancementResponse;
  }> {
    const started = performance.now();
    const baseCfg = this.configManager.getCurrent();

    const validation = validateEnhancementRequest(
      rawPayload,
      baseCfg.exclusions.maxPromptLength
    );

    if (!validation.valid) {
      const rawObj =
        rawPayload && typeof rawPayload === 'object'
          ? (rawPayload as Record<string, unknown>)
          : {};
      const requestId =
        typeof rawObj.requestId === 'string' && rawObj.requestId.trim()
          ? rawObj.requestId
          : `req-invalid-${Date.now()}`;
      const platform =
        typeof rawObj.platform === 'string' && rawObj.platform.trim()
          ? rawObj.platform
          : 'unknown';
      const originalPrompt =
        typeof rawObj.prompt === 'string' ? rawObj.prompt : '';

      this.logger.log(
        'warn',
        'validation_failed',
        redactTextSecrets(validation.message).text
      );
      const errResp = this.errorHandler.buildFallbackResponse({
        requestId,
        platform,
        originalPrompt,
        status: 'error',
        durationMs: Number((performance.now() - started).toFixed(2)),
        error: {
          code: validation.code,
          message: validation.message,
          retryable: false,
          details: validation.details,
        },
      });
      errResp.processingRecord = buildPromptProcessingRecord({
        request: {
          requestId,
          platform,
          prompt: originalPrompt,
        },
        config: baseCfg,
        status: 'error',
        guidanceText: '',
        durationMs: errResp.durationMs,
        timestamp: errResp.metadata.timestamp,
        error: errResp.error,
        includeRawPrompt: baseCfg.logging.logRawPrompts,
      });
      this.sessionManager.recordPlatformOutcome(errResp);
      return {
        httpStatus: 400,
        response: errResp,
      };
    }

    const req = validation.request;
    const loaded = this.configManager.load(req.projectRoot, req.platform);
    const cfg = loaded.config;
    this.logger.updateConfig(cfg.logging);

    const platformCfg = cfg.platforms[req.platform];
    const phrasingStyle =
      req.capabilities?.phrasingStyle ??
      platformCfg?.capabilities.phrasingStyle ??
      'structured_bullets';
    const fallbackIntensity: GenerationMode =
      cfg.defaultIntensity === 'auto' || cfg.defaultIntensity === 'focused'
        ? 'detailed'
        : cfg.defaultIntensity === 'minimal'
          ? 'quick'
          : cfg.defaultIntensity;

    // 1. Kill switch, global autoEnhance off, or platform disabled/autoEnhance off
    if (
      !cfg.enabled ||
      !cfg.autoEnhance ||
      (platformCfg && (!platformCfg.enabled || platformCfg.autoEnhance === false))
    ) {
      const res = this.formatter.formatSkipped(
        req,
        'disabled',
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

    // 2. Invocation gate (e.g., Antigravity PreInvocation fires on every model call)
    if (typeof req.invocationNum === 'number' && req.invocationNum > 0) {
      const res = this.formatter.formatSkipped(
        req,
        'non_initial_invocation',
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      return { httpStatus: 200, response: res };
    }

    // 3. Exclusions (slash commands, confirmations, ignored patterns)
    const trimmedPrompt = req.prompt.trim();
    if (cfg.exclusions.skipSlashCommands && trimmedPrompt.startsWith('/')) {
      const res = this.formatter.formatSkipped(
        req,
        'slash_command',
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      return { httpStatus: 200, response: res };
    }
    if (
      cfg.exclusions.skipShortConfirmations &&
      SHORT_CONFIRMATION_REGEX.test(trimmedPrompt)
    ) {
      const res = this.formatter.formatSkipped(
        req,
        'short_confirmation',
        phrasingStyle,
        fallbackIntensity,
        cfg.defaultPersonality,
        Number((performance.now() - started).toFixed(2)),
        null,
        cfg
      );
      return { httpStatus: 200, response: res };
    }
    if (
      isProjectPathExcluded(req.projectRoot, cfg.exclusions.excludedPaths) ||
      cfg.exclusions.ignoredPatterns.some((pattern) => {
        if (!pattern || pattern.length > 200) return false;
        try {
          return new RegExp(pattern, 'i').test(trimmedPrompt);
        } catch {
          return false;
        }
      })
    ) {
      const res = this.formatter.formatSkipped(
        req,
        'excluded_pattern',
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
        retentionDays: cfg.logging.historyRetentionDays,
      });
      return { httpStatus: 200, response: res };
    }

    // 4. Session & Duplicate Request Protection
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
          'duplicate_request',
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
          retentionDays: cfg.logging.historyRetentionDays,
        });
        return { httpStatus: 200, response: dupRes };
      }
    }

    // 5. Execute coordinator inside timeout budget (fail-safe)
    const timeoutMs = req.processingConfig?.timeoutMs ?? cfg.requestTimeoutMs;
    const maxGuidanceChars =
      req.processingConfig?.maxGuidanceChars ??
      req.capabilities?.maxContextChars ??
      platformCfg?.maxGuidanceChars ??
      cfg.maxGuidanceChars;

    this.sessionManager.recordRequestStart();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const work = (async () => {
        if (this.beforeEnhanceHook) {
          await this.beforeEnhanceHook(req);
        }
        const projectCtx = this.contextProvider.resolve(req, cfg.preferences, {
          projectAwareness: cfg.projectAwareness,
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
          project: projectCtx,
        });
      })();

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new RuntimeTimeoutError(timeoutMs));
        }, timeoutMs);
      });

      const response = await Promise.race([work, timeoutPromise]);
      this.sessionManager.recordCompletion(idempotencyKey, response, {
        logRawPrompt: cfg.logging.logRawPrompts,
        saveHistory: cfg.logging.localHistoryEnabled,
        retentionDays: cfg.logging.historyRetentionDays,
      });
      this.logger.log(
        'info',
        'enhance_completed',
        `Processed ${req.platform} prompt (${response.status}) in ${response.durationMs}ms.`
      );
      return { httpStatus: 200, response };
    } catch (err) {
      const errorInfo = this.errorHandler.classifyUnknownError(err);
      const safeMessage = redactTextSecrets(errorInfo.message).text;
      this.logger.log('error', errorInfo.code, safeMessage);
      const durationMs = Number((performance.now() - started).toFixed(2));
      const fallback = this.errorHandler.buildFallbackResponse({
        requestId: req.requestId,
        platform: req.platform,
        originalPrompt: req.prompt,
        sessionId: req.sessionId,
        projectRoot: req.projectRoot,
        error: { ...errorInfo, message: safeMessage },
        durationMs,
        status: 'fallback',
      });
      fallback.processingRecord = buildPromptProcessingRecord({
        request: req,
        config: cfg,
        status: 'fallback',
        guidanceText: '',
        durationMs,
        timestamp: fallback.metadata.timestamp,
        error: fallback.error,
        includeRawPrompt: true,
      });
      this.sessionManager.recordCompletion(idempotencyKey, fallback, {
        logRawPrompt: cfg.logging.logRawPrompts,
        storeForDedupe: false,
        saveHistory: cfg.logging.localHistoryEnabled,
        retentionDays: cfg.logging.historyRetentionDays,
      });
      return {
        httpStatus: errorInfo.code === 'TIMEOUT' ? 504 : 500,
        response: fallback,
      };
    } finally {
      this.sessionManager.recordRequestEnd();
      if (timer !== undefined) clearTimeout(timer);
    }
  }
}
