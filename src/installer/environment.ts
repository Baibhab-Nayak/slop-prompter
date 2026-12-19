import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { ConfigManager } from '../config/configManager';
import { inspectAntigravityInstallation } from '../integrations/antigravity';
import { inspectClaudeCodeInstallation } from '../integrations/claude-code';
import { inspectCodexInstallation } from '../integrations/codex';
import type {
  EnvironmentCheckResult,
  InstallerPathOverrides,
  PlatformDetectionInfo,
} from './types';

export function resolveSlopHomeDir(override?: string): string {
  if (override?.trim()) return resolve(override.trim());
  if (process.env.SLOP_PROMPTER_HOME?.trim()) {
    return resolve(process.env.SLOP_PROMPTER_HOME.trim());
  }
  return join(homedir(), '.slop-prompter');
}

export function resolveRepoRoot(override?: string): string {
  return resolve(override ?? process.cwd());
}

export function readRepoVersion(repoRoot: string): string {
  try {
    const pkgPath = join(repoRoot, 'package.json');
    if (existsSync(pkgPath)) {
      const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
        version?: string;
      };
      if (typeof parsed.version === 'string' && parsed.version.trim()) {
        return parsed.version.trim();
      }
    }
  } catch {
    // Fall through cleanly
  }
  return '0.0.0';
}

export function isNodeVersionSupported(versionStr = process.version): boolean {
  const match = versionStr.replace(/^v/i, '').match(/^(\d+)/);
  if (!match) return false;
  return Number(match[1]) >= 18;
}

export function checkCommandOnPath(binary: string): boolean {
  try {
    const finder = process.platform === 'win32' ? 'where' : 'which';
    const res = spawnSync(finder, [binary], {
      encoding: 'utf8',
      timeout: 1500,
      windowsHide: true,
    });
    return res.status === 0 && Boolean(res.stdout?.trim());
  } catch {
    return false;
  }
}

export function checkLoopbackPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolvePromise) => {
    const probe = createServer();
    probe.once('error', () => {
      resolvePromise(false);
    });
    probe.listen(port, '127.0.0.1', () => {
      probe.close(() => {
        resolvePromise(true);
      });
    });
  });
}

export function checkDirectoryWritable(dirPath: string): boolean {
  try {
    if (!existsSync(dirPath)) {
      mkdirSync(dirPath, { recursive: true, mode: 0o700 });
    }
    const probeFile = join(dirPath, `.write-probe-${Date.now()}.tmp`);
    writeFileSync(probeFile, 'ok', { encoding: 'utf8' });
    unlinkSync(probeFile);
    return true;
  } catch {
    return false;
  }
}

export async function isLoopbackHealthReachable(
  slopHomeDir: string
): Promise<boolean> {
  const runtimeStatePath = join(slopHomeDir, 'runtime.json');
  if (!existsSync(runtimeStatePath)) return false;
  try {
    const state = JSON.parse(readFileSync(runtimeStatePath, 'utf8')) as {
      url?: string;
    };
    if (!state.url) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    try {
      const res = await fetch(`${state.url}/v2/health`, {
        signal: controller.signal,
      });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

export async function detectPlatforms(
  overrides: InstallerPathOverrides = {}
): Promise<PlatformDetectionInfo[]> {
  const slopHomeDir = resolveSlopHomeDir(overrides.slopHomeDir);
  const globalCfgPath = join(slopHomeDir, 'config.json');
  const runtimeConnected = await isLoopbackHealthReachable(slopHomeDir);

  // 1. Google Antigravity
  const agRoot =
    overrides.antigravityConfigRoot ?? join(homedir(), '.gemini', 'config');
  const agStatus = inspectAntigravityInstallation({
    scope: 'global',
    antigravityConfigRoot: agRoot,
    slopGlobalConfigPath: globalCfgPath,
    workspaceRoot: overrides.workspaceRoot,
  });
  const agCliFound = !overrides.antigravityConfigRoot && checkCommandOnPath('agy');
  const agDirFound = existsSync(agRoot);
  const agInstalled = agStatus.pluginInstalled || agStatus.hooksEntryPresent;

  // 2. Claude Code
  const ccRoot = overrides.claudeUserDir ?? join(homedir(), '.claude');
  const ccStatus = inspectClaudeCodeInstallation({
    scope: 'user',
    claudeUserDir: ccRoot,
    slopGlobalConfigPath: globalCfgPath,
    workspaceRoot: overrides.workspaceRoot,
  });
  const ccCliFound = !overrides.claudeUserDir && checkCommandOnPath('claude');
  const ccDirFound = existsSync(ccRoot);
  const ccInstalled = ccStatus.settingsHookPresent || ccStatus.pluginDirInstalled;

  // 3. OpenAI Codex
  const cxRoot =
    overrides.codexHomeDir ??
    process.env.CODEX_HOME ??
    join(homedir(), '.codex');
  const cxStatus = inspectCodexInstallation({
    scope: 'user',
    codexHomeDir: cxRoot,
    slopGlobalConfigPath: globalCfgPath,
    workspaceRoot: overrides.workspaceRoot,
  });
  const cxCliFound = !overrides.codexHomeDir && checkCommandOnPath('codex');
  const cxDirFound = existsSync(cxRoot);
  const cxInstalled = cxStatus.hooksEntryPresent;

  return [
    {
      id: 'antigravity',
      displayName: 'Google Antigravity',
      detected: agDirFound || agCliFound,
      detectionReason: agDirFound
        ? `Found Antigravity config directory (${agRoot})`
        : agCliFound
          ? 'Found `agy` CLI on PATH'
          : 'Antigravity config directory and CLI not found',
      supportedMethod: 'Native plugin.json + PreInvocation hook (hooks.json)',
      installed: agInstalled,
      enabled: agStatus.centralEnabled && agStatus.platformEnabled,
      configStatus: agInstalled
        ? agStatus.centralConfigExists
          ? 'configured'
          : 'unconfigured'
        : 'not_installed',
      runtimeConnected,
      manualNotes: [],
    },
    {
      id: 'claude-code',
      displayName: 'Claude Code',
      detected: ccDirFound || ccCliFound,
      detectionReason: ccDirFound
        ? `Found Claude Code directory (${ccRoot})`
        : ccCliFound
          ? 'Found `claude` CLI on PATH'
          : 'Claude Code config directory and CLI not found',
      supportedMethod: 'UserPromptSubmit hook (settings.json / plugin.json)',
      installed: ccInstalled,
      enabled: ccStatus.centralEnabled && ccStatus.platformEnabled,
      configStatus: ccInstalled
        ? ccStatus.centralConfigExists
          ? 'configured'
          : 'unconfigured'
        : 'not_installed',
      runtimeConnected,
      manualNotes: [],
    },
    {
      id: 'codex',
      displayName: 'OpenAI Codex',
      detected: cxDirFound || cxCliFound,
      detectionReason: cxDirFound
        ? `Found Codex home directory (${cxRoot})`
        : cxCliFound
          ? 'Found `codex` CLI on PATH'
          : 'Codex home directory and CLI not found',
      supportedMethod: 'hooks.json UserPromptSubmit + optional AGENTS.md',
      installed: cxInstalled,
      enabled: cxStatus.centralEnabled && cxStatus.platformEnabled,
      configStatus: cxInstalled
        ? cxStatus.centralConfigExists
          ? 'configured'
          : 'unconfigured'
        : 'not_installed',
      runtimeConnected,
      manualNotes: cxInstalled
        ? ['Requires one-time `/hooks` trust approval inside Codex.']
        : [],
    },
  ];
}

export async function detectEnvironment(
  overrides: InstallerPathOverrides = {}
): Promise<EnvironmentCheckResult> {
  const repoRoot = resolveRepoRoot(overrides.repoRoot);
  const slopHomeDir = resolveSlopHomeDir(overrides.slopHomeDir);
  const cfg = new ConfigManager({
    globalConfigPath: join(slopHomeDir, 'config.json'),
  }).getCurrent();

  const runtimeBundlePath = join(
    repoRoot,
    'dist-runtime',
    'slop-prompter-runtime.mjs'
  );
  const slopHomeWritable = checkDirectoryWritable(slopHomeDir);
  const defaultPortAvailable = await checkLoopbackPortAvailable(cfg.server.port);
  const platforms = await detectPlatforms(overrides);

  return {
    os: process.platform,
    osSupported:
      process.platform === 'win32' ? 'verified_windows' : 'experimental_posix',
    nodeVersion: process.version,
    nodeSupported: isNodeVersionSupported(process.version),
    repoRoot,
    slopHomeDir,
    slopHomeWritable,
    runtimeBundleBuilt: existsSync(runtimeBundlePath),
    defaultPortAvailable,
    portChecked: cfg.server.port,
    platforms,
  };
}
