import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SlopPrompterRuntime } from '../../runtime/runtimeCore';
import { executeCodexHook } from './adapter';
import {
  inspectCodexInstallation,
  resolveSourceCodexDir,
  type CodexInstallStatus,
  type InstallCodexOptions,
} from './installer';

export interface CodexDiagnosticCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface CodexDiagnosticReport {
  ok: boolean;
  installation: CodexInstallStatus;
  checks: CodexDiagnosticCheck[];
}

export async function runCodexDiagnostics(
  options: InstallCodexOptions = {}
): Promise<CodexDiagnosticReport> {
  const checks: CodexDiagnosticCheck[] = [];
  const sourceDir = resolveSourceCodexDir(options.sourcePluginDir);
  const installation = inspectCodexInstallation(options);

  const pluginPath = join(sourceDir, 'plugin.json');
  const scriptPath = join(sourceDir, 'scripts', 'user-prompt-submit.mjs');

  let manifestOk = false;
  if (existsSync(pluginPath)) {
    try {
      const manifest = JSON.parse(readFileSync(pluginPath, 'utf8')) as {
        name?: string;
      };
      manifestOk = Boolean(manifest.name);
    } catch {
      manifestOk = false;
    }
  }

  checks.push({
    name: 'Codex Package Manifest',
    passed: manifestOk,
    detail: manifestOk
      ? `Valid plugin.json at ${sourceDir}`
      : `Missing or invalid plugin.json at ${sourceDir}`,
  });

  const scriptExists = existsSync(scriptPath);
  checks.push({
    name: 'Bundled UserPromptSubmit Script',
    passed: scriptExists,
    detail: scriptExists
      ? `Found ${scriptPath}`
      : `Missing ${scriptPath} (run "npm run build:codex")`,
  });

  checks.push({
    name: 'Codex hooks.json Registration',
    passed: installation.hooksEntryPresent,
    detail: installation.hooksEntryPresent
      ? `UserPromptSubmit hook registered at ${installation.hooksJsonPath} (note: run /hooks in Codex to trust)`
      : `No Slop Prompter hook entry found at ${installation.hooksJsonPath}`,
  });

  const runtime = new SlopPrompterRuntime({
    globalConfigPath: options.slopGlobalConfigPath,
  });

  const dryRun = await executeCodexHook(
    JSON.stringify({
      session_id: 'diag-cx-1',
      hook_event_name: 'UserPromptSubmit',
      cwd: options.workspaceRoot,
      prompt: 'fix auth bug without modifying database schema',
    }),
    { useSessionState: false },
    runtime
  );

  const validSchema =
    dryRun.output.hookSpecificOutput?.hookEventName === 'UserPromptSubmit' &&
    typeof dryRun.output.hookSpecificOutput.additionalContext === 'string' &&
    dryRun.output.hookSpecificOutput.additionalContext.includes(
      'Slop Prompter Guidance:'
    );

  checks.push({
    name: 'UserPromptSubmit Compact Spec Schema Dry-Run',
    passed: validSchema,
    detail: validSchema
      ? `Generated valid hookSpecificOutput.additionalContext (${dryRun.response?.enhancedGuidance.charCount ?? 0} chars)`
      : 'Dry-run did not produce expected UserPromptSubmit output.',
  });

  const malformed = await executeCodexHook('{ invalid', {
    useSessionState: false,
  });
  const failOpenOk =
    malformed.source === 'fail_open' &&
    Object.keys(malformed.output).length === 0;

  checks.push({
    name: 'Fail-Open Recovery Check',
    passed: failOpenOk,
    detail: failOpenOk
      ? 'Malformed stdin safely recovered with empty {} output (exit 0).'
      : 'Fail-open recovery did not return empty {}.',
  });

  return {
    ok: checks.every((c) => c.passed),
    installation,
    checks,
  };
}
