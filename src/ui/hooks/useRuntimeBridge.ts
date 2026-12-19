import { useCallback, useState } from 'react';
import { createDefaultRuntimeConfig } from '../../config/defaults';
import {
  exportCleanRuntimeConfig,
  previewConfigImport,
  type ImportPreviewResult,
} from '../../config/portability';
import type {
  PartialRuntimeConfigV2,
  PlatformRuntimeConfig,
  RuntimeConfigV2,
} from '../../config/types';
import type {
  BenchmarkCategory,
  BenchmarkConditionSpec,
  BenchmarkRunRecord,
  PlatformAggregateComparison,
  PlatformCapabilitySummary,
  PreparedTaskPair,
  ScenarioObservationInput,
  ScoringWeights,
} from '../../shared/benchmarkProtocol';
import type {
  AdaptiveEnhancementMode,
  IntegrationHealthRecord,
  PromptProcessingRecord,
  RedactedDiagnosticReport,
  RuntimeHealthPayload,
  RuntimeHistoryEntry,
  RuntimeStatsSnapshot,
  RuntimeStatusPayload,
} from '../../shared/runtimeProtocol';

export interface PlatformControlStatus {
  id: 'antigravity' | 'claude-code' | 'codex' | string;
  displayName: string;
  detected: boolean;
  detectionReason: string;
  supportedMethod: string;
  installed: boolean;
  enabled: boolean;
  autoEnhance: boolean;
  active: boolean;
  runtimeConnected: boolean;
  configStatus: 'configured' | 'unconfigured' | 'not_installed';
  manualNotes: string[];
  defaultIntensity?: PlatformRuntimeConfig['defaultIntensity'];
  defaultPersonality?: PlatformRuntimeConfig['defaultPersonality'];
  maxGuidanceChars?: number;
  telemetry?: {
    platform: string;
    processedCount: number;
    lastSuccessAt?: string;
    lastErrorAt?: string;
    lastStatus?: string;
    lastWarning?: string;
    lastError?: string;
  };
}

export interface OperationalLogEntry {
  timestamp: string;
  level: string;
  event: string;
  message: string;
  meta?: Record<string, string | number | boolean | undefined>;
}

export interface RuntimeBridgeState {
  url: string;
  token: string;
  checking: boolean;
  saving: boolean;
  connected: boolean;
  health: RuntimeHealthPayload | null;
  status: RuntimeStatusPayload | null;
  history: RuntimeHistoryEntry[];
  activityRecords: PromptProcessingRecord[];
  activityLocalEnabled: boolean;
  activityLogRawPrompts: boolean;
  integrations: IntegrationHealthRecord[];
  stats: RuntimeStatsSnapshot | null;
  logs: OperationalLogEntry[];
  diagnosticReport: RedactedDiagnosticReport | null;
  benchmarkRuns: BenchmarkRunRecord[];
  benchmarkComparisons: PlatformAggregateComparison[];
  benchmarkCapabilities: PlatformCapabilitySummary[];
  config: RuntimeConfigV2 | null;
  platforms: PlatformControlStatus[];
  requiresRestartFields: string[];
  error: string | null;
  notice: string | null;
}

const DEFAULT_RUNTIME_URL = 'http://127.0.0.1:4318';

function normalizeLoopbackUrl(input: string): string | null {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function useRuntimeBridge() {
  const [state, setState] = useState<RuntimeBridgeState>({
    url: DEFAULT_RUNTIME_URL,
    token: '',
    checking: false,
    saving: false,
    connected: false,
    health: null,
    status: null,
    history: [],
    activityRecords: [],
    activityLocalEnabled: true,
    activityLogRawPrompts: false,
    integrations: [],
    stats: null,
    logs: [],
    diagnosticReport: null,
    benchmarkRuns: [],
    benchmarkComparisons: [],
    benchmarkCapabilities: [],
    config: null,
    platforms: [],
    requiresRestartFields: [],
    error: null,
    notice: null,
  });

  const setConnection = useCallback((url: string, token: string) => {
    setState((prev) => ({ ...prev, url, token, error: null, notice: null }));
  }, []);

  const clearNotice = useCallback(() => {
    setState((prev) => ({ ...prev, error: null, notice: null }));
  }, []);

  const refresh = useCallback(
    async (overrideUrl?: string, overrideToken?: string) => {
      const targetUrl = normalizeLoopbackUrl(overrideUrl ?? state.url);
      const token = (overrideToken ?? state.token).trim();

      if (!targetUrl) {
        setState((prev) => ({
          ...prev,
          connected: false,
          checking: false,
          error: 'Runtime URL must target 127.0.0.1 or localhost.',
        }));
        return;
      }

      setState((prev) => ({ ...prev, checking: true, error: null }));

      try {
        const healthRes = await fetch(`${targetUrl}/v2/health`, {
          method: 'GET',
        });
        if (!healthRes.ok) {
          throw new Error(`Health check returned ${healthRes.status}`);
        }
        const health = (await healthRes.json()) as RuntimeHealthPayload;

        let status: RuntimeStatusPayload | null = null;
        let history: RuntimeHistoryEntry[] = [];
        let activityRecords: PromptProcessingRecord[] = [];
        let activityLocalEnabled = true;
        let activityLogRawPrompts = false;
        let integrations: IntegrationHealthRecord[] = [];
        let stats: RuntimeStatsSnapshot | null = null;
        let logs: OperationalLogEntry[] = [];
        let benchmarkRuns: BenchmarkRunRecord[] = [];
        let benchmarkComparisons: PlatformAggregateComparison[] = [];
        let benchmarkCapabilities: PlatformCapabilitySummary[] = [];
        let config: RuntimeConfigV2 | null = null;
        let platforms: PlatformControlStatus[] = [];
        let authError: string | null = null;

        if (token) {
          const headers = { Authorization: `Bearer ${token}` };
          const statusRes = await fetch(`${targetUrl}/v2/status`, { headers });
          if (statusRes.status === 401) {
            authError =
              'Runtime reachable, but bearer token was rejected (401).';
          } else if (statusRes.ok) {
            status = (await statusRes.json()) as RuntimeStatusPayload;
            const [
              histRes,
              cfgRes,
              platRes,
              actRes,
              intRes,
              metricsRes,
              logsRes,
              benchSuiteRes,
              benchRunsRes,
            ] = await Promise.all([
              fetch(`${targetUrl}/v2/history`, { headers }),
              fetch(`${targetUrl}/v2/config`, { headers }),
              fetch(`${targetUrl}/v2/platforms`, { headers }),
              fetch(`${targetUrl}/v2/activity`, { headers }),
              fetch(`${targetUrl}/v2/health/integrations`, { headers }),
              fetch(`${targetUrl}/v2/metrics`, { headers }),
              fetch(`${targetUrl}/v2/logs`, { headers }),
              fetch(`${targetUrl}/v2/benchmark/suite`, { headers }),
              fetch(`${targetUrl}/v2/benchmark/runs`, { headers }),
            ]);
            if (histRes.ok) {
              const histJson = (await histRes.json()) as {
                entries?: RuntimeHistoryEntry[];
              };
              history = histJson.entries ?? [];
            }
            if (cfgRes.ok) {
              config = (await cfgRes.json()) as RuntimeConfigV2;
            }
            if (platRes.ok) {
              const platJson = (await platRes.json()) as {
                platforms?: PlatformControlStatus[];
              };
              platforms = platJson.platforms ?? [];
            }
            if (actRes.ok) {
              const actJson = (await actRes.json()) as {
                localHistoryEnabled?: boolean;
                logRawPrompts?: boolean;
                records?: PromptProcessingRecord[];
              };
              activityRecords = actJson.records ?? [];
              activityLocalEnabled = actJson.localHistoryEnabled ?? true;
              activityLogRawPrompts = actJson.logRawPrompts ?? false;
            }
            if (intRes.ok) {
              const intJson = (await intRes.json()) as {
                integrations?: IntegrationHealthRecord[];
              };
              integrations = intJson.integrations ?? [];
            }
            if (metricsRes.ok) {
              stats = (await metricsRes.json()) as RuntimeStatsSnapshot;
            }
            if (logsRes.ok) {
              const logsJson = (await logsRes.json()) as {
                records?: OperationalLogEntry[];
              };
              logs = logsJson.records ?? [];
            }
            if (benchSuiteRes.ok) {
              const bsJson = (await benchSuiteRes.json()) as {
                platformCapabilities?: PlatformCapabilitySummary[];
              };
              benchmarkCapabilities = bsJson.platformCapabilities ?? [];
            }
            if (benchRunsRes.ok) {
              const brJson = (await benchRunsRes.json()) as {
                runs?: BenchmarkRunRecord[];
                comparisons?: PlatformAggregateComparison[];
              };
              benchmarkRuns = brJson.runs ?? [];
              benchmarkComparisons = brJson.comparisons ?? [];
            }
          }
        }

        setState((prev) => ({
          ...prev,
          url: targetUrl,
          token,
          checking: false,
          connected: true,
          health,
          status,
          history,
          activityRecords,
          activityLocalEnabled,
          activityLogRawPrompts,
          integrations,
          stats,
          logs,
          benchmarkRuns,
          benchmarkComparisons,
          benchmarkCapabilities,
          config,
          platforms,
          error: authError,
        }));
      } catch {
        setState((prev) => ({
          ...prev,
          checking: false,
          connected: false,
          health: null,
          status: null,
          history: [],
          activityRecords: [],
          integrations: [],
          stats: null,
          logs: [],
          config: null,
          platforms: [],
          error: null,
        }));
      }
    },
    [state.token, state.url]
  );

  const authHeaders = useCallback(
    (includeJson = false): Record<string, string> | null => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const token = state.token.trim();
      if (!targetUrl || !token) return null;
      return includeJson
        ? {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          }
        : {
            Authorization: `Bearer ${token}`,
          };
    },
    [state.token, state.url]
  );

  const toggleEnabled = useCallback(
    async (enabled: boolean) => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return;
      const res = await fetch(`${targetUrl}/v2/toggle`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) {
        await refresh();
      }
    },
    [authHeaders, refresh, state.url]
  );

  const updateIntensity = useCallback(
    async (defaultIntensity: AdaptiveEnhancementMode) => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return;
      const res = await fetch(`${targetUrl}/v2/config`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ defaultIntensity }),
      });
      if (res.ok) {
        await refresh();
      }
    },
    [authHeaders, refresh, state.url]
  );

  const updateConfig = useCallback(
    async (
      patch: PartialRuntimeConfigV2,
      options: { sessionOnly?: boolean; noticeMessage?: string } = {}
    ): Promise<boolean> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) {
        setState((prev) => ({
          ...prev,
          error: 'Connect to the local runtime with a valid Bearer token first.',
        }));
        return false;
      }

      setState((prev) => ({ ...prev, saving: true, error: null, notice: null }));
      try {
        const suffix = options.sessionOnly ? '?sessionOnly=true' : '';
        const res = await fetch(`${targetUrl}/v2/config${suffix}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          setState((prev) => ({
            ...prev,
            saving: false,
            error: errJson.error?.message ?? `Update failed (${res.status}).`,
          }));
          return false;
        }
        const updated = (await res.json()) as RuntimeConfigV2;
        const restartHeader = res.headers.get('X-Slop-Requires-Restart') ?? '';
        const requiresRestartFields = restartHeader
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        setState((prev) => ({
          ...prev,
          saving: false,
          config: updated,
          requiresRestartFields,
          notice:
            options.noticeMessage ??
            (options.sessionOnly
              ? 'Applied as session-only override.'
              : 'Saved and applied immediately.'),
        }));
        await refresh();
        return true;
      } catch {
        setState((prev) => ({
          ...prev,
          saving: false,
          error: 'Could not reach the local runtime.',
        }));
        return false;
      }
    },
    [authHeaders, refresh, state.url]
  );

  const clearRuntimeHistory = useCallback(async (): Promise<boolean> => {
    const targetUrl = normalizeLoopbackUrl(state.url);
    const headers = authHeaders(false);
    if (!targetUrl || !headers) return false;
    const res = await fetch(`${targetUrl}/v2/history`, {
      method: 'DELETE',
      headers,
    });
    if (res.ok) {
      setState((prev) => ({
        ...prev,
        history: [],
        notice: 'Cleared runtime session history.',
      }));
      await refresh();
      return true;
    }
    return false;
  }, [authHeaders, refresh, state.url]);

  const fetchProjectConfig = useCallback(
    async (
      projectRoot: string
    ): Promise<{
      projectConfig: PartialRuntimeConfigV2 | null;
      effectiveConfig: RuntimeConfigV2;
    } | null> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(false);
      if (!targetUrl || !headers || !projectRoot.trim()) return null;
      const res = await fetch(
        `${targetUrl}/v2/config/project?projectRoot=${encodeURIComponent(projectRoot.trim())}`,
        { headers }
      );
      if (!res.ok) return null;
      return (await res.json()) as {
        projectConfig: PartialRuntimeConfigV2 | null;
        effectiveConfig: RuntimeConfigV2;
      };
    },
    [authHeaders, state.url]
  );

  const saveProjectConfig = useCallback(
    async (
      projectRoot: string,
      patch: PartialRuntimeConfigV2
    ): Promise<boolean> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers || !projectRoot.trim()) return false;
      setState((prev) => ({ ...prev, saving: true, error: null, notice: null }));
      try {
        const res = await fetch(`${targetUrl}/v2/config/project`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ projectRoot: projectRoot.trim(), config: patch }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          setState((prev) => ({
            ...prev,
            saving: false,
            error:
              errJson.error?.message ??
              `Failed to save project config (${res.status}).`,
          }));
          return false;
        }
        setState((prev) => ({
          ...prev,
          saving: false,
          notice: `Saved project preferences to ${projectRoot.trim()}/.slop-prompter.json`,
        }));
        return true;
      } catch {
        setState((prev) => ({
          ...prev,
          saving: false,
          error: 'Failed to save project preferences.',
        }));
        return false;
      }
    },
    [authHeaders, state.url]
  );

  const exportConfigJson = useCallback(async (): Promise<RuntimeConfigV2> => {
    const targetUrl = normalizeLoopbackUrl(state.url);
    const headers = authHeaders(false);
    if (targetUrl && headers) {
      const res = await fetch(`${targetUrl}/v2/config/export`, { headers });
      if (res.ok) {
        return (await res.json()) as RuntimeConfigV2;
      }
    }
    return exportCleanRuntimeConfig(
      state.config ?? createDefaultRuntimeConfig()
    );
  }, [authHeaders, state.config, state.url]);

  const previewImportJson = useCallback(
    async (payload: unknown): Promise<ImportPreviewResult> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (targetUrl && headers) {
        try {
          const res = await fetch(`${targetUrl}/v2/config/import/preview`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ payload }),
          });
          if (res.ok) {
            return (await res.json()) as ImportPreviewResult;
          }
        } catch {
          // Fall back to deterministic local preview
        }
      }
      return previewConfigImport(
        payload,
        state.config ?? createDefaultRuntimeConfig()
      );
    },
    [authHeaders, state.config, state.url]
  );

  const applyImportJson = useCallback(
    async (payload: unknown): Promise<{ ok: boolean; message: string }> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) {
        return {
          ok: false,
          message: 'Connect to the local runtime before applying imported settings.',
        };
      }
      setState((prev) => ({ ...prev, saving: true, error: null, notice: null }));
      try {
        const res = await fetch(`${targetUrl}/v2/config/import/apply`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ payload }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          appliedDiffCount?: number;
          error?: { message?: string };
        };
        if (!res.ok) {
          const msg = body.error?.message ?? 'Import failed.';
          setState((prev) => ({ ...prev, saving: false, error: msg }));
          return { ok: false, message: msg };
        }
        const msg = `Imported configuration (${body.appliedDiffCount ?? 0} changed fields).`;
        setState((prev) => ({ ...prev, saving: false, notice: msg }));
        await refresh();
        return { ok: true, message: msg };
      } catch {
        setState((prev) => ({
          ...prev,
          saving: false,
          error: 'Could not reach runtime for import.',
        }));
        return { ok: false, message: 'Could not reach runtime for import.' };
      }
    },
    [authHeaders, refresh, state.url]
  );

  const backupConfig = useCallback(async (): Promise<{
    ok: boolean;
    backupPath?: string;
    message: string;
  }> => {
    const targetUrl = normalizeLoopbackUrl(state.url);
    const headers = authHeaders(true);
    if (!targetUrl || !headers) {
      return { ok: false, message: 'Runtime not connected.' };
    }
    const res = await fetch(`${targetUrl}/v2/config/backup`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      backupPath?: string;
    };
    const msg = res.ok
      ? `Saved backup at ${json.backupPath ?? 'config.backup.json'}.`
      : 'Backup failed.';
    setState((prev) => ({
      ...prev,
      notice: res.ok ? msg : null,
      error: res.ok ? null : msg,
    }));
    return { ok: res.ok, backupPath: json.backupPath, message: msg };
  }, [authHeaders, state.url]);

  const restoreConfig = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const targetUrl = normalizeLoopbackUrl(state.url);
    const headers = authHeaders(true);
    if (!targetUrl || !headers) {
      return { ok: false, message: 'Runtime not connected.' };
    }
    const res = await fetch(`${targetUrl}/v2/config/restore`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
    };
    const msg = json.message ?? (res.ok ? 'Backup restored.' : 'Restore failed.');
    setState((prev) => ({
      ...prev,
      notice: res.ok ? msg : null,
      error: res.ok ? null : msg,
    }));
    if (res.ok) await refresh();
    return { ok: Boolean(res.ok && json.ok), message: msg };
  }, [authHeaders, refresh, state.url]);

  const resetConfig = useCallback(
    async (sessionOnly = false): Promise<boolean> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return false;
      const res = await fetch(
        `${targetUrl}/v2/config/reset${sessionOnly ? '?sessionOnly=true' : ''}`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        }
      );
      if (res.ok) {
        setState((prev) => ({
          ...prev,
          notice: 'Configuration reset to defaults.',
          requiresRestartFields: [],
        }));
        await refresh();
        return true;
      }
      return false;
    },
    [authHeaders, refresh, state.url]
  );

  const probeIntegrationHealth = useCallback(async (): Promise<void> => {
    const targetUrl = normalizeLoopbackUrl(state.url);
    const headers = authHeaders(false);
    if (!targetUrl || !headers) return;
    const res = await fetch(`${targetUrl}/v2/health/integrations?probe=true`, {
      headers,
    });
    if (res.ok) {
      const json = (await res.json()) as {
        integrations?: IntegrationHealthRecord[];
      };
      setState((prev) => ({
        ...prev,
        integrations: json.integrations ?? prev.integrations,
        notice: 'Verified adapter communication paths.',
      }));
    }
  }, [authHeaders, state.url]);

  const fetchActivity = useCallback(
    async (filter: {
      platform?: string;
      status?: string;
      q?: string;
      from?: string;
      to?: string;
    } = {}): Promise<void> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(false);
      if (!targetUrl || !headers) return;
      const params = new URLSearchParams();
      if (filter.platform) params.set('platform', filter.platform);
      if (filter.status) params.set('status', filter.status);
      if (filter.q) params.set('q', filter.q);
      if (filter.from) params.set('from', filter.from);
      if (filter.to) params.set('to', filter.to);
      const qs = params.toString();
      const res = await fetch(
        `${targetUrl}/v2/activity${qs ? `?${qs}` : ''}`,
        { headers }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          localHistoryEnabled?: boolean;
          logRawPrompts?: boolean;
          records?: PromptProcessingRecord[];
        };
        setState((prev) => ({
          ...prev,
          activityRecords: json.records ?? [],
          activityLocalEnabled: json.localHistoryEnabled ?? prev.activityLocalEnabled,
          activityLogRawPrompts: json.logRawPrompts ?? prev.activityLogRawPrompts,
        }));
      }
    },
    [authHeaders, state.url]
  );

  const deleteActivityRecord = useCallback(
    async (requestId: string): Promise<boolean> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(false);
      if (!targetUrl || !headers) return false;
      const res = await fetch(
        `${targetUrl}/v2/activity/${encodeURIComponent(requestId)}`,
        { method: 'DELETE', headers }
      );
      if (res.ok) {
        setState((prev) => ({
          ...prev,
          activityRecords: prev.activityRecords.filter(
            (r) => r.requestId !== requestId
          ),
          history: prev.history.filter((h) => h.requestId !== requestId),
        }));
        return true;
      }
      return false;
    },
    [authHeaders, state.url]
  );

  const exportActivity = useCallback(
    async (
      requestIds: string[],
      format: 'json' | 'markdown'
    ): Promise<{ content: string; count: number } | null> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return null;
      const res = await fetch(`${targetUrl}/v2/activity/export`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ requestIds, format }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        format: string;
        count: number;
        records?: PromptProcessingRecord[];
        content?: string;
      };
      return {
        count: json.count,
        content:
          format === 'markdown'
            ? json.content ?? ''
            : JSON.stringify(json.records ?? [], null, 2),
      };
    },
    [authHeaders, state.url]
  );

  const runDiagnostics = useCallback(
    async (): Promise<RedactedDiagnosticReport | null> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return null;
      setState((prev) => ({ ...prev, checking: true, error: null }));
      try {
        const res = await fetch(`${targetUrl}/v2/diagnostics/run`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        if (!res.ok) {
          setState((prev) => ({
            ...prev,
            checking: false,
            error: `Diagnostics failed (${res.status}).`,
          }));
          return null;
        }
        const report = (await res.json()) as RedactedDiagnosticReport;
        setState((prev) => ({
          ...prev,
          checking: false,
          diagnosticReport: report,
          integrations: report.integrationHealth,
          stats: report.runtimeStats,
          notice: `Diagnostics completed (${report.overallStatus}; ${report.redactedSecretsCount} secret patterns redacted).`,
        }));
        return report;
      } catch {
        setState((prev) => ({
          ...prev,
          checking: false,
          error: 'Could not run diagnostics against local runtime.',
        }));
        return null;
      }
    },
    [authHeaders, state.url]
  );

  const prepareBenchmark = useCallback(
    async (params: {
      platform: 'antigravity' | 'claude-code' | 'codex';
      categories?: BenchmarkCategory[];
      taskIds?: string[];
    }): Promise<PreparedTaskPair[] | null> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return null;
      const res = await fetch(`${targetUrl}/v2/benchmark/prepare`, {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { pairs?: PreparedTaskPair[] };
      return json.pairs ?? [];
    },
    [authHeaders, state.url]
  );

  const submitBenchmarkRun = useCallback(
    async (payload: {
      platform: 'antigravity' | 'claude-code' | 'codex';
      baselineCondition: BenchmarkConditionSpec;
      enhancedCondition: BenchmarkConditionSpec;
      scoringWeights?: ScoringWeights;
      entries: Array<{
        taskId: string;
        enhancedGuidanceText: string;
        adapterDeliveryMode?: 'supplementary_context' | 'skipped' | 'unsupported';
        trials: Array<{
          baseline: ScenarioObservationInput;
          enhanced: ScenarioObservationInput;
        }>;
      }>;
    }): Promise<BenchmarkRunRecord | null> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return null;
      setState((prev) => ({ ...prev, saving: true, error: null, notice: null }));
      try {
        const res = await fetch(`${targetUrl}/v2/benchmark/runs`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as {
          run?: BenchmarkRunRecord;
          runs?: BenchmarkRunRecord[];
          comparisons?: PlatformAggregateComparison[];
          error?: { message?: string };
        };
        if (!res.ok || !json.run) {
          setState((prev) => ({
            ...prev,
            saving: false,
            error: json.error?.message ?? 'Failed to record benchmark run.',
          }));
          return null;
        }
        setState((prev) => ({
          ...prev,
          saving: false,
          benchmarkRuns: json.runs ?? prev.benchmarkRuns,
          benchmarkComparisons: json.comparisons ?? prev.benchmarkComparisons,
          notice: `Recorded ${json.run!.platform} benchmark run (${json.run!.baselineScore} → ${json.run!.enhancedScore}).`,
        }));
        return json.run;
      } catch {
        setState((prev) => ({
          ...prev,
          saving: false,
          error: 'Could not reach local runtime to save benchmark run.',
        }));
        return null;
      }
    },
    [authHeaders, state.url]
  );

  const deleteBenchmarkRun = useCallback(
    async (runId: string): Promise<boolean> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(false);
      if (!targetUrl || !headers) return false;
      const res = await fetch(
        `${targetUrl}/v2/benchmark/runs/${encodeURIComponent(runId)}`,
        { method: 'DELETE', headers }
      );
      if (!res.ok) return false;
      const json = (await res.json()) as {
        runs?: BenchmarkRunRecord[];
        comparisons?: PlatformAggregateComparison[];
      };
      setState((prev) => ({
        ...prev,
        benchmarkRuns: json.runs ?? prev.benchmarkRuns,
        benchmarkComparisons: json.comparisons ?? prev.benchmarkComparisons,
      }));
      return true;
    },
    [authHeaders, state.url]
  );

  const exportBenchmarkReport = useCallback(
    async (params: {
      runId: string;
      format: 'json' | 'csv' | 'pdf';
      includePrivateDetails: boolean;
    }): Promise<{
      filename: string;
      mimeType: string;
      content?: string;
      contentBase64?: string;
    } | null> => {
      const targetUrl = normalizeLoopbackUrl(state.url);
      const headers = authHeaders(true);
      if (!targetUrl || !headers) return null;
      const res = await fetch(`${targetUrl}/v2/benchmark/export`, {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
      });
      if (!res.ok) return null;
      return (await res.json()) as {
        filename: string;
        mimeType: string;
        content?: string;
        contentBase64?: string;
      };
    },
    [authHeaders, state.url]
  );

  return {
    state,
    setConnection,
    clearNotice,
    refresh,
    toggleEnabled,
    updateIntensity,
    updateConfig,
    clearRuntimeHistory,
    fetchProjectConfig,
    saveProjectConfig,
    exportConfigJson,
    previewImportJson,
    applyImportJson,
    backupConfig,
    restoreConfig,
    resetConfig,
    probeIntegrationHealth,
    fetchActivity,
    deleteActivityRecord,
    exportActivity,
    runDiagnostics,
    prepareBenchmark,
    submitBenchmarkRun,
    deleteBenchmarkRun,
    exportBenchmarkReport,
  };
}
