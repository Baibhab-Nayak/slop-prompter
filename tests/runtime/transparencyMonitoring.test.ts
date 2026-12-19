import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { executeAntigravityHook } from '../../src/integrations/antigravity/adapter';
import { executeClaudeCodeHook } from '../../src/integrations/claude-code/adapter';
import { executeCodexHook } from '../../src/integrations/codex/adapter';
import { SlopPrompterRuntime } from '../../src/runtime/runtimeCore';
import { SlopPrompterRuntimeServer } from '../../src/runtime/server';
import {
  redactObjectSecrets,
  redactTextSecrets,
} from '../../src/runtime/transparencyBuilder';
import type {
  IntegrationHealthRecord,
  PromptProcessingRecord,
  RedactedDiagnosticReport,
  RuntimeStatsSnapshot,
} from '../../src/shared/runtimeProtocol';

const tempDirs: string[] = [];
const activeServers: SlopPrompterRuntimeServer[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const s = activeServers.pop();
    if (s) await s.stop();
  }
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Transparency & Monitoring System', () => {
  it('creates accurate processing records with provenance, explanations, Slop Score transparency, and supplementary delivery metadata', async () => {
    const root = makeTempDir('sp-trans-rec-');
    const cfgPath = join(root, 'config.json');
    const projDir = join(root, 'demo-app');
    mkdirSync(join(projDir, 'src'), { recursive: true });
    writeFileSync(
      join(projDir, 'package.json'),
      JSON.stringify({ name: 'demo-app', scripts: { test: 'vitest run' } }),
      'utf8'
    );
    writeFileSync(
      join(projDir, 'src', 'navbar.tsx'),
      'export const Navbar = () => null;',
      'utf8'
    );

    const runtime = new SlopPrompterRuntime({
      globalConfigPath: cfgPath,
      initialConfig: {
        logging: { logRawPrompts: true, localHistoryEnabled: true },
      },
    });

    const { httpStatus, response } = await runtime.enhance({
      platform: 'claude-code',
      sessionId: 'sess-123',
      projectRoot: projDir,
      prompt: 'fix this broken navbar css but do not touch the backend',
    });

    expect(httpStatus).toBe(200);
    expect(response.status).toBe('enhanced');

    const rec = response.processingRecord;
    expect(rec).toBeDefined();
    expect(rec!.originalPrompt).toBe(
      'fix this broken navbar css but do not touch the backend'
    );
    expect(rec!.dataProvenance).toEqual({
      originalPrompt: 'received',
      sessionId: 'received',
      projectContext: 'received',
      intentAnalysis: 'inferred',
      delivery: 'received',
    });
    expect(rec!.deliveryStatus).toBe('delivered');
    expect(rec!.deliveryMode).toBe('supplementary_context');
    expect(rec!.generatedGuidance.text).toBe(response.enhancedGuidance.text);
    expect(rec!.detectedIntent?.taskCategory).toBe(
      response.detectedIntent?.taskCategory
    );
    expect(rec!.projectContextUsed.used).toBe(true);
    expect(rec!.projectContextUsed.relevantFiles).toContain('src/navbar.tsx');
    expect(rec!.preferencesApplied).toContain('dontBreakMyShit');
    expect(rec!.decisionExplanations.length).toBeGreaterThanOrEqual(2);
    expect(rec!.slopScoreTransparency).toBeDefined();
    expect(rec!.slopScoreTransparency?.isHeuristic).toBe(true);
    expect(
      rec!.slopScoreTransparency?.scoreChangeExplanation.toLowerCase()
    ).toContain('not an objective intelligence metric');
  });

  it('reports delivery statuses accurately across skipped, unsupported, timed_out, rejected, and mocked adapter invocations', async () => {
    const dir = makeTempDir('sp-trans-deliv-');
    const cfgPath = join(dir, 'config.json');

    const runtime = new SlopPrompterRuntime({
      globalConfigPath: cfgPath,
      initialConfig: {
        requestTimeoutMs: 60,
        logging: { localHistoryEnabled: true, logRawPrompts: true },
      },
      beforeEnhanceHook: async (req) => {
        if (req.prompt.includes('FORCE_TIMEOUT')) {
          await new Promise((resolve) => setTimeout(resolve, 180));
        }
      },
    });

    // 1. Skipped slash command
    const skipped = await runtime.enhance({
      platform: 'antigravity',
      prompt: '/help',
    });
    expect(skipped.response.processingRecord?.deliveryStatus).toBe('skipped');

    // 2. Unsupported caller capability
    const unsupported = await runtime.enhance({
      platform: 'codex',
      prompt: 'improve button contrast',
      capabilities: { canInjectContext: false },
    });
    expect(unsupported.response.processingRecord?.deliveryStatus).toBe('unsupported');

    // 3. Timed out -> timed_out + fail-open fallback
    const timedOut = await runtime.enhance({
      platform: 'claude-code',
      prompt: 'FORCE_TIMEOUT fix layout',
    });
    expect(timedOut.httpStatus).toBe(504);
    expect(timedOut.response.processingRecord?.deliveryStatus).toBe('timed_out');

    // 4. Rejected malformed request
    const rejected = await runtime.enhance({ platform: 'codex', prompt: '   ' });
    expect(rejected.httpStatus).toBe(400);
    expect(rejected.response.processingRecord?.deliveryStatus).toBe('rejected');

    // 5. Real adapter execution on mocked payloads (clearly mocked hook stdin, not live CLIs)
    const agHook = await executeAntigravityHook(
      JSON.stringify({
        hookEventName: 'PreInvocation',
        lastUserInput: 'fix checkout alignment bug',
        conversationId: 'mock-ag-conv',
        invocationNum: 0,
      }),
      { useScratchState: false },
      runtime
    );
    expect(agHook.deliveryStatus).toBe('delivered');
    expect(agHook.output.injectSteps.length).toBe(1);

    const ccHook = await executeClaudeCodeHook(
      JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        prompt: 'add dark mode toggle without changing grid layout',
        session_id: 'mock-cc-sess',
      }),
      { useSessionState: false },
      runtime
    );
    expect(ccHook.deliveryStatus).toBe('delivered');
    expect(ccHook.output.hookSpecificOutput?.additionalContext).toBeTruthy();

    const cxHook = await executeCodexHook(
      JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        prompt: 'refactor parser module cleanly',
        session_id: 'mock-cx-sess',
      }),
      { useSessionState: false },
      runtime
    );
    expect(cxHook.deliveryStatus).toBe('delivered');
    expect(cxHook.output.hookSpecificOutput?.additionalContext).toBeTruthy();

    // Fail-open unparseable input -> not_attempted
    const badHook = await executeCodexHook('not-json', { useSessionState: false });
    expect(badHook.source).toBe('fail_open');
  });

  it('monitors integration health accurately (unknown -> healthy on probe, disabled, disconnected, degraded) and exposes live stats', async () => {
    const dir = makeTempDir('sp-trans-health-');
    const cfgPath = join(dir, 'config.json');
    const agRoot = join(dir, 'ag-root');
    const ccRoot = join(dir, 'cc-root');
    const cxRoot = join(dir, 'cx-root');
    mkdirSync(join(agRoot, 'plugins', 'slop-prompter'), { recursive: true });
    mkdirSync(ccRoot, { recursive: true });
    mkdirSync(cxRoot, { recursive: true });

    // Create minimal installed markers for Antigravity and Claude Code; leave Codex uninstalled
    writeFileSync(
      join(agRoot, 'hooks.json'),
      JSON.stringify({ 'slop-prompter': { enabled: true } }),
      'utf8'
    );
    writeFileSync(
      join(ccRoot, 'settings.json'),
      JSON.stringify({
        hooks: {
          UserPromptSubmit: [
            { matcher: '', hooks: [{ type: 'command', command: 'slop-prompter-claude' }] },
          ],
        },
      }),
      'utf8'
    );

    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: cfgPath,
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
      installerOverrides: {
        slopHomeDir: dir,
        antigravityConfigRoot: agRoot,
        claudeUserDir: ccRoot,
        codexHomeDir: cxRoot,
      },
    });
    activeServers.push(server);
    const addr = await server.start();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${server.getAuthToken()}`,
    };

    // Initial check without probe: Antigravity & Claude Code are 'unknown' (not blindly 'healthy'!), Codex is 'disconnected'
    const h1 = await fetch(`${addr.url}/v2/health/integrations`, { headers });
    const h1Json = (await h1.json()) as {
      integrations: IntegrationHealthRecord[];
    };
    const ag1 = h1Json.integrations.find((i) => i.id === 'antigravity')!;
    const cc1 = h1Json.integrations.find((i) => i.id === 'claude-code')!;
    const cx1 = h1Json.integrations.find((i) => i.id === 'codex')!;
    expect(ag1.status).toBe('unknown');
    expect(cc1.status).toBe('unknown');
    expect(cx1.status).toBe('disconnected');

    // Probe communication paths -> Antigravity & Claude Code become 'healthy' with communicationVerified=true
    const h2 = await fetch(`${addr.url}/v2/health/integrations?probe=true`, {
      headers,
    });
    const h2Json = (await h2.json()) as {
      integrations: IntegrationHealthRecord[];
    };
    const ag2 = h2Json.integrations.find((i) => i.id === 'antigravity')!;
    const cc2 = h2Json.integrations.find((i) => i.id === 'claude-code')!;
    expect(ag2.status).toBe('healthy');
    expect(ag2.communicationVerified).toBe(true);
    expect(cc2.status).toBe('healthy');

    // Disable Claude Code -> status transitions cleanly to 'disabled'
    await fetch(`${addr.url}/v2/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ platforms: { 'claude-code': { enabled: false } } }),
    });
    const h3 = await fetch(`${addr.url}/v2/health/integrations`, { headers });
    const h3Json = (await h3.json()) as {
      integrations: IntegrationHealthRecord[];
    };
    expect(h3Json.integrations.find((i) => i.id === 'claude-code')?.status).toBe(
      'disabled'
    );

    // Check Runtime Stats
    const statsRes = await fetch(`${addr.url}/v2/metrics`, { headers });
    const stats = (await statsRes.json()) as RuntimeStatsSnapshot;
    expect(stats.runtimeVersion).toBeTruthy();
    expect(stats.activeRequests).toBe(0);
    expect(stats.uptimeMs).toBeGreaterThanOrEqual(0);
    expect(stats.memoryUsage?.heapUsedBytes).toBeGreaterThan(0);
  });

  it('supports searchable activity history, single/bulk deletion, export, and strictly obeys privacy settings', async () => {
    const dir = makeTempDir('sp-trans-hist-');
    const cfgPath = join(dir, 'config.json');

    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: cfgPath,
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
      initialConfig: {
        logging: {
          localHistoryEnabled: true,
          logRawPrompts: false, // Redact raw prompts from persisted history by default
        },
      },
    });
    activeServers.push(server);
    const addr = await server.start();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${server.getAuthToken()}`,
    };

    // Submit 2 prompts
    const r1 = await (
      await fetch(`${addr.url}/v2/enhance`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          platform: 'antigravity',
          prompt: 'optimize database index queries for user billing',
          processingConfig: { bypassDedupe: true },
        }),
      })
    ).json() as { requestId: string };

    await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'codex',
        prompt: 'fix broken sidebar animation',
        processingConfig: { bypassDedupe: true },
      }),
    });

    // Verify logRawPrompts: false omitted originalPrompt inside stored history
    const listRes = await fetch(`${addr.url}/v2/activity?platform=antigravity`, {
      headers,
    });
    const listJson = (await listRes.json()) as {
      localHistoryEnabled: boolean;
      logRawPrompts: boolean;
      records: PromptProcessingRecord[];
    };
    expect(listJson.localHistoryEnabled).toBe(true);
    expect(listJson.logRawPrompts).toBe(false);
    expect(listJson.records).toHaveLength(1);
    expect(listJson.records[0].originalPrompt).toBeUndefined();
    expect(listJson.records[0].originalPromptRedacted).toBe(true);

    // Search by keyword in intent
    const searchRes = await fetch(`${addr.url}/v2/activity?q=sidebar`, { headers });
    const searchJson = (await searchRes.json()) as {
      records: PromptProcessingRecord[];
    };
    expect(searchJson.records).toHaveLength(1);
    expect(searchJson.records[0].platform).toBe('codex');

    // Export Markdown
    const expRes = await fetch(`${addr.url}/v2/activity/export`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ requestIds: [r1.requestId], format: 'markdown' }),
    });
    const expJson = (await expRes.json()) as { count: number; content: string };
    expect(expJson.count).toBe(1);
    expect(expJson.content).toContain('Redacted by privacy policy');

    // Delete single record
    const delOne = await fetch(`${addr.url}/v2/activity/${r1.requestId}`, {
      method: 'DELETE',
      headers,
    });
    expect(delOne.status).toBe(200);
    const afterDel = (await (
      await fetch(`${addr.url}/v2/activity`, { headers })
    ).json()) as { records: PromptProcessingRecord[] };
    expect(afterDel.records).toHaveLength(1);

    // Clear all history & disable localHistoryEnabled -> subsequent enhancements store 0 history records
    await fetch(`${addr.url}/v2/activity`, { method: 'DELETE', headers });
    await fetch(`${addr.url}/v2/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ logging: { localHistoryEnabled: false } }),
    });
    await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'antigravity',
        prompt: 'add footer copyright note',
        processingConfig: { bypassDedupe: true },
      }),
    });

    const emptyHist = (await (
      await fetch(`${addr.url}/v2/activity`, { headers })
    ).json()) as { localHistoryEnabled: boolean; records: PromptProcessingRecord[] };
    expect(emptyHist.localHistoryEnabled).toBe(false);
    expect(emptyHist.records).toHaveLength(0);
  });

  it('redacts secrets in diagnostic reports and keeps monitoring overhead negligible', async () => {
    // Direct redaction unit verification
    const textRedacted = redactTextSecrets(
      'Authorization: Bearer super_secret_token_xyz API_KEY=sk-abc1234567890123'
    );
    expect(textRedacted.redactedCount).toBeGreaterThanOrEqual(2);
    expect(textRedacted.text).not.toContain('super_secret_token_xyz');
    expect(textRedacted.text).not.toContain('sk-abc1234567890123');

    const objRedacted = redactObjectSecrets({
      token: 'tok-999',
      nested: { password: 'pw', safeField: 'Bearer abcdefghijk' },
    });
    expect(objRedacted.sanitized.token).toBe('[REDACTED]');
    expect(objRedacted.sanitized.nested.password).toBe('[REDACTED]');
    expect(objRedacted.sanitized.nested.safeField).toBe('Bearer [REDACTED]');

    // Live diagnostics suite run
    const dir = makeTempDir('sp-trans-diag-');
    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: join(dir, 'config.json'),
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
      installerOverrides: {
        slopHomeDir: dir,
        antigravityConfigRoot: join(dir, 'missing-ag'),
        claudeUserDir: join(dir, 'missing-cc'),
        codexHomeDir: join(dir, 'missing-cx'),
      },
      beforeEnhanceHook: async (req) => {
        if (req.prompt.includes('LEAK_TEST')) {
          throw new Error('Failed with Bearer secret-leak-token-99999');
        }
      },
    });
    activeServers.push(server);
    const addr = await server.start();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${server.getAuthToken()}`,
    };

    // Trigger an error containing a secret to ensure runtime logs & diagnostic reports scrub it
    await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ platform: 'codex', prompt: 'LEAK_TEST crash' }),
    });

    const diagRes = await fetch(`${addr.url}/v2/diagnostics/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    expect(diagRes.status).toBe(200);
    const report = (await diagRes.json()) as RedactedDiagnosticReport;
    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain('secret-leak-token-99999');
    expect(serialized).not.toContain(server.getAuthToken());
    expect(report.checks.some((c) => c.id === 'runtime_connectivity')).toBe(true);
    expect(report.checks.some((c) => c.id === 'config_validity')).toBe(true);
    expect(report.checks.some((c) => c.id === 'recent_errors')).toBe(true);

    // Performance smoke test: 25 rapid enhancements stay fast
    const t0 = performance.now();
    for (let i = 0; i < 25; i += 1) {
      await fetch(`${addr.url}/v2/enhance`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          platform: 'antigravity',
          prompt: `fix button margin case ${i}`,
          processingConfig: { bypassDedupe: true },
        }),
      });
    }
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(3500);
  });
});
