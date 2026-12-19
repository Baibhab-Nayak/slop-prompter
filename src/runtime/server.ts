import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname } from 'node:path';
import {
  buildBenchmarkRunRecord,
  preparePlatformTaskPairs,
  type CreateBenchmarkRunInput,
} from '../benchmark/evaluator';
import {
  buildBenchmarkPdfString,
  exportBenchmarkCsv,
  exportBenchmarkJson,
} from '../benchmark/exporter';
import {
  aggregatePlatformComparisons,
} from '../benchmark/scoring';
import { detectBenchmarkPlatformCapabilities } from '../benchmark/platformCapabilities';
import { BenchmarkStorage } from '../benchmark/storage';
import {
  BENCHMARK_CATEGORY_LABELS,
  V2_BENCHMARK_SUITE,
  selectBenchmarkTasks,
} from '../benchmark/suite';
import {
  BENCHMARK_SUITE_VERSION,
  DEFAULT_SCORING_WEIGHTS,
  SCORING_METHODOLOGY_VERSION,
  type BenchmarkCategory,
  type BenchmarkConditionSpec,
  type ScenarioObservationInput,
  type ScoringWeights,
} from '../shared/benchmarkProtocol';
import { validateRuntimeConfigInput } from '../config/migrations';
import {
  exportCleanRuntimeConfig,
  previewConfigImport,
} from '../config/portability';
import type { PartialRuntimeConfigV2 } from '../config/types';
import { detectPlatforms } from '../installer/environment';
import type { InstallerPathOverrides } from '../installer/types';
import { setAntigravityHookEnabled } from '../integrations/antigravity';
import type { DeliveryStatus } from '../shared/runtimeProtocol';
import {
  collectIntegrationHealth,
  runDiagnosticSuite,
} from './healthMonitor';
import {
  SlopPrompterRuntime,
  type SlopPrompterRuntimeOptions,
} from './runtimeCore';
import { redactObjectSecrets } from './transparencyBuilder';

const MAX_BODY_BYTES = 64 * 1024;

export interface RuntimeServerOptions extends SlopPrompterRuntimeOptions {
  port?: number;
  authToken?: string;
  requireAuth?: boolean;
  installerOverrides?: InstallerPathOverrides;
  syncHooksOnConfigUpdate?: boolean;
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  body: unknown
): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function isLoopbackAddress(addr: string | undefined): boolean {
  if (!addr) return false;
  return (
    addr === '127.0.0.1' ||
    addr === '::1' ||
    addr === '::ffff:127.0.0.1'
  );
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  return /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(origin);
}

function isAllowedHostHeader(host: string | undefined): boolean {
  if (!host) return true;
  return /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host.trim());
}

function safeDecodePathSegment(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw);
    if (!decoded || decoded.includes('\0')) return null;
    return decoded;
  } catch {
    return null;
  }
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk: Uint8Array | string) => {
      if (settled) return;
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('MALFORMED_JSON'));
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function tokensMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export class SlopPrompterRuntimeServer {
  private readonly runtime: SlopPrompterRuntime;
  private readonly token: string;
  private readonly requireAuth: boolean;
  private readonly configuredPort: number;
  private readonly installerOverrides?: InstallerPathOverrides;
  private readonly syncHooksOnConfigUpdate: boolean;
  private server: Server | null = null;
  private boundPort = 0;

  constructor(options: RuntimeServerOptions = {}) {
    this.runtime = new SlopPrompterRuntime(options);
    const cfg = this.runtime.getConfig();
    this.configuredPort = options.port ?? cfg.server.port;
    this.requireAuth = options.requireAuth ?? cfg.server.requireAuth;
    this.installerOverrides = options.installerOverrides;
    this.syncHooksOnConfigUpdate =
      options.syncHooksOnConfigUpdate ??
      (options.globalConfigPath === undefined ||
        options.installerOverrides !== undefined);
    this.token =
      options.authToken ?? randomBytes(32).toString('hex');
  }

  public getRuntime(): SlopPrompterRuntime {
    return this.runtime;
  }

  public getAuthToken(): string {
    return this.token;
  }

  public getAddress(): { host: '127.0.0.1'; port: number; url: string } {
    return {
      host: '127.0.0.1',
      port: this.boundPort,
      url: `http://127.0.0.1:${this.boundPort}`,
    };
  }

  public isRunning(): boolean {
    return this.server !== null;
  }

  public start(): Promise<{ host: '127.0.0.1'; port: number; url: string }> {
    if (this.server) {
      return Promise.resolve(this.getAddress());
    }

    return new Promise((resolve, reject) => {
      const server = createServer((req, res) => {
        void this.handleHttpRequest(req, res);
      });

      server.on('error', (err) => {
        reject(err);
      });

      server.listen(this.configuredPort, '127.0.0.1', () => {
        this.server = server;
        const addr = server.address() as AddressInfo | null;
        this.boundPort = addr?.port ?? this.configuredPort;
        resolve(this.getAddress());
      });
    });
  }

  public stop(): Promise<void> {
    const server = this.server;
    if (!server) return Promise.resolve();
    this.server = null;
    return new Promise((resolve, reject) => {
      server.closeAllConnections?.();
      server.close((err) => {
        if (err) reject(err);
        else {
          this.boundPort = 0;
          resolve();
        }
      });
    });
  }

  private applyCors(req: IncomingMessage, res: ServerResponse): boolean {
    const originHeader = req.headers.origin;
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    if (!isAllowedOrigin(origin)) {
      return false;
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization'
      );
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, DELETE, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Expose-Headers',
        'X-Slop-Requires-Restart, X-Slop-Applied-Immediately'
      );
    }
    return true;
  }

  private isAuthorized(req: IncomingMessage): boolean {
    if (!this.requireAuth) return true;
    const authHeader = req.headers.authorization;
    const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    if (!raw || !raw.startsWith('Bearer ')) return false;
    const provided = raw.slice('Bearer '.length).trim();
    return Boolean(provided) && tokensMatch(this.token, provided);
  }

  private async handleHttpRequest(
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    // 1. Enforce strict loopback connection source & Host header (anti-DNS-rebinding)
    if (!isLoopbackAddress(req.socket.remoteAddress)) {
      sendJson(res, 403, {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Forbidden: loopback connections only.',
        },
      });
      return;
    }

    const hostHeader = Array.isArray(req.headers.host)
      ? req.headers.host[0]
      : req.headers.host;
    if (!isAllowedHostHeader(hostHeader)) {
      sendJson(res, 403, {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Forbidden: Host header must target loopback.',
        },
      });
      return;
    }

    if (!this.applyCors(req, res)) {
      sendJson(res, 403, {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Origin not permitted by local runtime policy.',
        },
      });
      return;
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = parsedUrl.pathname;
    const query = parsedUrl.searchParams;

    // 2. Public local health endpoint (non-sensitive metadata only)
    if (req.method === 'GET' && path === '/v2/health') {
      sendJson(res, 200, this.runtime.getHealth());
      return;
    }

    // 3. Authenticate all control & enhancement endpoints
    if (!this.isAuthorized(req)) {
      sendJson(res, 401, {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or invalid Bearer token.',
        },
      });
      return;
    }

    if (req.method === 'GET' && path === '/v2/status') {
      sendJson(res, 200, this.runtime.getStatus(this.boundPort));
      return;
    }

    if (req.method === 'GET' && path === '/v2/config') {
      const projectRoot = query.get('projectRoot') ?? undefined;
      const platform = query.get('platform') ?? undefined;
      sendJson(res, 200, this.runtime.getConfig(projectRoot, platform));
      return;
    }

    if (req.method === 'GET' && path === '/v2/config/sources') {
      const projectRoot = query.get('projectRoot') ?? undefined;
      const platform = query.get('platform') ?? undefined;
      sendJson(res, 200, this.runtime.getConfigWithSources(projectRoot, platform));
      return;
    }

    if (req.method === 'GET' && path === '/v2/config/export') {
      const exported = exportCleanRuntimeConfig(this.runtime.getConfig());
      sendJson(res, 200, exported);
      return;
    }

    if (req.method === 'POST' && path === '/v2/config/import/preview') {
      try {
        const rawBody = (await readJsonBody(req)) as
          | { payload?: unknown }
          | Record<string, unknown>;
        const candidate =
          rawBody &&
          typeof rawBody === 'object' &&
          !Array.isArray(rawBody) &&
          'payload' in rawBody
            ? (rawBody as { payload?: unknown }).payload
            : rawBody;
        const preview = previewConfigImport(
          candidate,
          this.runtime.getConfig()
        );
        sendJson(res, 200, preview);
      } catch (err) {
        const isTooLarge =
          err instanceof Error && err.message === 'BODY_TOO_LARGE';
        sendJson(res, isTooLarge ? 413 : 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: isTooLarge
              ? 'Import payload exceeds 64KB limit.'
              : 'Malformed JSON import payload.',
          },
        });
      }
      return;
    }

    if (req.method === 'POST' && path === '/v2/config/import/apply') {
      try {
        const rawBody = (await readJsonBody(req)) as
          | { payload?: unknown }
          | Record<string, unknown>;
        const candidate =
          rawBody &&
          typeof rawBody === 'object' &&
          !Array.isArray(rawBody) &&
          'payload' in rawBody
            ? (rawBody as { payload?: unknown }).payload
            : rawBody;
        const preview = previewConfigImport(
          candidate,
          this.runtime.getConfig()
        );
        if (!preview.ok || !preview.proposedConfig) {
          sendJson(res, 400, {
            error: {
              code: 'VALIDATION_ERROR',
              message: preview.errors[0] ?? 'Invalid imported configuration.',
              details: preview.errors,
            },
          });
          return;
        }
        const updated = this.runtime.updateConfig(
          preview.proposedConfig as PartialRuntimeConfigV2,
          {
            persistGlobal: true,
          }
        );
        sendJson(res, 200, {
          ok: true,
          config: updated,
          appliedDiffCount: preview.diff.length,
          migrationNotes: preview.warnings,
        });
      } catch {
        sendJson(res, 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: 'Malformed JSON import payload.',
          },
        });
      }
      return;
    }

    if (req.method === 'POST' && path === '/v2/config/backup') {
      const backupPath = this.runtime.backupConfig();
      sendJson(res, 200, { ok: true, backupPath });
      return;
    }

    if (req.method === 'POST' && path === '/v2/config/restore') {
      const result = this.runtime.restoreConfig();
      sendJson(res, result.ok ? 200 : 404, result);
      return;
    }

    if (req.method === 'POST' && path === '/v2/config/reset') {
      const sessionOnly = query.get('sessionOnly') === 'true';
      const config = this.runtime.resetConfig({ persistGlobal: !sessionOnly });
      sendJson(res, 200, { ok: true, config });
      return;
    }

    if (req.method === 'GET' && path === '/v2/config/project') {
      const projectRoot = query.get('projectRoot')?.trim();
      if (!projectRoot || projectRoot.includes('\0')) {
        sendJson(res, 400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Missing or invalid query parameter: projectRoot.',
          },
        });
        return;
      }
      sendJson(res, 200, {
        projectRoot,
        projectConfig: this.runtime.loadProjectConfig(projectRoot),
        effectiveConfig: this.runtime.getConfig(projectRoot),
      });
      return;
    }

    if (req.method === 'PUT' && path === '/v2/config/project') {
      try {
        const body = (await readJsonBody(req)) as {
          projectRoot?: string;
          config?: PartialRuntimeConfigV2;
        } & PartialRuntimeConfigV2;
        const projectRoot =
          query.get('projectRoot')?.trim() ??
          (typeof body.projectRoot === 'string' ? body.projectRoot.trim() : '');
        if (!projectRoot || projectRoot.includes('\0')) {
          sendJson(res, 400, {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'A valid projectRoot directory is required to save project preferences.',
            },
          });
          return;
        }
        const patch: PartialRuntimeConfigV2 =
          body.config && typeof body.config === 'object'
            ? body.config
            : (() => {
                const clone = { ...body } as Record<string, unknown>;
                delete clone.projectRoot;
                return clone as PartialRuntimeConfigV2;
              })();
        const validation = validateRuntimeConfigInput(patch);
        if (!validation.valid) {
          sendJson(res, 400, {
            error: {
              code: 'VALIDATION_ERROR',
              message: validation.errors[0] ?? 'Invalid project configuration.',
              details: validation.errors,
            },
          });
          return;
        }
        const saved = this.runtime.saveProjectConfig(
          projectRoot,
          validation.patch
        );
        sendJson(res, 200, {
          ok: true,
          projectRoot,
          projectConfig: saved,
          effectiveConfig: this.runtime.getConfig(projectRoot),
        });
      } catch (err) {
        const isTooLarge =
          err instanceof Error && err.message === 'BODY_TOO_LARGE';
        sendJson(res, isTooLarge ? 413 : 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: isTooLarge
              ? 'Request body too large.'
              : 'Malformed JSON body.',
          },
        });
      }
      return;
    }

    if (req.method === 'GET' && path === '/v2/platforms') {
      const slopHomeDir =
        this.installerOverrides?.slopHomeDir ??
        dirname(this.runtime.getGlobalConfigPath());
      const detected = await detectPlatforms({
        ...this.installerOverrides,
        slopHomeDir,
      });
      const cfg = this.runtime.getConfig();
      const platforms = detected.map((item) => {
        const platformCfg = cfg.platforms[item.id];
        const telemetry = this.runtime.getPlatformTelemetryFor(item.id);
        const autoEnhance = platformCfg?.autoEnhance ?? true;
        const runtimeConnected = true;
        const enabled = Boolean(platformCfg?.enabled ?? item.enabled);
        const active = Boolean(
          item.installed &&
            cfg.enabled &&
            cfg.autoEnhance &&
            enabled &&
            autoEnhance &&
            runtimeConnected
        );
        return {
          ...item,
          enabled,
          autoEnhance,
          active,
          runtimeConnected,
          defaultIntensity: platformCfg?.defaultIntensity,
          defaultPersonality: platformCfg?.defaultPersonality,
          maxGuidanceChars:
            platformCfg?.maxGuidanceChars ?? cfg.maxGuidanceChars,
          telemetry,
        };
      });
      sendJson(res, 200, {
        globalEnabled: cfg.enabled,
        globalAutoEnhance: cfg.autoEnhance,
        platforms,
      });
      return;
    }

    if (req.method === 'GET' && path === '/v2/history') {
      sendJson(res, 200, { entries: this.runtime.getHistory() });
      return;
    }

    if (req.method === 'DELETE' && path === '/v2/history') {
      this.runtime.clearHistory();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && path === '/v2/metrics') {
      sendJson(res, 200, this.runtime.getRuntimeStats());
      return;
    }

    if (req.method === 'GET' && path === '/v2/health/integrations') {
      const probe = query.get('probe') === 'true';
      const slopHomeDir =
        this.installerOverrides?.slopHomeDir ??
        dirname(this.runtime.getGlobalConfigPath());
      const integrations = await collectIntegrationHealth({
        runtime: this.runtime,
        runtimeConnected: true,
        overrides: {
          ...this.installerOverrides,
          slopHomeDir,
        },
        probeCommunication: probe,
      });
      sendJson(res, 200, { integrations });
      return;
    }

    if (req.method === 'POST' && path === '/v2/diagnostics/run') {
      const slopHomeDir =
        this.installerOverrides?.slopHomeDir ??
        dirname(this.runtime.getGlobalConfigPath());
      const report = await runDiagnosticSuite({
        runtime: this.runtime,
        runtimeUrl: this.boundPort > 0 ? this.getAddress().url : undefined,
        overrides: {
          ...this.installerOverrides,
          slopHomeDir,
        },
      });
      sendJson(res, 200, report);
      return;
    }

    if (req.method === 'GET' && path === '/v2/activity') {
      const cfg = this.runtime.getConfig();
      const limitParam = Number(query.get('limit'));
      const records = this.runtime.getActivityRecords({
        platform: query.get('platform') ?? undefined,
        status: query.get('status') ?? undefined,
        query: query.get('q') ?? undefined,
        from: query.get('from') ?? undefined,
        to: query.get('to') ?? undefined,
        limit: Number.isFinite(limitParam) && limitParam > 0 ? limitParam : undefined,
      });
      sendJson(res, 200, {
        localHistoryEnabled: cfg.logging.localHistoryEnabled,
        logRawPrompts: cfg.logging.logRawPrompts,
        records,
      });
      return;
    }

    if (req.method === 'DELETE' && path === '/v2/activity') {
      this.runtime.clearHistory();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'POST' && path === '/v2/activity/export') {
      try {
        const body = (await readJsonBody(req)) as {
          requestIds?: string[];
          format?: 'json' | 'markdown';
        };
        const all = this.runtime.getActivityRecords();
        const selected =
          Array.isArray(body.requestIds) && body.requestIds.length > 0
            ? all.filter((r) => body.requestIds!.includes(r.requestId))
            : all;
        const { sanitized } = redactObjectSecrets(selected);
        if (body.format === 'markdown') {
          const md = sanitized
            .map((r) => {
              const header = `## ${r.requestId} (${r.platform} · ${r.runtimeStatus} · ${r.deliveryStatus})`;
              const prompt = r.originalPrompt
                ? `**Original Prompt:**\n> ${r.originalPrompt}\n`
                : `**Original Prompt:** _Redacted by privacy policy_\n`;
              const guidance = r.generatedGuidance.text
                ? `**Enhanced Guidance:**\n\`\`\`\n${r.generatedGuidance.text}\n\`\`\`\n`
                : '';
              const why =
                r.decisionExplanations.length > 0
                  ? `**Decisions:**\n${r.decisionExplanations.map((d) => `- ${d}`).join('\n')}\n`
                  : '';
              return `${header}\n\n- Timestamp: ${r.timestamp}\n- Duration: ${r.durationMs}ms\n- Mode: ${r.selectedIntensity} (${r.adaptiveLevel ?? 'n/a'})\n\n${prompt}\n${guidance}\n${why}`;
            })
            .join('\n---\n\n');
          sendJson(res, 200, {
            format: 'markdown',
            count: sanitized.length,
            content: md,
          });
        } else {
          sendJson(res, 200, {
            format: 'json',
            count: sanitized.length,
            records: sanitized,
          });
        }
      } catch {
        sendJson(res, 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: 'Malformed activity export payload.',
          },
        });
      }
      return;
    }

    if (path.startsWith('/v2/activity/')) {
      const requestId = safeDecodePathSegment(
        path.slice('/v2/activity/'.length)
      );
      if (!requestId) {
        sendJson(res, 400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid activity requestId.',
          },
        });
        return;
      }
      if (req.method === 'GET') {
        const record = this.runtime.getActivityRecord(requestId);
        if (!record) {
          sendJson(res, 404, {
            error: {
              code: 'VALIDATION_ERROR',
              message: `Activity record "${requestId}" not found.`,
            },
          });
          return;
        }
        sendJson(res, 200, record);
        return;
      }
      if (req.method === 'DELETE') {
        const deleted = this.runtime.deleteActivityRecord(requestId);
        sendJson(res, deleted ? 200 : 404, { ok: deleted, requestId });
        return;
      }
    }

    if (req.method === 'POST' && path === '/v2/delivery') {
      try {
        const body = (await readJsonBody(req)) as {
          requestId?: string;
          deliveryStatus?: DeliveryStatus;
          deliveryNote?: string;
        };
        if (!body.requestId || !body.deliveryStatus) {
          sendJson(res, 400, {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'requestId and deliveryStatus are required.',
            },
          });
          return;
        }
        const updated = this.runtime.recordDeliveryStatus(
          body.requestId,
          body.deliveryStatus,
          body.deliveryNote
        );
        sendJson(res, updated ? 200 : 404, { ok: updated });
      } catch {
        sendJson(res, 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: 'Malformed delivery status payload.',
          },
        });
      }
      return;
    }

    if (req.method === 'GET' && path === '/v2/benchmark/suite') {
      sendJson(res, 200, {
        suiteVersion: BENCHMARK_SUITE_VERSION,
        methodologyVersion: SCORING_METHODOLOGY_VERSION,
        defaultWeights: DEFAULT_SCORING_WEIGHTS,
        categories: BENCHMARK_CATEGORY_LABELS,
        tasks: V2_BENCHMARK_SUITE,
        platformCapabilities: detectBenchmarkPlatformCapabilities(),
      });
      return;
    }

    if (req.method === 'POST' && path === '/v2/benchmark/prepare') {
      try {
        const body = (await readJsonBody(req)) as {
          platform?: 'antigravity' | 'claude-code' | 'codex';
          categories?: BenchmarkCategory[];
          taskIds?: string[];
        };
        const platform = body.platform ?? 'antigravity';
        if (
          platform !== 'antigravity' &&
          platform !== 'claude-code' &&
          platform !== 'codex'
        ) {
          sendJson(res, 400, {
            error: {
              code: 'VALIDATION_ERROR',
              message: `Unsupported benchmark platform "${String(platform)}".`,
            },
          });
          return;
        }
        const tasks = selectBenchmarkTasks({
          categories: body.categories,
          taskIds: body.taskIds,
        });
        const pairs = await preparePlatformTaskPairs(
          tasks,
          platform,
          this.runtime.getGlobalConfigPath()
        );
        sendJson(res, 200, {
          platform,
          taskCount: pairs.length,
          pairs,
        });
      } catch {
        sendJson(res, 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: 'Malformed benchmark prepare payload.',
          },
        });
      }
      return;
    }

    if (req.method === 'GET' && path === '/v2/benchmark/runs') {
      const storage = BenchmarkStorage.fromGlobalConfigPath(
        this.runtime.getGlobalConfigPath()
      );
      const runs = storage.loadAll();
      sendJson(res, 200, {
        runs,
        comparisons: aggregatePlatformComparisons(runs),
      });
      return;
    }

    if (req.method === 'POST' && path === '/v2/benchmark/runs') {
      try {
        const body = (await readJsonBody(req)) as {
          platform?: 'antigravity' | 'claude-code' | 'codex';
          baselineCondition?: BenchmarkConditionSpec;
          enhancedCondition?: BenchmarkConditionSpec;
          scoringWeights?: ScoringWeights;
          entries?: Array<{
            taskId?: string;
            enhancedGuidanceText?: string;
            adapterDeliveryMode?: 'supplementary_context' | 'skipped' | 'unsupported';
            trials: Array<{
              baseline: ScenarioObservationInput;
              enhanced: ScenarioObservationInput;
            }>;
          }>;
          limitations?: string[];
        };
        if (
          !body.platform ||
          !body.baselineCondition ||
          !body.enhancedCondition ||
          !Array.isArray(body.entries) ||
          body.entries.length === 0
        ) {
          sendJson(res, 400, {
            error: {
              code: 'VALIDATION_ERROR',
              message:
                'platform, baselineCondition, enhancedCondition, and entries are required.',
            },
          });
          return;
        }

        const resolvedEntries: CreateBenchmarkRunInput['entries'] = [];
        for (const item of body.entries) {
          const task = V2_BENCHMARK_SUITE.find((t) => t.id === item.taskId);
          if (!task) {
            sendJson(res, 400, {
              error: {
                code: 'VALIDATION_ERROR',
                message: `Unknown benchmark taskId "${String(item.taskId)}".`,
              },
            });
            return;
          }
          resolvedEntries.push({
            task,
            enhancedGuidanceText: item.enhancedGuidanceText ?? '',
            adapterDeliveryMode: item.adapterDeliveryMode ?? 'supplementary_context',
            trials: item.trials,
          });
        }

        const run = buildBenchmarkRunRecord({
          platform: body.platform,
          baselineCondition: body.baselineCondition,
          enhancedCondition: body.enhancedCondition,
          scoringWeights: body.scoringWeights,
          slopPrompterVersion: this.runtime.getRuntimeStats().runtimeVersion,
          entries: resolvedEntries,
          limitations: body.limitations,
        });

        const storage = BenchmarkStorage.fromGlobalConfigPath(
          this.runtime.getGlobalConfigPath()
        );
        const runs = storage.saveRun(run);
        sendJson(res, 201, {
          run,
          runs,
          comparisons: aggregatePlatformComparisons(runs),
        });
      } catch (err) {
        sendJson(res, 400, {
          error: {
            code: 'VALIDATION_ERROR',
            message:
              err instanceof Error
                ? err.message
                : 'Could not evaluate benchmark run.',
          },
        });
      }
      return;
    }

    if (path.startsWith('/v2/benchmark/runs/') && req.method === 'DELETE') {
      const runId = safeDecodePathSegment(
        path.slice('/v2/benchmark/runs/'.length)
      );
      if (!runId) {
        sendJson(res, 400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid benchmark runId.',
          },
        });
        return;
      }
      const storage = BenchmarkStorage.fromGlobalConfigPath(
        this.runtime.getGlobalConfigPath()
      );
      const ok = storage.deleteRun(runId);
      const runs = storage.loadAll();
      sendJson(res, ok ? 200 : 404, {
        ok,
        runs,
        comparisons: aggregatePlatformComparisons(runs),
      });
      return;
    }

    if (req.method === 'POST' && path === '/v2/benchmark/export') {
      try {
        const body = (await readJsonBody(req)) as {
          runId?: string;
          format?: 'json' | 'csv' | 'pdf';
          includePrivateDetails?: boolean;
        };
        const storage = BenchmarkStorage.fromGlobalConfigPath(
          this.runtime.getGlobalConfigPath()
        );
        const runs = storage.loadAll();
        const run = runs.find((r) => r.runId === body.runId);
        if (!run) {
          sendJson(res, 404, {
            error: {
              code: 'VALIDATION_ERROR',
              message: `Benchmark run "${String(body.runId)}" not found.`,
            },
          });
          return;
        }

        const format = body.format ?? 'json';
        const includePrivateDetails = Boolean(body.includePrivateDetails);
        if (format === 'pdf') {
          const pdfStr = buildBenchmarkPdfString(run, {
            includePrivateDetails,
          });
          sendJson(res, 200, {
            filename: `${run.runId}-${run.platform}.pdf`,
            mimeType: 'application/pdf',
            contentBase64: btoa(pdfStr),
          });
        } else if (format === 'csv') {
          sendJson(res, 200, {
            filename: `${run.runId}-${run.platform}.csv`,
            mimeType: 'text/csv;charset=utf-8',
            content: exportBenchmarkCsv(run, { includePrivateDetails }),
          });
        } else {
          sendJson(res, 200, {
            filename: `${run.runId}-${run.platform}.json`,
            mimeType: 'application/json;charset=utf-8',
            content: exportBenchmarkJson(run, { includePrivateDetails }),
          });
        }
      } catch {
        sendJson(res, 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: 'Malformed benchmark export payload.',
          },
        });
      }
      return;
    }

    if (req.method === 'GET' && path === '/v2/logs') {
      sendJson(res, 200, { records: this.runtime.getLogs() });
      return;
    }

    if (req.method === 'PUT' && path === '/v2/config') {
      try {
        const body = await readJsonBody(req);
        const validation = validateRuntimeConfigInput(body);
        if (!validation.valid) {
          sendJson(res, 400, {
            error: {
              code: 'VALIDATION_ERROR',
              message: validation.errors[0] ?? 'Invalid configuration patch.',
              details: validation.errors,
            },
          });
          return;
        }
        const beforeCfg = this.runtime.getConfig();
        const sessionOnly = query.get('sessionOnly') === 'true';
        const updated = this.runtime.updateConfig(validation.patch, {
          persistGlobal: !sessionOnly,
        });

        const requiresRestartFields: string[] = [];
        if (updated.server.port !== beforeCfg.server.port) {
          requiresRestartFields.push('server.port');
        }
        if (updated.server.requireAuth !== beforeCfg.server.requireAuth) {
          requiresRestartFields.push('server.requireAuth');
        }

        if (
          this.syncHooksOnConfigUpdate &&
          validation.patch.platforms?.antigravity?.enabled !== undefined
        ) {
          try {
            setAntigravityHookEnabled(
              validation.patch.platforms.antigravity.enabled,
              {
                antigravityConfigRoot:
                  this.installerOverrides?.antigravityConfigRoot,
                slopGlobalConfigPath: this.runtime.getGlobalConfigPath(),
                workspaceRoot: this.installerOverrides?.workspaceRoot,
              }
            );
          } catch {
            // Centralized runtime update remains authoritative even if optional hook file sync fails
          }
        }

        res.setHeader('X-Slop-Applied-Immediately', 'true');
        if (requiresRestartFields.length > 0) {
          res.setHeader(
            'X-Slop-Requires-Restart',
            requiresRestartFields.join(',')
          );
        }
        sendJson(res, 200, updated);
      } catch (err) {
        const isTooLarge =
          err instanceof Error && err.message === 'BODY_TOO_LARGE';
        sendJson(res, isTooLarge ? 413 : 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: isTooLarge
              ? 'Request body too large.'
              : 'Malformed JSON body.',
          },
        });
      }
      return;
    }

    if (req.method === 'POST' && path === '/v2/toggle') {
      try {
        const body = (await readJsonBody(req)) as { enabled?: boolean };
        const current = this.runtime.getConfig();
        const nextEnabled =
          typeof body.enabled === 'boolean' ? body.enabled : !current.enabled;
        const updated = this.runtime.setEnabled(nextEnabled);
        sendJson(res, 200, { enabled: updated.enabled });
      } catch {
        sendJson(res, 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: 'Malformed JSON body.',
          },
        });
      }
      return;
    }

    if (req.method === 'POST' && path === '/v2/enhance') {
      let body: unknown;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const isTooLarge =
          err instanceof Error && err.message === 'BODY_TOO_LARGE';
        sendJson(res, isTooLarge ? 413 : 400, {
          error: {
            code: 'MALFORMED_JSON',
            message: isTooLarge
              ? 'Request body exceeds 64KB limit.'
              : 'Malformed JSON request body.',
          },
        });
        return;
      }

      const result = await this.runtime.enhance(body);
      sendJson(res, result.httpStatus, result.response);
      return;
    }

    sendJson(res, 404, {
      error: {
        code: 'VALIDATION_ERROR',
        message: `Unknown route: ${req.method} ${path}`,
      },
    });
  }
}
