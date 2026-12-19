import { createHash } from 'node:crypto';
import {
  RUNTIME_PROTOCOL_VERSION,
  type DeliveryStatus,
  type PromptProcessingRecord,
  type RuntimeHistoryEntry,
  type RuntimeStatsSnapshot,
  type UniversalEnhancementRequest,
  type UniversalEnhancementResponse,
} from '../shared/runtimeProtocol';
import { redactTextSecrets } from './transparencyBuilder';

interface SessionRecord {
  sessionId: string;
  platform: string;
  lastSeenAt: number;
  turnCount: number;
}

interface DedupeEntry {
  key: string;
  createdAt: number;
  response: UniversalEnhancementResponse;
}

export interface PlatformTelemetry {
  platform: string;
  processedCount: number;
  consecutiveFailures: number;
  totalFailures: number;
  lastSuccessAt?: string;
  lastErrorAt?: string;
  lastStatus?: UniversalEnhancementResponse['status'];
  lastDeliveryStatus?: DeliveryStatus;
  lastWarning?: string;
  lastError?: string;
}

export interface ActivityQueryFilter {
  platform?: string;
  status?: string;
  query?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export class SessionManager {
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly dedupeCache = new Map<string, DedupeEntry>();
  private readonly history: RuntimeHistoryEntry[] = [];
  private readonly activityRecords: PromptProcessingRecord[] = [];
  private readonly platformTelemetry = new Map<string, PlatformTelemetry>();
  private readonly recentErrors: RuntimeStatsSnapshot['recentErrors'] = [];
  private processedCount = 0;
  private activeRequests = 0;
  private completedRequests = 0;
  private failedRequests = 0;
  private skippedRequests = 0;
  private timeoutCount = 0;
  private totalDurationMs = 0;
  private durationSamples = 0;
  private readonly maxHistoryEntries: number;
  private readonly maxDedupeEntries: number;

  constructor(options: { maxHistoryEntries?: number; maxDedupeEntries?: number } = {}) {
    this.maxHistoryEntries = options.maxHistoryEntries ?? 100;
    this.maxDedupeEntries = options.maxDedupeEntries ?? 256;
  }

  public computeIdempotencyKey(request: UniversalEnhancementRequest): string {
    if (request.idempotencyKey && request.idempotencyKey.trim()) {
      return request.idempotencyKey.trim();
    }
    const normalizedPrompt = request.prompt.trim().replace(/\s+/g, ' ');
    const base = `${request.platform}::${request.sessionId ?? 'anonymous'}::${request.enhancementMode ?? 'default'}::${normalizedPrompt}`;
    return createHash('sha256').update(base).digest('hex');
  }

  public touchSession(request: UniversalEnhancementRequest): void {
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
        turnCount: 1,
      });
      if (this.sessions.size > 512) {
        this.getActiveSessionCount();
      }
    }
  }

  public findDuplicate(
    key: string,
    dedupeWindowMs: number
  ): UniversalEnhancementResponse | null {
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

  public recordCompletion(
    key: string,
    response: UniversalEnhancementResponse,
    options: {
      logRawPrompt?: boolean;
      storeForDedupe?: boolean;
      saveHistory?: boolean;
      retentionDays?: number;
    } = {}
  ): void {
    this.processedCount += 1;
    this.recordPlatformOutcome(response);

    if (
      options.storeForDedupe !== false &&
      (response.status === 'enhanced' ||
        response.status === 'needs_clarification')
    ) {
      this.dedupeCache.set(key, {
        key,
        createdAt: Date.now(),
        response,
      });
      if (this.dedupeCache.size > this.maxDedupeEntries) {
        const oldestKey = this.dedupeCache.keys().next().value;
        if (oldestKey) this.dedupeCache.delete(oldestKey);
      }
    }

    if (options.saveHistory === false) {
      return;
    }

    const entry: RuntimeHistoryEntry = {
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
      promptPreview: options.logRawPrompt
        ? response.originalPrompt.slice(0, 140)
        : undefined,
    };

    this.history.unshift(entry);
    if (this.history.length > this.maxHistoryEntries) {
      this.history.length = this.maxHistoryEntries;
    }

    if (response.processingRecord) {
      const sanitizedRecord: PromptProcessingRecord = options.logRawPrompt
        ? structuredClone(response.processingRecord)
        : {
            ...structuredClone(response.processingRecord),
            originalPrompt: undefined,
            originalPromptRedacted: Boolean(response.originalPrompt),
            dataProvenance: {
              ...response.processingRecord.dataProvenance,
              originalPrompt: 'unavailable',
            },
          };
      this.activityRecords.unshift(sanitizedRecord);
      if (this.activityRecords.length > this.maxHistoryEntries) {
        this.activityRecords.length = this.maxHistoryEntries;
      }
    }

    if (typeof options.retentionDays === 'number' && options.retentionDays > 0) {
      this.pruneHistoryByRetention(options.retentionDays);
    }
  }

  public recordRequestStart(): void {
    this.activeRequests += 1;
  }

  public recordRequestEnd(): void {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
  }

  public recordPlatformOutcome(response: UniversalEnhancementResponse): void {
    const platform = response.metadata.platform;
    const prev: PlatformTelemetry = this.platformTelemetry.get(platform) ?? {
      platform,
      processedCount: 0,
      consecutiveFailures: 0,
      totalFailures: 0,
    };

    this.totalDurationMs += response.durationMs;
    this.durationSamples += 1;

    if (response.status === 'enhanced' || response.status === 'needs_clarification') {
      this.completedRequests += 1;
    } else if (response.status === 'skipped') {
      this.skippedRequests += 1;
    } else {
      this.failedRequests += 1;
      if (response.error?.code === 'TIMEOUT') {
        this.timeoutCount += 1;
      }
      const redactedMsg = redactTextSecrets(
        response.error?.message ?? 'Runtime processing failure.'
      ).text;
      this.recentErrors.unshift({
        timestamp: response.metadata.timestamp,
        code: response.error?.code ?? 'INTERNAL_ERROR',
        message: redactedMsg,
        platform,
      });
      if (this.recentErrors.length > 25) {
        this.recentErrors.length = 25;
      }
    }

    const next: PlatformTelemetry = {
      ...prev,
      processedCount: prev.processedCount + 1,
      lastStatus: response.status,
      lastDeliveryStatus: response.processingRecord?.deliveryStatus,
      lastWarning:
        response.warnings.length > 0 ? response.warnings[0] : prev.lastWarning,
    };
    if (response.status === 'enhanced' || response.status === 'needs_clarification') {
      next.lastSuccessAt = response.metadata.timestamp;
      next.consecutiveFailures = 0;
      next.lastError = undefined;
    } else if (response.status === 'error' || response.status === 'fallback') {
      next.lastErrorAt = response.metadata.timestamp;
      next.consecutiveFailures = prev.consecutiveFailures + 1;
      next.totalFailures = prev.totalFailures + 1;
      next.lastError = response.error
        ? redactTextSecrets(response.error.message).text
        : prev.lastError;
    }
    this.platformTelemetry.set(platform, next);
  }

  public getPlatformTelemetry(platform: string): PlatformTelemetry {
    return (
      this.platformTelemetry.get(platform) ?? {
        platform,
        processedCount: 0,
        consecutiveFailures: 0,
        totalFailures: 0,
      }
    );
  }

  public getAllPlatformTelemetry(): Record<string, PlatformTelemetry> {
    const out: Record<string, PlatformTelemetry> = {};
    for (const [k, v] of this.platformTelemetry.entries()) {
      out[k] = { ...v };
    }
    return out;
  }

  public pruneHistoryByRetention(retentionDays: number): number {
    if (retentionDays <= 0) return 0;
    const cutoff = Date.now() - retentionDays * 86_400_000;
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

  public getActivityRecords(
    filter: ActivityQueryFilter = {}
  ): PromptProcessingRecord[] {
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
          rec.originalPrompt ?? '',
          rec.detectedIntent?.primaryObjective ?? '',
          rec.detectedIntent?.taskCategory ?? '',
          rec.generatedGuidance.text,
          ...rec.decisionExplanations,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const limit =
      typeof filter.limit === 'number' && filter.limit > 0
        ? filter.limit
        : filtered.length;
    return filtered.slice(0, limit).map((item) => structuredClone(item));
  }

  public getActivityRecord(requestId: string): PromptProcessingRecord | undefined {
    const hit = this.activityRecords.find((r) => r.requestId === requestId);
    return hit ? structuredClone(hit) : undefined;
  }

  public deleteActivityRecord(requestId: string): boolean {
    const actIdx = this.activityRecords.findIndex((r) => r.requestId === requestId);
    const histIdx = this.history.findIndex((h) => h.requestId === requestId);
    if (actIdx >= 0) this.activityRecords.splice(actIdx, 1);
    if (histIdx >= 0) this.history.splice(histIdx, 1);
    return actIdx >= 0 || histIdx >= 0;
  }

  public updateDeliveryStatus(
    requestId: string,
    deliveryStatus: DeliveryStatus,
    deliveryNote?: string
  ): boolean {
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

  public getRuntimeStats(
    uptimeMs: number,
    enabled: boolean,
    runtimeVersion: string
  ): RuntimeStatsSnapshot {
    let memoryUsage: RuntimeStatsSnapshot['memoryUsage'];
    try {
      const memFn = (
        process as unknown as {
          memoryUsage?: () => {
            rss: number;
            heapUsed: number;
            heapTotal: number;
          };
        }
      ).memoryUsage;
      if (typeof memFn === 'function') {
        const mem = memFn();
        memoryUsage = {
          rssBytes: mem.rss,
          heapUsedBytes: mem.heapUsed,
          heapTotalBytes: mem.heapTotal,
        };
      }
    } catch {
      memoryUsage = undefined;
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
      averageDurationMs:
        this.durationSamples > 0
          ? Number((this.totalDurationMs / this.durationSamples).toFixed(2))
          : 0,
      recentErrors: [...this.recentErrors],
      memoryUsage,
    };
  }

  public getActiveSessionCount(staleMs = 3_600_000): number {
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

  public getProcessedCount(): number {
    return this.processedCount;
  }

  public getHistory(): RuntimeHistoryEntry[] {
    return [...this.history];
  }

  public clearHistory(): void {
    this.history.length = 0;
    this.activityRecords.length = 0;
    this.dedupeCache.clear();
  }

  private pruneExpired(windowMs: number): void {
    const now = Date.now();
    for (const [key, entry] of this.dedupeCache.entries()) {
      if (now - entry.createdAt > windowMs) {
        this.dedupeCache.delete(key);
      }
    }
  }
}
