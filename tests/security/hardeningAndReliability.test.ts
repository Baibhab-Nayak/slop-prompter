import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runUninstaller } from '../../src/installer/uninstaller';
import { validateEnhancementRequest } from '../../src/runtime/requestValidator';
import { SlopPrompterRuntime } from '../../src/runtime/runtimeCore';
import { SlopPrompterRuntimeServer } from '../../src/runtime/server';

const tempDirs: string[] = [];
const activeServers: SlopPrompterRuntimeServer[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop();
    if (srv) await srv.stop();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function rawLoopbackRequest(params: {
  port: number;
  path: string;
  headers?: Record<string, string>;
}): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: params.port,
        path: params.path,
        method: 'GET',
        headers: params.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

describe('V2 Security, Reliability & Performance Hardening', () => {
  it('blocks DNS rebinding Host headers, invalid Origins, malformed percent-encoding, and null-byte projectRoot', async () => {
    const dir = makeTempDir('sp-sec-');
    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: join(dir, 'config.json'),
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
    });
    activeServers.push(server);
    const addr = await server.start();
    const authHeaders = { Authorization: `Bearer ${server.getAuthToken()}` };

    // 1. DNS rebinding Host header -> 403
    const rebind = await rawLoopbackRequest({
      port: addr.port,
      path: '/v2/health',
      headers: { Host: 'evil.example.com' },
    });
    expect(rebind.statusCode).toBe(403);

    // 2. Disallowed CORS Origin -> 403
    const badOrigin = await rawLoopbackRequest({
      port: addr.port,
      path: '/v2/health',
      headers: { Origin: 'https://attacker.example' },
    });
    expect(badOrigin.statusCode).toBe(403);

    // 3. Malformed percent-encoding in route params -> 400 (never crashes with URIError)
    const badActivityId = await rawLoopbackRequest({
      port: addr.port,
      path: '/v2/activity/%E0%A4%A',
      headers: authHeaders,
    });
    expect(badActivityId.statusCode).toBe(400);

    const badBenchId = await fetch(`${addr.url}/v2/benchmark/runs/%E0%A4%A`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    expect(badBenchId.status).toBe(400);

    // 4. Null byte in projectRoot -> 400
    const nullProj = await fetch(
      `${addr.url}/v2/config/project?projectRoot=${encodeURIComponent('/tmp/bad\0path')}`,
      { headers: authHeaders }
    );
    expect(nullProj.status).toBe(400);

    // 5. Missing Bearer token -> 401
    const unauth = await fetch(`${addr.url}/v2/metrics`);
    expect(unauth.status).toBe(401);
  });

  it('refuses unsafe complete_removal on user home directory and accepts minimal/focused request modes', async () => {
    const refused = await runUninstaller({
      scope: 'complete_removal',
      confirmCompleteRemoval: true,
      slopHomeDir: homedir(),
    });
    expect(refused.ok).toBe(false);
    expect(refused.message).toContain('Refused complete removal');

    const minReq = validateEnhancementRequest({
      platform: 'antigravity',
      prompt: 'fix typo in title',
      enhancementMode: 'minimal',
    });
    expect(minReq.valid).toBe(true);

    const focReq = validateEnhancementRequest({
      platform: 'claude-code',
      prompt: 'fix login error',
      enhancementMode: 'focused',
    });
    expect(focReq.valid).toBe(true);
  });

  it('handles 20 concurrent enhancement requests safely and records real baseline latency metrics', async () => {
    const dir = makeTempDir('sp-perf-');
    const serverStartT0 = performance.now();
    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: join(dir, 'config.json'),
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
    });
    activeServers.push(server);
    const addr = await server.start();
    const startupMs = Number((performance.now() - serverStartT0).toFixed(2));
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${server.getAuthToken()}`,
    };

    // Concurrent batch (20 parallel HTTP requests)
    const batchT0 = performance.now();
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        fetch(`${addr.url}/v2/enhance`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            platform: i % 3 === 0 ? 'antigravity' : i % 3 === 1 ? 'claude-code' : 'codex',
            prompt: `fix bug in module ${i} without breaking existing tests`,
            processingConfig: { bypassDedupe: true },
          }),
        })
      )
    );
    const batchMs = Number((performance.now() - batchT0).toFixed(2));
    for (const res of responses) {
      expect(res.status).toBe(200);
    }

    // In-process engine throughput check (50 sequential enhancements)
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
      initialConfig: { logging: { localHistoryEnabled: false } },
      writeStderr: false,
    });
    const seqT0 = performance.now();
    for (let i = 0; i < 50; i += 1) {
      const r = await runtime.enhance({
        platform: 'claude-code',
        prompt: `refactor helper ${i} cleanly`,
        processingConfig: { bypassDedupe: true },
      });
      expect(r.httpStatus).toBe(200);
    }
    const seqAvgMs = Number(((performance.now() - seqT0) / 50).toFixed(2));

    const statsRes = await fetch(`${addr.url}/v2/metrics`, { headers });
    const stats = (await statsRes.json()) as {
      activeRequests: number;
      completedRequests: number;
      memoryUsage?: { rssBytes: number; heapUsedBytes: number };
    };
    expect(stats.activeRequests).toBe(0);
    expect(stats.completedRequests).toBe(20);

    // Emit measured stats transparently for QA report capture
    console.info(
      `[PERF_MEASURED] startupMs=${startupMs} concurrent20HttpMs=${batchMs} inProcess50AvgMs=${seqAvgMs} rssMb=${stats.memoryUsage ? (stats.memoryUsage.rssBytes / (1024 * 1024)).toFixed(1) : 'n/a'} heapUsedMb=${stats.memoryUsage ? (stats.memoryUsage.heapUsedBytes / (1024 * 1024)).toFixed(1) : 'n/a'}`
    );

    expect(startupMs).toBeLessThan(1500);
    expect(seqAvgMs).toBeLessThan(100);
  });
});
