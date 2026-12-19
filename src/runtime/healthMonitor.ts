import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  checkDirectoryWritable,
  checkLoopbackPortAvailable,
  detectPlatforms,
  isNodeVersionSupported,
  resolveRepoRoot,
} from '../installer/environment';
import type { InstallerPathOverrides } from '../installer/types';
import {
  buildAntigravityRequest,
  serializeAntigravityOutput,
} from '../integrations/antigravity/adapter';
import {
  buildClaudeCodeRequest,
  serializeClaudeCodeOutput,
} from '../integrations/claude-code/adapter';
import {
  buildCodexRequest,
  serializeCodexOutput,
} from '../integrations/codex/adapter';
import {
  RUNTIME_PROTOCOL_VERSION,
  type DiagnosticCheckRecord,
  type IntegrationHealthRecord,
  type IntegrationHealthStatus,
  type RedactedDiagnosticReport,
} from '../shared/runtimeProtocol';
import type { SlopPrompterRuntime } from './runtimeCore';
import { redactObjectSecrets } from './transparencyBuilder';

export interface IntegrationProbeOutcome {
  verified: boolean;
  detail: string;
}

export async function probeAdapterCommunicationPath(
  platform: 'antigravity' | 'claude-code' | 'codex',
  runtime: SlopPrompterRuntime
): Promise<IntegrationProbeOutcome> {
  try {
    // Use an isolated runtime probe with history disabled so probes never pollute user activity logs
    const { SlopPrompterRuntime: RuntimeCtor } = await import('./runtimeCore');
    const probeRuntime = new RuntimeCtor({
      globalConfigPath: runtime.getGlobalConfigPath(),
      initialConfig: {
        enabled: true,
        autoEnhance: true,
        platforms: {
          [platform]: { enabled: true, autoEnhance: true },
        },
        logging: {
          enabled: false,
          localHistoryEnabled: false,
          logRawPrompts: false,
        },
      },
      writeStderr: false,
    });

    if (platform === 'antigravity') {
      const req = buildAntigravityRequest({
        hookEventName: 'PreInvocation',
        lastUserInput: 'fix login button alignment without breaking auth',
        conversationId: 'diag-probe-ag',
        invocationNum: 0,
      });
      if (!req) {
        return { verified: false, detail: 'Antigravity request builder returned null.' };
      }
      const { response } = await probeRuntime.enhance(req);
      const serialized = serializeAntigravityOutput(response);
      const ok =
        response.status === 'enhanced' && serialized.injectSteps.length > 0;
      return {
        verified: ok,
        detail: ok
          ? `Verified PreInvocation adapter -> runtime -> injectSteps (${response.durationMs}ms).`
          : `Unexpected adapter probe result (${response.status}).`,
      };
    }

    if (platform === 'claude-code') {
      const req = buildClaudeCodeRequest({
        hook_event_name: 'UserPromptSubmit',
        prompt: 'fix login button alignment without breaking auth',
        session_id: 'diag-probe-cc',
      });
      if (!req) {
        return { verified: false, detail: 'Claude Code request builder returned null.' };
      }
      const { response } = await probeRuntime.enhance(req);
      const serialized = serializeClaudeCodeOutput(response);
      const ok =
        response.status === 'enhanced' &&
        Boolean(serialized.hookSpecificOutput?.additionalContext);
      return {
        verified: ok,
        detail: ok
          ? `Verified UserPromptSubmit adapter -> runtime -> additionalContext (${response.durationMs}ms).`
          : `Unexpected adapter probe result (${response.status}).`,
      };
    }

    const req = buildCodexRequest({
      hook_event_name: 'UserPromptSubmit',
      prompt: 'fix login button alignment without breaking auth',
      session_id: 'diag-probe-cx',
    });
    if (!req) {
      return { verified: false, detail: 'Codex request builder returned null.' };
    }
    const { response } = await probeRuntime.enhance(req);
    const serialized = serializeCodexOutput(response);
    const ok =
      response.status === 'enhanced' &&
      Boolean(serialized.hookSpecificOutput?.additionalContext);
    return {
      verified: ok,
      detail: ok
        ? `Verified Codex UserPromptSubmit adapter -> runtime -> additionalContext (${response.durationMs}ms).`
        : `Unexpected adapter probe result (${response.status}).`,
    };
  } catch (err) {
    return {
      verified: false,
      detail: err instanceof Error ? err.message : 'Adapter communication probe failed.',
    };
  }
}

function adapterBundlePath(
  repoRoot: string,
  platform: 'antigravity' | 'claude-code' | 'codex'
): string {
  if (platform === 'antigravity') {
    return join(repoRoot, 'integrations', 'antigravity', 'scripts', 'pre-invocation.mjs');
  }
  if (platform === 'claude-code') {
    return join(repoRoot, 'integrations', 'claude-code', 'scripts', 'user-prompt-submit.mjs');
  }
  return join(repoRoot, 'integrations', 'codex', 'scripts', 'user-prompt-submit.mjs');
}

export async function collectIntegrationHealth(params: {
  runtime: SlopPrompterRuntime;
  runtimeConnected: boolean;
  overrides?: InstallerPathOverrides;
  probeCommunication?: boolean;
}): Promise<IntegrationHealthRecord[]> {
  const { runtime, runtimeConnected, overrides = {}, probeCommunication = false } = params;
  const repoRoot = resolveRepoRoot(overrides.repoRoot);
  const slopHomeDir =
    overrides.slopHomeDir ?? dirname(runtime.getGlobalConfigPath());

  const loadedCfg = runtime.getConfigWithSources();
  const cfg = loadedCfg.config;
  const cfgValid = loadedCfg.sources.warnings.length === 0;
  const stats = runtime.getRuntimeStats();

  // Shared Local Runtime health record
  const runtimeStatus: IntegrationHealthStatus = !cfg.enabled
    ? 'disabled'
    : !runtimeConnected
      ? 'disconnected'
      : stats.failedRequests > 0 && stats.completedRequests === 0
        ? 'degraded'
        : !cfgValid
          ? 'degraded'
          : 'healthy';

  const runtimeRecord: IntegrationHealthRecord = {
    id: 'runtime',
    displayName: 'Shared Local Runtime',
    status: runtimeStatus,
    statusReason:
      runtimeStatus === 'disabled'
        ? 'Disabled by master configuration switch.'
        : runtimeStatus === 'disconnected'
          ? 'Loopback server unreachable.'
          : runtimeStatus === 'degraded'
            ? cfgValid
              ? `${stats.failedRequests} runtime failure(s) recorded without completed enhancements.`
              : `Config warnings: ${loadedCfg.sources.warnings[0]}`
            : `Loopback server ready (${stats.completedRequests} completed, ${stats.activeRequests} active).`,
    enabled: cfg.enabled,
    adapterAvailable: true,
    runtimeConnected,
    configValid: cfgValid,
    communicationVerified: runtimeConnected,
    recentFailures: stats.failedRequests,
    lastErrorAt: stats.recentErrors[0]?.timestamp,
    warnings: [...loadedCfg.sources.warnings],
  };

  const detected = await detectPlatforms({
    ...overrides,
    repoRoot,
    slopHomeDir,
  });

  const platformRecords: IntegrationHealthRecord[] = [];
  for (const item of detected) {
    const platId = item.id;
    const platCfg = cfg.platforms[platId];
    const platEnabled = Boolean(
      cfg.enabled &&
        cfg.autoEnhance &&
        platCfg?.enabled &&
        platCfg?.autoEnhance !== false
    );
    const telemetry = runtime.getPlatformTelemetryFor(platId);
    const bundleExists = existsSync(adapterBundlePath(repoRoot, platId));
    const canInject = platCfg?.capabilities?.canInjectContext !== false;
    const adapterAvailable = bundleExists && canInject;

    let probeOutcome: IntegrationProbeOutcome | undefined;
    if (probeCommunication && item.installed && platEnabled && adapterAvailable && runtimeConnected) {
      probeOutcome = await probeAdapterCommunicationPath(platId, runtime);
    }

    const commVerified = Boolean(
      telemetry.lastSuccessAt || probeOutcome?.verified
    );

    let status: IntegrationHealthStatus;
    let statusReason: string;

    if (!platEnabled) {
      status = 'disabled';
      statusReason = !cfg.enabled
        ? 'Master kill switch disabled.'
        : !cfg.autoEnhance
          ? 'Global automatic enhancement disabled.'
          : 'Platform integration or auto-enhance disabled in Control Center.';
    } else if (!adapterAvailable) {
      status = 'unsupported';
      statusReason = !bundleExists
        ? `Compiled adapter bundle missing at ${adapterBundlePath(repoRoot, platId)}.`
        : 'Platform capabilities prohibit context injection.';
    } else if (!item.installed || !runtimeConnected) {
      status = 'disconnected';
      statusReason = !item.installed
        ? 'Integration hooks are not installed for this platform.'
        : 'Local runtime loopback connection is offline.';
    } else if (
      telemetry.consecutiveFailures > 0 ||
      !cfgValid ||
      (probeOutcome && !probeOutcome.verified)
    ) {
      status = 'degraded';
      statusReason =
        probeOutcome && !probeOutcome.verified
          ? probeOutcome.detail
          : telemetry.consecutiveFailures > 0
            ? `Last error (${telemetry.lastError ?? 'failure'}).`
            : `Configuration warning present.`;
    } else if (commVerified) {
      status = 'healthy';
      statusReason = probeOutcome?.verified
        ? probeOutcome.detail
        : `Verified via recorded enhancement (${telemetry.lastSuccessAt}).`;
    } else {
      status = 'unknown';
      statusReason =
        'Installed and enabled, but adapter-to-runtime communication has not been observed or probed yet.';
    }

    const warnings = [...item.manualNotes];
    if (telemetry.lastWarning) warnings.push(telemetry.lastWarning);

    platformRecords.push({
      id: platId,
      displayName: item.displayName,
      status,
      statusReason,
      installed: item.installed,
      enabled: platEnabled,
      adapterAvailable,
      runtimeConnected,
      configValid: cfgValid,
      communicationVerified: commVerified,
      lastSuccessAt: telemetry.lastSuccessAt,
      lastErrorAt: telemetry.lastErrorAt,
      recentFailures: telemetry.consecutiveFailures,
      warnings,
    });
  }

  return [runtimeRecord, ...platformRecords];
}

export async function runDiagnosticSuite(params: {
  runtime: SlopPrompterRuntime;
  runtimeUrl?: string;
  overrides?: InstallerPathOverrides;
}): Promise<RedactedDiagnosticReport> {
  const { runtime, runtimeUrl, overrides = {} } = params;
  const slopHomeDir =
    overrides.slopHomeDir ?? dirname(runtime.getGlobalConfigPath());
  const checks: DiagnosticCheckRecord[] = [];

  // 1. Runtime connectivity
  let runtimeReachable = false;
  if (runtimeUrl) {
    try {
      const res = await fetch(`${runtimeUrl}/v2/health`);
      runtimeReachable = res.ok;
    } catch {
      runtimeReachable = false;
    }
  }
  checks.push({
    id: 'runtime_connectivity',
    label: 'Loopback Runtime Connectivity',
    category: 'connectivity',
    status: runtimeReachable ? 'pass' : 'fail',
    detail: runtimeReachable
      ? `Reachable at ${runtimeUrl}/v2/health.`
      : 'Runtime HTTP health endpoint did not respond.',
    recommendation: runtimeReachable ? undefined : 'Start runtime via "npm run slop -- start".',
  });

  // 2. Configuration validity
  const loadedCfg = runtime.getConfigWithSources();
  const cfgOk = loadedCfg.sources.warnings.length === 0;
  checks.push({
    id: 'config_validity',
    label: 'Centralized Configuration Validity',
    category: 'configuration',
    status: cfgOk ? 'pass' : 'warn',
    detail: cfgOk
      ? `Valid schemaVersion=${loadedCfg.config.schemaVersion}, host=${loadedCfg.config.server.host}, port=${loadedCfg.config.server.port}.`
      : loadedCfg.sources.warnings.join(' '),
    recommendation: cfgOk ? undefined : 'Review configuration warnings in Control Center.',
  });

  // 3. Dependencies & writable home dir
  const nodeOk = isNodeVersionSupported(process.version);
  const writable = checkDirectoryWritable(slopHomeDir);
  checks.push({
    id: 'dependencies',
    label: 'Node.js & Local Storage Permissions',
    category: 'dependencies',
    status: nodeOk && writable ? 'pass' : 'fail',
    detail: `Node ${process.version} (${nodeOk ? 'supported' : 'upgrade required >=18'}); slopHome writable: ${String(writable)}.`,
  });

  // 4. Port status
  const configuredPort = loadedCfg.config.server.port;
  const portFree = runtimeReachable
    ? true
    : await checkLoopbackPortAvailable(configuredPort);
  checks.push({
    id: 'port_availability',
    label: 'Loopback Port Status',
    category: 'port',
    status: portFree ? 'pass' : 'warn',
    detail: runtimeReachable
      ? `Loopback listener active on ${runtimeUrl ?? `127.0.0.1:${configuredPort}`}.`
      : portFree
        ? `127.0.0.1:${configuredPort} is free.`
        : `Port ${configuredPort} is occupied.`,
  });

  // 5. Integration Health + Real Adapter Communication Probe
  const health = await collectIntegrationHealth({
    runtime,
    runtimeConnected: runtimeReachable,
    overrides,
    probeCommunication: true,
  });

  for (const item of health) {
    if (item.id === 'runtime') continue;
    checks.push({
      id: `adapter_${item.id}`,
      label: `${item.displayName} Adapter & Communication`,
      category: item.communicationVerified ? 'communication' : 'adapter',
      status:
        item.status === 'healthy'
          ? 'pass'
          : item.status === 'degraded' || item.status === 'unsupported'
            ? 'fail'
            : 'warn',
      detail: `${item.status.toUpperCase()}: ${item.statusReason}`,
    });
  }

  // 6. Recent runtime errors
  const stats = runtime.getRuntimeStats();
  checks.push({
    id: 'recent_errors',
    label: 'Recent Runtime Errors',
    category: 'errors',
    status: stats.recentErrors.length === 0 ? 'pass' : 'warn',
    detail:
      stats.recentErrors.length === 0
        ? 'Zero runtime errors recorded in current session.'
        : `${stats.recentErrors.length} recent redacted error(s) recorded; latest: ${stats.recentErrors[0].code}.`,
  });

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');

  const rawReport: RedactedDiagnosticReport = {
    generatedAt: new Date().toISOString(),
    runtimeVersion: stats.runtimeVersion,
    protocolVersion: RUNTIME_PROTOCOL_VERSION,
    platformOs: process.platform,
    nodeVersion: process.version,
    overallStatus: hasFail ? 'unhealthy' : hasWarn ? 'degraded' : 'healthy',
    redactedSecretsCount: 0,
    privacyNotice:
      'All API keys, tokens, Bearer headers, and password/secret fields are scrubbed locally. Project source files and raw prompts are omitted. Diagnostic reports are never uploaded externally.',
    checks,
    integrationHealth: health,
    runtimeStats: stats,
  };

  const { sanitized, redactedCount } = redactObjectSecrets(rawReport);
  sanitized.redactedSecretsCount = redactedCount;
  return sanitized;
}
