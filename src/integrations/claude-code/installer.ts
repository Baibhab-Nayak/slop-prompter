import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ConfigManager, atomicWriteJson } from '../../config/configManager';
import { createDefaultRuntimeConfig } from '../../config/defaults';

export type ClaudeCodeInstallScope = 'user' | 'project' | 'local';
export type ClaudeCodeInstallMode = 'settings' | 'plugin';

export interface InstallClaudeCodeOptions {
  scope?: ClaudeCodeInstallScope;
  mode?: ClaudeCodeInstallMode;
  workspaceRoot?: string;
  /** Override user ~/.claude directory (primarily for tests) */
  claudeUserDir?: string;
  /** Override centralized ~/.slop-prompter/config.json (primarily for tests) */
  slopGlobalConfigPath?: string;
  /** Override source integrations/claude-code path */
  sourcePluginDir?: string;
}

export interface ClaudeCodeInstallStatus {
  settingsHookPresent: boolean;
  settingsPath: string;
  pluginDirInstalled: boolean;
  pluginTargetDir: string;
  centralConfigPath: string;
  centralConfigExists: boolean;
  centralEnabled: boolean;
  platformEnabled: boolean;
}

export interface ClaudeCodeInstallResult {
  ok: boolean;
  mode: ClaudeCodeInstallMode;
  scope: ClaudeCodeInstallScope;
  targetPath: string;
  backupPath?: string;
  centralConfigInitialized: boolean;
  message: string;
}

const SLOP_COMMAND_MARKER = 'slop-prompter';

interface HookMatcherGroup {
  matcher?: string;
  hooks?: Array<{ type?: string; command?: string; timeout?: number }>;
}

export function resolveClaudeSettingsPath(
  options: Pick<
    InstallClaudeCodeOptions,
    'scope' | 'workspaceRoot' | 'claudeUserDir'
  >
): string {
  const scope: ClaudeCodeInstallScope = options.scope ?? 'user';
  if (scope === 'project') {
    const ws = resolve(options.workspaceRoot ?? process.cwd());
    return join(ws, '.claude', 'settings.json');
  }
  if (scope === 'local') {
    const ws = resolve(options.workspaceRoot ?? process.cwd());
    return join(ws, '.claude', 'settings.local.json');
  }
  const userDir = options.claudeUserDir ?? join(homedir(), '.claude');
  return join(userDir, 'settings.json');
}

export function resolveClaudePluginTargetDir(
  options: Pick<
    InstallClaudeCodeOptions,
    'scope' | 'workspaceRoot' | 'claudeUserDir'
  >
): string {
  const scope: ClaudeCodeInstallScope = options.scope ?? 'user';
  if (scope === 'user') {
    const userDir = options.claudeUserDir ?? join(homedir(), '.claude');
    return join(userDir, 'plugins', 'slop-prompter');
  }
  const ws = resolve(options.workspaceRoot ?? process.cwd());
  return join(ws, '.claude', 'plugins', 'slop-prompter');
}

export function resolveSourceClaudePluginDir(custom?: string): string {
  if (custom) return resolve(custom);
  return resolve(process.cwd(), 'integrations', 'claude-code');
}

function readSettingsObject(filePath: string): Record<string, unknown> {
  if (!existsSync(filePath)) return {};
  const raw = readFileSync(filePath, 'utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid JSON object in ${filePath}`);
  }
  return parsed as Record<string, unknown>;
}

function isSlopHookGroup(group: HookMatcherGroup): boolean {
  if (!Array.isArray(group.hooks)) return false;
  return group.hooks.some(
    (h) =>
      typeof h.command === 'string' &&
      (h.command.includes(SLOP_COMMAND_MARKER) ||
        h.command.includes('user-prompt-submit.mjs'))
  );
}

export function buildClaudeUserPromptSubmitGroup(
  scriptPath: string
): HookMatcherGroup {
  return {
    matcher: '',
    hooks: [
      {
        type: 'command',
        command: `node "${scriptPath}"`,
        timeout: 10,
      },
    ],
  };
}

export function installClaudeCodeIntegration(
  options: InstallClaudeCodeOptions = {}
): ClaudeCodeInstallResult {
  const scope: ClaudeCodeInstallScope = options.scope ?? 'user';
  const mode: ClaudeCodeInstallMode = options.mode ?? 'settings';
  const sourceDir = resolveSourceClaudePluginDir(options.sourcePluginDir);
  const scriptSrc = join(sourceDir, 'scripts', 'user-prompt-submit.mjs');

  if (!existsSync(scriptSrc)) {
    return {
      ok: false,
      mode,
      scope,
      targetPath: sourceDir,
      centralConfigInitialized: false,
      message: `Missing compiled hook script at ${scriptSrc}. Run "npm run build:claude-code" first.`,
    };
  }

  const cfgMgr = new ConfigManager({
    globalConfigPath: options.slopGlobalConfigPath,
  });
  let centralConfigInitialized = false;
  if (!existsSync(cfgMgr.getGlobalConfigPath())) {
    atomicWriteJson(
      cfgMgr.getGlobalConfigPath(),
      createDefaultRuntimeConfig(),
      0o600
    );
    centralConfigInitialized = true;
  }

  if (mode === 'plugin') {
    const targetDir = resolveClaudePluginTargetDir(options);
    mkdirSync(join(targetDir, '.claude-plugin'), {
      recursive: true,
      mode: 0o700,
    });
    mkdirSync(join(targetDir, 'hooks'), { recursive: true, mode: 0o700 });
    mkdirSync(join(targetDir, 'scripts'), { recursive: true, mode: 0o700 });

    const manifestSrc = join(sourceDir, '.claude-plugin', 'plugin.json');
    const hooksSrc = join(sourceDir, 'hooks', 'hooks.json');
    const readmeSrc = join(sourceDir, 'README.md');

    if (existsSync(manifestSrc)) {
      copyFileSync(manifestSrc, join(targetDir, '.claude-plugin', 'plugin.json'));
    }
    if (existsSync(hooksSrc)) {
      copyFileSync(hooksSrc, join(targetDir, 'hooks', 'hooks.json'));
    }
    if (existsSync(readmeSrc)) {
      copyFileSync(readmeSrc, join(targetDir, 'README.md'));
    }
    copyFileSync(scriptSrc, join(targetDir, 'scripts', 'user-prompt-submit.mjs'));

    return {
      ok: true,
      mode,
      scope,
      targetPath: targetDir,
      centralConfigInitialized,
      message: `Installed Claude Code plugin bundle to ${targetDir}`,
    };
  }

  // Default: non-destructive UserPromptSubmit hook registration in settings.json
  const settingsPath = resolveClaudeSettingsPath(options);
  let backupPath: string | undefined;
  if (existsSync(settingsPath)) {
    backupPath = `${settingsPath}.bak.${Date.now()}`;
    writeFileSync(backupPath, readFileSync(settingsPath, 'utf8'), {
      encoding: 'utf8',
    });
  }

  const settings = readSettingsObject(settingsPath);
  const existingHooks =
    settings.hooks &&
    typeof settings.hooks === 'object' &&
    !Array.isArray(settings.hooks)
      ? (settings.hooks as Record<string, unknown>)
      : {};

  const currentGroups = Array.isArray(existingHooks.UserPromptSubmit)
    ? (existingHooks.UserPromptSubmit as HookMatcherGroup[])
    : [];

  const cleanedGroups = currentGroups.filter((g) => !isSlopHookGroup(g));
  cleanedGroups.push(buildClaudeUserPromptSubmitGroup(scriptSrc));

  settings.hooks = {
    ...existingHooks,
    UserPromptSubmit: cleanedGroups,
  };

  mkdirSync(dirname(settingsPath), { recursive: true, mode: 0o700 });
  atomicWriteJson(settingsPath, settings, 0o600);

  return {
    ok: true,
    mode,
    scope,
    targetPath: settingsPath,
    backupPath,
    centralConfigInitialized,
    message: `Registered Slop Prompter UserPromptSubmit hook in ${settingsPath}`,
  };
}

export function setClaudeCodeHookEnabled(
  enabled: boolean,
  options: InstallClaudeCodeOptions = {}
): { ok: boolean; configPath: string; message: string } {
  const cfgMgr = new ConfigManager({
    globalConfigPath: options.slopGlobalConfigPath,
  });
  cfgMgr.update(
    {
      platforms: {
        'claude-code': { enabled },
      },
    },
    { persistGlobal: true }
  );

  return {
    ok: true,
    configPath: cfgMgr.getGlobalConfigPath(),
    message: `${enabled ? 'Enabled' : 'Disabled'} Claude Code integration in ${cfgMgr.getGlobalConfigPath()}.`,
  };
}

export function uninstallClaudeCodeIntegration(
  options: InstallClaudeCodeOptions = {}
): { ok: boolean; removed: string[]; message: string } {
  const removed: string[] = [];

  const settingsPath = resolveClaudeSettingsPath(options);
  if (existsSync(settingsPath)) {
    const settings = readSettingsObject(settingsPath);
    if (
      settings.hooks &&
      typeof settings.hooks === 'object' &&
      !Array.isArray(settings.hooks)
    ) {
      const hooksObj = settings.hooks as Record<string, unknown>;
      if (Array.isArray(hooksObj.UserPromptSubmit)) {
        const before = hooksObj.UserPromptSubmit as HookMatcherGroup[];
        const after = before.filter((g) => !isSlopHookGroup(g));
        if (after.length !== before.length) {
          if (after.length === 0) {
            delete hooksObj.UserPromptSubmit;
          } else {
            hooksObj.UserPromptSubmit = after;
          }
          if (Object.keys(hooksObj).length === 0) {
            delete settings.hooks;
          }
          atomicWriteJson(settingsPath, settings, 0o600);
          removed.push(`${settingsPath}#UserPromptSubmit`);
        }
      }
    }
  }

  const pluginDir = resolveClaudePluginTargetDir(options);
  if (existsSync(pluginDir)) {
    rmSync(pluginDir, { recursive: true, force: true });
    removed.push(pluginDir);
  }

  return {
    ok: true,
    removed,
    message:
      removed.length > 0
        ? `Removed Slop Prompter Claude Code integration: ${removed.join(', ')}`
        : 'No Slop Prompter Claude Code entries found.',
  };
}

export function inspectClaudeCodeInstallation(
  options: InstallClaudeCodeOptions = {}
): ClaudeCodeInstallStatus {
  const settingsPath = resolveClaudeSettingsPath(options);
  const pluginTargetDir = resolveClaudePluginTargetDir(options);

  let settingsHookPresent = false;
  if (existsSync(settingsPath)) {
    try {
      const settings = readSettingsObject(settingsPath);
      const hooksObj = settings.hooks as
        | Record<string, unknown>
        | undefined;
      if (hooksObj && Array.isArray(hooksObj.UserPromptSubmit)) {
        settingsHookPresent = (
          hooksObj.UserPromptSubmit as HookMatcherGroup[]
        ).some(isSlopHookGroup);
      }
    } catch {
      settingsHookPresent = false;
    }
  }

  const pluginDirInstalled =
    existsSync(join(pluginTargetDir, '.claude-plugin', 'plugin.json')) &&
    existsSync(join(pluginTargetDir, 'hooks', 'hooks.json')) &&
    existsSync(join(pluginTargetDir, 'scripts', 'user-prompt-submit.mjs'));

  const cfgMgr = new ConfigManager({
    globalConfigPath: options.slopGlobalConfigPath,
  });
  const loaded = cfgMgr.load(options.workspaceRoot);

  return {
    settingsHookPresent,
    settingsPath,
    pluginDirInstalled,
    pluginTargetDir,
    centralConfigPath: cfgMgr.getGlobalConfigPath(),
    centralConfigExists: existsSync(cfgMgr.getGlobalConfigPath()),
    centralEnabled: loaded.config.enabled,
    platformEnabled: loaded.config.platforms['claude-code']?.enabled ?? true,
  };
}
