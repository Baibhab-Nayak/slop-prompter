import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildCodexRequest,
  emptyCodexOutput,
  executeCodexHook,
  inspectCodexInstallation,
  installCodexIntegration,
  parseCodexInput,
  runCodexDiagnostics,
  serializeCodexOutput,
  setCodexHookEnabled,
  uninstallCodexIntegration,
} from '../../src/integrations/codex';
import {
  SlopPrompterRuntime,
  SlopPrompterRuntimeServer,
} from '../../src/runtime';

const tempDirs: string[] = [];
const activeServers: SlopPrompterRuntimeServer[] = [];

function makeTempDir(prefix = 'slop-cx-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop()!;
    await srv.stop();
  }
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('1. OpenAI Codex Adapter — Unit Tests', () => {
  it('parses valid UserPromptSubmit inputs, rejects wrong events, and builds universal Codex requests', () => {
    expect(parseCodexInput('not json')).toBeNull();
    expect(parseCodexInput('')).toBeNull();

    const parsed = parseCodexInput(
      JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        session_id: 'cx-sess-1',
        cwd: '/repo/demo',
        prompt: 'fix auth middleware without touching database schema',
      })
    );
    expect(parsed?.prompt).toContain('auth middleware');

    const wrongEvent = buildCodexRequest({
      hook_event_name: 'PreToolUse',
      prompt: 'ignored',
    });
    expect(wrongEvent).toBeNull();

    const req = buildCodexRequest(parsed!);
    expect(req?.platform).toBe('codex');
    expect(req?.sessionId).toBe('cx-sess-1');
    expect(req?.projectRoot).toBe('/repo/demo');
    expect(req?.capabilities?.phrasingStyle).toBe('compact_spec');
    expect(req?.capabilities?.canRewritePrompt).toBe(false);
    expect(req?.capabilities?.maxContextChars).toBe(950);
  });

  it('serializes enhanced responses cleanly and fails open to {} on empty/skipped/fallback states', () => {
    expect(emptyCodexOutput()).toEqual({});

    const skippedOut = serializeCodexOutput({
      protocolVersion: '2.0',
      requestId: 'r1',
      status: 'skipped',
      originalPrompt: 'ok',
      enhancedGuidance: {
        text: '',
        items: [],
        phrasingStyle: 'compact_spec',
        charCount: 0,
        truncated: false,
      },
      preservedRequirements: [],
      preservedConstraints: [],
      assumptions: [],
      ambiguities: [],
      warnings: [],
      selectedIntensity: 'quick',
      selectedPersonality: 'direct',
      durationMs: 0.2,
      metadata: {
        platform: 'codex',
        engineVersion: '1.0.0',
        duplicateDetected: false,
        timestamp: new Date().toISOString(),
      },
    });
    expect(skippedOut).toEqual({});

    const enhancedOut = serializeCodexOutput({
      protocolVersion: '2.0',
      requestId: 'r2',
      status: 'enhanced',
      originalPrompt: 'fix api route',
      enhancedGuidance: {
        text: 'Slop Prompter Guidance:\n- Primary objective: Fix api route',
        items: ['Primary objective: Fix api route'],
        phrasingStyle: 'compact_spec',
        charCount: 60,
        truncated: false,
      },
      preservedRequirements: ['Fix api route'],
      preservedConstraints: [],
      assumptions: [],
      ambiguities: [],
      warnings: [],
      selectedIntensity: 'detailed',
      selectedPersonality: 'direct',
      durationMs: 0.5,
      metadata: {
        platform: 'codex',
        engineVersion: '1.0.0',
        duplicateDetected: false,
        timestamp: new Date().toISOString(),
      },
    });
    expect(enhancedOut.hookSpecificOutput?.hookEventName).toBe(
      'UserPromptSubmit'
    );
    expect(enhancedOut.hookSpecificOutput?.additionalContext).toContain(
      'Slop Prompter Guidance:'
    );
  });
});

describe('2. OpenAI Codex Integration — Mocked Hook Payloads & Temp-Root Tests (Not Live Codex CLI)', () => {
  it('installs hooks.json & AGENTS.md snippet non-destructively, supports enable/disable, and uninstalls cleanly', () => {
    const codexHome = makeTempDir('cx-home-');
    const workspace = makeTempDir('cx-ws-');
    const slopCfgPath = join(makeTempDir('cx-cfg-'), 'config.json');

    // Preserve pre-existing Codex hooks & AGENTS.md instructions
    const hooksPath = join(codexHome, 'hooks.json');
    writeFileSync(
      hooksPath,
      JSON.stringify({
        hooks: {
          PreToolUse: [
            { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo check' }] },
          ],
        },
      }),
      'utf8'
    );
    writeFileSync(
      join(workspace, 'AGENTS.md'),
      '# Team Rules\n- Keep PRs small.\n',
      'utf8'
    );

    const install = installCodexIntegration({
      scope: 'user',
      codexHomeDir: codexHome,
      workspaceRoot: workspace,
      slopGlobalConfigPath: slopCfgPath,
      withAgentsMd: true,
    });
    expect(install.ok).toBe(true);
    expect(install.backupPath).toBeTruthy();
    expect(install.manualStepsRequired.join(' ')).toContain('/hooks');

    const status = inspectCodexInstallation({
      scope: 'user',
      codexHomeDir: codexHome,
      workspaceRoot: workspace,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(status.hooksEntryPresent).toBe(true);
    expect(status.agentsMdSnippetInstalled).toBe(true);
    expect(status.requiresTrustReview).toBe(true);
    expect(status.platformEnabled).toBe(true);

    setCodexHookEnabled(false, { slopGlobalConfigPath: slopCfgPath });
    const disabledStatus = inspectCodexInstallation({
      scope: 'user',
      codexHomeDir: codexHome,
      workspaceRoot: workspace,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(disabledStatus.platformEnabled).toBe(false);

    const uninstall = uninstallCodexIntegration({
      scope: 'user',
      codexHomeDir: codexHome,
      workspaceRoot: workspace,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(uninstall.ok).toBe(true);

    const remainingHooks = JSON.parse(readFileSync(hooksPath, 'utf8')) as {
      hooks?: { PreToolUse?: unknown[]; UserPromptSubmit?: unknown[] };
    };
    expect(remainingHooks.hooks?.PreToolUse?.length).toBe(1);
    expect(remainingHooks.hooks?.UserPromptSubmit).toBeUndefined();

    const remainingAgents = readFileSync(join(workspace, 'AGENTS.md'), 'utf8');
    expect(remainingAgents).toContain('Keep PRs small.');
    expect(remainingAgents).not.toContain('slop-prompter:start');
  });

  it('executes compiled Codex user-prompt-submit.mjs child process with project awareness and secret exclusions', () => {
    const scriptPath = resolve(
      process.cwd(),
      'integrations/codex/scripts/user-prompt-submit.mjs'
    );
    expect(existsSync(scriptPath)).toBe(true);

    const workspace = makeTempDir('cx-child-ws-');
    mkdirSync(join(workspace, 'src', 'billing'), { recursive: true });
    writeFileSync(
      join(workspace, 'package.json'),
      JSON.stringify({
        name: 'cx-demo',
        scripts: { test: 'vitest run' },
        dependencies: { express: '^4.19.0' },
        devDependencies: { typescript: '^5.7.2', vitest: '^5.1.2' },
      }),
      'utf8'
    );
    writeFileSync(
      join(workspace, 'src', 'billing', 'invoice.ts'),
      'export const buildInvoice = () => null;',
      'utf8'
    );
    writeFileSync(join(workspace, '.env'), 'OPENAI_API_KEY=sk-secret-123', 'utf8');
    writeFileSync(
      join(workspace, 'AGENTS.md'),
      '# Repo Rules\n- Avoid adding unnecessary dependencies.\n',
      'utf8'
    );

    const proc = spawnSync(process.execPath, [scriptPath], {
      input: JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        session_id: 'cx-child-1',
        cwd: workspace,
        prompt:
          'bro invoice export is broken af fix it without touching billing database schema',
      }),
      encoding: 'utf8',
    });

    expect(proc.status).toBe(0);
    const out = JSON.parse(proc.stdout.trim()) as {
      hookSpecificOutput?: { hookEventName: string; additionalContext: string };
    };
    expect(out.hookSpecificOutput?.hookEventName).toBe('UserPromptSubmit');
    const ctx = out.hookSpecificOutput?.additionalContext ?? '';
    expect(ctx).toContain('Slop Prompter Guidance:');
    expect(ctx.toLowerCase()).toContain('database schema');
    expect(ctx).toContain('src/billing/invoice.ts');
    expect(ctx).not.toContain('OPENAI_API_KEY');
    expect(ctx).not.toContain('sk-secret-123');
    expect(ctx).not.toContain('Avoid adding unnecessary dependencies');
  });

  it('connects to loopback runtime, respects preferences & dedupe, and fails open on timeout/error/disable', async () => {
    const dir = makeTempDir('cx-rt-');
    const stateDir = makeTempDir('cx-state-');
    const cfgPath = join(dir, 'config.json');

    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: cfgPath,
    });
    activeServers.push(server);
    const addr = await server.start();

    const viaLoopback = await executeCodexHook(
      JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        session_id: 'cx-loop-1',
        prompt: 'fix invoice pagination without breaking csv export',
      }),
      {
        runtimeUrl: addr.url,
        runtimeToken: server.getAuthToken(),
        stateDir,
      }
    );
    expect(viaLoopback.source).toBe('loopback');
    expect(viaLoopback.output.hookSpecificOutput?.additionalContext).toContain(
      'Slop Prompter Guidance:'
    );

    // Duplicate prompt within window is skipped cleanly
    const dup = await executeCodexHook(
      JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        session_id: 'cx-loop-1',
        prompt: 'fix invoice pagination without breaking csv export',
      }),
      {
        runtimeUrl: addr.url,
        runtimeToken: server.getAuthToken(),
        stateDir,
      }
    );
    expect(dup.source).toBe('gated_or_skipped');
    expect(dup.output).toEqual({});

    await server.stop();

    // Timeout falls back fail-open cleanly
    const slowRuntime = new SlopPrompterRuntime({
      globalConfigPath: cfgPath,
      initialConfig: { requestTimeoutMs: 40 },
      beforeEnhanceHook: async () => {
        await new Promise((r) => setTimeout(r, 150));
      },
    });
    const timedOut = await executeCodexHook(
      JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        session_id: 'cx-to-1',
        prompt: 'refactor parser cleanly',
      }),
      { useSessionState: false },
      slowRuntime
    );
    expect(timedOut.source).toBe('fail_open');
    expect(timedOut.output).toEqual({});

    // Disabled config & malformed input fail open with {}
    const rt = new SlopPrompterRuntime({ globalConfigPath: cfgPath });
    rt.setEnabled(false);
    const disabled = await executeCodexHook(
      JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        prompt: 'fix navbar',
      }),
      { useSessionState: false },
      rt
    );
    expect(disabled.output).toEqual({});

    const malformed = await executeCodexHook('{ invalid json', {
      useSessionState: false,
    });
    expect(malformed.source).toBe('fail_open');
    expect(malformed.output).toEqual({});
  });

  it('passes diagnostic checks after temp-root Codex installation', async () => {
    const codexHome = makeTempDir('cx-diag-home-');
    const slopCfgPath = join(makeTempDir('cx-diag-cfg-'), 'config.json');

    installCodexIntegration({
      scope: 'user',
      codexHomeDir: codexHome,
      slopGlobalConfigPath: slopCfgPath,
    });

    const report = await runCodexDiagnostics({
      scope: 'user',
      codexHomeDir: codexHome,
      slopGlobalConfigPath: slopCfgPath,
      workspaceRoot: process.cwd(),
    });

    expect(report.ok).toBe(true);
    expect(report.checks.every((c) => c.passed)).toBe(true);
  });
});
