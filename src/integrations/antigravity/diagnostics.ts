import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SlopPrompterRuntime } from '../../runtime/runtimeCore';
import { executeAntigravityHook } from './adapter';
import {
  inspectAntigravityInstallation,
  resolveSourcePluginDir,
  type AntigravityInstallStatus,
  type InstallAntigravityOptions,
} from './installer';

export interface DiagnosticCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface AntigravityDiagnosticReport {
  ok: boolean;
  installation: AntigravityInstallStatus;
  checks: DiagnosticCheck[];
}

export async function runAntigravityDiagnostics(
  options: InstallAntigravityOptions = {}
): Promise<AntigravityDiagnosticReport> {
  const checks: DiagnosticCheck[] = [];
  const sourceDir = resolveSourcePluginDir(options.sourcePluginDir);
  const installation = inspectAntigravityInstallation(options);

  // 1. Source plugin manifest & script verification
  const pluginJsonPath = join(sourceDir, 'plugin.json');
  const hooksJsonPath = join(sourceDir, 'hooks.json');
  const scriptPath = join(sourceDir, 'scripts', 'pre-invocation.mjs');

  let manifestOk = false;
  if (existsSync(pluginJsonPath) && existsSync(hooksJsonPath)) {
    try {
      const manifest = JSON.parse(readFileSync(pluginJsonPath, 'utf8')) as {
        name?: string;
      };
      const hooks = JSON.parse(readFileSync(hooksJsonPath, 'utf8')) as Record<
        string,
        { PreInvocation?: unknown[] }
      >;
      manifestOk =
        Boolean(manifest.name) &&
        Array.isArray(hooks['slop-prompter']?.PreInvocation);
    } catch {
      manifestOk = false;
    }
  }

  checks.push({
    name: 'Plugin Manifest & hooks.json',
    passed: manifestOk,
    detail: manifestOk
      ? `Valid plugin.json and root hooks.json at ${sourceDir}`
      : `Missing or invalid plugin.json / hooks.json at ${sourceDir}`,
  });

  const scriptExists = existsSync(scriptPath);
  checks.push({
    name: 'Bundled PreInvocation Script',
    passed: scriptExists,
    detail: scriptExists
      ? `Found ${scriptPath}`
      : `Missing ${scriptPath} (run "npm run build:antigravity")`,
  });

  // 2. Installation status check (informational / warns if neither plugin nor hooks merged)
  const installed = installation.pluginInstalled || installation.hooksEntryPresent;
  checks.push({
    name: 'Antigravity Installation Target',
    passed: installed,
    detail: installed
      ? installation.pluginInstalled
        ? `Installed as plugin at ${installation.pluginDir}`
        : `Hook registered in ${installation.hooksJsonPath}`
      : `Not installed in target root yet (${installation.pluginDir})`,
  });

  // 3. Dry-run hook simulation + strict protojson contract check + turn gating
  const runtime = new SlopPrompterRuntime({
    globalConfigPath: options.slopGlobalConfigPath,
  });

  const initialTurn = await executeAntigravityHook(
    JSON.stringify({
      conversationId: 'diag-conv-1',
      hookEventName: 'PreInvocation',
      invocationNum: 0,
      lastUserInput: 'fix the navbar bug without changing anything else',
      cwd: options.workspaceRoot,
    }),
    { useScratchState: false },
    runtime
  );

  const schemaKeys = Object.keys(initialTurn.output).sort();
  const validProtojson =
    schemaKeys.length === 2 &&
    schemaKeys[0] === 'injectSteps' &&
    schemaKeys[1] === 'terminationBehavior' &&
    Array.isArray(initialTurn.output.injectSteps) &&
    initialTurn.output.injectSteps.length === 1;

  checks.push({
    name: 'Strict Protojson Context Injection Dry-Run',
    passed: validProtojson,
    detail: validProtojson
      ? `Generated valid PreInvocationHookResult (${initialTurn.response?.enhancedGuidance.charCount ?? 0} chars)`
      : 'Dry-run did not produce expected strict PreInvocationHookResult JSON.',
  });

  const followUpTurn = await executeAntigravityHook(
    JSON.stringify({
      conversationId: 'diag-conv-1',
      hookEventName: 'PreInvocation',
      invocationNum: 1,
      lastUserInput: 'fix the navbar bug without changing anything else',
    }),
    { useScratchState: false },
    runtime
  );

  const gatingOk =
    followUpTurn.source === 'gated_or_skipped' &&
    followUpTurn.output.injectSteps.length === 0;
  checks.push({
    name: 'Per-Turn Debounce Gate (invocationNum > 0)',
    passed: gatingOk,
    detail: gatingOk
      ? 'Secondary model calls cleanly skipped with empty injectSteps.'
      : 'Failed to skip non-initial invocationNum.',
  });

  const failOpen = await executeAntigravityHook(
    '{ invalid json',
    { useScratchState: false },
    runtime
  );
  const failOpenOk =
    failOpen.source === 'fail_open' &&
    failOpen.output.injectSteps.length === 0 &&
    failOpen.output.terminationBehavior === '';
  checks.push({
    name: 'Fail-Open Malformed Payload Check',
    passed: failOpenOk,
    detail: failOpenOk
      ? 'Malformed stdin safely recovered with empty valid protojson.'
      : 'Fail-open recovery did not return clean empty output.',
  });

  return {
    ok: checks.every((c) => c.passed),
    installation,
    checks,
  };
}
