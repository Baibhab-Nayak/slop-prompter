import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigManager } from '../config/configManager';
import { SlopPrompterRuntime } from '../runtime/runtimeCore';
import {
  checkDirectoryWritable,
  checkLoopbackPortAvailable,
  detectPlatforms,
  isNodeVersionSupported,
  resolveRepoRoot,
  resolveSlopHomeDir,
} from './environment';
import { diagnoseSinglePlatform } from './platformDrivers';
import {
  getRuntimeLifecycleStatus,
  resolveRuntimeEntryScript,
} from './runtimeLifecycle';
import type {
  InstallationVerificationReport,
  InstallerPathOverrides,
  VerificationCheckItem,
} from './types';

export async function verifyInstallation(
  overrides: InstallerPathOverrides = {}
): Promise<InstallationVerificationReport> {
  const checks: VerificationCheckItem[] = [];
  const slopHomeDir = resolveSlopHomeDir(overrides.slopHomeDir);
  const repoRoot = resolveRepoRoot(overrides.repoRoot);
  const globalCfgPath = join(slopHomeDir, 'config.json');

  // 1. Node dependency check
  const nodeOk = isNodeVersionSupported(process.version);
  checks.push({
    id: 'node_version',
    label: 'Node.js Runtime Compatibility',
    passed: nodeOk,
    detail: `Detected Node.js ${process.version} (requires >= 18).`,
    recoveryHint: nodeOk ? undefined : 'Install Node.js 18 or newer.',
  });

  // 2. File write permissions
  const writable = checkDirectoryWritable(slopHomeDir);
  checks.push({
    id: 'file_permissions',
    label: 'User Config Directory Permissions',
    passed: writable,
    detail: writable
      ? `Read/write verified for ${slopHomeDir}`
      : `Cannot write to ${slopHomeDir}`,
    recoveryHint: writable
      ? undefined
      : 'Check directory permissions or set SLOP_PROMPTER_HOME.',
  });

  // 3. Staged or built runtime bundle
  const entryScript = resolveRuntimeEntryScript({ slopHomeDir, repoRoot });
  checks.push({
    id: 'runtime_bundle',
    label: 'Shared Runtime Bundle',
    passed: Boolean(entryScript && existsSync(entryScript)),
    detail: entryScript
      ? `Found runtime bundle at ${entryScript}`
      : 'Missing slop-prompter-runtime.mjs bundle.',
    recoveryHint: entryScript ? undefined : 'Run "npm run build:all" and reinstall.',
  });

  // 4. Configuration validity
  const cfgLoaded = new ConfigManager({
    globalConfigPath: globalCfgPath,
  }).load(overrides.workspaceRoot);
  const cfgValid = cfgLoaded.sources.warnings.length === 0;
  checks.push({
    id: 'config_validity',
    label: 'Configuration Validity',
    passed: cfgValid,
    detail: cfgValid
      ? `Valid V2 config (${cfgLoaded.config.defaultIntensity} / ${cfgLoaded.config.defaultPersonality})`
      : cfgLoaded.sources.warnings.join('; '),
    recoveryHint: cfgValid
      ? undefined
      : `Inspect ${globalCfgPath} for syntax errors.`,
  });

  // 5. Loopback port / runtime health check
  const lifecycle = await getRuntimeLifecycleStatus({ slopHomeDir });
  const portFree = lifecycle.running
    ? true
    : await checkLoopbackPortAvailable(cfgLoaded.config.server.port);
  checks.push({
    id: 'runtime_port_or_health',
    label: 'Local Runtime Availability & Port Check',
    passed: lifecycle.running ? lifecycle.healthy : portFree,
    detail: lifecycle.running
      ? `Running and healthy at ${lifecycle.url} (PID ${lifecycle.pid})`
      : portFree
        ? `Stopped (in-process mode ready; port ${cfgLoaded.config.server.port} free)`
        : `Port ${cfgLoaded.config.server.port} on 127.0.0.1 is occupied by another process`,
    recoveryHint:
      !lifecycle.running && !portFree
        ? 'Configure a free loopback port in ~/.slop-prompter/config.json.'
        : undefined,
  });

  // 6. Real engine enhancement check (not just file existence)
  let enhancementOk = false;
  let enhancementDetail = '';
  try {
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: globalCfgPath,
    });
    const probe = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'fix navbar bug without touching backend',
    });
    enhancementOk =
      probe.httpStatus === 200 &&
      probe.response.status === 'enhanced' &&
      probe.response.preservedConstraints.some((c) => /backend/i.test(c));
    enhancementDetail = enhancementOk
      ? `Enhanced probe request in ${probe.response.durationMs}ms while preserving explicit constraints.`
      : `Probe returned status=${probe.response.status}`;
  } catch (err) {
    enhancementDetail =
      err instanceof Error ? err.message : 'Probe threw an error.';
  }
  checks.push({
    id: 'engine_enhancement_probe',
    label: 'Real Enhancement Execution Probe',
    passed: enhancementOk,
    detail: enhancementDetail,
  });

  // 7. Installed platform integration checks
  const detected = await detectPlatforms(overrides);
  const installedPlatforms = detected.filter((p) => p.installed);
  if (installedPlatforms.length === 0) {
    checks.push({
      id: 'platform_adapters',
      label: 'Platform Integration Diagnostics',
      passed: true,
      detail:
        'Core runtime ready; no platform hooks registered yet (install individual platforms anytime).',
    });
  } else {
    for (const plat of installedPlatforms) {
      const diag = await diagnoseSinglePlatform(plat.id, {
        ...overrides,
        slopHomeDir,
      });
      checks.push({
        id: `platform_${plat.id}`,
        label: `${plat.displayName} Integration Health`,
        passed: diag.ok,
        detail: diag.summary,
      });
    }
  }

  return {
    ok: checks.every((c) => c.passed),
    checks,
  };
}
