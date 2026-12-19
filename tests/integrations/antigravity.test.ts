import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  emptyAntigravityOutput,
  executeAntigravityHook,
  inspectAntigravityInstallation,
  installAntigravityIntegration,
  runAntigravityDiagnostics,
  setAntigravityHookEnabled,
  uninstallAntigravityIntegration,
} from '../../src/integrations/antigravity';
import {
  SlopPrompterRuntime,
  SlopPrompterRuntimeServer,
} from '../../src/runtime';

const tempDirs: string[] = [];
const activeServers: SlopPrompterRuntimeServer[] = [];

function makeTempDir(prefix = 'slop-ag-'): string {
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

describe('Google Antigravity Integration (Simulated Hook Payloads & Temp Roots)', () => {
  it('installs, enables, disables, and cleanly uninstalls plugin and hooks.json entries without harming unrelated hooks', () => {
    const agConfigRoot = makeTempDir('ag-cfg-');
    const slopCfgPath = join(makeTempDir('slop-cfg-'), 'config.json');

    // Pre-existing unrelated hook in hooks.json must stay intact
    const hooksPath = join(agConfigRoot, 'hooks.json');
    writeFileSync(
      hooksPath,
      JSON.stringify({
        'existing-linter': {
          PostToolUse: [
            { matcher: 'run_command', hooks: [{ type: 'command', command: 'echo ok' }] },
          ],
        },
      }),
      'utf8'
    );

    // 1. Plugin installation
    const pluginInstall = installAntigravityIntegration({
      scope: 'global',
      mode: 'plugin',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(pluginInstall.ok).toBe(true);
    expect(pluginInstall.centralConfigInitialized).toBe(true);
    expect(existsSync(join(pluginInstall.targetPath, 'plugin.json'))).toBe(true);
    expect(existsSync(join(pluginInstall.targetPath, 'hooks.json'))).toBe(true);
    expect(
      existsSync(join(pluginInstall.targetPath, 'scripts', 'pre-invocation.mjs'))
    ).toBe(true);

    // 2. Hooks-merge installation preserves existing hooks & creates backup
    const hooksInstall = installAntigravityIntegration({
      scope: 'global',
      mode: 'hooks',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(hooksInstall.ok).toBe(true);
    expect(hooksInstall.backupPath).toBeTruthy();

    const statusEnabled = inspectAntigravityInstallation({
      scope: 'global',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(statusEnabled.pluginInstalled).toBe(true);
    expect(statusEnabled.hooksEntryPresent).toBe(true);
    expect(statusEnabled.hooksEnabled).toBe(true);
    expect(statusEnabled.platformEnabled).toBe(true);

    // 3. Disable & re-enable
    setAntigravityHookEnabled(false, {
      scope: 'global',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
    });
    const statusDisabled = inspectAntigravityInstallation({
      scope: 'global',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(statusDisabled.hooksEnabled).toBe(false);
    expect(statusDisabled.platformEnabled).toBe(false);

    // 4. Uninstall cleans plugin & slop-prompter hook while keeping existing-linter
    const uninstall = uninstallAntigravityIntegration({
      scope: 'global',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
    });
    expect(uninstall.ok).toBe(true);
    expect(existsSync(join(agConfigRoot, 'plugins', 'slop-prompter'))).toBe(false);
    const remainingHooks = JSON.parse(readFileSync(hooksPath, 'utf8')) as Record<
      string,
      unknown
    >;
    expect(remainingHooks['existing-linter']).toBeDefined();
    expect(remainingHooks['slop-prompter']).toBeUndefined();
  });

  it('executes compiled pre-invocation.mjs via stdin/stdout on realistic prompts with strict protojson', () => {
    const scriptPath = resolve(
      process.cwd(),
      'integrations/antigravity/scripts/pre-invocation.mjs'
    );
    expect(existsSync(scriptPath)).toBe(true);

    const workspace = makeTempDir('ag-ws-');
    mkdirSync(join(workspace, 'src'), { recursive: true });
    writeFileSync(
      join(workspace, 'package.json'),
      JSON.stringify({
        name: 'ag-demo',
        scripts: { test: 'vitest run' },
        dependencies: { react: '^18.3.0', tailwindcss: '^3.4.0' },
        devDependencies: { typescript: '^5.7.2', vitest: '^5.1.2' },
      }),
      'utf8'
    );
    writeFileSync(
      join(workspace, 'src', 'navbar.tsx'),
      'export const Navbar = () => null;',
      'utf8'
    );
    writeFileSync(join(workspace, '.env'), 'SECRET_KEY=top_secret_xyz', 'utf8');

    const prompts = [
      'bro this navbar looks shit fix it but dont change anything else',
      'fix the login bug',
      'make this project faster',
      'add a dashboard with analytics and export functionality',
    ];

    for (let i = 0; i < prompts.length; i++) {
      const artifactDir = makeTempDir('ag-art-');
      const payload = {
        conversationId: `conv-${i}`,
        hookEventName: 'PreInvocation',
        invocationNum: 0,
        workspacePaths: [workspace],
        artifactDirectoryPath: artifactDir,
        cwd: workspace,
        lastUserInput: prompts[i],
      };

      const proc = spawnSync(process.execPath, [scriptPath], {
        input: JSON.stringify(payload),
        encoding: 'utf8',
      });

      expect(proc.status).toBe(0);
      const parsed = JSON.parse(proc.stdout.trim()) as {
        injectSteps: Array<{ systemMessage: { systemMessage: string } }>;
        terminationBehavior: string;
      };
      expect(Object.keys(parsed).sort()).toEqual([
        'injectSteps',
        'terminationBehavior',
      ]);
      expect(parsed.terminationBehavior).toBe('');
      expect(parsed.injectSteps.length).toBe(1);

      const injected = parsed.injectSteps[0].systemMessage.systemMessage;
      expect(injected).toContain('## Slop Prompter Context Guidance');
      expect(injected).not.toContain('SECRET_KEY');
      expect(injected).not.toContain('top_secret_xyz');

      if (i === 0) {
        expect(injected.toLowerCase()).toContain('navbar');
        expect(injected.toLowerCase()).toContain('preserve');
        expect(injected).not.toMatch(/\bshit\b/i);
      }
      if (i === 3) {
        expect(injected.toLowerCase()).toContain('analytics');
        expect(injected.toLowerCase()).toContain('export');
      }
    }
  });

  it('connects to running loopback SlopPrompterRuntimeServer and fails open if server is unavailable', async () => {
    const dir = makeTempDir('ag-srv-');
    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: join(dir, 'config.json'),
    });
    activeServers.push(server);
    const addr = await server.start();

    const viaLoopback = await executeAntigravityHook(
      JSON.stringify({
        conversationId: 'conv-loop-1',
        hookEventName: 'PreInvocation',
        invocationNum: 0,
        lastUserInput: 'fix auth middleware without breaking existing routes',
      }),
      {
        runtimeUrl: addr.url,
        runtimeToken: server.getAuthToken(),
        useScratchState: false,
      }
    );

    expect(viaLoopback.source).toBe('loopback');
    expect(viaLoopback.output.injectSteps.length).toBe(1);

    await server.stop();

    // When loopback server stops, adapter seamlessly falls back in-process rather than blocking Antigravity
    const fallbackInProcess = await executeAntigravityHook(
      JSON.stringify({
        conversationId: 'conv-loop-2',
        hookEventName: 'PreInvocation',
        invocationNum: 0,
        lastUserInput: 'fix auth middleware without breaking existing routes',
      }),
      {
        runtimeUrl: addr.url,
        runtimeToken: server.getAuthToken(),
        globalConfigPath: join(dir, 'config.json'),
        useScratchState: false,
      }
    );
    expect(fallbackInProcess.source).toBe('in_process');
    expect(fallbackInProcess.output.injectSteps.length).toBe(1);
  });

  it('prevents duplicate turn injections, suppresses secondary invocations, and fails open safely', async () => {
    const dir = makeTempDir('ag-dup-');
    const artifactDir = makeTempDir('ag-scratch-');
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const turn0Payload = JSON.stringify({
      conversationId: 'conv-dup-1',
      hookEventName: 'PreInvocation',
      invocationNum: 0,
      artifactDirectoryPath: artifactDir,
      lastUserInput: 'fix the navbar layout without changing anything else',
    });

    const first = await executeAntigravityHook(turn0Payload, {}, runtime);
    expect(first.output.injectSteps.length).toBe(1);

    // Secondary model call within the same turn (invocationNum: 1) must skip cleanly
    const secondaryCall = await executeAntigravityHook(
      JSON.stringify({
        conversationId: 'conv-dup-1',
        hookEventName: 'PreInvocation',
        invocationNum: 1,
        artifactDirectoryPath: artifactDir,
        lastUserInput: 'fix the navbar layout without changing anything else',
      }),
      {},
      runtime
    );
    expect(secondaryCall.source).toBe('gated_or_skipped');
    expect(secondaryCall.output).toEqual(emptyAntigravityOutput());

    // Exact replay on invocationNum 0 blocked by artifactDirectoryPath/scratch state
    const replayed = await executeAntigravityHook(turn0Payload, {}, runtime);
    expect(replayed.source).toBe('gated_or_skipped');
    expect(replayed.output).toEqual(emptyAntigravityOutput());

    // Unsupported event, malformed stdin, and disabled central config fail open safely
    const wrongEvent = await executeAntigravityHook(
      JSON.stringify({ hookEventName: 'PostToolUse', lastUserInput: 'fix bug' }),
      { useScratchState: false },
      runtime
    );
    expect(wrongEvent.output).toEqual(emptyAntigravityOutput());

    const malformed = await executeAntigravityHook('{bad json', {
      useScratchState: false,
    });
    expect(malformed.source).toBe('fail_open');
    expect(malformed.output).toEqual(emptyAntigravityOutput());

    runtime.setEnabled(false);
    const disabled = await executeAntigravityHook(
      JSON.stringify({
        conversationId: 'conv-off',
        hookEventName: 'PreInvocation',
        invocationNum: 0,
        lastUserInput: 'fix login',
      }),
      { useScratchState: false },
      runtime
    );
    expect(disabled.output).toEqual(emptyAntigravityOutput());
  });

  it('passes diagnostic verification checks after installation', async () => {
    const agConfigRoot = makeTempDir('ag-diag-cfg-');
    const slopCfgPath = join(makeTempDir('slop-diag-'), 'config.json');

    installAntigravityIntegration({
      scope: 'global',
      mode: 'plugin',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
    });

    const report = await runAntigravityDiagnostics({
      scope: 'global',
      antigravityConfigRoot: agConfigRoot,
      slopGlobalConfigPath: slopCfgPath,
      workspaceRoot: process.cwd(),
    });

    expect(report.ok).toBe(true);
    expect(report.checks.every((c) => c.passed)).toBe(true);
  });
});
