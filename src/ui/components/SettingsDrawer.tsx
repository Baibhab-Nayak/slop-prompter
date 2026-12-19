import { Database, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  GenerationMode,
  PersonalityMode,
  PlatformTarget,
  UserPreferences,
} from '../../engine/core/types';
import type { AdaptiveEnhancementMode } from '../../shared/runtimeProtocol';
import { getLocalStorageUsage } from '../../storage/localStore';
import type { RuntimeBridgeState } from '../hooks/useRuntimeBridge';

interface SettingsDrawerProps {
  open: boolean;
  preferences: UserPreferences;
  historyCount: number;
  runtimeBridge?: {
    state: RuntimeBridgeState;
    onSetConnection: (url: string, token: string) => void;
    onRefresh: (url?: string, token?: string) => void;
    onToggleEnabled: (enabled: boolean) => void;
    onUpdateIntensity: (mode: AdaptiveEnhancementMode) => void;
    onOpenControlCenter?: () => void;
  };
  onClose: () => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onClearHistory: () => void;
  onResetSettings: () => void;
  onResetAll: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function SettingsDrawer({
  open,
  preferences,
  historyCount,
  runtimeBridge,
  onClose,
  onUpdatePreferences,
  onClearHistory,
  onResetSettings,
  onResetAll,
}: SettingsDrawerProps) {
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClearHistory(false);
      setConfirmResetAll(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const usage = getLocalStorageUsage();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="h-4 w-4 text-signal"
              aria-hidden="true"
            />
            <h2
              id="settings-drawer-title"
              className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
            >
              Settings &amp; Storage
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings drawer"
            className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* General */}
          <section className="space-y-3" aria-labelledby="settings-general-heading">
            <h3
              id="settings-general-heading"
              className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              General
            </h3>

            <div className="space-y-1.5">
              <label
                htmlFor="pref-platform"
                className="block text-xs text-ink-muted"
              >
                Default target platform
              </label>
              <select
                id="pref-platform"
                value={preferences.defaultPlatform}
                onChange={(e) =>
                  onUpdatePreferences({
                    defaultPlatform: e.target.value as PlatformTarget,
                  })
                }
                className="w-full rounded border border-border bg-surface-subtle px-3 py-2 text-xs text-ink focus:border-signal focus:outline-none"
              >
                <option value="antigravity">Google Antigravity</option>
                <option value="claude-code">Claude Code</option>
                <option value="codex">OpenAI Codex</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-mode" className="block text-xs text-ink-muted">
                Default generation mode
              </label>
              <select
                id="pref-mode"
                value={preferences.defaultMode}
                onChange={(e) =>
                  onUpdatePreferences({
                    defaultMode: e.target.value as GenerationMode,
                  })
                }
                className="w-full rounded border border-border bg-surface-subtle px-3 py-2 text-xs text-ink focus:border-signal focus:outline-none"
              >
                <option value="quick">Quick</option>
                <option value="detailed">Detailed</option>
                <option value="extreme">Extreme</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="pref-personality"
                className="block text-xs text-ink-muted"
              >
                Default prompt personality
              </label>
              <select
                id="pref-personality"
                value={preferences.defaultPersonality}
                onChange={(e) =>
                  onUpdatePreferences({
                    defaultPersonality: e.target.value as PersonalityMode,
                  })
                }
                className="w-full rounded border border-border bg-surface-subtle px-3 py-2 text-xs text-ink focus:border-signal focus:outline-none"
              >
                <option value="direct">Direct</option>
                <option value="professional">Professional</option>
                <option value="extremely_detailed">Extremely Detailed</option>
                <option value="aggressive_execution">Aggressive Execution</option>
                <option value="minimal_changes">Minimal Changes</option>
              </select>
            </div>
          </section>

          <hr className="border-border" />

          {/* Generation */}
          <section className="space-y-2.5" aria-labelledby="settings-gen-heading">
            <h3
              id="settings-gen-heading"
              className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              Generation
            </h3>

            <label className="flex items-center justify-between rounded border border-border bg-surface-subtle px-3 py-2.5 text-xs text-ink">
              <span>Default Don&apos;t Break My Shit</span>
              <input
                type="checkbox"
                checked={preferences.defaultDontBreakMyShit}
                onChange={(e) =>
                  onUpdatePreferences({
                    defaultDontBreakMyShit: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#E5FF44]"
              />
            </label>

            <label className="flex items-center justify-between rounded border border-border bg-surface-subtle px-3 py-2.5 text-xs text-ink">
              <span>Default Zero-Context Mode</span>
              <input
                type="checkbox"
                checked={preferences.defaultZeroContextMode}
                onChange={(e) =>
                  onUpdatePreferences({
                    defaultZeroContextMode: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#E5FF44]"
              />
            </label>

            <label className="flex items-center justify-between rounded border border-border bg-surface-subtle px-3 py-2.5 text-xs text-ink">
              <span>Default Brutal Mode</span>
              <input
                type="checkbox"
                checked={preferences.defaultBrutalMode}
                onChange={(e) =>
                  onUpdatePreferences({ defaultBrutalMode: e.target.checked })
                }
                className="h-4 w-4 accent-[#E5FF44]"
              />
            </label>

            <label className="flex items-center justify-between rounded border border-border bg-surface-subtle px-3 py-2.5 text-xs text-ink">
              <span>Automatically save prompts to history</span>
              <input
                type="checkbox"
                checked={preferences.autoSaveHistory}
                onChange={(e) =>
                  onUpdatePreferences({ autoSaveHistory: e.target.checked })
                }
                className="h-4 w-4 accent-[#E5FF44]"
              />
            </label>

            <label className="flex items-center justify-between rounded border border-border bg-surface-subtle px-3 py-2.5 text-xs text-ink">
              <span>Show contextual hints under controls</span>
              <input
                type="checkbox"
                checked={preferences.showContextualHints}
                onChange={(e) =>
                  onUpdatePreferences({ showContextualHints: e.target.checked })
                }
                className="h-4 w-4 accent-[#E5FF44]"
              />
            </label>
          </section>

          <hr className="border-border" />

          {/* V2 Local Runtime Connection (Optional) */}
          {runtimeBridge && (
            <>
              <section
                className="space-y-3"
                aria-labelledby="settings-runtime-heading"
              >
                <div className="flex items-center justify-between">
                  <h3
                    id="settings-runtime-heading"
                    className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
                  >
                    Local Runtime (V2)
                  </h3>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                      runtimeBridge.state.connected
                        ? 'border-ok/40 bg-ok/10 text-ok'
                        : 'border-border bg-surface-subtle text-ink-dim'
                    }`}
                  >
                    {runtimeBridge.state.connected
                      ? runtimeBridge.state.status?.enabled === false
                        ? 'Connected · Paused'
                        : 'Connected'
                      : 'Standalone Offline'}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-ink-dim">
                  Connect to a running local runtime server on{' '}
                  <code className="text-ink-muted">127.0.0.1</code> to toggle
                  hook processing or inspect live counts. Works offline without
                  it.
                </p>

                {runtimeBridge.onOpenControlCenter && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      runtimeBridge.onOpenControlCenter?.();
                    }}
                    className="w-full rounded border border-signal/50 bg-signal-muted px-3 py-2 font-mono text-xs font-medium text-signal hover:border-signal"
                  >
                    Open Full V2 Control Center →
                  </button>
                )}

                <div className="grid grid-cols-1 gap-2">
                  <input
                    type="text"
                    aria-label="Local runtime URL"
                    value={runtimeBridge.state.url}
                    onChange={(e) =>
                      runtimeBridge.onSetConnection(
                        e.target.value,
                        runtimeBridge.state.token
                      )
                    }
                    placeholder="http://127.0.0.1:4318"
                    className="rounded border border-border bg-surface-subtle px-2.5 py-1.5 font-mono text-xs text-ink"
                  />
                  <div className="flex gap-2">
                    <input
                      type="password"
                      aria-label="Local runtime bearer token"
                      value={runtimeBridge.state.token}
                      onChange={(e) =>
                        runtimeBridge.onSetConnection(
                          runtimeBridge.state.url,
                          e.target.value
                        )
                      }
                      placeholder="Bearer token (from ~/.slop-prompter/runtime.json)"
                      className="flex-1 rounded border border-border bg-surface-subtle px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => runtimeBridge.onRefresh()}
                      disabled={runtimeBridge.state.checking}
                      className="rounded border border-border bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink hover:border-border-strong disabled:opacity-50"
                    >
                      {runtimeBridge.state.checking ? 'Checking…' : 'Connect'}
                    </button>
                  </div>
                </div>

                {runtimeBridge.state.error && (
                  <p className="text-xs text-amber-300">
                    {runtimeBridge.state.error}
                  </p>
                )}

                {runtimeBridge.state.connected && runtimeBridge.state.status && (
                  <div className="space-y-2.5 rounded border border-border bg-surface-subtle p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink-muted">Automatic Processing</span>
                      <button
                        type="button"
                        onClick={() =>
                          runtimeBridge.onToggleEnabled(
                            !runtimeBridge.state.status!.enabled
                          )
                        }
                        className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                          runtimeBridge.state.status.enabled
                            ? 'border-ok/40 bg-ok/10 text-ok'
                            : 'border-border bg-surface text-ink-muted'
                        }`}
                      >
                        {runtimeBridge.state.status.enabled
                          ? 'Enabled'
                          : 'Disabled'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="runtime-intensity-select"
                        className="text-ink-muted"
                      >
                        Runtime Intensity
                      </label>
                      <select
                        id="runtime-intensity-select"
                        value={runtimeBridge.state.status.defaultIntensity}
                        onChange={(e) =>
                          runtimeBridge.onUpdateIntensity(
                            e.target.value as AdaptiveEnhancementMode
                          )
                        }
                        className="rounded border border-border bg-surface px-2 py-1 font-mono text-[11px] text-ink"
                      >
                        <option value="auto">Auto (Adaptive)</option>
                        <option value="quick">Quick</option>
                        <option value="detailed">Detailed</option>
                        <option value="extreme">Extreme</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px] text-ink-dim">
                      <span>
                        Processed: {runtimeBridge.state.status.processedCount}
                      </span>
                      <span>
                        History entries: {runtimeBridge.state.history.length}
                      </span>
                    </div>
                  </div>
                )}
              </section>

              <hr className="border-border" />
            </>
          )}

          {/* Privacy & Storage */}
          <section className="space-y-3" aria-labelledby="settings-privacy-heading">
            <div className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5 text-signal" aria-hidden="true" />
              <h3
                id="settings-privacy-heading"
                className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
              >
                Privacy &amp; Storage
              </h3>
            </div>

            <p className="text-xs leading-relaxed text-ink-dim">
              Prompts are processed locally with zero external transmission or
              telemetry. Data is saved in your browser&apos;s{' '}
              <code className="text-ink-muted">localStorage</code>, which may be
              readable by other local users sharing this browser profile or
              installed browser extensions.
            </p>

            <div className="rounded border border-border bg-surface-subtle p-3 font-mono text-[11px]">
              <div className="flex items-center justify-between text-ink">
                <span>Total Local Storage Used</span>
                <span>{formatBytes(usage.totalBytes)}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px] text-ink-dim">
                <span>History: {formatBytes(usage.breakdown.historyBytes)}</span>
                <span>Presets: {formatBytes(usage.breakdown.presetsBytes)}</span>
                <span>
                  Settings: {formatBytes(usage.breakdown.preferencesBytes)}
                </span>
                <span>Context: {formatBytes(usage.breakdown.contextBytes)}</span>
              </div>
            </div>

            <div className="space-y-2">
              {/* Clear History */}
              {confirmClearHistory ? (
                <div className="flex items-center justify-between rounded border border-danger/40 bg-danger/10 px-3 py-2 text-xs">
                  <span className="text-rose-200">
                    Delete all {historyCount} history entries?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClearHistory();
                        setConfirmClearHistory(false);
                      }}
                      className="rounded bg-danger px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="rounded border border-border px-2 py-1 text-[11px] text-ink-muted"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={historyCount === 0}
                  onClick={() => setConfirmClearHistory(true)}
                  className="flex w-full items-center justify-between rounded border border-border bg-surface-subtle px-3 py-2 text-xs text-ink-muted transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>Clear Prompt History ({historyCount})</span>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {/* Reset Settings */}
              <button
                type="button"
                onClick={onResetSettings}
                className="flex w-full items-center justify-between rounded border border-border bg-surface-subtle px-3 py-2 text-xs text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
              >
                <span>Reset Settings to Defaults</span>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {/* Clear All Local Data */}
              {confirmResetAll ? (
                <div className="flex items-center justify-between rounded border border-danger/50 bg-danger/10 px-3 py-2 text-xs">
                  <span className="text-rose-200">
                    Erase history, custom presets, context &amp; settings?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onResetAll();
                        setConfirmResetAll(false);
                      }}
                      className="rounded bg-danger px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Erase All
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(false)}
                      className="rounded border border-border px-2 py-1 text-[11px] text-ink-muted"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(true)}
                  className="flex w-full items-center justify-between rounded border border-danger/40 bg-surface-subtle px-3 py-2 text-xs text-rose-200 transition-colors hover:bg-danger/10"
                >
                  <span>Clear All Local Data</span>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        </div>

        <footer className="flex items-center justify-end border-t border-border px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-signal px-4 py-1.5 text-xs font-semibold text-canvas hover:bg-signal-hover"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
