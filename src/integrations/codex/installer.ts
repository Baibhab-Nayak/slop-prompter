import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ConfigManager, atomicWriteJson } from '../../config/configManager';
import { createDefaultRuntimeConfig } from '../../config/defaults';

export type CodexInstallScope = 'user' | 'project';

export interface InstallCodexOptions {
  scope?: CodexInstallScope;
  workspaceRoot?: string;
  /** Override $CODEX_HOME / ~/.codex (primarily for tests) */
  codexHomeDir?: string;
  /** Override centralized ~/.slop-prompter/config.json */
  slopGlobalConfigPath?: string;
  /** Override source integrations/codex path */
  sourcePluginDir?: string;
  /** Also write/remove optional AGENTS.md static preference snippet */
  withAgentsMd?: boolean;
}

export interface CodexInstallStatus {
  hooksEntryPresent: boolean;
  hooksJsonPath: string;
  agentsMdPresent: boolean;
  agentsMdSnippetInstalled: boolean;
  centralConfigPath: string;
  centralConfigExists: boolean;
  centralEnabled: boolean;
  platformEnabled: boolean;
  requiresTrustReview: boolean;
}

export interface CodexInstallResult {
  ok: boolean;
  scope: CodexInstallScope;
  hooksJsonPath: string;
  backupPath?: string;
  agentsMdPath?: string;
  centralConfigInitialized: boolean;
  manualStepsRequired: string[];
  message: string;
}

const SLOP_COMMAND_MARKER = 'slop-prompter';
const AGENTS_START_MARKER = '<!-- slop-prompter:start -->';
const AGENTS_END_MARKER = '<!-- slop-prompter:end -->';

interface CodexHookGroup {
  matcher?: string;
  hooks?: Array<{
    type?: string;
    command?: string;
    timeout?: number;
    statusMessage?: string;
  }>;
}

export function resolveCodexHooksPath(
  options: Pick<InstallCodexOptions, 'scope' | 'workspaceRoot' | 'codexHomeDir'>
): string {
  const scope: CodexInstallScope = options.scope ?? 'user';
  if (scope === 'project') {
    const ws = resolve(options.workspaceRoot ?? process.cwd());
    return join(ws, '.codex', 'hooks.json');
  }
  const codexHome =
    options.codexHomeDir ??
    process.env.CODEX_HOME ??
    join(homedir(), '.codex');
  return join(codexHome, 'hooks.json');
}

export function resolveSourceCodexDir(custom?: string): string {
  if (custom) return resolve(custom);
  return resolve(process.cwd(), 'integrations', 'codex');
}

function readHooksObject(filePath: string): Record<string, unknown> {
  if (!existsSync(filePath)) return {};
  const raw = readFileSync(filePath, 'utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid JSON object in ${filePath}`);
  }
  return parsed as Record<string, unknown>;
}

function isSlopCodexGroup(group: CodexHookGroup): boolean {
  if (!Array.isArray(group.hooks)) return false;
  return group.hooks.some(
    (h) =>
      typeof h.command === 'string' &&
      (h.command.includes(SLOP_COMMAND_MARKER) ||
        h.command.includes('integrations/codex/scripts/user-prompt-submit.mjs') ||
        h.command.includes('integrations\\codex\\scripts\\user-prompt-submit.mjs'))
  );
}

export function buildCodexUserPromptSubmitGroup(
  scriptPath: string
): CodexHookGroup {
  return {
    hooks: [
      {
        type: 'command',
        command: `node "${scriptPath}"`,
        timeout: 10,
        statusMessage: 'Slop Prompter analyzing prompt locally',
      },
    ],
  };
}

export function buildCodexAgentsSnippet(): string {
  return [
    AGENTS_START_MARKER,
    '## Slop Prompter Local Preferences',
    '- If a `Slop Prompter Guidance:` developer context block is present, use its explicit constraints and verification commands while following the user’s direct prompt.',
    '- Prioritize minimal, well-scoped edits; preserve existing architecture and public contracts; avoid unrelated refactoring or unrequested dependencies.',
    '- Run relevant verification checks after code changes and report modified paths accurately.',
    AGENTS_END_MARKER,
  ].join('\n');
}

export function upsertCodexAgentsMd(workspaceRoot: string): string {
  const agentsPath = join(resolve(workspaceRoot), 'AGENTS.md');
  const snippet = buildCodexAgentsSnippet();

  if (!existsSync(agentsPath)) {
    writeFileSync(agentsPath, `${snippet}\n`, { encoding: 'utf8' });
    return agentsPath;
  }

  const existing = readFileSync(agentsPath, 'utf8');
  const startIdx = existing.indexOf(AGENTS_START_MARKER);
  const endIdx = existing.indexOf(AGENTS_END_MARKER);

  let updated: string;
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    updated =
      existing.slice(0, startIdx) +
      snippet +
      existing.slice(endIdx + AGENTS_END_MARKER.length);
  } else {
    const trimmedEnd = existing.replace(/\s+$/, '');
    updated = trimmedEnd ? `${trimmedEnd}\n\n${snippet}\n` : `${snippet}\n`;
  }

  writeFileSync(agentsPath, updated, { encoding: 'utf8' });
  return agentsPath;
}

export function removeCodexAgentsMdSnippet(workspaceRoot: string): boolean {
  const agentsPath = join(resolve(workspaceRoot), 'AGENTS.md');
  if (!existsSync(agentsPath)) return false;

  const existing = readFileSync(agentsPath, 'utf8');
  const startIdx = existing.indexOf(AGENTS_START_MARKER);
  const endIdx = existing.indexOf(AGENTS_END_MARKER);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return false;

  const cleaned = (
    existing.slice(0, startIdx) +
    existing.slice(endIdx + AGENTS_END_MARKER.length)
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  writeFileSync(agentsPath, cleaned ? `${cleaned}\n` : '', { encoding: 'utf8' });
  return true;
}

export function installCodexIntegration(
  options: InstallCodexOptions = {}
): CodexInstallResult {
  const scope: CodexInstallScope = options.scope ?? 'user';
  const sourceDir = resolveSourceCodexDir(options.sourcePluginDir);
  const scriptSrc = join(sourceDir, 'scripts', 'user-prompt-submit.mjs');

  if (!existsSync(scriptSrc)) {
    return {
      ok: false,
      scope,
      hooksJsonPath: resolveCodexHooksPath(options),
      centralConfigInitialized: false,
      manualStepsRequired: [],
      message: `Missing compiled Codex hook script at ${scriptSrc}. Run "npm run build:codex" first.`,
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

  const hooksJsonPath = resolveCodexHooksPath(options);
  let backupPath: string | undefined;
  if (existsSync(hooksJsonPath)) {
    backupPath = `${hooksJsonPath}.bak.${Date.now()}`;
    writeFileSync(backupPath, readFileSync(hooksJsonPath, 'utf8'), {
      encoding: 'utf8',
    });
  }

  const rootObj = readHooksObject(hooksJsonPath);
  const existingHooks =
    rootObj.hooks &&
    typeof rootObj.hooks === 'object' &&
    !Array.isArray(rootObj.hooks)
      ? (rootObj.hooks as Record<string, unknown>)
      : {};

  const currentGroups = Array.isArray(existingHooks.UserPromptSubmit)
    ? (existingHooks.UserPromptSubmit as CodexHookGroup[])
    : [];

  const cleanedGroups = currentGroups.filter((g) => !isSlopCodexGroup(g));
  cleanedGroups.push(buildCodexUserPromptSubmitGroup(scriptSrc));

  rootObj.hooks = {
    ...existingHooks,
    UserPromptSubmit: cleanedGroups,
  };

  mkdirSync(dirname(hooksJsonPath), { recursive: true, mode: 0o700 });
  atomicWriteJson(hooksJsonPath, rootObj, 0o600);

  let agentsMdPath: string | undefined;
  if (options.withAgentsMd && options.workspaceRoot) {
    agentsMdPath = upsertCodexAgentsMd(options.workspaceRoot);
  }

  return {
    ok: true,
    scope,
    hooksJsonPath,
    backupPath,
    agentsMdPath,
    centralConfigInitialized,
    manualStepsRequired: [
      'Open Codex and run `/hooks` to review and cryptographically trust the newly added Slop Prompter `UserPromptSubmit` hook (Codex blocks untrusted local/project hooks until approved).',
      'If your Codex CLI version gates lifecycle hooks behind an experimental flag or enterprise `allow_managed_hooks_only` policy, ensure hooks are enabled in config.toml.',
    ],
    message: `Registered Slop Prompter UserPromptSubmit hook in ${hooksJsonPath}`,
  };
}

export function setCodexHookEnabled(
  enabled: boolean,
  options: InstallCodexOptions = {}
): { ok: boolean; configPath: string; message: string } {
  const cfgMgr = new ConfigManager({
    globalConfigPath: options.slopGlobalConfigPath,
  });
  cfgMgr.update(
    {
      platforms: {
        codex: { enabled },
      },
    },
    { persistGlobal: true }
  );

  return {
    ok: true,
    configPath: cfgMgr.getGlobalConfigPath(),
    message: `${enabled ? 'Enabled' : 'Disabled'} Codex integration in ${cfgMgr.getGlobalConfigPath()}.`,
  };
}

export function uninstallCodexIntegration(
  options: InstallCodexOptions = {}
): { ok: boolean; removed: string[]; message: string } {
  const removed: string[] = [];
  const hooksJsonPath = resolveCodexHooksPath(options);

  if (existsSync(hooksJsonPath)) {
    const rootObj = readHooksObject(hooksJsonPath);
    if (
      rootObj.hooks &&
      typeof rootObj.hooks === 'object' &&
      !Array.isArray(rootObj.hooks)
    ) {
      const hooksObj = rootObj.hooks as Record<string, unknown>;
      if (Array.isArray(hooksObj.UserPromptSubmit)) {
        const before = hooksObj.UserPromptSubmit as CodexHookGroup[];
        const after = before.filter((g) => !isSlopCodexGroup(g));
        if (after.length !== before.length) {
          if (after.length === 0) {
            delete hooksObj.UserPromptSubmit;
          } else {
            hooksObj.UserPromptSubmit = after;
          }
          if (Object.keys(hooksObj).length === 0) {
            delete rootObj.hooks;
          }
          atomicWriteJson(hooksJsonPath, rootObj, 0o600);
          removed.push(`${hooksJsonPath}#UserPromptSubmit`);
        }
      }
    }
  }

  if (options.workspaceRoot && removeCodexAgentsMdSnippet(options.workspaceRoot)) {
    removed.push(join(resolve(options.workspaceRoot), 'AGENTS.md#slop-prompter'));
  }

  return {
    ok: true,
    removed,
    message:
      removed.length > 0
        ? `Removed Slop Prompter Codex entries: ${removed.join(', ')}`
        : 'No Slop Prompter Codex entries found.',
  };
}

export function inspectCodexInstallation(
  options: InstallCodexOptions = {}
): CodexInstallStatus {
  const hooksJsonPath = resolveCodexHooksPath(options);
  let hooksEntryPresent = false;

  if (existsSync(hooksJsonPath)) {
    try {
      const rootObj = readHooksObject(hooksJsonPath);
      const hooksObj = rootObj.hooks as Record<string, unknown> | undefined;
      if (hooksObj && Array.isArray(hooksObj.UserPromptSubmit)) {
        hooksEntryPresent = (
          hooksObj.UserPromptSubmit as CodexHookGroup[]
        ).some(isSlopCodexGroup);
      }
    } catch {
      hooksEntryPresent = false;
    }
  }

  const agentsPath = options.workspaceRoot
    ? join(resolve(options.workspaceRoot), 'AGENTS.md')
    : '';
  const agentsMdPresent = Boolean(agentsPath && existsSync(agentsPath));
  const agentsMdSnippetInstalled = agentsMdPresent
    ? readFileSync(agentsPath, 'utf8').includes(AGENTS_START_MARKER)
    : false;

  const cfgMgr = new ConfigManager({
    globalConfigPath: options.slopGlobalConfigPath,
  });
  const loaded = cfgMgr.load(options.workspaceRoot);

  return {
    hooksEntryPresent,
    hooksJsonPath,
    agentsMdPresent,
    agentsMdSnippetInstalled,
    centralConfigPath: cfgMgr.getGlobalConfigPath(),
    centralConfigExists: existsSync(cfgMgr.getGlobalConfigPath()),
    centralEnabled: loaded.config.enabled,
    platformEnabled: loaded.config.platforms.codex?.enabled ?? true,
    requiresTrustReview: hooksEntryPresent,
  };
}
