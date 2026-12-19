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

export type AntigravityInstallScope = 'global' | 'workspace';
export type AntigravityInstallMode = 'plugin' | 'hooks';

export interface InstallAntigravityOptions {
  scope?: AntigravityInstallScope;
  mode?: AntigravityInstallMode;
  workspaceRoot?: string;
  /** Override Antigravity config root (primarily for tests, defaults to ~/.gemini/config) */
  antigravityConfigRoot?: string;
  /** Override Slop Prompter global config path (primarily for tests) */
  slopGlobalConfigPath?: string;
  /** Path to source integrations/antigravity bundle */
  sourcePluginDir?: string;
}

export interface AntigravityInstallStatus {
  pluginInstalled: boolean;
  pluginDir: string;
  hooksEntryPresent: boolean;
  hooksEnabled: boolean;
  hooksJsonPath: string;
  centralConfigPath: string;
  centralConfigExists: boolean;
  centralEnabled: boolean;
  platformEnabled: boolean;
}

export interface AntigravityInstallResult {
  ok: boolean;
  mode: AntigravityInstallMode;
  scope: AntigravityInstallScope;
  targetPath: string;
  backupPath?: string;
  centralConfigInitialized: boolean;
  message: string;
}

const HOOK_KEY = 'slop-prompter';

export function resolveAntigravityRoot(
  options: Pick<
    InstallAntigravityOptions,
    'scope' | 'workspaceRoot' | 'antigravityConfigRoot'
  >
): string {
  if (options.scope === 'workspace') {
    const ws = resolve(options.workspaceRoot ?? process.cwd());
    return join(ws, '.agents');
  }
  return (
    options.antigravityConfigRoot ?? join(homedir(), '.gemini', 'config')
  );
}

export function resolveSourcePluginDir(custom?: string): string {
  if (custom) return resolve(custom);
  return resolve(process.cwd(), 'integrations', 'antigravity');
}

function readHooksObject(hooksPath: string): Record<string, unknown> {
  if (!existsSync(hooksPath)) return {};
  const raw = readFileSync(hooksPath, 'utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid JSON object in ${hooksPath}`);
  }
  return parsed as Record<string, unknown>;
}

export function buildAntigravityHookEntry(commandPath: string): {
  enabled: boolean;
  PreInvocation: Array<{ type: 'command'; command: string; timeout: number }>;
} {
  return {
    enabled: true,
    PreInvocation: [
      {
        type: 'command',
        command: `node "${commandPath}"`,
        timeout: 10,
      },
    ],
  };
}

export function installAntigravityIntegration(
  options: InstallAntigravityOptions = {}
): AntigravityInstallResult {
  const scope: AntigravityInstallScope = options.scope ?? 'global';
  const mode: AntigravityInstallMode = options.mode ?? 'plugin';
  const root = resolveAntigravityRoot(options);
  const sourcePluginDir = resolveSourcePluginDir(options.sourcePluginDir);

  const scriptSrc = join(sourcePluginDir, 'scripts', 'pre-invocation.mjs');
  if (!existsSync(scriptSrc)) {
    return {
      ok: false,
      mode,
      scope,
      targetPath: root,
      centralConfigInitialized: false,
      message: `Missing bundled hook script at ${scriptSrc}. Run "npm run build:antigravity" first.`,
    };
  }

  // Ensure centralized Slop Prompter config exists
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
    const targetPluginDir = join(root, 'plugins', HOOK_KEY);
    const targetScriptsDir = join(targetPluginDir, 'scripts');
    const targetRulesDir = join(targetPluginDir, 'rules');

    mkdirSync(targetScriptsDir, { recursive: true, mode: 0o700 });
    mkdirSync(targetRulesDir, { recursive: true, mode: 0o700 });

    for (const fileName of ['plugin.json', 'hooks.json', 'README.md']) {
      const src = join(sourcePluginDir, fileName);
      if (existsSync(src)) {
        copyFileSync(src, join(targetPluginDir, fileName));
      }
    }
    copyFileSync(scriptSrc, join(targetScriptsDir, 'pre-invocation.mjs'));

    const agentsRuleSrc = join(sourcePluginDir, 'rules', 'AGENTS.md');
    if (existsSync(agentsRuleSrc)) {
      copyFileSync(agentsRuleSrc, join(targetRulesDir, 'AGENTS.md'));
    }

    return {
      ok: true,
      mode,
      scope,
      targetPath: targetPluginDir,
      centralConfigInitialized,
      message: `Installed Slop Prompter Antigravity plugin to ${targetPluginDir}`,
    };
  }

  // Mode: 'hooks' — non-destructive merge into hooks.json
  const hooksJsonPath = join(root, 'hooks.json');
  let backupPath: string | undefined;
  if (existsSync(hooksJsonPath)) {
    backupPath = `${hooksJsonPath}.bak.${Date.now()}`;
    writeFileSync(backupPath, readFileSync(hooksJsonPath, 'utf8'), {
      encoding: 'utf8',
    });
  }

  const hooksObj = readHooksObject(hooksJsonPath);
  hooksObj[HOOK_KEY] = buildAntigravityHookEntry(scriptSrc);
  mkdirSync(dirname(hooksJsonPath), { recursive: true, mode: 0o700 });
  atomicWriteJson(hooksJsonPath, hooksObj, 0o600);

  return {
    ok: true,
    mode,
    scope,
    targetPath: hooksJsonPath,
    backupPath,
    centralConfigInitialized,
    message: `Registered Slop Prompter PreInvocation hook in ${hooksJsonPath}`,
  };
}

export function setAntigravityHookEnabled(
  enabled: boolean,
  options: InstallAntigravityOptions = {}
): { ok: boolean; updatedPaths: string[]; message: string } {
  const scope: AntigravityInstallScope = options.scope ?? 'global';
  const root = resolveAntigravityRoot(options);
  const updatedPaths: string[] = [];

  // Update centralized Slop Prompter config for Antigravity
  const cfgMgr = new ConfigManager({
    globalConfigPath: options.slopGlobalConfigPath,
  });
  cfgMgr.update(
    {
      platforms: {
        antigravity: { enabled },
      },
    },
    { persistGlobal: true }
  );
  updatedPaths.push(cfgMgr.getGlobalConfigPath());

  // Also flip hooks.json enabled flags if present
  for (const hooksFile of [
    join(root, 'hooks.json'),
    join(root, 'plugins', HOOK_KEY, 'hooks.json'),
  ]) {
    if (!existsSync(hooksFile)) continue;
    try {
      const obj = readHooksObject(hooksFile);
      const entry = obj[HOOK_KEY];
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        (entry as Record<string, unknown>).enabled = enabled;
        atomicWriteJson(hooksFile, obj, 0o600);
        updatedPaths.push(hooksFile);
      }
    } catch {
      // Keep centralized config toggle working even if a hooks file was hand-edited
    }
  }

  return {
    ok: true,
    updatedPaths,
    message: `${enabled ? 'Enabled' : 'Disabled'} Antigravity integration (${scope} scope).`,
  };
}

export function uninstallAntigravityIntegration(
  options: InstallAntigravityOptions = {}
): { ok: boolean; removed: string[]; message: string } {
  const scope: AntigravityInstallScope = options.scope ?? 'global';
  const root = resolveAntigravityRoot(options);
  const removed: string[] = [];

  const pluginDir = join(root, 'plugins', HOOK_KEY);
  if (existsSync(pluginDir)) {
    rmSync(pluginDir, { recursive: true, force: true });
    removed.push(pluginDir);
  }

  const hooksJsonPath = join(root, 'hooks.json');
  if (existsSync(hooksJsonPath)) {
    const obj = readHooksObject(hooksJsonPath);
    if (HOOK_KEY in obj) {
      delete obj[HOOK_KEY];
      atomicWriteJson(hooksJsonPath, obj, 0o600);
      removed.push(`${hooksJsonPath}#${HOOK_KEY}`);
    }
  }

  return {
    ok: true,
    removed,
    message:
      removed.length > 0
        ? `Uninstalled Slop Prompter Antigravity integration (${scope}): ${removed.join(', ')}`
        : `No Slop Prompter Antigravity installation found under ${root}.`,
  };
}

export function inspectAntigravityInstallation(
  options: InstallAntigravityOptions = {}
): AntigravityInstallStatus {
  const root = resolveAntigravityRoot(options);
  const pluginDir = join(root, 'plugins', HOOK_KEY);
  const pluginHooksPath = join(pluginDir, 'hooks.json');
  const hooksJsonPath = join(root, 'hooks.json');

  const pluginInstalled =
    existsSync(join(pluginDir, 'plugin.json')) &&
    existsSync(pluginHooksPath) &&
    existsSync(join(pluginDir, 'scripts', 'pre-invocation.mjs'));

  let hooksEntryPresent = false;
  let hooksEnabled = false;
  for (const candidate of [pluginHooksPath, hooksJsonPath]) {
    if (!existsSync(candidate)) continue;
    try {
      const obj = readHooksObject(candidate);
      const entry = obj[HOOK_KEY];
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        hooksEntryPresent = true;
        if ((entry as { enabled?: boolean }).enabled !== false) {
          hooksEnabled = true;
        }
      }
    } catch {
      // Ignore parse failure during inspection
    }
  }

  const cfgMgr = new ConfigManager({
    globalConfigPath: options.slopGlobalConfigPath,
  });
  const loaded = cfgMgr.load(options.workspaceRoot);

  return {
    pluginInstalled,
    pluginDir,
    hooksEntryPresent,
    hooksEnabled,
    hooksJsonPath,
    centralConfigPath: cfgMgr.getGlobalConfigPath(),
    centralConfigExists: existsSync(cfgMgr.getGlobalConfigPath()),
    centralEnabled: loaded.config.enabled,
    platformEnabled: loaded.config.platforms.antigravity?.enabled ?? true,
  };
}
