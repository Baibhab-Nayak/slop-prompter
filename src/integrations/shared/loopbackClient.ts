import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type {
  UniversalEnhancementRequest,
  UniversalEnhancementResponse,
} from '../../shared/runtimeProtocol';

export interface LoopbackConnectionInfo {
  url?: string;
  token?: string;
}

export function resolveLoopbackServerInfo(overrides?: {
  runtimeUrl?: string;
  runtimeToken?: string;
}): LoopbackConnectionInfo {
  if (overrides?.runtimeUrl) {
    return { url: overrides.runtimeUrl, token: overrides.runtimeToken };
  }
  const statePath = join(homedir(), '.slop-prompter', 'runtime.json');
  if (!existsSync(statePath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(statePath, 'utf8')) as {
      url?: string;
      token?: string;
    };
    if (
      typeof parsed.url === 'string' &&
      /^http:\/\/127\.0\.0\.1:\d+$/i.test(parsed.url) &&
      typeof parsed.token === 'string'
    ) {
      return { url: parsed.url, token: parsed.token };
    }
  } catch {
    // Fall back to direct in-process runtime
  }
  return {};
}

export async function callLoopbackRuntimeIfRunning(
  request: UniversalEnhancementRequest,
  url: string,
  token: string,
  timeoutMs = 1200
): Promise<UniversalEnhancementResponse | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}/v2/enhance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as UniversalEnhancementResponse;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function readAllStdin(): Promise<string> {
  return new Promise((resolve) => {
    const chunks: string[] = [];
    let resolved = false;

    const finish = () => {
      if (resolved) return;
      resolved = true;
      resolve(chunks.join(''));
    };

    try {
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk: string) => {
        chunks.push(chunk);
      });
      process.stdin.on('end', finish);
      process.stdin.on('error', finish);
    } catch {
      finish();
    }
  });
}
