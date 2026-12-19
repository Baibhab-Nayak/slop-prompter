import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkForUpdates,
  detectEnvironment,
  getRuntimeLifecycleStatus,
  isNodeVersionSupported,
  restartRuntime,
  runSafeUpdate,
  runUninstaller,
  runUniversalInstall,
  setRuntimeGlobalEnabled,
  startRuntime,
  stopRuntime,
  verifyInstallation,
} from '../../src/installer';

const tempDirs: string[] = [];
const homesToStop: string[] = [];

function makeTempDir(prefix = 'slop-inst-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

afterEach(async () => {
  while (homesToStop.length > 0) {
    const home = homesToStop.pop()!;
    await stopRuntime({ slopHomeDir: home });
  }
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('1. Installer Environment & Compatibility — Unit Tests', () => {
  it('validates Node version checks and refuses unsupported platforms gracefully', async () => {
    expect(isNodeVersionSupported('v20.11.0')).toBe(true);
    expect(isNodeVersionSupported('v16.20.0')).toBe(false);

    const slopHome = makeTempDir('slop-home-unit-');
    const missingRepo = makeTempDir('slop-missing-repo-');

    const missingBuild = await runUniversalInstall({
      mode: 'custom',
      repoRoot: missingRepo,
      slopHomeDir: slopHome,
      platforms: [],
      consentConfirmed: true,
    });
    expect(missingBuild.ok).toBe(false);
    expect(missingBuild.conflicts[0]).toContain('Missing built runtime bundle');

    // Unsupported platform name rejected cleanly without modifying configs
    const unsupported = await runUniversalInstall({
      mode: 'custom',
      slopHomeDir: slopHome,
      platforms: ['unknown-agent' as 'codex'],
      consentConfirmed: true,
    });
    expect(unsupported.skippedPlatforms[0]?.reason).toContain('Unsupported platform');
  });

  it('requires explicit consent before modifying detected platform configs', async () => {
    const slopHome = makeTempDir('slop-consent-');
    const agRoot = makeTempDir('ag-consent-'); // exists -> detected

    const blocked = await runUniversalInstall({
      mode: 'recommended',
      slopHomeDir: slopHome,
      antigravityConfigRoot: agRoot,
      claudeUserDir: join(slopHome, 'absent-cc'),
      codexHomeDir: join(slopHome, 'absent-cx'),
      consentConfirmed: false,
    });

    expect(blocked.ok).toBe(false);
    expect(blocked.message).toContain('consent');
    expect(existsSync(join(agRoot, 'plugins', 'slop-prompter'))).toBe(false);
  });
});

describe('2. Universal Installer, Updater & Uninstaller — Windows Local Temp-Root Integration Tests', () => {
  it('performs fresh recommended install on detected platforms, verifies enhancement, and handles corrupt existing config safely', async () => {
    const slopHome = makeTempDir('slop-rec-');
    const agRoot = makeTempDir('ag-rec-');
    const ccRoot = makeTempDir('cc-rec-');
    const cxRoot = join(slopHome, 'missing-codex');

    const res = await runUniversalInstall({
      mode: 'recommended',
      slopHomeDir: slopHome,
      antigravityConfigRoot: agRoot,
      claudeUserDir: ccRoot,
      codexHomeDir: cxRoot,
      port: await getFreePort(),
      consentConfirmed: true,
    });

    expect(res.ok).toBe(true);
    expect(res.installedPlatforms).toEqual(['antigravity', 'claude-code']);
    expect(res.skippedPlatforms.some((s) => s.id === 'codex')).toBe(true);
    expect(
      existsSync(join(slopHome, 'runtime', 'slop-prompter-runtime.mjs'))
    ).toBe(true);
    expect(existsSync(join(slopHome, 'install-manifest.json'))).toBe(true);
    expect(res.verification.ok).toBe(true);
    expect(
      res.verification.checks.find((c) => c.id === 'engine_enhancement_probe')
        ?.passed
    ).toBe(true);

    // Corrupt config must abort cleanly without overwriting
    writeFileSync(join(slopHome, 'config.json'), '{ malformed', 'utf8');
    const corruptRetry = await runUniversalInstall({
      mode: 'custom',
      slopHomeDir: slopHome,
      platforms: [],
      consentConfirmed: true,
    });
    expect(corruptRetry.ok).toBe(false);
    expect(corruptRetry.message).toContain('malformed JSON');
  });

  it('supports partial custom install with custom settings and non-destructive platform detection', async () => {
    const slopHome = makeTempDir('slop-cust-');
    const agRoot = makeTempDir('ag-cust-');
    const ccRoot = makeTempDir('cc-cust-');
    const cxRoot = makeTempDir('cx-cust-');

    const res = await runUniversalInstall({
      mode: 'custom',
      slopHomeDir: slopHome,
      antigravityConfigRoot: agRoot,
      claudeUserDir: ccRoot,
      codexHomeDir: cxRoot,
      platforms: ['claude-code'],
      projectAwareness: false,
      defaultIntensity: 'minimal',
      port: await getFreePort(),
      consentConfirmed: true,
    });

    expect(res.ok).toBe(true);
    expect(res.installedPlatforms).toEqual(['claude-code']);

    const detected = await detectEnvironment({
      slopHomeDir: slopHome,
      antigravityConfigRoot: agRoot,
      claudeUserDir: ccRoot,
      codexHomeDir: cxRoot,
    });
    expect(detected.platforms.find((p) => p.id === 'claude-code')?.installed).toBe(
      true
    );
    expect(detected.platforms.find((p) => p.id === 'antigravity')?.installed).toBe(
      false
    );
    expect(detected.platforms.find((p) => p.id === 'codex')?.installed).toBe(
      false
    );
  });

  it('manages real Node runtime process lifecycle (start, duplicate-guard, restart, enable/disable, stop)', async () => {
    const slopHome = makeTempDir('slop-daemon-');
    homesToStop.push(slopHome);

    await runUniversalInstall({
      mode: 'custom',
      slopHomeDir: slopHome,
      platforms: [],
      consentConfirmed: true,
    });

    // Spawn real detached runtime daemon bound to 127.0.0.1:0
    const started = await startRuntime({ slopHomeDir: slopHome, port: 0 });
    expect(started.running).toBe(true);
    expect(started.healthy).toBe(true);
    expect(started.pid).toBeGreaterThan(0);

    // Duplicate start returns existing healthy daemon without spawning a second PID
    const duplicateStart = await startRuntime({ slopHomeDir: slopHome, port: 0 });
    expect(duplicateStart.alreadyRunning).toBe(true);
    expect(duplicateStart.pid).toBe(started.pid);

    const verifyDuringRun = await verifyInstallation({
      slopHomeDir: slopHome,
      antigravityConfigRoot: join(slopHome, 'no-ag'),
      claudeUserDir: join(slopHome, 'no-cc'),
      codexHomeDir: join(slopHome, 'no-cx'),
    });
    expect(verifyDuringRun.ok).toBe(true);

    // Global enable / disable toggle
    setRuntimeGlobalEnabled(false, { slopHomeDir: slopHome });
    const disabledStatus = await getRuntimeLifecycleStatus({ slopHomeDir: slopHome });
    expect(disabledStatus.enabled).toBe(false);
    setRuntimeGlobalEnabled(true, { slopHomeDir: slopHome });

    // Restart swaps cleanly to a healthy daemon
    const restarted = await restartRuntime({ slopHomeDir: slopHome, port: 0 });
    expect(restarted.running).toBe(true);
    expect(restarted.healthy).toBe(true);

    // Graceful stop cleans runtime.json
    const stopped = await stopRuntime({ slopHomeDir: slopHome });
    expect(stopped.running).toBe(false);
    expect(existsSync(join(slopHome, 'runtime.json'))).toBe(false);
  });

  it('updates safely while preserving user config/data and rolls back cleanly on update failure', async () => {
    const slopHome = makeTempDir('slop-upd-');
    const ccRoot = makeTempDir('cc-upd-');

    await runUniversalInstall({
      mode: 'custom',
      slopHomeDir: slopHome,
      claudeUserDir: ccRoot,
      platforms: ['claude-code'],
      defaultIntensity: 'minimal',
      port: await getFreePort(),
      consentConfirmed: true,
    });

    // Simulate user state/logs + older manifest version
    mkdirSync(join(slopHome, 'state'), { recursive: true });
    writeFileSync(join(slopHome, 'state', 'custom-note.txt'), 'keep me', 'utf8');
    const manifestPath = join(slopHome, 'install-manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      installedVersion: string;
    };
    manifest.installedVersion = '0.9.0';
    writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');

    const check = checkForUpdates({ slopHomeDir: slopHome });
    expect(check.installed).toBe(true);
    expect(check.updateAvailable).toBe(true);

    // Failed update triggers automatic rollback cleanly
    const failedUpd = await runSafeUpdate({
      slopHomeDir: slopHome,
      claudeUserDir: ccRoot,
      simulateFailure: true,
    });
    expect(failedUpd.ok).toBe(false);
    expect(failedUpd.rolledBack).toBe(true);
    const rolledManifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      installedVersion: string;
    };
    expect(rolledManifest.installedVersion).toBe('0.9.0');

    // Successful update bumps version and preserves custom intensity & user files
    const goodUpd = await runSafeUpdate({
      slopHomeDir: slopHome,
      claudeUserDir: ccRoot,
    });
    expect(goodUpd.ok).toBe(true);
    expect(goodUpd.preservedConfig).toBe(true);
    expect(goodUpd.preservedUserData).toBe(true);
    expect(existsSync(join(slopHome, 'state', 'custom-note.txt'))).toBe(true);
    const updatedCfg = JSON.parse(
      readFileSync(join(slopHome, 'config.json'), 'utf8')
    ) as { defaultIntensity: string };
    expect(updatedCfg.defaultIntensity).toBe('minimal');
  });

  it('supports integrations_only, preserve_user_data, and confirmed complete_removal uninstallation safely', async () => {
    const slopHome = makeTempDir('slop-uninst-');
    const ccRoot = makeTempDir('cc-uninst-');
    const cxRoot = makeTempDir('cx-uninst-');
    const agRoot = makeTempDir('ag-uninst-');

    // Pre-existing unrelated user hook must NEVER be deleted
    writeFileSync(
      join(ccRoot, 'settings.json'),
      JSON.stringify({
        hooks: {
          Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'echo bye' }] }],
        },
      }),
      'utf8'
    );

    await runUniversalInstall({
      mode: 'custom',
      slopHomeDir: slopHome,
      antigravityConfigRoot: agRoot,
      claudeUserDir: ccRoot,
      codexHomeDir: cxRoot,
      platforms: ['antigravity', 'claude-code', 'codex'],
      consentConfirmed: true,
    });

    // 1. integrations_only keeps runtime & config
    const onlyInt = await runUninstaller({
      scope: 'integrations_only',
      slopHomeDir: slopHome,
      antigravityConfigRoot: agRoot,
      claudeUserDir: ccRoot,
      codexHomeDir: cxRoot,
      platforms: ['codex'],
    });
    expect(onlyInt.ok).toBe(true);
    expect(existsSync(join(slopHome, 'runtime', 'slop-prompter-runtime.mjs'))).toBe(
      true
    );

    // 2. preserve_user_data removes runtime + remaining hooks but retains config.json
    const keepData = await runUninstaller({
      scope: 'preserve_user_data',
      slopHomeDir: slopHome,
      antigravityConfigRoot: agRoot,
      claudeUserDir: ccRoot,
      codexHomeDir: cxRoot,
    });
    expect(keepData.ok).toBe(true);
    expect(existsSync(join(slopHome, 'runtime'))).toBe(false);
    expect(existsSync(join(slopHome, 'config.json'))).toBe(true);

    // Pre-existing Stop hook in Claude Code remains untouched
    const ccSettingsAfter = JSON.parse(
      readFileSync(join(ccRoot, 'settings.json'), 'utf8')
    ) as { hooks?: { Stop?: unknown[]; UserPromptSubmit?: unknown[] } };
    expect(ccSettingsAfter.hooks?.Stop?.length).toBe(1);
    expect(ccSettingsAfter.hooks?.UserPromptSubmit).toBeUndefined();

    // 3. complete_removal blocked without confirmCompleteRemoval, succeeds with it
    const unconfirmed = await runUninstaller({
      scope: 'complete_removal',
      slopHomeDir: slopHome,
      confirmCompleteRemoval: false,
    });
    expect(unconfirmed.ok).toBe(false);
    expect(existsSync(slopHome)).toBe(true);

    const confirmed = await runUninstaller({
      scope: 'complete_removal',
      slopHomeDir: slopHome,
      confirmCompleteRemoval: true,
    });
    expect(confirmed.ok).toBe(true);
    expect(existsSync(slopHome)).toBe(false);
  });
});
