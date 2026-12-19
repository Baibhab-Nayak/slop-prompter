import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { atomicWriteJson } from '../config/configManager';
import {
  isNodeVersionSupported,
  readRepoVersion,
  resolveRepoRoot,
  resolveSlopHomeDir,
} from './environment';
import { installSinglePlatform } from './platformDrivers';
import {
  getRuntimeLifecycleStatus,
  startRuntime,
  stopRuntime,
} from './runtimeLifecycle';
import type {
  InstallManifestV2,
  InstallerPathOverrides,
  SupportedPlatformId,
} from './types';
import { verifyInstallation } from './verifier';

export interface UpdateCheckResult {
  installed: boolean;
  installedVersion: string | null;
  availableVersion: string;
  updateAvailable: boolean;
  compatible: boolean;
  compatibilityIssues: string[];
}

export interface UpdateResult {
  ok: boolean;
  previousVersion: string | null;
  newVersion: string;
  preservedConfig: boolean;
  preservedUserData: boolean;
  backupSnapshotDir?: string;
  rolledBack: boolean;
  message: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) {
      return (pa[i] ?? 0) > (pb[i] ?? 0) ? 1 : -1;
    }
  }
  return 0;
}

export function readInstallManifest(slopHomeDir: string): InstallManifestV2 | null {
  const path = join(slopHomeDir, 'install-manifest.json');
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as InstallManifestV2;
  } catch {
    return null;
  }
}

export function checkForUpdates(
  overrides: InstallerPathOverrides = {}
): UpdateCheckResult {
  const slopHomeDir = resolveSlopHomeDir(overrides.slopHomeDir);
  const repoRoot = resolveRepoRoot(overrides.repoRoot);
  const manifest = readInstallManifest(slopHomeDir);
  const availableVersion = readRepoVersion(repoRoot);
  const compatibilityIssues: string[] = [];

  if (!isNodeVersionSupported(process.version)) {
    compatibilityIssues.push(`Node.js >= 18 required (found ${process.version}).`);
  }
  const runtimeBundle = join(
    repoRoot,
    'dist-runtime',
    'slop-prompter-runtime.mjs'
  );
  if (!existsSync(runtimeBundle)) {
    compatibilityIssues.push(
      `Missing built runtime bundle at ${runtimeBundle} (run "npm run build:all").`
    );
  }

  const installedVersion = manifest?.installedVersion ?? null;
  const updateAvailable =
    installedVersion !== null &&
    compareSemver(availableVersion, installedVersion) > 0;

  return {
    installed: Boolean(manifest),
    installedVersion,
    availableVersion,
    updateAvailable,
    compatible: compatibilityIssues.length === 0,
    compatibilityIssues,
  };
}

export async function rollbackUpdate(
  overrides: InstallerPathOverrides & { backupSnapshotDir?: string } = {}
): Promise<{ ok: boolean; restoredFrom?: string; message: string }> {
  const slopHomeDir = resolveSlopHomeDir(overrides.slopHomeDir);
  const snapshotDir =
    overrides.backupSnapshotDir ?? join(slopHomeDir, 'backups', 'latest-update');

  if (!existsSync(snapshotDir)) {
    return {
      ok: false,
      message: `No update snapshot found at ${snapshotDir}.`,
    };
  }

  const cfgBak = join(snapshotDir, 'config.json');
  const manifestBak = join(snapshotDir, 'install-manifest.json');
  const runtimeBak = join(snapshotDir, 'slop-prompter-runtime.mjs');

  if (existsSync(cfgBak)) {
    writeFileSync(
      join(slopHomeDir, 'config.json'),
      readFileSync(cfgBak, 'utf8'),
      { encoding: 'utf8' }
    );
  }
  if (existsSync(manifestBak)) {
    writeFileSync(
      join(slopHomeDir, 'install-manifest.json'),
      readFileSync(manifestBak, 'utf8'),
      { encoding: 'utf8' }
    );
  }
  if (existsSync(runtimeBak)) {
    mkdirSync(join(slopHomeDir, 'runtime'), { recursive: true, mode: 0o700 });
    copyFileSync(
      runtimeBak,
      join(slopHomeDir, 'runtime', 'slop-prompter-runtime.mjs')
    );
  }

  return {
    ok: true,
    restoredFrom: snapshotDir,
    message: `Restored previous configuration, manifest, and runtime from ${snapshotDir}.`,
  };
}

export async function runSafeUpdate(
  overrides: InstallerPathOverrides & { simulateFailure?: boolean } = {}
): Promise<UpdateResult> {
  const slopHomeDir = resolveSlopHomeDir(overrides.slopHomeDir);
  const repoRoot = resolveRepoRoot(overrides.repoRoot);
  const check = checkForUpdates(overrides);

  if (!check.installed) {
    return {
      ok: false,
      previousVersion: null,
      newVersion: check.availableVersion,
      preservedConfig: true,
      preservedUserData: true,
      rolledBack: false,
      message: 'Slop Prompter is not installed yet. Run "install" first.',
    };
  }

  if (!check.compatible) {
    return {
      ok: false,
      previousVersion: check.installedVersion,
      newVersion: check.availableVersion,
      preservedConfig: true,
      preservedUserData: true,
      rolledBack: false,
      message: `Update aborted due to compatibility checks: ${check.compatibilityIssues.join('; ')}`,
    };
  }

  const manifest = readInstallManifest(slopHomeDir)!;
  const backupSnapshotDir = join(slopHomeDir, 'backups', 'latest-update');
  mkdirSync(backupSnapshotDir, { recursive: true, mode: 0o700 });

  // Snapshot config, manifest, and previous staged runtime before touching anything
  const cfgPath = join(slopHomeDir, 'config.json');
  if (existsSync(cfgPath)) {
    copyFileSync(cfgPath, join(backupSnapshotDir, 'config.json'));
  }
  copyFileSync(
    join(slopHomeDir, 'install-manifest.json'),
    join(backupSnapshotDir, 'install-manifest.json')
  );
  if (existsSync(manifest.runtimeStagedPath)) {
    copyFileSync(
      manifest.runtimeStagedPath,
      join(backupSnapshotDir, 'slop-prompter-runtime.mjs')
    );
  }

  const wasRunning = (await getRuntimeLifecycleStatus({ slopHomeDir })).running;
  if (wasRunning) {
    await stopRuntime({ slopHomeDir });
  }

  try {
    if (overrides.simulateFailure) {
      throw new Error('Simulated update failure for rollback verification.');
    }

    // Upgrade staged runtime binary (never touches user config.json, state/, or logs/)
    mkdirSync(join(slopHomeDir, 'runtime'), { recursive: true, mode: 0o700 });
    copyFileSync(
      join(repoRoot, 'dist-runtime', 'slop-prompter-runtime.mjs'),
      join(slopHomeDir, 'runtime', 'slop-prompter-runtime.mjs')
    );

    // Refresh only already-installed platform adapters
    const platformIds = Object.keys(
      manifest.platforms
    ) as SupportedPlatformId[];
    for (const id of platformIds) {
      if (manifest.platforms[id]?.installed) {
        const res = installSinglePlatform(id, {
          ...overrides,
          repoRoot,
          slopHomeDir,
        });
        if (!res.ok) {
          throw new Error(`Failed refreshing ${id} adapter: ${res.message}`);
        }
      }
    }

    const updatedManifest: InstallManifestV2 = {
      ...manifest,
      installedVersion: check.availableVersion,
      updatedAt: new Date().toISOString(),
    };
    atomicWriteJson(
      join(slopHomeDir, 'install-manifest.json'),
      updatedManifest,
      0o600
    );

    if (wasRunning) {
      await startRuntime({ slopHomeDir, repoRoot });
    }

    const verification = await verifyInstallation({
      ...overrides,
      repoRoot,
      slopHomeDir,
    });
    if (!verification.ok) {
      throw new Error('Post-update verification failed.');
    }

    return {
      ok: true,
      previousVersion: check.installedVersion,
      newVersion: check.availableVersion,
      preservedConfig: true,
      preservedUserData: true,
      backupSnapshotDir,
      rolledBack: false,
      message: `Updated Slop Prompter cleanly from ${check.installedVersion} to ${check.availableVersion} while preserving user config and data.`,
    };
  } catch (err) {
    await rollbackUpdate({ slopHomeDir, backupSnapshotDir });
    if (wasRunning) {
      await startRuntime({ slopHomeDir, repoRoot });
    }
    return {
      ok: false,
      previousVersion: check.installedVersion,
      newVersion: check.availableVersion,
      preservedConfig: true,
      preservedUserData: true,
      backupSnapshotDir,
      rolledBack: true,
      message: `Update failed (${err instanceof Error ? err.message : 'unknown error'}); rolled back cleanly to snapshot.`,
    };
  }
}
