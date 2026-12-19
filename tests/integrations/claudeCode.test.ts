import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  emptyClaudeCodeOutput,
  executeClaudeCodeHook,
  inspectClaudeCodeInstallation,
  installClaudeCodeIntegration,
  parseClaudeCodeInput,
  runClaudeCodeDiagnostics,
  setClaudeCodeHookEnabled,
  uninstallClaudeCodeIntegration,
} from '../../src/integrations/claude-code';
import {
  SlopPrompterRuntime,
  SlopPrompterRuntimeServer,
} from '../../src/runtime';

const tempDirs: string[] = [];
const activeServers: SlopPrompterRuntimeServer[] = [];

function makeTempDir(prefix = 'slop-cc-'): string {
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

describe('Claude Code Integration (Unit + Simulated Hook Payloads & Temp Roots)', () => {
  it('validates plugin manifest, marketplace catalog, settings merge, disable, and clean uninstall', () => {
    const pluginManifest = JSON.parse(
      readFileSync(
        resolve(process.cwd(), 'integrations/claude-code/.claude-plugin/plugin.json'),
        'utf8'
      )
    ) as { name: string; version: string };
    expect(pluginManifest.name).toBe('slop-prompter');

    const pluginHooks = JSON.parse(
      readFileSync(
        resolve(process.cwd(), 'integrations/claude-code/hooks/hooks.json'),
        'utf8'
      )
    ) as { hooks: { UserPromptSubmit: Array<{ hooks: Array<{ command: string }> }> } };
    expect(
      pluginHooks.hooks.UserPromptSubmit[0].hooks[0].command
    ).toContain('${CLAUDE_PLUGIN_ROOT}');

    const claudeUserDir = makeTempDir('cc-user-');
    const slopCfgPath = join(makeTempDir('cc-cfg-'), 'config.json');

    // Preserve unrelated user hooks in settings.json
    const settingsPath = join(claudeUserDir, 'settings.json');
    writeFileSync(
      settingsPath,
      JSON.stringify({
        hooks: {
          PreToolUse: [
            { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo safe' }] },
          ],
        },
      }),
      'utf8'
    );

    const settingsInstall = installClaudeCodeIntegration({
      scope: 'user',
      mode: 'settings',
      claudeUserDir,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(settingsInstall.ok).toBe(true);
    expect(settingsInstall.backupPath).toBeTruthy();

    const pluginInstall = installClaudeCodeIntegration({
      scope: 'user',
      mode: 'plugin',
      claudeUserDir,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(pluginInstall.ok).toBe(true);
    expect(
      existsSync(join(pluginInstall.targetPath, 'scripts', 'user-prompt-submit.mjs'))
    ).toBe(true);

    const status = inspectClaudeCodeInstallation({
      scope: 'user',
      claudeUserDir,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(status.settingsHookPresent).toBe(true);
    expect(status.pluginDirInstalled).toBe(true);
    expect(status.platformEnabled).toBe(true);

    setClaudeCodeHookEnabled(false, { slopGlobalConfigPath: slopCfgPath });
    const disabledStatus = inspectClaudeCodeInstallation({
      scope: 'user',
      claudeUserDir,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(disabledStatus.platformEnabled).toBe(false);

    const uninstall = uninstallClaudeCodeIntegration({
      scope: 'user',
      claudeUserDir,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(uninstall.ok).toBe(true);

    const afterSettings = JSON.parse(readFileSync(settingsPath, 'utf8')) as {
      hooks?: { PreToolUse?: unknown[]; UserPromptSubmit?: unknown[] };
    };
    expect(afterSettings.hooks?.PreToolUse?.length).toBe(1);
    expect(afterSettings.hooks?.UserPromptSubmit).toBeUndefined();
    expect(existsSync(join(claudeUserDir, 'plugins', 'slop-prompter'))).toBe(
      false
    );
  });

  it('executes compiled user-prompt-submit.mjs via stdin/stdout on all 4 Prompt 06 examples with nested additionalContext', () => {
    const scriptPath = resolve(
      process.cwd(),
      'integrations/claude-code/scripts/user-prompt-submit.mjs'
    );
    expect(existsSync(scriptPath)).toBe(true);

    const workspace = makeTempDir('cc-ws-');
    mkdirSync(join(workspace, 'src', 'auth'), { recursive: true });
    writeFileSync(
      join(workspace, 'package.json'),
      JSON.stringify({
        name: 'cc-demo',
        scripts: { test: 'vitest run' },
        dependencies: { react: '^18.3.0' },
        devDependencies: { typescript: '^5.7.2', vitest: '^5.1.2' },
      }),
      'utf8'
    );
    writeFileSync(
      join(workspace, 'src', 'auth', 'login.tsx'),
      'export const Login = () => null;',
      'utf8'
    );
    writeFileSync(join(workspace, '.env'), 'SECRET_TOKEN=leaked_value', 'utf8');
    writeFileSync(
      join(workspace, 'CLAUDE.md'),
      '# Workspace Rules\n- Avoid adding unnecessary dependencies.\n',
      'utf8'
    );

    const prompts = [
      'bro this login page is cooked fix it',
      'add dark mode but dont change the existing layout',
      'fix this bug asap',
      'refactor the entire authentication system and make it more secure',
    ];

    for (let i = 0; i < prompts.length; i++) {
      const payload = {
        session_id: `cc-sess-${i}`,
        transcript_path: join(workspace, 'transcript.jsonl'),
        cwd: workspace,
        hook_event_name: 'UserPromptSubmit',
        prompt: prompts[i],
      };

      const proc = spawnSync(process.execPath, [scriptPath], {
        input: JSON.stringify(payload),
        encoding: 'utf8',
      });

      expect(proc.status).toBe(0);
      const parsed = JSON.parse(proc.stdout.trim()) as {
        hookSpecificOutput?: {
          hookEventName: string;
          additionalContext: string;
        };
      };

      expect(parsed.hookSpecificOutput?.hookEventName).toBe('UserPromptSubmit');
      const ctx = parsed.hookSpecificOutput?.additionalContext ?? '';
      expect(ctx).toContain('[Slop Prompter Context]');
      expect(ctx).not.toContain('SECRET_TOKEN');
      expect(ctx).not.toContain('leaked_value');
      // Deduplicates rule already listed in CLAUDE.md
      expect(ctx).not.toContain('Avoid adding unnecessary dependencies');

      if (i === 0) {
        expect(ctx.toLowerCase()).toContain('login');
      }
      if (i === 1) {
        expect(ctx.toLowerCase()).toContain('layout');
      }
      if (i === 3) {
        expect(ctx.toLowerCase()).toContain('authentication');
      }
    }
  });

  it('connects to loopback runtime and falls back in-process when unreachable', async () => {
    const dir = makeTempDir('cc-srv-');
    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: join(dir, 'config.json'),
    });
    activeServers.push(server);
    const addr = await server.start();

    const viaLoopback = await executeClaudeCodeHook(
      JSON.stringify({
        session_id: 'cc-loop-1',
        hook_event_name: 'UserPromptSubmit',
        prompt: 'add dark mode without changing layout',
      }),
      {
        runtimeUrl: addr.url,
        runtimeToken: server.getAuthToken(),
        useSessionState: false,
      }
    );
    expect(viaLoopback.source).toBe('loopback');
    expect(viaLoopback.output.hookSpecificOutput?.hookEventName).toBe(
      'UserPromptSubmit'
    );

    await server.stop();

    const fallback = await executeClaudeCodeHook(
      JSON.stringify({
        session_id: 'cc-loop-2',
        hook_event_name: 'UserPromptSubmit',
        prompt: 'add dark mode without changing layout',
      }),
      {
        runtimeUrl: addr.url,
        runtimeToken: server.getAuthToken(),
        globalConfigPath: join(dir, 'config.json'),
        useSessionState: false,
      }
    );
    expect(fallback.source).toBe('in_process');
    expect(fallback.output.hookSpecificOutput?.hookEventName).toBe(
      'UserPromptSubmit'
    );
  });

  it('handles duplicate turns, timeouts, disabled config, and malformed payloads without blocking Claude Code', async () => {
    const dir = makeTempDir('cc-safe-');
    const stateDir = makeTempDir('cc-state-');
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const payload = JSON.stringify({
      session_id: 'cc-dup-1',
      hook_event_name: 'UserPromptSubmit',
      prompt: 'fix header responsive spacing cleanly',
    });

    const first = await executeClaudeCodeHook(payload, { stateDir }, runtime);
    expect(first.output.hookSpecificOutput?.additionalContext).toBeTruthy();

    const duplicate = await executeClaudeCodeHook(payload, { stateDir }, runtime);
    expect(duplicate.source).toBe('gated_or_skipped');
    expect(duplicate.output).toEqual(emptyClaudeCodeOutput());

    expect(parseClaudeCodeInput('bad json')).toBeNull();
    const malformed = await executeClaudeCodeHook('{ invalid', {
      useSessionState: false,
    });
    expect(malformed.source).toBe('fail_open');
    expect(malformed.output).toEqual({});

    const unsupportedEvent = await executeClaudeCodeHook(
      JSON.stringify({ hook_event_name: 'PostToolUse', prompt: 'ignored' }),
      { useSessionState: false },
      runtime
    );
    expect(unsupportedEvent.output).toEqual({});

    const slowRuntime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
      initialConfig: { requestTimeoutMs: 40 },
      beforeEnhanceHook: async () => {
        await new Promise((r) => setTimeout(r, 150));
      },
    });
    const timedOut = await executeClaudeCodeHook(
      payload,
      { useSessionState: false },
      slowRuntime
    );
    expect(timedOut.source).toBe('fail_open');
    expect(timedOut.output).toEqual({});

    runtime.setEnabled(false);
    const disabled = await executeClaudeCodeHook(
      payload,
      { useSessionState: false },
      runtime
    );
    expect(disabled.output).toEqual({});
  });

  it('passes diagnostic checks after simulated user installation', async () => {
    const claudeUserDir = makeTempDir('cc-diag-user-');
    const slopCfgPath = join(makeTempDir('cc-diag-cfg-'), 'config.json');

    installClaudeCodeIntegration({
      scope: 'user',
      mode: 'settings',
      claudeUserDir,
      slopGlobalConfigPath: slopCfgPath,
    });

    const report = await runClaudeCodeDiagnostics({
      scope: 'user',
      claudeUserDir,
      slopGlobalConfigPath: slopCfgPath,
      workspaceRoot: process.cwd(),
    });

    expect(report.ok).toBe(true);
    expect(report.checks.every((c) => c.passed)).toBe(true);
  });
});
