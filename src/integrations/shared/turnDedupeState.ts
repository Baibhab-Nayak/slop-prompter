import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { atomicWriteJson } from '../../config/configManager';

interface SessionTurnState {
  schemaVersion: 1;
  sessions: Record<
    string,
    {
      lastPromptHash: string;
      updatedAt: number;
    }
  >;
}

const MAX_SESSIONS = 32;
const DEFAULT_DEDUPE_WINDOW_MS = 60_000;

function resolveStateFile(platform: string, customDir?: string): string {
  const base =
    customDir ?? join(homedir(), '.slop-prompter', 'state', platform);
  return join(base, 'turns.json');
}

export function hashTurnPrompt(prompt: string): string {
  const normalized = prompt.trim().replace(/\s+/g, ' ');
  return createHash('sha256').update(normalized).digest('hex');
}

function readTurnState(filePath: string): SessionTurnState {
  if (!existsSync(filePath)) {
    return { schemaVersion: 1, sessions: {} };
  }
  try {
    const parsed = JSON.parse(
      readFileSync(filePath, 'utf8')
    ) as Partial<SessionTurnState>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.sessions &&
      typeof parsed.sessions === 'object'
    ) {
      return {
        schemaVersion: 1,
        sessions: parsed.sessions,
      };
    }
  } catch {
    // Recover cleanly from corrupt state JSON
  }
  return { schemaVersion: 1, sessions: {} };
}

export function isDuplicateSessionTurn(
  platform: string,
  sessionId: string | undefined,
  prompt: string,
  options: { stateDir?: string; windowMs?: number } = {}
): boolean {
  if (!sessionId || !sessionId.trim()) return false;
  const windowMs = options.windowMs ?? DEFAULT_DEDUPE_WINDOW_MS;
  if (windowMs <= 0) return false;

  const filePath = resolveStateFile(platform, options.stateDir);
  const state = readTurnState(filePath);
  const entry = state.sessions[sessionId];
  if (!entry) return false;
  if (Date.now() - entry.updatedAt > windowMs) return false;

  return entry.lastPromptHash === hashTurnPrompt(prompt);
}

export function recordSessionTurn(
  platform: string,
  sessionId: string | undefined,
  prompt: string,
  options: { stateDir?: string } = {}
): void {
  if (!sessionId || !sessionId.trim()) return;
  const filePath = resolveStateFile(platform, options.stateDir);
  try {
    const state = readTurnState(filePath);
    const now = Date.now();
    state.sessions[sessionId] = {
      lastPromptHash: hashTurnPrompt(prompt),
      updatedAt: now,
    };

    const trimmed = Object.entries(state.sessions)
      .filter(([, v]) => now - v.updatedAt <= 24 * 60 * 60 * 1000)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, MAX_SESSIONS);

    state.sessions = Object.fromEntries(trimmed);
    atomicWriteJson(filePath, state, 0o600);
  } catch {
    // Turn dedupe persistence is best-effort; never fail a hook
  }
}
