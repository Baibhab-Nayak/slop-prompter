import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { ConfigManager, atomicWriteJson } from '../config/configManager';
import { createDefaultRuntimeConfig, mergeRuntimeConfig } from '../config/defaults';
import {
  detectEnvironment,
  readRepoVersion,
  resolveRepoRoot,
  resolveSlopHomeDir,
} from './environment';
import { installSinglePlatform } from './platformDrivers';
import { startRuntime } from './runtimeLifecycle';
import type {
  InstallManifestV2,
  SupportedPlatformId,
  UniversalInstallOptions,
  UniversalInstallResult,
} from './types';
import { verifyInstallation } from './verifier';

const ALL_PLATFORMS: SupportedPlatformId[] = [
  'antigravity',
  'claude-code',
  'codex',
];

function checkExternalConfigJsonHealth(filePath: string): string | null {
  if (!existsSync(filePath)) return null;
  try {
    const raw = readFileSync(filePath, 'utf8').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return `Existing config file ${filePath} is not a JSON object.`;
    }
    return null;
  } catch {
    return `Existing config file ${filePath} contains malformed JSON; fix or back it up before installing.`;
  }
}

export async function runUniversalInstall(
  options: UniversalInstallOptions
): Promise<UniversalInstallResult> {
  const repoRoot = resolveRepoRoot(options.repoRoot);
  const slopHomeDir = resolveSlopHomeDir(options.slopHomeDir);
  const version = readRepoVersion(repoRoot);
  const env = await detectEnvironment({ ...options, repoRoot, slopHomeDir });

  // 1. Validate prerequisites & permissions
  if (!env.nodeSupported) {
    return {
      ok: false,
      mode: options.mode,
      installedVersion: version,
      installedPlatforms: [],
      skippedPlatforms: [],
      conflicts: [`Unsupported Node.js version: ${env.nodeVersion} (requires >= 18).`],
      manualSteps: [],
      runtimeStarted: false,
      verification: { ok: false, checks: [] },
      message: `Node.js >= 18 is required (found ${env.nodeVersion}).`,
    };
  }

  if (!env.slopHomeWritable) {
    return {
      ok: false,
      mode: options.mode,
      installedVersion: version,
      installedPlatforms: [],
      skippedPlatforms: [],
      conflicts: [`Directory ${slopHomeDir} is not writable.`],
      manualSteps: [],
      runtimeStarted: false,
      verification: { ok: false, checks: [] },
      message: `Cannot write to ${slopHomeDir}. Check permissions or set SLOP_PROMPTER_HOME.`,
    };
  }

  const builtRuntimeSrc = join(
    repoRoot,
    'dist-runtime',
    'slop-prompter-runtime.mjs'
  );
  if (!existsSync(builtRuntimeSrc)) {
    return {
      ok: false,
      mode: options.mode,
      installedVersion: version,
      installedPlatforms: [],
      skippedPlatforms: [],
      conflicts: [`Missing built runtime bundle at ${builtRuntimeSrc}.`],
      manualSteps: ['Run "npm run build:all" before running install.'],
      runtimeStarted: false,
      verification: { ok: false, checks: [] },
      message: 'Required runtime bundle is not built yet.',
    };
  }

  // 2. Determine target platforms & verify user consent
  let targetPlatforms: SupportedPlatformId[] = [];
  const skippedPlatforms: Array<{ id: SupportedPlatformId; reason: string }> = [];

  if (options.platforms && options.platforms.length > 0) {
    for (const reqId of options.platforms) {
      if (ALL_PLATFORMS.includes(reqId)) {
        targetPlatforms.push(reqId);
      } else {
        skippedPlatforms.push({
          id: reqId,
          reason: `Unsupported platform identifier "${reqId}".`,
        });
      }
    }
  } else if (options.mode === 'recommended') {
    for (const detected of env.platforms) {
      if (detected.detected) {
        targetPlatforms.push(detected.id);
      } else {
        skippedPlatforms.push({
          id: detected.id,
          reason: `${detected.displayName} not detected on this machine.`,
        });
      }
    }
  }

  if (targetPlatforms.length > 0 && !options.consentConfirmed) {
    return {
      ok: false,
      mode: options.mode,
      installedVersion: version,
      installedPlatforms: [],
      skippedPlatforms,
      conflicts: [
        `Consent required before modifying platform configs for: ${targetPlatforms.join(', ')}.`,
      ],
      manualSteps: ['Pass --yes (or consentConfirmed: true) to approve platform config updates.'],
      runtimeStarted: false,
      verification: { ok: false, checks: [] },
      message: 'Installation aborted because user consent for platform modifications was not confirmed.',
    };
  }

  // 3. Check for port or corrupt-config conflicts BEFORE mutating anything
  const conflicts: string[] = [];
  if (options.autoStartRuntime && !env.defaultPortAvailable && options.port === undefined) {
    conflicts.push(
      `Loopback port ${env.portChecked} is currently busy; runtime will use in-process mode unless another --port is set.`
    );
  }
  const existingCfgErr = checkExternalConfigJsonHealth(
    join(slopHomeDir, 'config.json')
  );
  if (existingCfgErr) {
    conflicts.push(existingCfgErr);
    return {
      ok: false,
      mode: options.mode,
      installedVersion: version,
      installedPlatforms: [],
      skippedPlatforms,
      conflicts,
      manualSteps: [],
      runtimeStarted: false,
      verification: { ok: false, checks: [] },
      message: existingCfgErr,
    };
  }

  // 4. Stage runtime binary cleanly under ~/.slop-prompter/runtime/
  const stagedRuntimeDir = join(slopHomeDir, 'runtime');
  mkdirSync(stagedRuntimeDir, { recursive: true, mode: 0o700 });
  const runtimeStagedPath = join(stagedRuntimeDir, 'slop-prompter-runtime.mjs');
  copyFileSync(builtRuntimeSrc, runtimeStagedPath);

  // 5. Initialize or safely update centralized config (preserving existing user settings)
  const cfgPath = join(slopHomeDir, 'config.json');
  const cfgMgr = new ConfigManager({ globalConfigPath: cfgPath });
  const loadedCfg = cfgMgr.load().config;

  const updatedCfg = mergeRuntimeConfig(
    existsSync(cfgPath) ? loadedCfg : createDefaultRuntimeConfig(),
    {
      enabled: options.autoEnhance ?? loadedCfg.enabled,
      defaultIntensity: options.defaultIntensity ?? loadedCfg.defaultIntensity,
      defaultPersonality:
        options.defaultPersonality ?? loadedCfg.defaultPersonality,
      projectAwareness:
        options.projectAwareness !== undefined
          ? { enabled: options.projectAwareness }
          : loadedCfg.projectAwareness,
      server:
        options.port !== undefined
          ? { host: '127.0.0.1', port: options.port }
          : loadedCfg.server,
      preferences:
        options.dontBreakMyShit !== undefined
          ? { dontBreakMyShit: options.dontBreakMyShit }
          : loadedCfg.preferences,
    }
  );
  atomicWriteJson(cfgPath, updatedCfg, 0o600);

  // 6. Install selected platform adapters via unified drivers
  const installedPlatforms: SupportedPlatformId[] = [];
  const manualSteps: string[] = [];
  const manifestPlatforms: InstallManifestV2['platforms'] = {};

  for (const platformId of targetPlatforms) {
    const res = installSinglePlatform(platformId, {
      ...options,
      repoRoot,
      slopHomeDir,
    });
    if (res.ok) {
      installedPlatforms.push(platformId);
      manifestPlatforms[platformId] = {
        installed: true,
        installedAt: new Date().toISOString(),
        targetPath: res.targetPath,
        backupPath: res.backupPath,
      };
      manualSteps.push(...res.manualSteps);
    } else {
      conflicts.push(`${platformId}: ${res.message}`);
    }
  }

  // 7. Write installation manifest cleanly
  const now = new Date().toISOString();
  const manifestPath = join(slopHomeDir, 'install-manifest.json');
  let previousInstalledAt = now;
  if (existsSync(manifestPath)) {
    try {
      const prev = JSON.parse(readFileSync(manifestPath, 'utf8')) as Partial<InstallManifestV2>;
      if (prev.installedAt) previousInstalledAt = prev.installedAt;
    } catch {
      // Ignore corrupt prior manifest
    }
  }

  const manifest: InstallManifestV2 = {
    schemaVersion: 1,
    installedVersion: version,
    installedAt: previousInstalledAt,
    updatedAt: now,
    installMode: options.mode,
    repoRoot,
    slopHomeDir,
    runtimeStagedPath,
    platforms: manifestPlatforms,
  };
  atomicWriteJson(manifestPath, manifest, 0o600);

  // 8. Start background loopback runtime only when explicitly requested or autoStartRuntime is true
  let runtimeStarted = false;
  if (options.autoStartRuntime) {
    const startRes = await startRuntime({
      slopHomeDir,
      repoRoot,
      port: options.port,
    });
    runtimeStarted = startRes.running && startRes.healthy;
    if (!runtimeStarted) {
      conflicts.push(startRes.message);
    }
  }

  // 9. Run real post-install verification checks
  const verification = await verifyInstallation({
    ...options,
    repoRoot,
    slopHomeDir,
  });

  return {
    ok: verification.ok && conflicts.length === 0,
    mode: options.mode,
    installedVersion: version,
    installedPlatforms,
    skippedPlatforms,
    conflicts,
    manualSteps,
    runtimeStarted,
    verification,
    message: verification.ok
      ? `Slop Prompter V2 (${version}) installed cleanly (${installedPlatforms.length} platform integration(s) configured).`
      : 'Installation completed with warnings; review verification checks.',
  };
}
