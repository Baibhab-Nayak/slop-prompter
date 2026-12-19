import { spawn } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigManager } from '../config/configManager';
import {
  checkLoopbackPortAvailable,
  resolveRepoRoot,
  resolveSlopHomeDir,
} from './environment';
import type { RuntimeLifecycleState } from './types';

interface RuntimeStateJson {
  pid?: number;
  url?: string;
  host?: string;
  port?: number;
  token?: string;
  startedAt?: string;
}

function readRuntimeStateFile(slopHomeDir: string): RuntimeStateJson | null {
  const path = join(slopHomeDir, 'runtime.json');
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as RuntimeStateJson;
  } catch {
    return null;
  }
}

function isPidAlive(pid: number | undefined): boolean {
  if (!pid || !Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function probeHealth(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);
  try {
    const res = await fetch(`${url}/v2/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function cleanupStaleStateFile(slopHomeDir: string): boolean {
  const path = join(slopHomeDir, 'runtime.json');
  if (!existsSync(path)) return false;
  try {
    unlinkSync(path);
    return true;
  } catch {
    return false;
  }
}

export function resolveRuntimeEntryScript(options: {
  slopHomeDir?: string;
  repoRoot?: string;
} = {}): string | null {
  const homeDir = resolveSlopHomeDir(options.slopHomeDir);
  const staged = join(homeDir, 'runtime', 'slop-prompter-runtime.mjs');
  if (existsSync(staged)) return staged;

  const repoRoot = resolveRepoRoot(options.repoRoot);
  const built = join(repoRoot, 'dist-runtime', 'slop-prompter-runtime.mjs');
  if (existsSync(built)) return built;

  return null;
}

export async function getRuntimeLifecycleStatus(options: {
  slopHomeDir?: string;
} = {}): Promise<RuntimeLifecycleState> {
  const slopHomeDir = resolveSlopHomeDir(options.slopHomeDir);
  const cfg = new ConfigManager({
    globalConfigPath: join(slopHomeDir, 'config.json'),
  }).getCurrent();

  const state = readRuntimeStateFile(slopHomeDir);
  if (!state || !state.url) {
    return {
      running: false,
      healthy: false,
      enabled: cfg.enabled,
      message: 'Local runtime is stopped.',
    };
  }

  const pidAlive = isPidAlive(state.pid);
  const healthy = pidAlive ? await probeHealth(state.url) : false;

  if (!pidAlive || !healthy) {
    const cleaned = cleanupStaleStateFile(slopHomeDir);
    return {
      running: false,
      healthy: false,
      enabled: cfg.enabled,
      staleCleaned: cleaned,
      message: 'Cleaned stale runtime state after unexpected termination; runtime is stopped.',
    };
  }

  return {
    running: true,
    pid: state.pid,
    url: state.url,
    port: state.port,
    healthy: true,
    enabled: cfg.enabled,
    message: `Local runtime running at ${state.url} (PID ${state.pid}).`,
  };
}

export async function startRuntime(options: {
  slopHomeDir?: string;
  repoRoot?: string;
  port?: number;
  timeoutMs?: number;
} = {}): Promise<RuntimeLifecycleState & { alreadyRunning?: boolean }> {
  const slopHomeDir = resolveSlopHomeDir(options.slopHomeDir);

  // Prevent duplicate startup
  const current = await getRuntimeLifecycleStatus({ slopHomeDir });
  if (current.running && current.healthy) {
    return {
      ...current,
      alreadyRunning: true,
      message: `Local runtime already running at ${current.url} (PID ${current.pid}).`,
    };
  }

  const entryScript = resolveRuntimeEntryScript(options);
  if (!entryScript) {
    return {
      running: false,
      healthy: false,
      enabled: current.enabled,
      message:
        'Missing compiled runtime bundle (slop-prompter-runtime.mjs). Run "npm run build:runtime" or reinstall.',
    };
  }

  const cfg = new ConfigManager({
    globalConfigPath: join(slopHomeDir, 'config.json'),
  }).getCurrent();
  const targetPort = options.port ?? cfg.server.port;
  if (targetPort !== 0) {
    const free = await checkLoopbackPortAvailable(targetPort);
    if (!free) {
      return {
        running: false,
        healthy: false,
        enabled: current.enabled,
        message: `Port ${targetPort} on 127.0.0.1 is already in use. Choose another port via --port <port>.`,
      };
    }
  }

  const args = [entryScript];
  if (options.port !== undefined) {
    args.push('--port', String(options.port));
  }

  const child = spawn('node', args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: {
      ...process.env,
      SLOP_PROMPTER_HOME: slopHomeDir,
    },
  });
  child.unref();

  const deadline = Date.now() + (options.timeoutMs ?? 5000);
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 120));
    const state = readRuntimeStateFile(slopHomeDir);
    if (state?.url && state.pid && (await probeHealth(state.url))) {
      return {
        running: true,
        pid: state.pid,
        url: state.url,
        port: state.port,
        healthy: true,
        enabled: cfg.enabled,
        message: `Started local runtime at ${state.url} (PID ${state.pid}).`,
      };
    }
  }

  if (child.pid && isPidAlive(child.pid)) {
    try {
      process.kill(child.pid);
    } catch {
      // Ignore cleanup failure
    }
  }

  return {
    running: false,
    healthy: false,
    enabled: cfg.enabled,
    message: 'Timed out waiting for local runtime health check.',
  };
}

export async function stopRuntime(options: {
  slopHomeDir?: string;
} = {}): Promise<RuntimeLifecycleState> {
  const slopHomeDir = resolveSlopHomeDir(options.slopHomeDir);
  const cfg = new ConfigManager({
    globalConfigPath: join(slopHomeDir, 'config.json'),
  }).getCurrent();

  const state = readRuntimeStateFile(slopHomeDir);
  if (!state) {
    return {
      running: false,
      healthy: false,
      enabled: cfg.enabled,
      message: 'Local runtime is not running.',
    };
  }

  if (state.pid && isPidAlive(state.pid)) {
    try {
      process.kill(state.pid, 'SIGINT');
    } catch {
      try {
        process.kill(state.pid);
      } catch {
        // Already exited
      }
    }

    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && isPidAlive(state.pid)) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (isPidAlive(state.pid)) {
      try {
        process.kill(state.pid);
      } catch {
        // Ignore
      }
    }
  }

  cleanupStaleStateFile(slopHomeDir);
  return {
    running: false,
    healthy: false,
    enabled: cfg.enabled,
    message: 'Stopped local runtime cleanly.',
  };
}

export async function restartRuntime(options: {
  slopHomeDir?: string;
  repoRoot?: string;
  port?: number;
} = {}): Promise<RuntimeLifecycleState> {
  await stopRuntime({ slopHomeDir: options.slopHomeDir });
  return startRuntime(options);
}

export function setRuntimeGlobalEnabled(
  enabled: boolean,
  options: { slopHomeDir?: string } = {}
): { enabled: boolean; configPath: string; message: string } {
  const slopHomeDir = resolveSlopHomeDir(options.slopHomeDir);
  const mgr = new ConfigManager({
    globalConfigPath: join(slopHomeDir, 'config.json'),
  });
  mgr.update({ enabled }, { persistGlobal: true });
  return {
    enabled,
    configPath: mgr.getGlobalConfigPath(),
    message: `Global Slop Prompter enhancement ${enabled ? 'enabled' : 'disabled'}.`,
  };
}
