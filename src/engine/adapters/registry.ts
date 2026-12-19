import type { PlatformTarget } from '../core/types';
import { antigravityAdapter } from './antigravity';
import { claudeCodeAdapter } from './claude-code';
import { codexAdapter } from './codex';
import type { PlatformAdapter } from './types';

const registry = new Map<string, PlatformAdapter>([
  [antigravityAdapter.id, antigravityAdapter],
  [claudeCodeAdapter.id, claudeCodeAdapter],
  [codexAdapter.id, codexAdapter],
]);

/**
 * Extension point for future coding-agent adapters (e.g., Cursor, Copilot,
 * Windsurf, Gemini CLI) without modifying the core engine pipeline.
 */
export function registerAdapter(adapter: PlatformAdapter): void {
  registry.set(adapter.id, adapter);
}

export function getAdapter(platform: PlatformTarget | string): PlatformAdapter {
  return registry.get(platform) ?? antigravityAdapter;
}

export function listAdapters(): PlatformAdapter[] {
  return Array.from(registry.values());
}
