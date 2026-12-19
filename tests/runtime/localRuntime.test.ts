import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ConfigManager,
  SlopPrompterRuntime,
  SlopPrompterRuntimeServer,
  createDefaultRuntimeConfig,
  mergeRuntimeConfig,
} from '../../src/runtime';

const tempDirs: string[] = [];
const activeServers: SlopPrompterRuntimeServer[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'slop-prompter-rt-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop()!;
    await srv.stop();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('Slop Prompter V2 Shared Local Runtime', () => {
  it('starts on loopback 127.0.0.1, serves health check, enforces auth, and shuts down cleanly', async () => {
    const dir = makeTempDir();
    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: join(dir, 'config.json'),
    });
    activeServers.push(server);

    const addr = await server.start();
    expect(addr.host).toBe('127.0.0.1');
    expect(addr.port).toBeGreaterThan(0);
    expect(server.isRunning()).toBe(true);

    // Health check succeeds without auth and exposes only safe metadata
    const healthRes = await fetch(`${addr.url}/v2/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; status: string };
    expect(health.ok).toBe(true);
    expect(health.status).toBe('ready');

    // Protected endpoints reject missing or invalid bearer tokens
    const unauth = await fetch(`${addr.url}/v2/status`);
    expect(unauth.status).toBe(401);

    const wrongToken = await fetch(`${addr.url}/v2/status`, {
      headers: { Authorization: 'Bearer invalid-token' },
    });
    expect(wrongToken.status).toBe(401);

    // Authorized status & toggle work
    const token = server.getAuthToken();
    const statusRes = await fetch(`${addr.url}/v2/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(statusRes.status).toBe(200);

    // Malformed HTTP JSON is handled cleanly with 400
    const malformed = await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: '{"platform": "claude-code", bad json',
    });
    expect(malformed.status).toBe(400);

    await server.stop();
    expect(server.isRunning()).toBe(false);
  });

  it('rejects invalid requests and tolerates missing optional fields cleanly', async () => {
    const dir = makeTempDir();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const missingPlatform = await runtime.enhance({ prompt: 'fix login' });
    expect(missingPlatform.httpStatus).toBe(400);
    expect(missingPlatform.response.status).toBe('error');
    expect(missingPlatform.response.error?.code).toBe('VALIDATION_ERROR');

    const emptyPrompt = await runtime.enhance({
      platform: 'codex',
      prompt: '   ',
    });
    expect(emptyPrompt.httpStatus).toBe(400);

    const badInvocation = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'fix login',
      invocationNum: -1,
    });
    expect(badInvocation.httpStatus).toBe(400);

    // Valid minimal request with all optional fields omitted
    const minimalOk = await runtime.enhance({
      platform: 'codex',
      prompt: 'add input validation to signup handler',
    });
    expect(minimalOk.httpStatus).toBe(200);
    expect(minimalOk.response.status).toBe('enhanced');
    expect(minimalOk.response.enhancedGuidance.text.length).toBeGreaterThan(20);
  });

  it('enhances realistic messy prompts while preserving intent and explicit constraints', async () => {
    const dir = makeTempDir();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    // Prompt 1: profanity + layout + strict preservation
    const r1 = await runtime.enhance({
      platform: 'antigravity',
      prompt:
        'this fucking navbar looks terrible fix it without changing anything else',
    });
    expect(r1.httpStatus).toBe(200);
    expect(r1.response.enhancedGuidance.text.toLowerCase()).toContain('navbar');
    expect(
      r1.response.preservedConstraints.some((c) =>
        /changing anything else|unrelated/i.test(c)
      )
    ).toBe(true);
    expect(r1.response.enhancedGuidance.text).not.toMatch(/\bfucking\b/i);

    // Prompt 2: bug + explicit backend/schema constraint (Claude Code factual phrasing)
    const r2 = await runtime.enhance({
      platform: 'claude-code',
      prompt: "fix the authentication bug but don't touch the database schema",
    });
    expect(r2.httpStatus).toBe(200);
    expect(r2.response.detectedIntent?.taskCategory).toBe('debugging');
    expect(r2.response.enhancedGuidance.phrasingStyle).toBe('factual_context');
    expect(
      r2.response.preservedConstraints.some((c) =>
        /database schema/i.test(c)
      )
    ).toBe(true);

    // Prompt 3: vague improvement request surfaces clarification / assumptions
    const r3 = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'make the dashboard better',
    });
    expect(r3.httpStatus).toBe(200);
    expect(
      r3.response.assumptions.length + r3.response.ambiguities.length
    ).toBeGreaterThan(0);

    // Prompt 4: concrete PDF export feature request
    const r4 = await runtime.enhance({
      platform: 'codex',
      prompt: 'add a feature to export all project reports as PDFs',
    });
    expect(r4.httpStatus).toBe(200);
    expect(
      r4.response.preservedRequirements.join(' ').toLowerCase()
    ).toContain('pdf');
    expect(r4.response.enhancedGuidance.phrasingStyle).toBe('compact_spec');
  });

  it('prevents duplicate requests and gates non-initial Antigravity invocations', async () => {
    const dir = makeTempDir();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const first = await runtime.enhance({
      platform: 'claude-code',
      sessionId: 'sess-1',
      prompt: 'optimize dashboard table filtering performance',
    });
    expect(first.response.status).toBe('enhanced');

    const duplicate = await runtime.enhance({
      platform: 'claude-code',
      sessionId: 'sess-1',
      prompt: 'optimize   dashboard table   filtering performance',
    });
    expect(duplicate.response.status).toBe('skipped');
    expect(duplicate.response.skipReason).toBe('duplicate_request');
    expect(duplicate.response.metadata.duplicateDetected).toBe(true);

    const followUpCall = await runtime.enhance({
      platform: 'antigravity',
      sessionId: 'sess-ag-1',
      invocationNum: 1,
      prompt: 'fix build error',
    });
    expect(followUpCall.response.status).toBe('skipped');
    expect(followUpCall.response.skipReason).toBe('non_initial_invocation');
  });

  it('handles timeouts and unexpected internal errors via fail-safe fallback', async () => {
    const dir = makeTempDir();
    const slowRuntime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
      initialConfig: { requestTimeoutMs: 50 },
      beforeEnhanceHook: async () => {
        await new Promise((resolve) => setTimeout(resolve, 180));
      },
    });

    const timedOut = await slowRuntime.enhance({
      platform: 'codex',
      prompt: 'refactor parser module',
    });
    expect(timedOut.httpStatus).toBe(504);
    expect(timedOut.response.status).toBe('fallback');
    expect(timedOut.response.error?.code).toBe('TIMEOUT');

    const crashingRuntime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
      beforeEnhanceHook: () => {
        throw new Error('Synthetic internal fault');
      },
    });
    const recovered = await crashingRuntime.enhance({
      platform: 'claude-code',
      prompt: 'fix header alignment',
    });
    expect(recovered.httpStatus).toBe(500);
    expect(recovered.response.status).toBe('fallback');
    expect(recovered.response.error?.code).toBe('INTERNAL_ERROR');
  });

  it('loads global + project configs safely, locks host to loopback, and recovers from corrupt JSON', () => {
    const dir = makeTempDir();
    const globalCfg = join(dir, 'global.json');
    const projectDir = makeTempDir();

    // Corrupt global file falls back safely with warning
    writeFileSync(globalCfg, '{ broken json !!!', 'utf8');
    const mgr = new ConfigManager({ globalConfigPath: globalCfg });
    const loadedCorrupt = mgr.load(projectDir);
    expect(loadedCorrupt.sources.warnings.length).toBeGreaterThan(0);
    expect(loadedCorrupt.config.enabled).toBe(true);
    expect(loadedCorrupt.config.server.host).toBe('127.0.0.1');

    // Valid global + project override merge & host enforcement
    writeFileSync(
      globalCfg,
      JSON.stringify({
        defaultIntensity: 'detailed',
        preferences: { protectedPaths: ['infra/'] },
      }),
      'utf8'
    );
    writeFileSync(
      join(projectDir, '.slop-prompter.json'),
      JSON.stringify({
        defaultIntensity: 'quick',
        server: { host: '0.0.0.0' },
      }),
      'utf8'
    );

    const merged = mgr.load(projectDir);
    expect(merged.sources.globalLoaded).toBe(true);
    expect(merged.sources.projectLoaded).toBe(true);
    expect(merged.config.defaultIntensity).toBe('quick');
    expect(merged.config.preferences.protectedPaths).toEqual(['infra/']);
    expect(merged.config.server.host).toBe('127.0.0.1');

    const base = createDefaultRuntimeConfig();
    const forcedLocal = mergeRuntimeConfig(base, {
      server: { host: '0.0.0.0' as '127.0.0.1', port: 5050 },
    });
    expect(forcedLocal.server.host).toBe('127.0.0.1');
    expect(forcedLocal.server.port).toBe(5050);
  });
});
