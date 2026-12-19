import type {
  HistoryEntry,
  InjectedContext,
  PromptPreset,
  UserPreferences,
} from '../engine/core/types';
import { BUILT_IN_PRESETS } from '../engine/dictionaries/presets';

export const SCHEMA_VERSION = 1;

const STORAGE_KEYS = {
  history: 'slop_prompter.history.v1',
  preferences: 'slop_prompter.preferences.v1',
  context: 'slop_prompter.context.v1',
  customPresets: 'slop_prompter.custom_presets.v1',
} as const;

const MAX_HISTORY_ENTRIES = 100;

export const DEFAULT_PREFERENCES: UserPreferences = {
  schemaVersion: SCHEMA_VERSION,
  defaultPlatform: 'antigravity',
  defaultMode: 'detailed',
  defaultPersonality: 'direct',
  defaultDontBreakMyShit: true,
  defaultBrutalMode: false,
  defaultZeroContextMode: false,
  autoSaveHistory: true,
  showContextualHints: true,
};

export const EMPTY_CONTEXT: InjectedContext = {
  techStack: [],
  targetFiles: [],
  constraints: [],
  additionalNotes: '',
};

interface VersionedEnvelope<T> {
  schemaVersion: number;
  data: T;
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as unknown as { localStorage: Storage }).localStorage;
    }
    return null;
  } catch {
    return null;
  }
}

function safeReadRaw(key: string): unknown | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') return null;

    // Support both versioned envelopes and direct legacy arrays/objects
    if (
      'schemaVersion' in parsed &&
      'data' in parsed &&
      typeof (parsed as VersionedEnvelope<unknown>).schemaVersion === 'number'
    ) {
      return (parsed as VersionedEnvelope<unknown>).data;
    }
    return parsed;
  } catch {
    return null;
  }
}

function safeWriteEnvelope<T>(key: string, data: T): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    const envelope: VersionedEnvelope<T> = {
      schemaVersion: SCHEMA_VERSION,
      data,
    };
    storage.setItem(key, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

function normalizePersonality(
  raw: unknown
): UserPreferences['defaultPersonality'] {
  if (
    raw === 'professional' ||
    raw === 'direct' ||
    raw === 'extremely_detailed' ||
    raw === 'aggressive_execution' ||
    raw === 'minimal_changes'
  ) {
    return raw;
  }
  if (raw === 'senior_architect') return 'professional';
  if (raw === 'surgical') return 'minimal_changes';
  if (raw === 'brutal_clarity') return 'aggressive_execution';
  return DEFAULT_PREFERENCES.defaultPersonality;
}

function normalizePlatform(raw: unknown): UserPreferences['defaultPlatform'] {
  if (raw === 'antigravity' || raw === 'claude-code' || raw === 'codex') {
    return raw;
  }
  return DEFAULT_PREFERENCES.defaultPlatform;
}

function normalizeMode(raw: unknown): UserPreferences['defaultMode'] {
  if (raw === 'quick' || raw === 'detailed' || raw === 'extreme') {
    return raw;
  }
  return DEFAULT_PREFERENCES.defaultMode;
}

export function loadPreferences(): UserPreferences {
  const stored = safeReadRaw(STORAGE_KEYS.preferences);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return { ...DEFAULT_PREFERENCES };
  }
  const obj = stored as Partial<UserPreferences>;
  return {
    schemaVersion: SCHEMA_VERSION,
    defaultPlatform: normalizePlatform(obj.defaultPlatform),
    defaultMode: normalizeMode(obj.defaultMode),
    defaultPersonality: normalizePersonality(obj.defaultPersonality),
    defaultDontBreakMyShit:
      typeof obj.defaultDontBreakMyShit === 'boolean'
        ? obj.defaultDontBreakMyShit
        : DEFAULT_PREFERENCES.defaultDontBreakMyShit,
    defaultBrutalMode:
      typeof obj.defaultBrutalMode === 'boolean'
        ? obj.defaultBrutalMode
        : DEFAULT_PREFERENCES.defaultBrutalMode,
    defaultZeroContextMode:
      typeof obj.defaultZeroContextMode === 'boolean'
        ? obj.defaultZeroContextMode
        : DEFAULT_PREFERENCES.defaultZeroContextMode,
    autoSaveHistory:
      typeof obj.autoSaveHistory === 'boolean'
        ? obj.autoSaveHistory
        : DEFAULT_PREFERENCES.autoSaveHistory,
    showContextualHints:
      typeof obj.showContextualHints === 'boolean'
        ? obj.showContextualHints
        : DEFAULT_PREFERENCES.showContextualHints,
  };
}

export function savePreferences(prefs: UserPreferences): boolean {
  return safeWriteEnvelope(STORAGE_KEYS.preferences, {
    ...prefs,
    schemaVersion: SCHEMA_VERSION,
  });
}

export function resetPreferencesOnly(): UserPreferences {
  const defaults = { ...DEFAULT_PREFERENCES };
  savePreferences(defaults);
  return defaults;
}

export function loadSavedContext(): InjectedContext {
  const stored = safeReadRaw(STORAGE_KEYS.context);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return { ...EMPTY_CONTEXT };
  }
  const obj = stored as Partial<InjectedContext>;
  return {
    techStack: Array.isArray(obj.techStack)
      ? obj.techStack.filter((x): x is string => typeof x === 'string')
      : [],
    targetFiles: Array.isArray(obj.targetFiles)
      ? obj.targetFiles.filter((x): x is string => typeof x === 'string')
      : [],
    constraints: Array.isArray(obj.constraints)
      ? obj.constraints.filter((x): x is string => typeof x === 'string')
      : [],
    additionalNotes:
      typeof obj.additionalNotes === 'string' ? obj.additionalNotes : '',
  };
}

export function saveContext(context: InjectedContext): boolean {
  return safeWriteEnvelope(STORAGE_KEYS.context, context);
}

function isValidHistoryEntry(entry: unknown): entry is HistoryEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as HistoryEntry;
  return (
    typeof e.id === 'string' &&
    e.id.length > 0 &&
    typeof e.createdAt === 'string' &&
    typeof e.rawInput === 'string' &&
    typeof e.enhancedPrompt === 'string' &&
    e.enhancedPrompt.trim().length > 0 &&
    Boolean(e.config) &&
    typeof e.config === 'object'
  );
}

export function loadHistory(): HistoryEntry[] {
  const raw = safeReadRaw(STORAGE_KEYS.history);
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(isValidHistoryEntry).map((entry) => ({
    ...entry,
    schemaVersion: entry.schemaVersion ?? SCHEMA_VERSION,
    config: {
      ...entry.config,
      platform: normalizePlatform(entry.config.platform),
      mode: normalizeMode(entry.config.mode),
      personality: normalizePersonality(entry.config.personality),
    },
  }));
  // Maintain reverse chronological order
  return valid.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function appendHistory(entry: HistoryEntry): HistoryEntry[] {
  if (!isValidHistoryEntry(entry)) {
    return loadHistory();
  }
  const existing = loadHistory();
  // Deduplicate identical consecutive saves caused by re-renders or double clicks
  const latest = existing[0];
  if (
    latest &&
    latest.rawInput === entry.rawInput &&
    latest.enhancedPrompt === entry.enhancedPrompt &&
    latest.config.platform === entry.config.platform &&
    latest.config.mode === entry.config.mode
  ) {
    return existing;
  }

  const normalizedEntry: HistoryEntry = {
    ...entry,
    schemaVersion: SCHEMA_VERSION,
  };

  const next = [
    normalizedEntry,
    ...existing.filter((item) => item.id !== entry.id),
  ].slice(0, MAX_HISTORY_ENTRIES);

  safeWriteEnvelope(STORAGE_KEYS.history, next);
  return next;
}

export function deleteHistoryEntry(id: string): HistoryEntry[] {
  const existing = loadHistory();
  const next = existing.filter((item) => item.id !== id);
  safeWriteEnvelope(STORAGE_KEYS.history, next);
  return next;
}

export function clearHistory(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEYS.history);
  } catch {
    // Ignore storage removal errors in restricted environments
  }
}

// --- Custom Presets CRUD ---

function isValidCustomPreset(item: unknown): item is PromptPreset {
  if (!item || typeof item !== 'object') return false;
  const p = item as PromptPreset;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    typeof p.sampleInput === 'string' &&
    p.sampleInput.trim().length > 0
  );
}

export function loadCustomPresets(): PromptPreset[] {
  const raw = safeReadRaw(STORAGE_KEYS.customPresets);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidCustomPreset).map((p) => ({
    ...p,
    category: 'custom' as const,
    isCustom: true,
    description: typeof p.description === 'string' ? p.description : '',
  }));
}

export type PresetMutationResult =
  | { ok: true; presets: PromptPreset[]; preset: PromptPreset }
  | { ok: false; error: string };

function isDuplicatePresetName(
  name: string,
  customPresets: PromptPreset[],
  excludeId?: string
): boolean {
  const normalized = name.trim().toLowerCase();
  const builtInConflict = BUILT_IN_PRESETS.some(
    (p) => p.name.trim().toLowerCase() === normalized
  );
  if (builtInConflict) return true;
  return customPresets.some(
    (p) => p.id !== excludeId && p.name.trim().toLowerCase() === normalized
  );
}

export function saveCustomPreset(input: {
  name: string;
  description: string;
  sampleInput: string;
}): PresetMutationResult {
  const name = input.name.trim();
  const sampleInput = input.sampleInput.trim();
  const description = input.description.trim();

  if (!name) {
    return { ok: false, error: 'Preset name is required.' };
  }
  if (!sampleInput) {
    return { ok: false, error: 'Preset prompt text cannot be empty.' };
  }

  const existing = loadCustomPresets();
  if (isDuplicatePresetName(name, existing)) {
    return {
      ok: false,
      error: `A preset named "${name}" already exists. Choose a unique name.`,
    };
  }

  const preset: PromptPreset = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: description || 'Custom user preset',
    category: 'custom',
    sampleInput,
    isCustom: true,
    createdAt: new Date().toISOString(),
  };

  const next = [preset, ...existing];
  safeWriteEnvelope(STORAGE_KEYS.customPresets, next);
  return { ok: true, presets: next, preset };
}

export function updateCustomPreset(
  id: string,
  patch: { name: string; description: string; sampleInput: string }
): PresetMutationResult {
  const name = patch.name.trim();
  const sampleInput = patch.sampleInput.trim();
  const description = patch.description.trim();

  if (!name) {
    return { ok: false, error: 'Preset name is required.' };
  }
  if (!sampleInput) {
    return { ok: false, error: 'Preset prompt text cannot be empty.' };
  }

  const existing = loadCustomPresets();
  const target = existing.find((p) => p.id === id);
  if (!target) {
    return { ok: false, error: 'Preset not found.' };
  }

  if (isDuplicatePresetName(name, existing, id)) {
    return {
      ok: false,
      error: `A preset named "${name}" already exists. Choose a unique name.`,
    };
  }

  const updated: PromptPreset = {
    ...target,
    name,
    description: description || 'Custom user preset',
    sampleInput,
  };

  const next = existing.map((p) => (p.id === id ? updated : p));
  safeWriteEnvelope(STORAGE_KEYS.customPresets, next);
  return { ok: true, presets: next, preset: updated };
}

export function deleteCustomPreset(id: string): PromptPreset[] {
  const existing = loadCustomPresets();
  const next = existing.filter((p) => p.id !== id);
  safeWriteEnvelope(STORAGE_KEYS.customPresets, next);
  return next;
}

export interface LocalStorageUsage {
  totalBytes: number;
  breakdown: {
    historyBytes: number;
    presetsBytes: number;
    preferencesBytes: number;
    contextBytes: number;
  };
}

function byteLengthOfKey(storage: Storage | null, key: string): number {
  if (!storage) return 0;
  try {
    const val = storage.getItem(key);
    if (!val) return 0;
    return new Blob([val]).size;
  } catch {
    return 0;
  }
}

export function getLocalStorageUsage(): LocalStorageUsage {
  const storage = getStorage();
  const historyBytes = byteLengthOfKey(storage, STORAGE_KEYS.history);
  const presetsBytes = byteLengthOfKey(storage, STORAGE_KEYS.customPresets);
  const preferencesBytes = byteLengthOfKey(storage, STORAGE_KEYS.preferences);
  const contextBytes = byteLengthOfKey(storage, STORAGE_KEYS.context);

  return {
    totalBytes: historyBytes + presetsBytes + preferencesBytes + contextBytes,
    breakdown: {
      historyBytes,
      presetsBytes,
      preferencesBytes,
      contextBytes,
    },
  };
}

export function resetAllLocalData(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEYS.history);
    storage.removeItem(STORAGE_KEYS.preferences);
    storage.removeItem(STORAGE_KEYS.context);
    storage.removeItem(STORAGE_KEYS.customPresets);
  } catch {
    // Ignore storage removal errors in restricted environments
  }
}
