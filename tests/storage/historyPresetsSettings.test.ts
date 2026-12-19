import { beforeEach, describe, expect, it } from 'vitest';
import {
  BUILT_IN_PRESETS,
  DEFAULT_USER_CONFIG,
  slopPrompterEngine,
} from '../../src/engine';
import {
  buildExportFilename,
  formatAsMarkdown,
  formatAsTxt,
  formatMetadataAndInput,
} from '../../src/storage/exportUtils';
import {
  appendHistory,
  clearHistory,
  DEFAULT_PREFERENCES,
  deleteCustomPreset,
  deleteHistoryEntry,
  getLocalStorageUsage,
  loadCustomPresets,
  loadHistory,
  loadPreferences,
  resetAllLocalData,
  resetPreferencesOnly,
  saveCustomPreset,
  savePreferences,
  updateCustomPreset,
} from '../../src/storage/localStore';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('History, Export, Presets & Settings Systems (Prompt 08)', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  it('1-2. saves successful generations, deduplicates repeats, ignores incomplete entries, and survives reloads', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'fix auth bug in src/auth.ts',
      config: DEFAULT_USER_CONFIG,
    });

    const saved = appendHistory({
      id: res.id,
      createdAt: res.createdAt,
      rawInput: res.rawInput,
      enhancedPrompt: res.enhancedPrompt,
      config: res.config,
      slopScore: res.slopScore,
      taskCategory: res.ir!.taskClassification.primary,
      assumptions: res.assumptions,
      validationWarnings: res.validationReport?.warnings,
      validationStatus: res.validationReport?.status,
    });
    expect(saved.length).toBe(1);

    // Duplicate save with identical content should not duplicate entry
    const deduped = appendHistory({
      id: 'dup-render-id',
      createdAt: res.createdAt,
      rawInput: res.rawInput,
      enhancedPrompt: res.enhancedPrompt,
      config: res.config,
      slopScore: res.slopScore,
      taskCategory: 'debugging',
    });
    expect(deduped.length).toBe(1);

    // Incomplete generation (empty enhancedPrompt) must not be saved
    const afterInvalid = appendHistory({
      id: 'incomplete-1',
      createdAt: new Date().toISOString(),
      rawInput: 'broken',
      enhancedPrompt: '   ',
      config: DEFAULT_USER_CONFIG,
      slopScore: null,
      taskCategory: 'unknown',
    });
    expect(afterInvalid.length).toBe(1);

    // Simulated reload
    const reloaded = loadHistory();
    expect(reloaded.length).toBe(1);
    expect(reloaded[0].rawInput).toBe('fix auth bug in src/auth.ts');
    expect(reloaded[0].enhancedPrompt).toBe(res.enhancedPrompt);
  });

  it('3-8. supports reverse chronological order, filtering, single-entry deletion, and clearing empty history', () => {
    expect(loadHistory()).toEqual([]);

    appendHistory({
      id: 'old-1',
      createdAt: '2026-01-01T10:00:00.000Z',
      rawInput: 'old antigravity quick task',
      enhancedPrompt: '## Task\n- Old task',
      config: { ...DEFAULT_USER_CONFIG, platform: 'antigravity', mode: 'quick' },
      slopScore: null,
      taskCategory: 'general_instructions',
    });
    appendHistory({
      id: 'new-2',
      createdAt: '2026-02-01T10:00:00.000Z',
      rawInput: 'new codex extreme task',
      enhancedPrompt: '## Task Objective\n- New task',
      config: { ...DEFAULT_USER_CONFIG, platform: 'codex', mode: 'extreme' },
      slopScore: null,
      taskCategory: 'feature_implementation',
    });

    const list = loadHistory();
    expect(list.map((e) => e.id)).toEqual(['new-2', 'old-1']);

    // Filter simulation
    const codexExtreme = list.filter(
      (e) =>
        e.config.platform === 'codex' &&
        e.config.mode === 'extreme' &&
        e.rawInput.includes('codex')
    );
    expect(codexExtreme.length).toBe(1);
    expect(codexExtreme[0].id).toBe('new-2');

    // Delete single entry
    const afterDelete = deleteHistoryEntry('old-1');
    expect(afterDelete.map((e) => e.id)).toEqual(['new-2']);

    // Clear all history
    clearHistory();
    expect(loadHistory()).toEqual([]);
  });

  it('9-10 & 19. exports clean TXT, Markdown, separate metadata, and handles special characters in filenames/content', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'fix café/naïve parser "quotes" & <tags> in src/parser.ts',
      config: { ...DEFAULT_USER_CONFIG, platform: 'claude-code', mode: 'detailed' },
    });

    const payload = {
      originalInput: res.rawInput,
      enhancedPrompt: res.enhancedPrompt,
      platform: res.config.platform,
      mode: res.config.mode,
      personality: res.config.personality,
      createdAt: res.createdAt,
    };

    const txt = formatAsTxt(payload);
    expect(txt).not.toContain('SLOP PROMPTER EXPORT');
    expect(txt).not.toContain('=== ENHANCED PROMPT ===');
    expect(txt).toContain('TASK');
    expect(txt).toContain('café/naïve');

    const md = formatAsMarkdown(payload);
    expect(md).toContain('# Prompt');
    expect(md).toContain('## Task');
    expect(md).toContain('café/naïve');

    const meta = formatMetadataAndInput(payload, 'md');
    expect(meta).toContain('# Original Input & Generation Metadata');
    expect(meta).toContain('claude-code');
    expect(meta).toContain('café/naïve');

    const safeFilename = buildExportFilename(payload, 'md');
    expect(safeFilename).toMatch(/^slop-prompter-claude-code-[a-z0-9-]+\.md$/);
    expect(safeFilename).not.toMatch(/[<>:"/\\|?*]/);
  });

  it('11-14. manages custom presets (create, duplicate/empty guard, edit, delete) and runs all 14 built-in presets through pipeline', () => {
    // Built-in presets cover all 3 categories (6 + 4 + 4 = 14)
    expect(BUILT_IN_PRESETS.length).toBe(14);

    // Every built-in preset runs cleanly through the engine while preserving user config
    for (const preset of BUILT_IN_PRESETS) {
      const userConfig = {
        ...DEFAULT_USER_CONFIG,
        platform: 'codex' as const,
        mode: 'quick' as const,
        personality: 'minimal_changes' as const,
      };
      const out = slopPrompterEngine.transform({
        rawInput: preset.sampleInput,
        config: userConfig,
      });
      expect(out.status).toBe('completed');
      expect(out.config.platform).toBe('codex');
      expect(out.config.mode).toBe('quick');
      expect(out.config.personality).toBe('minimal_changes');
    }

    // Empty & duplicate name guards
    const emptyErr = saveCustomPreset({
      name: '   ',
      description: 'desc',
      sampleInput: 'fix something',
    });
    expect(emptyErr.ok).toBe(false);

    const builtInDupErr = saveCustomPreset({
      name: 'Fix a bug',
      description: 'dup',
      sampleInput: 'fix something',
    });
    expect(builtInDupErr.ok).toBe(false);

    // Create custom preset
    const created = saveCustomPreset({
      name: 'API Timeout Debug',
      description: 'Check Express route timeouts',
      sampleInput: 'debug timeout on /api/orders without changing sql schema',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Duplicate custom name guard
    const dupCustom = saveCustomPreset({
      name: 'api timeout debug',
      description: 'dup',
      sampleInput: 'another input',
    });
    expect(dupCustom.ok).toBe(false);

    // Edit custom preset
    const edited = updateCustomPreset(created.preset.id, {
      name: 'API Latency & Timeout Debug',
      description: 'Updated note',
      sampleInput: 'debug timeout and latency on /api/orders',
    });
    expect(edited.ok).toBe(true);
    expect(loadCustomPresets()[0].name).toBe('API Latency & Timeout Debug');

    // Delete custom preset
    const afterDel = deleteCustomPreset(created.preset.id);
    expect(afterDel.length).toBe(0);
    expect(loadCustomPresets().length).toBe(0);
  });

  it('15-17. persists settings, resets settings without deleting history, and handles corrupted localStorage safely', () => {
    savePreferences({
      ...DEFAULT_PREFERENCES,
      defaultPlatform: 'codex',
      defaultMode: 'extreme',
      defaultPersonality: 'professional',
      autoSaveHistory: false,
    });

    const loadedPrefs = loadPreferences();
    expect(loadedPrefs.defaultPlatform).toBe('codex');
    expect(loadedPrefs.defaultMode).toBe('extreme');
    expect(loadedPrefs.defaultPersonality).toBe('professional');
    expect(loadedPrefs.autoSaveHistory).toBe(false);

    // Save a history item & custom preset, then reset ONLY settings
    appendHistory({
      id: 'keep-me',
      createdAt: new Date().toISOString(),
      rawInput: 'keep this entry',
      enhancedPrompt: '## Task\n- Keep this entry',
      config: DEFAULT_USER_CONFIG,
      slopScore: null,
      taskCategory: 'general_instructions',
    });
    saveCustomPreset({
      name: 'Keep Preset',
      description: 'Should survive settings reset',
      sampleInput: 'keep preset input',
    });

    const resetPrefs = resetPreferencesOnly();
    expect(resetPrefs.defaultPlatform).toBe('antigravity');
    expect(resetPrefs.autoSaveHistory).toBe(true);
    expect(loadHistory().length).toBe(1);
    expect(loadCustomPresets().length).toBe(1);
    expect(getLocalStorageUsage().totalBytes).toBeGreaterThan(0);

    // Full wipe
    resetAllLocalData();
    expect(loadHistory().length).toBe(0);
    expect(loadCustomPresets().length).toBe(0);

    // Corrupted localStorage handling
    globalThis.localStorage.setItem('slop_prompter.history.v1', '{not valid json');
    globalThis.localStorage.setItem('slop_prompter.preferences.v1', '12345');
    globalThis.localStorage.setItem(
      'slop_prompter.custom_presets.v1',
      JSON.stringify({ schemaVersion: 1, data: [{ bad: true }] })
    );

    expect(loadHistory()).toEqual([]);
    expect(loadPreferences().defaultPlatform).toBe('antigravity');
    expect(loadCustomPresets()).toEqual([]);
  });
});
