import { join } from 'node:path';
import {
  installAntigravityIntegration,
  runAntigravityDiagnostics,
  uninstallAntigravityIntegration,
} from '../integrations/antigravity';
import {
  installClaudeCodeIntegration,
  runClaudeCodeDiagnostics,
  uninstallClaudeCodeIntegration,
} from '../integrations/claude-code';
import {
  installCodexIntegration,
  runCodexDiagnostics,
  uninstallCodexIntegration,
} from '../integrations/codex';
import type {
  InstallerPathOverrides,
  SupportedPlatformId,
} from './types';

export interface UnifiedPlatformInstallResult {
  platform: SupportedPlatformId;
  ok: boolean;
  targetPath: string;
  backupPath?: string;
  manualSteps: string[];
  message: string;
}

export interface UnifiedPlatformUninstallResult {
  platform: SupportedPlatformId;
  ok: boolean;
  removed: string[];
  message: string;
}

export interface UnifiedPlatformDiagnosticResult {
  platform: SupportedPlatformId;
  ok: boolean;
  summary: string;
}

export function installSinglePlatform(
  platform: SupportedPlatformId,
  overrides: InstallerPathOverrides & { slopHomeDir: string }
): UnifiedPlatformInstallResult {
  const repoRoot = overrides.repoRoot ?? process.cwd();
  const slopGlobalConfigPath = join(overrides.slopHomeDir, 'config.json');

  switch (platform) {
    case 'antigravity': {
      const res = installAntigravityIntegration({
        scope: 'global',
        mode: 'plugin',
        antigravityConfigRoot: overrides.antigravityConfigRoot,
        slopGlobalConfigPath,
        workspaceRoot: overrides.workspaceRoot,
        sourcePluginDir: join(repoRoot, 'integrations', 'antigravity'),
      });
      return {
        platform,
        ok: res.ok,
        targetPath: res.targetPath,
        backupPath: res.backupPath,
        manualSteps: [],
        message: res.message,
      };
    }
    case 'claude-code': {
      const res = installClaudeCodeIntegration({
        scope: 'user',
        mode: 'settings',
        claudeUserDir: overrides.claudeUserDir,
        slopGlobalConfigPath,
        workspaceRoot: overrides.workspaceRoot,
        sourcePluginDir: join(repoRoot, 'integrations', 'claude-code'),
      });
      return {
        platform,
        ok: res.ok,
        targetPath: res.targetPath,
        backupPath: res.backupPath,
        manualSteps: [],
        message: res.message,
      };
    }
    case 'codex': {
      const res = installCodexIntegration({
        scope: 'user',
        codexHomeDir: overrides.codexHomeDir,
        slopGlobalConfigPath,
        workspaceRoot: overrides.workspaceRoot,
        sourcePluginDir: join(repoRoot, 'integrations', 'codex'),
      });
      return {
        platform,
        ok: res.ok,
        targetPath: res.hooksJsonPath,
        backupPath: res.backupPath,
        manualSteps: res.manualStepsRequired,
        message: res.message,
      };
    }
  }
}

export function uninstallSinglePlatform(
  platform: SupportedPlatformId,
  overrides: InstallerPathOverrides & { slopHomeDir: string }
): UnifiedPlatformUninstallResult {
  const slopGlobalConfigPath = join(overrides.slopHomeDir, 'config.json');

  switch (platform) {
    case 'antigravity': {
      const res = uninstallAntigravityIntegration({
        scope: 'global',
        antigravityConfigRoot: overrides.antigravityConfigRoot,
        slopGlobalConfigPath,
        workspaceRoot: overrides.workspaceRoot,
      });
      return { platform, ...res };
    }
    case 'claude-code': {
      const res = uninstallClaudeCodeIntegration({
        scope: 'user',
        claudeUserDir: overrides.claudeUserDir,
        slopGlobalConfigPath,
        workspaceRoot: overrides.workspaceRoot,
      });
      return { platform, ...res };
    }
    case 'codex': {
      const res = uninstallCodexIntegration({
        scope: 'user',
        codexHomeDir: overrides.codexHomeDir,
        slopGlobalConfigPath,
        workspaceRoot: overrides.workspaceRoot,
      });
      return { platform, ...res };
    }
  }
}

export async function diagnoseSinglePlatform(
  platform: SupportedPlatformId,
  overrides: InstallerPathOverrides & { slopHomeDir: string }
): Promise<UnifiedPlatformDiagnosticResult> {
  const repoRoot = overrides.repoRoot ?? process.cwd();
  const slopGlobalConfigPath = join(overrides.slopHomeDir, 'config.json');

  if (platform === 'antigravity') {
    const rep = await runAntigravityDiagnostics({
      scope: 'global',
      antigravityConfigRoot: overrides.antigravityConfigRoot,
      slopGlobalConfigPath,
      workspaceRoot: overrides.workspaceRoot,
      sourcePluginDir: join(repoRoot, 'integrations', 'antigravity'),
    });
    return {
      platform,
      ok: rep.ok,
      summary: `${rep.checks.filter((c) => c.passed).length}/${rep.checks.length} checks passed`,
    };
  }

  if (platform === 'claude-code') {
    const rep = await runClaudeCodeDiagnostics({
      scope: 'user',
      claudeUserDir: overrides.claudeUserDir,
      slopGlobalConfigPath,
      workspaceRoot: overrides.workspaceRoot,
      sourcePluginDir: join(repoRoot, 'integrations', 'claude-code'),
    });
    return {
      platform,
      ok: rep.ok,
      summary: `${rep.checks.filter((c) => c.passed).length}/${rep.checks.length} checks passed`,
    };
  }

  const rep = await runCodexDiagnostics({
    scope: 'user',
    codexHomeDir: overrides.codexHomeDir,
    slopGlobalConfigPath,
    workspaceRoot: overrides.workspaceRoot,
    sourcePluginDir: join(repoRoot, 'integrations', 'codex'),
  });
  return {
    platform,
    ok: rep.ok,
    summary: `${rep.checks.filter((c) => c.passed).length}/${rep.checks.length} checks passed`,
  };
}
