import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigManager } from '../../src/config/configManager';
import { createDefaultRuntimeConfig } from '../../src/config/defaults';
import {
  migrateRuntimeConfig,
  validateRuntimeConfigInput,
} from '../../src/config/migrations';
import {
  exportCleanRuntimeConfig,
  previewConfigImport,
  stripSensitiveFields,
} from '../../src/config/portability';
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

describe('Centralized V2 Configuration & Control Center', () => {
  it('enforces strict validation, loopback host lock, and disabled telemetry', () => {
    const badPort = validateRuntimeConfigInput({ server: { port: 80 } });
    expect(badPort.valid).toBe(false);
    expect(badPort.errors.some((e) => e.includes('server.port'))).toBe(true);

    const badIntensity = validateRuntimeConfigInput({
      defaultIntensity: 'godmode',
    });
    expect(badIntensity.valid).toBe(false);

    const nonLoopback = validateRuntimeConfigInput({
      server: { host: '0.0.0.0', port: 4318 },
      logging: { telemetryEnabled: true },
    });
    expect(nonLoopback.valid).toBe(true);
    expect(nonLoopback.warnings.some((w) => w.includes('127.0.0.1'))).toBe(true);

    const dir = makeTempDir('sp-cfg-val-');
    const cfgPath = join(dir, 'config.json');
    const mgr = new ConfigManager({ globalConfigPath: cfgPath });
    const updated = mgr.update({
      server: { host: '0.0.0.0' as '127.0.0.1', port: 4321 },
      logging: { telemetryEnabled: true as unknown as false },
    });
    expect(updated.server.host).toBe('127.0.0.1');
    expect(updated.logging.telemetryEnabled).toBe(false);
  });

  it('migrates V1 preferences cleanly to V2 schema and handles corrupt JSON safely', () => {
    const v1Migration = migrateRuntimeConfig({
      schemaVersion: 1,
      defaultPlatform: 'claude-code',
      defaultMode: 'extreme',
      defaultPersonality: 'minimal_changes',
      defaultDontBreakMyShit: false,
      defaultBrutalMode: true,
      defaultZeroContextMode: true,
      autoSaveHistory: false,
    });
    expect(v1Migration.migrated).toBe(true);
    expect(v1Migration.fromVersion).toBe(1);
    expect(v1Migration.patch.defaultIntensity).toBe('extreme');
    expect(v1Migration.patch.defaultPersonality).toBe('minimal_changes');
    expect(v1Migration.patch.preferences?.dontBreakMyShit).toBe(false);
    expect(v1Migration.patch.preferences?.brutalMode).toBe(true);
    expect(v1Migration.patch.preferences?.zeroContextMode).toBe(true);
    expect(v1Migration.patch.logging?.localHistoryEnabled).toBe(false);

    const dir = makeTempDir('sp-cfg-corrupt-');
    const cfgPath = join(dir, 'config.json');
    writeFileSync(cfgPath, '{ invalid json ::::', 'utf8');

    const mgr = new ConfigManager({ globalConfigPath: cfgPath });
    const loaded = mgr.load();
    expect(loaded.config.schemaVersion).toBe(2);
    expect(loaded.sources.warnings.length).toBeGreaterThan(0);
  });

  it('applies exact 4-tier precedence and isolates platform + project overrides', async () => {
    const root = makeTempDir('sp-cfg-prec-');
    const cfgPath = join(root, 'global-config.json');
    const cppProject = join(root, 'cpp-project');
    const otherProject = join(root, 'other-project');
    mkdirSync(cppProject, { recursive: true });
    mkdirSync(otherProject, { recursive: true });

    writeFileSync(
      cfgPath,
      JSON.stringify({
        schemaVersion: 2,
        defaultIntensity: 'quick',
        defaultPersonality: 'direct',
        platforms: {
          antigravity: { enabled: true, defaultIntensity: 'detailed' },
          codex: { enabled: true, defaultPersonality: 'professional' },
        },
        preferences: {
          preferMinimalChanges: false,
        },
      }),
      'utf8'
    );

    writeFileSync(
      join(cppProject, '.slop-prompter.json'),
      JSON.stringify({
        defaultIntensity: 'extreme',
        preferences: {
          preferMinimalChanges: true,
          avoidUnnecessaryDependencies: true,
          preferredLanguages: ['C++'],
          customGuidelines: ['Prefer RAII and smart pointers'],
        },
      }),
      'utf8'
    );

    const mgr = new ConfigManager({ globalConfigPath: cfgPath });

    // 1. Platform override beats global for antigravity
    const agOnly = mgr.load(otherProject, 'antigravity').config;
    expect(agOnly.defaultIntensity).toBe('detailed');
    expect(agOnly.preferences.preferMinimalChanges).toBe(false);
    expect(agOnly.preferences.preferredLanguages).toEqual([]);

    // 2. Codex stays isolated from Antigravity override
    const cxOnly = mgr.load(otherProject, 'codex').config;
    expect(cxOnly.defaultIntensity).toBe('quick');
    expect(cxOnly.defaultPersonality).toBe('professional');

    // 3. Project override beats platform & global ONLY inside cppProject
    const cppResolved = mgr.load(cppProject, 'antigravity').config;
    expect(cppResolved.defaultIntensity).toBe('extreme');
    expect(cppResolved.preferences.preferMinimalChanges).toBe(true);
    expect(cppResolved.preferences.preferredLanguages).toEqual(['C++']);

    // 4. Session override beats project override
    mgr.update({ defaultIntensity: 'quick' }, { persistGlobal: false });
    const sessionBeat = mgr.load(cppProject, 'antigravity').config;
    expect(sessionBeat.defaultIntensity).toBe('quick');
    mgr.clearSessionOverride();

    // 5. Explicit prompt instruction beats stored preferMinimalChanges at runtime
    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: cfgPath,
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
    });
    activeServers.push(server);
    const addr = await server.start();

    const res = await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${server.getAuthToken()}`,
      },
      body: JSON.stringify({
        platform: 'antigravity',
        projectRoot: cppProject,
        prompt: 'Rewrite the parser from scratch in modern C++20',
      }),
    });
    const payload = (await res.json()) as {
      status: string;
      enhancedGuidance: { text: string };
      warnings: string[];
    };
    expect(res.status).toBe(200);
    expect(payload.status).toBe('enhanced');
    // Project language/guideline surfaced without overwriting user rewrite request
    expect(payload.enhancedGuidance.text).toContain('C++');
    expect(
      payload.enhancedGuidance.text.toLowerCase().includes('from scratch') ||
        payload.enhancedGuidance.text.toLowerCase().includes('rewrite') ||
        payload.warnings.some((w) => w.toLowerCase().includes('rewrite'))
    ).toBe(true);
  });

  it('exports clean config without secrets and builds accurate import diff preview', () => {
    const base = createDefaultRuntimeConfig();
    const polluted = {
      ...base,
      authToken: 'secret-abc',
      api_key: 'sk-1234',
      defaultIntensity: 'extreme',
      preferences: {
        ...base.preferences,
        avoidUnnecessaryDependencies: false,
      },
    };

    const stripped = stripSensitiveFields(polluted) as Record<string, unknown>;
    expect('authToken' in stripped).toBe(false);
    expect('api_key' in stripped).toBe(false);

    const exported = exportCleanRuntimeConfig(polluted as unknown as typeof base);
    expect('authToken' in (exported as unknown as Record<string, unknown>)).toBe(false);

    const preview = previewConfigImport(polluted, base);
    expect(preview.ok).toBe(true);
    expect(preview.diff.some((d) => d.path === 'defaultIntensity' && d.after === 'extreme')).toBe(true);
    expect(
      preview.diff.some(
        (d) =>
          d.path === 'preferences.avoidUnnecessaryDependencies' &&
          d.after === false
      )
    ).toBe(true);

    const badPreview = previewConfigImport('{ invalid', base);
    expect(badPreview.ok).toBe(false);
    expect(badPreview.errors.length).toBeGreaterThan(0);
  });

  it('supports backup, restore, and factory reset on ConfigManager', () => {
    const dir = makeTempDir('sp-cfg-backup-');
    const cfgPath = join(dir, 'config.json');
    const mgr = new ConfigManager({ globalConfigPath: cfgPath });

    mgr.update({ defaultPersonality: 'extremely_detailed' }, { persistGlobal: true });
    const backupPath = mgr.backupGlobalConfig();
    expect(existsSync(backupPath)).toBe(true);

    mgr.resetToDefaults({ persistGlobal: true });
    expect(mgr.getCurrent().defaultPersonality).toBe('direct');

    const restored = mgr.restoreGlobalConfigBackup();
    expect(restored.ok).toBe(true);
    expect(restored.config.defaultPersonality).toBe('extremely_detailed');
  });

  it('applies Control Center HTTP endpoints immediately and honors toggles in runtime execution', async () => {
    const dir = makeTempDir('sp-cfg-http-');
    const cfgPath = join(dir, 'config.json');
    const projDir = join(dir, 'sample-repo');
    mkdirSync(join(projDir, 'src'), { recursive: true });
    writeFileSync(
      join(projDir, 'package.json'),
      JSON.stringify({ name: 'sample-repo', scripts: { test: 'vitest run' } }),
      'utf8'
    );
    writeFileSync(join(projDir, 'src', 'navbar.tsx'), 'export const Nav = () => null;', 'utf8');

    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: cfgPath,
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
      installerOverrides: {
        slopHomeDir: dir,
        antigravityConfigRoot: join(dir, 'missing-ag'),
        claudeUserDir: join(dir, 'missing-cc'),
        codexHomeDir: join(dir, 'missing-cx'),
      },
    });
    activeServers.push(server);
    const addr = await server.start();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${server.getAuthToken()}`,
    };

    // 1. Platform status endpoint reports honest not-installed/inactive status
    const platRes = await fetch(`${addr.url}/v2/platforms`, { headers });
    expect(platRes.status).toBe(200);
    const platJson = (await platRes.json()) as {
      platforms: Array<{ id: string; installed: boolean; active: boolean }>;
    };
    expect(platJson.platforms).toHaveLength(3);
    expect(platJson.platforms.every((p) => !p.installed && !p.active)).toBe(true);

    // 2. PUT /v2/config toggles DBMShit preferences and project awareness immediately
    const updateRes = await fetch(`${addr.url}/v2/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        enhancement: { injectionIntensity: 'thorough' },
        preferences: {
          avoidUnnecessaryDependencies: true,
          explainBeforeDeletingFiles: true,
        },
        projectAwareness: { enabled: true, detectTestAndBuild: true },
      }),
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.headers.get('X-Slop-Applied-Immediately')).toBe('true');

    // Run enhance -> sees test script and dependency/delete rules
    const enhance1 = await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'antigravity',
        projectRoot: projDir,
        prompt: 'fix navbar alignment',
        processingConfig: { bypassDedupe: true },
      }),
    });
    const body1 = (await enhance1.json()) as {
      status: string;
      enhancedGuidance: { text: string };
    };
    expect(body1.status).toBe('enhanced');
    expect(body1.enhancedGuidance.text).toContain('Test command: npm test');
    expect(body1.enhancedGuidance.text).toContain('src/navbar.tsx');

    // 3. Disable project awareness & autoEnhance=false cleanly without restart
    await fetch(`${addr.url}/v2/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        projectAwareness: { enabled: false },
        logging: { localHistoryEnabled: false },
      }),
    });

    const enhance2 = await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'antigravity',
        projectRoot: projDir,
        prompt: 'fix footer spacing',
        processingConfig: { bypassDedupe: true },
      }),
    });
    const body2 = (await enhance2.json()) as {
      status: string;
      enhancedGuidance: { text: string };
    };
    expect(body2.enhancedGuidance.text).not.toContain('Test command: npm test');
    expect(body2.enhancedGuidance.text).not.toContain('src/navbar.tsx');

    // History recording disabled -> second call wasn't appended
    const histRes = await fetch(`${addr.url}/v2/history`, { headers });
    const histJson = (await histRes.json()) as { entries: Array<{ requestId: string }> };
    expect(histJson.entries).toHaveLength(1);

    // 4. Exclude project path -> skips matching project
    await fetch(`${addr.url}/v2/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        exclusions: { excludedPaths: [projDir] },
      }),
    });
    const skippedRes = await fetch(`${addr.url}/v2/enhance`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'antigravity',
        projectRoot: projDir,
        prompt: 'add sidebar',
        processingConfig: { bypassDedupe: true },
      }),
    });
    const skippedJson = (await skippedRes.json()) as {
      status: string;
      skipReason?: string;
    };
    expect(skippedJson.status).toBe('skipped');
    expect(skippedJson.skipReason).toBe('excluded_pattern');

    // 5. Server port change reports X-Slop-Requires-Restart
    const portRes = await fetch(`${addr.url}/v2/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        server: { port: 4418 },
      }),
    });
    expect(portRes.status).toBe(200);
    expect(portRes.headers.get('X-Slop-Requires-Restart')).toContain('server.port');

    // 6. Export, Preview Import, Apply Import
    const exportRes = await fetch(`${addr.url}/v2/config/export`, { headers });
    expect(exportRes.status).toBe(200);

    const previewRes = await fetch(`${addr.url}/v2/config/import/preview`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        payload: { defaultPersonality: 'aggressive_execution', exclusions: { excludedPaths: [] } },
      }),
    });
    const previewJson = (await previewRes.json()) as { ok: boolean; diff: unknown[] };
    expect(previewJson.ok).toBe(true);
    expect(previewJson.diff.length).toBeGreaterThan(0);

    const applyRes = await fetch(`${addr.url}/v2/config/import/apply`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        payload: { defaultPersonality: 'aggressive_execution', exclusions: { excludedPaths: [] } },
      }),
    });
    expect(applyRes.status).toBe(200);
    const applyJson = (await applyRes.json()) as {
      ok: boolean;
      config: { defaultPersonality: string };
    };
    expect(applyJson.ok).toBe(true);
    expect(applyJson.config.defaultPersonality).toBe('aggressive_execution');

    // 7. Project config HTTP endpoints
    const putProjRes = await fetch(`${addr.url}/v2/config/project`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        projectRoot: projDir,
        config: {
          preferences: {
            preferredLanguages: ['TypeScript'],
            runRelevantTests: true,
          },
        },
      }),
    });
    expect(putProjRes.status).toBe(200);
    const getProjRes = await fetch(
      `${addr.url}/v2/config/project?projectRoot=${encodeURIComponent(projDir)}`,
      { headers }
    );
    const getProjJson = (await getProjRes.json()) as {
      projectConfig: { preferences?: { preferredLanguages?: string[] } } | null;
    };
    expect(getProjJson.projectConfig?.preferences?.preferredLanguages).toEqual([
      'TypeScript',
    ]);
  });
});
