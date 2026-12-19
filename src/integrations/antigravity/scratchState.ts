import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { atomicWriteJson } from '../../config/configManager';

interface ScratchStateRecord {
  schemaVersion: 1;
  conversations: Record<
    string,
    {
      lastPromptHash: string;
      updatedAt: number;
    }
  >;
}

const MAX_TRACKED_CONVERSATIONS = 32;
const STATE_TTL_MS = 24 * 60 * 60 * 1000;

export function hashPromptInput(prompt: string): string {
  const normalized = prompt.trim().replace(/\s+/g, ' ');
  return createHash('sha256').update(normalized).digest('hex');
}

function getScratchFilePath(artifactDirectoryPath?: string): string | null {
  if (!artifactDirectoryPath || !artifactDirectoryPath.trim()) return null;
  return join(artifactDirectoryPath, 'scratch', '.slop-prompter-state.json');
}

function readScratchState(filePath: string): ScratchStateRecord {
  if (!existsSync(filePath)) {
    return { schemaVersion: 1, conversations: {} };
  }
  try {
    const parsed = JSON.parse(
      readFileSync(filePath, 'utf8')
    ) as Partial<ScratchStateRecord>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.conversations &&
      typeof parsed.conversations === 'object'
    ) {
      return {
        schemaVersion: 1,
        conversations: parsed.conversations,
      };
    }
  } catch {
    // Recover cleanly from corrupt state
  }
  return { schemaVersion: 1, conversations: {} };
}

/**
 * Checks Antigravity's per-conversation artifactDirectoryPath/scratch state
 * to prevent duplicate injections on the same turn or repeated replay.
 */
export function hasAlreadyInjectedPrompt(
  artifactDirectoryPath: string | undefined,
  conversationId: string | undefined,
  prompt: string
): boolean {
  const filePath = getScratchFilePath(artifactDirectoryPath);
  if (!filePath || !conversationId) return false;

  const state = readScratchState(filePath);
  const entry = state.conversations[conversationId];
  if (!entry) return false;

  if (Date.now() - entry.updatedAt > STATE_TTL_MS) {
    return false;
  }
  return entry.lastPromptHash === hashPromptInput(prompt);
}

export function recordInjectedPrompt(
  artifactDirectoryPath: string | undefined,
  conversationId: string | undefined,
  prompt: string
): void {
  const filePath = getScratchFilePath(artifactDirectoryPath);
  if (!filePath || !conversationId) return;

  try {
    const state = readScratchState(filePath);
    const now = Date.now();
    state.conversations[conversationId] = {
      lastPromptHash: hashPromptInput(prompt),
      updatedAt: now,
    };

    // Prune expired and enforce strict cap
    const entries = Object.entries(state.conversations)
      .filter(([, v]) => now - v.updatedAt <= STATE_TTL_MS)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, MAX_TRACKED_CONVERSATIONS);

    state.conversations = Object.fromEntries(entries);
    atomicWriteJson(filePath, state, 0o600);
  } catch {
    // Scratch state is purely an optimization; never fail the hook on IO errors
  }
}
