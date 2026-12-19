import { existsSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { atomicWriteJson } from '../config/configManager';
import { SlopPrompterRuntimeServer } from './server';

function parsePortArg(argv: string[]): number | undefined {
  const idx = argv.indexOf('--port');
  if (idx !== -1 && argv[idx + 1]) {
    const parsed = Number(argv[idx + 1]);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535) {
      return parsed;
    }
  }
  if (process.env.SLOP_PROMPTER_PORT) {
    const envPort = Number(process.env.SLOP_PROMPTER_PORT);
    if (Number.isInteger(envPort) && envPort >= 0 && envPort <= 65535) {
      return envPort;
    }
  }
  return undefined;
}

function getStatePath(): string {
  if (process.env.SLOP_PROMPTER_HOME?.trim()) {
    return join(process.env.SLOP_PROMPTER_HOME.trim(), 'runtime.json');
  }
  return join(homedir(), '.slop-prompter', 'runtime.json');
}

async function main(): Promise<void> {
  const port = parsePortArg(process.argv.slice(2));
  const noAuth = process.argv.includes('--no-auth');
  const statePath = getStatePath();

  const server = new SlopPrompterRuntimeServer({
    port,
    requireAuth: !noAuth,
    globalConfigPath: process.env.SLOP_PROMPTER_HOME?.trim()
      ? join(process.env.SLOP_PROMPTER_HOME.trim(), 'config.json')
      : undefined,
    writeStderr: true,
  });

  const addr = await server.start();
  atomicWriteJson(
    statePath,
    {
      pid: process.pid,
      url: addr.url,
      host: addr.host,
      port: addr.port,
      token: server.getAuthToken(),
      startedAt: new Date().toISOString(),
    },
    0o600
  );

  process.stdout.write(
    `Slop Prompter local runtime listening on ${addr.url}\n` +
      `Runtime state written to ${statePath}\n`
  );

  const shutdown = async () => {
    try {
      await server.stop();
    } finally {
      if (existsSync(statePath)) {
        try {
          unlinkSync(statePath);
        } catch {
          // Ignore cleanup errors
        }
      }
      process.exit(0);
    }
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();
