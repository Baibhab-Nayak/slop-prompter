import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SlopPrompterRuntime } from '../../runtime/runtimeCore';
import { executeClaudeCodeHook } from './adapter';
import {
  inspectClaudeCodeInstallation,
  resolveSourceClaudePluginDir,
  type ClaudeCodeInstallStatus,
  type InstallClaudeCodeOptions,
} from './installer';

export interface ClaudeCodeDiagnosticCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ClaudeCodeDiagnosticReport {
  ok: boolean;
  installation: ClaudeCodeInstallStatus;
  checks: ClaudeCodeDiagnosticCheck[];
}

export async function runClaudeCodeDiagnostics(
  options: InstallClaudeCodeOptions = {}
): Promise<ClaudeCodeDiagnosticReport> {
  const checks: ClaudeCodeDiagnosticCheck[] = [];
  const sourceDir = resolveSourceClaudePluginDir(options.sourcePluginDir);
  const installation = inspectClaudeCodeInstallation(options);

  const manifestPath = join(sourceDir, '.claude-plugin', 'plugin.json');
  const hooksPath = join(sourceDir, 'hooks', 'hooks.json');
  const scriptPath = join(sourceDir, 'scripts', 'user-prompt-submit.mjs');

  let pluginStructureOk = false;
  if (existsSync(manifestPath) && existsSync(hooksPath)) {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        name?: string;
        version?: string;
      };
      const hooks = JSON.parse(readFileSync(hooksPath, 'utf8')) as {
        hooks?: {
          UserPromptSubmit?: Array<{
            hooks?: Array<{ type?: string; command?: string }>;
          }>;
        };
      };
      const groups = hooks.hooks?.UserPromptSubmit;
      pluginStructureOk =
        Boolean(manifest.name && manifest.version) &&
        Array.isArray(groups) &&
        groups.length > 0 &&
        Boolean(groups[0].hooks?.[0]?.command?.includes('${CLAUDE_PLUGIN_ROOT}'));
    } catch {
      pluginStructureOk = false;
    }
  }

  checks.push({
    name: 'Plugin Manifest & hooks/hooks.json',
    passed: pluginStructureOk,
    detail: pluginStructureOk
      ? `Valid .claude-plugin/plugin.json and ${'${CLAUDE_PLUGIN_ROOT}'}-scoped UserPromptSubmit hook at ${sourceDir}`
      : `Invalid or incomplete Claude Code plugin layout at ${sourceDir}`,
  });

  const scriptExists = existsSync(scriptPath);
  checks.push({
    name: 'Bundled UserPromptSubmit Script',
    passed: scriptExists,
    detail: scriptExists
      ? `Found ${scriptPath}`
      : `Missing ${scriptPath} (run "npm run build:claude-code")`,
  });

  const installed =
    installation.settingsHookPresent || installation.pluginDirInstalled;
  checks.push({
    name: 'Claude Code Installation Target',
    passed: installed,
    detail: installed
      ? installation.settingsHookPresent
        ? `UserPromptSubmit hook active in ${installation.settingsPath}`
        : `Plugin installed at ${installation.pluginTargetDir}`
      : 'Not installed in target settings.json or plugin directory yet.',
  });

  const runtime = new SlopPrompterRuntime({
    globalConfigPath: options.slopGlobalConfigPath,
  });

  const dryRun = await executeClaudeCodeHook(
    JSON.stringify({
      session_id: 'diag-cc-1',
      hook_event_name: 'UserPromptSubmit',
      cwd: options.workspaceRoot,
      prompt: 'add dark mode but dont change the existing layout',
    }),
    { useSessionState: false },
    runtime
  );

  const validSchema =
    dryRun.output.hookSpecificOutput?.hookEventName === 'UserPromptSubmit' &&
    typeof dryRun.output.hookSpecificOutput.additionalContext === 'string' &&
    dryRun.output.hookSpecificOutput.additionalContext.includes(
      '[Slop Prompter Context]'
    );

  checks.push({
    name: 'UserPromptSubmit Nested Schema & Factual Phrasing',
    passed: validSchema,
    detail: validSchema
      ? `Generated valid hookSpecificOutput.additionalContext (${dryRun.response?.enhancedGuidance.charCount ?? 0} chars)`
      : 'Dry-run output did not match official hookSpecificOutput schema.',
  });

  const malformed = await executeClaudeCodeHook('{ broken', {
    useSessionState: false,
  });
  const failOpenOk =
    malformed.source === 'fail_open' &&
    Object.keys(malformed.output).length === 0;

  checks.push({
    name: 'Fail-Open Recovery Check',
    passed: failOpenOk,
    detail: failOpenOk
      ? 'Malformed stdin safely recovered with empty {} output.'
      : 'Fail-open recovery did not return empty {}.',
  });

  return {
    ok: checks.every((c) => c.passed),
    installation,
    checks,
  };
}
