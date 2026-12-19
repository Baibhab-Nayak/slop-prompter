import {
  AlertTriangle,
  Check,
  Cpu,
  Download,
  FolderCog,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createDefaultRuntimeConfig } from '../../config/defaults';
import type { ImportPreviewResult } from '../../config/portability';
import type {
  InjectionIntensity,
  LogLevel,
  PartialRuntimeConfigV2,
  RuntimeConfigV2,
} from '../../config/types';
import type { PersonalityMode } from '../../engine/core/types';
import type { AdaptiveEnhancementMode } from '../../shared/runtimeProtocol';
import type {
  PlatformControlStatus,
  RuntimeBridgeState,
} from '../hooks/useRuntimeBridge';

export type ControlCenterTab =
  | 'general'
  | 'platforms'
  | 'enhancement'
  | 'preservation'
  | 'project'
  | 'privacy'
  | 'portability';

interface ControlCenterModalProps {
  open: boolean;
  onClose: () => void;
  bridge: {
    state: RuntimeBridgeState;
    setConnection: (url: string, token: string) => void;
    clearNotice: () => void;
    refresh: (url?: string, token?: string) => Promise<void>;
    updateConfig: (
      patch: PartialRuntimeConfigV2,
      options?: { sessionOnly?: boolean; noticeMessage?: string }
    ) => Promise<boolean>;
    clearRuntimeHistory: () => Promise<boolean>;
    fetchProjectConfig: (projectRoot: string) => Promise<{
      projectConfig: PartialRuntimeConfigV2 | null;
      effectiveConfig: RuntimeConfigV2;
    } | null>;
    saveProjectConfig: (
      projectRoot: string,
      patch: PartialRuntimeConfigV2
    ) => Promise<boolean>;
    exportConfigJson: () => Promise<RuntimeConfigV2>;
    previewImportJson: (payload: unknown) => Promise<ImportPreviewResult>;
    applyImportJson: (
      payload: unknown
    ) => Promise<{ ok: boolean; message: string }>;
    backupConfig: () => Promise<{
      ok: boolean;
      backupPath?: string;
      message: string;
    }>;
    restoreConfig: () => Promise<{ ok: boolean; message: string }>;
    resetConfig: (sessionOnly?: boolean) => Promise<boolean>;
  };
}

const TABS: Array<{ id: ControlCenterTab; label: string; icon: ReactNode }> = [
  { id: 'general', label: 'General', icon: <Sliders className="h-3.5 w-3.5" /> },
  { id: 'platforms', label: 'Platforms', icon: <Cpu className="h-3.5 w-3.5" /> },
  { id: 'enhancement', label: 'Enhancement', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'preservation', label: "Don't Break My Shit", icon: <Shield className="h-3.5 w-3.5" /> },
  { id: 'project', label: 'Project Awareness', icon: <FolderCog className="h-3.5 w-3.5" /> },
  { id: 'privacy', label: 'Privacy & Data', icon: <Lock className="h-3.5 w-3.5" /> },
  { id: 'portability', label: 'Import / Backup', icon: <Upload className="h-3.5 w-3.5" /> },
];

function splitLinesOrCsv(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className={`flex items-start justify-between gap-4 rounded border border-border bg-canvas px-3 py-2.5 ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-border-strong'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-ink">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-dim">
          {description}
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-[#E5FF44]"
      />
    </label>
  );
}

export function ControlCenterModal({
  open,
  onClose,
  bridge,
}: ControlCenterModalProps) {
  const { state } = bridge;
  const [activeTab, setActiveTab] = useState<ControlCenterTab>('general');
  const [sessionOnly, setSessionOnly] = useState(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Project preferences editor state
  const [projectRoot, setProjectRoot] = useState('');
  const [projectLoaded, setProjectLoaded] = useState(false);
  const [projIntensity, setProjIntensity] = useState<AdaptiveEnhancementMode | ''>('');
  const [projPersonality, setProjPersonality] = useState<PersonalityMode | ''>('');
  const [projLanguages, setProjLanguages] = useState('');
  const [projGuidelines, setProjGuidelines] = useState('');
  const [projMinimal, setProjMinimal] = useState(false);
  const [projNoDeps, setProjNoDeps] = useState(false);
  const [projConventions, setProjConventions] = useState(true);
  const [projRunTests, setProjRunTests] = useState(true);
  const [projExplainDelete, setProjExplainDelete] = useState(true);
  const [projPreserveArch, setProjPreserveArch] = useState(true);
  const [projPreserveFunc, setProjPreserveFunc] = useState(true);
  const [projLocalMessage, setProjLocalMessage] = useState<string | null>(null);

  // Import/export preview state
  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreviewResult | null>(null);
  const [importParseError, setImportParseError] = useState<string | null>(null);

  // Local text drafts for list inputs so typing stays responsive
  const [excludedPathsDraft, setExcludedPathsDraft] = useState('');
  const [ignoredPatternsDraft, setIgnoredPatternsDraft] = useState('');
  const [excludedDirsDraft, setExcludedDirsDraft] = useState('');
  const [excludedFilesDraft, setExcludedFilesDraft] = useState('');
  const [protectedPathsDraft, setProtectedPathsDraft] = useState('');

  const cfg: RuntimeConfigV2 = state.config ?? createDefaultRuntimeConfig();
  const isAuthenticated = Boolean(state.connected && state.config);

  useEffect(() => {
    if (!open) {
      setConfirmClearHistory(false);
      setConfirmReset(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    setExcludedPathsDraft(cfg.exclusions.excludedPaths.join('\n'));
    setIgnoredPatternsDraft(cfg.exclusions.ignoredPatterns.join('\n'));
    setExcludedDirsDraft(cfg.projectAwareness.excludedDirs.join(', '));
    setExcludedFilesDraft(cfg.projectAwareness.excludedFiles.join(', '));
    setProtectedPathsDraft(cfg.preferences.protectedPaths.join(', '));
  }, [
    cfg.exclusions.excludedPaths,
    cfg.exclusions.ignoredPatterns,
    cfg.projectAwareness.excludedDirs,
    cfg.projectAwareness.excludedFiles,
    cfg.preferences.protectedPaths,
  ]);

  if (!open) return null;

  const patchConfig = async (
    patch: PartialRuntimeConfigV2,
    noticeMessage?: string
  ) => {
    await bridge.updateConfig(patch, { sessionOnly, noticeMessage });
  };

  const handleLoadProject = async () => {
    if (!projectRoot.trim()) {
      setProjLocalMessage('Enter an absolute project directory path first.');
      return;
    }
    setProjLocalMessage(null);
    const loaded = await bridge.fetchProjectConfig(projectRoot);
    if (!loaded) {
      setProjLocalMessage('Could not load project config. Ensure runtime is connected.');
      return;
    }
    const pc = loaded.projectConfig ?? {};
    const prefs = pc.preferences ?? {};
    setProjIntensity((pc.defaultIntensity as AdaptiveEnhancementMode | undefined) ?? '');
    setProjPersonality((pc.defaultPersonality as PersonalityMode | undefined) ?? '');
    setProjLanguages((prefs.preferredLanguages ?? []).join(', '));
    setProjGuidelines((prefs.customGuidelines ?? []).join('\n'));
    setProjMinimal(Boolean(prefs.preferMinimalChanges));
    setProjNoDeps(Boolean(prefs.avoidUnnecessaryDependencies));
    setProjConventions(prefs.followExistingConventions ?? true);
    setProjRunTests(prefs.runRelevantTests ?? true);
    setProjExplainDelete(prefs.explainBeforeDeletingFiles ?? true);
    setProjPreserveArch(prefs.preserveExistingArchitecture ?? true);
    setProjPreserveFunc(prefs.preserveExistingFunctionality ?? true);
    setProjectLoaded(true);
    setProjLocalMessage(
      loaded.projectConfig
        ? 'Loaded existing .slop-prompter.json overrides.'
        : 'No .slop-prompter.json yet; showing safe defaults ready to customize.'
    );
  };

  const handleSaveProject = async () => {
    if (!projectRoot.trim()) {
      setProjLocalMessage('Enter a project root directory path.');
      return;
    }
    const patch: PartialRuntimeConfigV2 = {
      ...(projIntensity ? { defaultIntensity: projIntensity } : {}),
      ...(projPersonality ? { defaultPersonality: projPersonality } : {}),
      preferences: {
        preferMinimalChanges: projMinimal,
        avoidUnnecessaryDependencies: projNoDeps,
        followExistingConventions: projConventions,
        runRelevantTests: projRunTests,
        explainBeforeDeletingFiles: projExplainDelete,
        preserveExistingArchitecture: projPreserveArch,
        preserveExistingFunctionality: projPreserveFunc,
        preferredLanguages: splitLinesOrCsv(projLanguages),
        customGuidelines: importLines(projGuidelines),
      },
    };
    const ok = await bridge.saveProjectConfig(projectRoot, patch);
    if (ok) {
      setProjectLoaded(true);
      setProjLocalMessage('Saved .slop-prompter.json cleanly (isolated to this project).');
    }
  };

  const handleDownloadExport = async () => {
    const exported = await bridge.exportConfigJson();
    const blob = new Blob([JSON.stringify(exported, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'slop-prompter.config.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePreviewImport = async () => {
    setImportParseError(null);
    try {
      const parsed = JSON.parse(importText) as unknown;
      const preview = await bridge.previewImportJson(parsed);
      setImportPreview(preview);
    } catch {
      setImportPreview(null);
      setImportParseError('Invalid JSON syntax. Fix formatting before previewing.');
    }
  };

  const handleApplyImport = async () => {
    if (!importPreview || !importPreview.ok) return;
    const parsed = JSON.parse(importText) as unknown;
    const res = await bridge.applyImportJson(parsed);
    if (res.ok) {
      setImportPreview(null);
      setImportText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="control-center-title"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded border border-border-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-canvas px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-signal" aria-hidden="true" />
            <div>
              <h2
                id="control-center-title"
                className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
              >
                V2 Control Center
              </h2>
              <p className="text-[11px] text-ink-dim">
                Centralized settings for Antigravity, Claude Code &amp; Codex
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                isAuthenticated
                  ? 'border-signal/50 bg-signal-muted text-signal'
                  : 'border-border bg-surface text-ink-dim'
              }`}
            >
              {isAuthenticated
                ? `Connected · ${state.url}`
                : state.connected
                  ? 'Connected (Token Needed)'
                  : 'Runtime Offline'}
            </span>

            {isAuthenticated && (
              <label className="flex cursor-pointer items-center gap-1.5 rounded border border-border bg-surface px-2 py-1 font-mono text-[10px] text-ink-muted">
                <input
                  type="checkbox"
                  checked={sessionOnly}
                  onChange={(e) => setSessionOnly(e.target.checked)}
                  className="accent-[#E5FF44]"
                />
                <span>Session-only overrides</span>
              </label>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close control center"
              className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Runtime Connection Banner when disconnected or missing token */}
        {!isAuthenticated && (
          <div className="border-b border-border bg-surface-subtle px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1">
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                  Local Runtime URL (Loopback Only)
                </label>
                <input
                  type="text"
                  value={state.url}
                  onChange={(e) =>
                    bridge.setConnection(e.target.value, state.token)
                  }
                  placeholder="http://127.0.0.1:4318"
                  className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-signal"
                />
              </div>
              <div className="min-w-[200px] flex-1">
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                  Runtime Bearer Token
                </label>
                <input
                  type="password"
                  value={state.token}
                  onChange={(e) =>
                    bridge.setConnection(state.url, e.target.value)
                  }
                  placeholder="From ~/.slop-prompter/runtime.token"
                  className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-signal"
                />
              </div>
              <button
                type="button"
                onClick={() => void bridge.refresh()}
                disabled={state.checking}
                className="flex items-center gap-1.5 rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{state.checking ? 'Connecting...' : 'Connect'}</span>
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-ink-dim">
              Start the runtime with{' '}
              <code className="rounded bg-canvas px-1 font-mono text-ink">
                npm run v2:runtime:start
              </code>
              . Controls remain read-only until connected to your local runtime.
            </p>
          </div>
        )}

        {/* Feedback / Restart Banner */}
        {(state.error || state.notice || state.requiresRestartFields.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas px-4 py-2 text-xs sm:px-5">
            <div className="flex items-center gap-2">
              {state.error ? (
                <span className="flex items-center gap-1.5 text-red-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {state.error}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-signal">
                  <Check className="h-3.5 w-3.5" />
                  {state.notice}
                </span>
              )}
              {state.requiresRestartFields.length > 0 && (
                <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                  Restart runtime to apply:{' '}
                  {state.requiresRestartFields.join(', ')}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={bridge.clearNotice}
              className="font-mono text-[10px] text-ink-dim hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Body Layout */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Sidebar Tabs */}
          <nav
            aria-label="Control Center Sections"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-canvas p-2 md:w-52 md:flex-col md:border-b-0 md:border-r"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-2 rounded px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'bg-surface-elevated text-signal'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Main Tab Content */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {activeTab === 'general' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    General Runtime &amp; Defaults
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Hierarchy: Built-in Defaults &lt; Global Config &lt; Platform Override &lt; Project (.slop-prompter.json) &lt; Session Override &lt; Explicit Prompt Instruction.
                  </p>
                </div>

                <div className="space-y-2">
                  <ToggleRow
                    label="Enable Slop Prompter V2"
                    description="Master kill switch across all connected coding agents."
                    checked={cfg.enabled}
                    disabled={!isAuthenticated}
                    onChange={(enabled) => void patchConfig({ enabled })}
                  />
                  <ToggleRow
                    label="Automatic Prompt Enhancement"
                    description="Automatically process submitted prompts when integrations fire hooks."
                    checked={cfg.autoEnhance}
                    disabled={!isAuthenticated}
                    onChange={(autoEnhance) => void patchConfig({ autoEnhance })}
                  />
                  <ToggleRow
                    label="Start Local Runtime Automatically"
                    description="Preference used by Slop Prompter lifecycle scripts when launching sessions."
                    checked={cfg.lifecycle.autoStartRuntime}
                    disabled={!isAuthenticated}
                    onChange={(autoStartRuntime) =>
                      void patchConfig({ lifecycle: { autoStartRuntime } })
                    }
                  />
                  <ToggleRow
                    label="Start Dashboard Automatically"
                    description="Indicates whether helper launch scripts should open this local dashboard."
                    checked={cfg.lifecycle.autoStartDashboard}
                    disabled={!isAuthenticated}
                    onChange={(autoStartDashboard) =>
                      void patchConfig({ lifecycle: { autoStartDashboard } })
                    }
                  />
                </div>

                <div className="rounded border border-border bg-canvas px-3 py-2 text-[11px] text-ink-dim">
                  OS login auto-start is not registered automatically to avoid modifying system startup entries without explicit CLI tooling. Use{' '}
                  <code className="font-mono text-ink">npm run v2:runtime:start</code>{' '}
                  when needed.
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Default Enhancement Mode
                    </label>
                    <select
                      value={cfg.defaultIntensity}
                      disabled={!isAuthenticated}
                      onChange={(e) =>
                        void patchConfig({
                          defaultIntensity: e.target
                            .value as AdaptiveEnhancementMode,
                        })
                      }
                      className="w-full rounded border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-signal disabled:opacity-50"
                    >
                      <option value="auto">Adaptive (Auto)</option>
                      <option value="minimal">Minimal</option>
                      <option value="focused">Focused</option>
                      <option value="quick">Quick</option>
                      <option value="detailed">Detailed</option>
                      <option value="extreme">Extreme</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Default Prompt Personality
                    </label>
                    <select
                      value={cfg.defaultPersonality}
                      disabled={!isAuthenticated}
                      onChange={(e) =>
                        void patchConfig({
                          defaultPersonality: e.target.value as PersonalityMode,
                        })
                      }
                      className="w-full rounded border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-signal disabled:opacity-50"
                    >
                      <option value="direct">Direct</option>
                      <option value="professional">Professional</option>
                      <option value="minimal_changes">Minimal Changes</option>
                      <option value="extremely_detailed">Extremely Detailed</option>
                      <option value="aggressive_execution">Aggressive Execution</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Runtime Port (1024–65535, Restart Required)
                    </label>
                    <input
                      type="number"
                      min={1024}
                      max={65535}
                      value={cfg.server.port}
                      disabled={!isAuthenticated}
                      onChange={(e) => {
                        const port = Number(e.target.value);
                        if (Number.isInteger(port) && port >= 1024 && port <= 65535) {
                          void patchConfig({ server: { port } });
                        }
                      }}
                      className="w-full rounded border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-signal disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Request Timeout (ms)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={30000}
                      step={100}
                      value={cfg.requestTimeoutMs}
                      disabled={!isAuthenticated}
                      onChange={(e) => {
                        const requestTimeoutMs = Number(e.target.value);
                        if (requestTimeoutMs >= 100 && requestTimeoutMs <= 30000) {
                          void patchConfig({ requestTimeoutMs });
                        }
                      }}
                      className="w-full rounded border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink outline-none focus:border-signal disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'platforms' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Platform Integrations
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Live installation, hook, runtime connection, and recent telemetry per environment.
                  </p>
                </div>

                {(state.platforms.length > 0
                  ? state.platforms
                  : (['antigravity', 'claude-code', 'codex'] as const).map(
                      (id): PlatformControlStatus => ({
                        id,
                        displayName:
                          id === 'antigravity'
                            ? 'Google Antigravity'
                            : id === 'claude-code'
                              ? 'Claude Code'
                              : 'OpenAI Codex',
                        detected: false,
                        detectionReason: 'Connect runtime to inspect installation.',
                        supportedMethod: 'Adapter hook',
                        installed: false,
                        enabled: cfg.platforms[id].enabled,
                        autoEnhance: cfg.platforms[id].autoEnhance ?? true,
                        active: false,
                        runtimeConnected: isAuthenticated,
                        configStatus: 'not_installed',
                        manualNotes: [],
                        defaultIntensity: cfg.platforms[id].defaultIntensity,
                        defaultPersonality: cfg.platforms[id].defaultPersonality,
                      })
                    )
                ).map((plat) => (
                  <div
                    key={plat.id}
                    className="space-y-3 rounded border border-border bg-canvas p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="font-mono text-xs font-semibold text-ink">
                          {plat.displayName}
                        </h4>
                        <p className="text-[11px] text-ink-dim">
                          {plat.supportedMethod} · {plat.detectionReason}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                        <span
                          className={`rounded border px-1.5 py-0.5 ${
                            plat.installed
                              ? 'border-border-strong bg-surface text-ink'
                              : 'border-border text-ink-dim'
                          }`}
                        >
                          {plat.installed ? 'Installed' : 'Not Installed'}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 ${
                            plat.active
                              ? 'border-signal/60 bg-signal-muted text-signal'
                              : 'border-border text-ink-dim'
                          }`}
                        >
                          {plat.active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </div>

                    {plat.manualNotes.length > 0 && (
                      <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                        {plat.manualNotes.join(' ')}
                      </div>
                    )}

                    {plat.telemetry && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-ink-dim">
                        <span>Processed: {plat.telemetry.processedCount}</span>
                        {plat.telemetry.lastSuccessAt && (
                          <span>
                            Last success:{' '}
                            {new Date(plat.telemetry.lastSuccessAt).toLocaleString()}
                          </span>
                        )}
                        {plat.telemetry.lastError && (
                          <span className="text-red-400">
                            Last error: {plat.telemetry.lastError}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="grid gap-2 sm:grid-cols-2">
                      <ToggleRow
                        label={`Enable ${plat.displayName}`}
                        description="Allow runtime enhancement for this platform."
                        checked={cfg.platforms[plat.id]?.enabled ?? plat.enabled}
                        disabled={!isAuthenticated}
                        onChange={(enabled) =>
                          void patchConfig({
                            platforms: { [plat.id]: { enabled } },
                          })
                        }
                      />
                      <ToggleRow
                        label="Automatic Hook Enhancement"
                        description="Process submitted prompts automatically for this integration."
                        checked={
                          cfg.platforms[plat.id]?.autoEnhance ?? plat.autoEnhance
                        }
                        disabled={!isAuthenticated}
                        onChange={(autoEnhance) =>
                          void patchConfig({
                            platforms: { [plat.id]: { autoEnhance } },
                          })
                        }
                      />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                          Platform Mode Override
                        </label>
                        <select
                          value={cfg.platforms[plat.id]?.defaultIntensity ?? ''}
                          disabled={!isAuthenticated}
                          onChange={(e) =>
                            void patchConfig({
                              platforms: {
                                [plat.id]: {
                                  defaultIntensity: e.target.value
                                    ? (e.target.value as AdaptiveEnhancementMode)
                                    : undefined,
                                },
                              },
                            })
                          }
                          className="w-full rounded border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
                        >
                          <option value="">Inherit global ({cfg.defaultIntensity})</option>
                          <option value="auto">Adaptive (Auto)</option>
                          <option value="minimal">Minimal</option>
                          <option value="focused">Focused</option>
                          <option value="quick">Quick</option>
                          <option value="detailed">Detailed</option>
                          <option value="extreme">Extreme</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                          Platform Personality Override
                        </label>
                        <select
                          value={cfg.platforms[plat.id]?.defaultPersonality ?? ''}
                          disabled={!isAuthenticated}
                          onChange={(e) =>
                            void patchConfig({
                              platforms: {
                                [plat.id]: {
                                  defaultPersonality: e.target.value
                                    ? (e.target.value as PersonalityMode)
                                    : undefined,
                                },
                              },
                            })
                          }
                          className="w-full rounded border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
                        >
                          <option value="">Inherit global ({cfg.defaultPersonality})</option>
                          <option value="direct">Direct</option>
                          <option value="professional">Professional</option>
                          <option value="minimal_changes">Minimal Changes</option>
                          <option value="extremely_detailed">Extremely Detailed</option>
                          <option value="aggressive_execution">Aggressive Execution</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'enhancement' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Enhancement Behaviour
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Control how the shared deterministic engine interprets intent, adapts depth, and formats guidance.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                    Mode Preset (Quick / Detailed / Extreme / Adaptive)
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(['auto', 'quick', 'detailed', 'extreme'] as const).map(
                      (mode) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={!isAuthenticated}
                          onClick={() =>
                            void patchConfig({
                              defaultIntensity: mode,
                              enhancement: { adaptiveEnabled: mode === 'auto' },
                            })
                          }
                          className={`rounded border px-3 py-2 font-mono text-xs uppercase transition-colors disabled:opacity-50 ${
                            cfg.defaultIntensity === mode
                              ? 'border-signal bg-signal-muted text-signal'
                              : 'border-border bg-canvas text-ink-muted hover:text-ink'
                          }`}
                        >
                          {mode}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                    Context Injection Intensity
                  </label>
                  <select
                    value={cfg.enhancement.injectionIntensity}
                    disabled={!isAuthenticated}
                    onChange={(e) =>
                      void patchConfig({
                        enhancement: {
                          injectionIntensity: e.target
                            .value as InjectionIntensity,
                        },
                      })
                    }
                    className="w-full rounded border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
                  >
                    <option value="light">Light — Compact essential rules only</option>
                    <option value="balanced">Balanced — Essential + context + key assumptions</option>
                    <option value="thorough">Thorough — Full assumptions &amp; recommendations</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <ToggleRow
                    label="Adaptive Enhancement"
                    description="Automatically scale guidance depth between minimal, focused, detailed, and clarification."
                    checked={cfg.enhancement.adaptiveEnabled}
                    disabled={!isAuthenticated}
                    onChange={(adaptiveEnabled) =>
                      void patchConfig({ enhancement: { adaptiveEnabled } })
                    }
                  />
                  <ToggleRow
                    label="Ambiguity Detection (What Did You Mean)"
                    description="Surface clarifying questions when critical intent or scope is missing."
                    checked={cfg.enhancement.ambiguityDetection}
                    disabled={!isAuthenticated}
                    onChange={(ambiguityDetection) =>
                      void patchConfig({ enhancement: { ambiguityDetection } })
                    }
                  />
                  <ToggleRow
                    label="Profanity &amp; Slang Interpretation"
                    description="Translate slang and emotional emphasis into literal engineering intent."
                    checked={cfg.enhancement.interpretSlangAndProfanity}
                    disabled={!isAuthenticated}
                    onChange={(interpretSlangAndProfanity) =>
                      void patchConfig({
                        enhancement: { interpretSlangAndProfanity },
                      })
                    }
                  />
                  <ToggleRow
                    label="Prompt Preservation"
                    description="Explicitly instruct agents to preserve the user's original intent as primary instruction."
                    checked={cfg.enhancement.preserveOriginalPrompt}
                    disabled={!isAuthenticated}
                    onChange={(preserveOriginalPrompt) =>
                      void patchConfig({
                        enhancement: { preserveOriginalPrompt },
                      })
                    }
                  />
                  <ToggleRow
                    label="Minimal-Change Preference"
                    description="Bias implementation instructions toward targeted, localized edits."
                    checked={cfg.preferences.preferMinimalChanges}
                    disabled={!isAuthenticated}
                    onChange={(preferMinimalChanges) =>
                      void patchConfig({
                        preferences: { preferMinimalChanges },
                      })
                    }
                  />
                </div>
              </div>
            )}

            {activeTab === 'preservation' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Don&apos;t Break My Shit 2.0 Settings
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Safety guardrails injected into guidance unless your current explicit prompt overrides them.
                  </p>
                </div>

                <div className="space-y-2">
                  <ToggleRow
                    label="Enable Don't Break My Shit Safeguards"
                    description="Master preservation guardrail toggle."
                    checked={cfg.preferences.dontBreakMyShit}
                    disabled={!isAuthenticated}
                    onChange={(dontBreakMyShit) =>
                      void patchConfig({ preferences: { dontBreakMyShit } })
                    }
                  />
                  <ToggleRow
                    label="Avoid unrelated modifications"
                    description="Do not touch unrelated modules, UI sections, or files."
                    checked={cfg.preferences.avoidUnrelatedEdits}
                    disabled={!isAuthenticated}
                    onChange={(avoidUnrelatedEdits) =>
                      void patchConfig({ preferences: { avoidUnrelatedEdits } })
                    }
                  />
                  <ToggleRow
                    label="Avoid unnecessary refactoring"
                    description="Keep existing structure intact outside the requested change."
                    checked={cfg.preferences.avoidUnrelatedRefactoring}
                    disabled={!isAuthenticated}
                    onChange={(avoidUnrelatedRefactoring) =>
                      void patchConfig({
                        preferences: { avoidUnrelatedRefactoring },
                      })
                    }
                  />
                  <ToggleRow
                    label="Preserve existing functionality"
                    description="Verify existing user workflows and behavior continue working."
                    checked={cfg.preferences.preserveExistingFunctionality}
                    disabled={!isAuthenticated}
                    onChange={(preserveExistingFunctionality) =>
                      void patchConfig({
                        preferences: { preserveExistingFunctionality },
                      })
                    }
                  />
                  <ToggleRow
                    label="Preserve existing architecture"
                    description="Respect current module boundaries instead of restructuring the codebase."
                    checked={cfg.preferences.preserveExistingArchitecture}
                    disabled={!isAuthenticated}
                    onChange={(preserveExistingArchitecture) =>
                      void patchConfig({
                        preferences: { preserveExistingArchitecture },
                      })
                    }
                  />
                  <ToggleRow
                    label="Explain before deleting files"
                    description="Require explanation prior to removing existing files or critical symbols."
                    checked={cfg.preferences.explainBeforeDeletingFiles}
                    disabled={!isAuthenticated}
                    onChange={(explainBeforeDeletingFiles) =>
                      void patchConfig({
                        preferences: { explainBeforeDeletingFiles },
                      })
                    }
                  />
                  <ToggleRow
                    label="Avoid adding dependencies unnecessarily"
                    description="Reuse built-in and existing dependencies rather than adding new packages."
                    checked={cfg.preferences.avoidUnnecessaryDependencies}
                    disabled={!isAuthenticated}
                    onChange={(avoidUnnecessaryDependencies) =>
                      void patchConfig({
                        preferences: { avoidUnnecessaryDependencies },
                      })
                    }
                  />
                  <ToggleRow
                    label="Preserve backward compatibility"
                    description="Maintain existing public APIs, props, routes, and storage contracts."
                    checked={cfg.preferences.preserveBackwardCompatibility}
                    disabled={!isAuthenticated}
                    onChange={(preserveBackwardCompatibility) =>
                      void patchConfig({
                        preferences: { preserveBackwardCompatibility },
                      })
                    }
                  />
                  <ToggleRow
                    label="Follow existing coding conventions &amp; run tests"
                    description="Match repo formatting patterns and run tests after changes."
                    checked={
                      cfg.preferences.followExistingConventions &&
                      cfg.preferences.runRelevantTests
                    }
                    disabled={!isAuthenticated}
                    onChange={(both) =>
                      void patchConfig({
                        preferences: {
                          followExistingConventions: both,
                          runRelevantTests: both,
                        },
                      })
                    }
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                    Protected Paths (comma or newline separated)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={protectedPathsDraft}
                      disabled={!isAuthenticated}
                      onChange={(e) => setProtectedPathsDraft(e.target.value)}
                      placeholder="src/engine, migrations/"
                      className="flex-1 rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                    <button
                      type="button"
                      disabled={!isAuthenticated}
                      onClick={() =>
                        void patchConfig({
                          preferences: {
                            protectedPaths: splitLinesOrCsv(protectedPathsDraft),
                          },
                        })
                      }
                      className="rounded border border-border bg-canvas px-3 py-1.5 font-mono text-xs text-ink hover:border-signal disabled:opacity-50"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'project' && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Project Awareness Scanner
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Bounded inspection of the working repository (never scans secrets or .env files).
                  </p>
                </div>

                <div className="space-y-2">
                  <ToggleRow
                    label="Enable Project Awareness"
                    description="Collect language, framework, script, and target-file metadata locally."
                    checked={cfg.projectAwareness.enabled}
                    disabled={!isAuthenticated}
                    onChange={(enabled) =>
                      void patchConfig({ projectAwareness: { enabled } })
                    }
                  />
                  <ToggleRow
                    label="Detect Project Instructions (AGENTS.md / CLAUDE.md)"
                    description="Inspect instruction headings to avoid duplicating repo rules."
                    checked={cfg.projectAwareness.detectInstructions}
                    disabled={!isAuthenticated}
                    onChange={(detectInstructions) =>
                      void patchConfig({
                        projectAwareness: { detectInstructions },
                      })
                    }
                  />
                  <ToggleRow
                    label="Analyze Relevant Files"
                    description="Locate files matching keywords in your prompt."
                    checked={cfg.projectAwareness.analyzeRelevantFiles}
                    disabled={!isAuthenticated}
                    onChange={(analyzeRelevantFiles) =>
                      void patchConfig({
                        projectAwareness: { analyzeRelevantFiles },
                      })
                    }
                  />
                  <ToggleRow
                    label="Detect Coding Conventions"
                    description="Check formatter/linter config presence (Prettier, ESLint, etc.)."
                    checked={cfg.projectAwareness.detectConventions}
                    disabled={!isAuthenticated}
                    onChange={(detectConventions) =>
                      void patchConfig({
                        projectAwareness: { detectConventions },
                      })
                    }
                  />
                  <ToggleRow
                    label="Detect Test &amp; Build Systems"
                    description="Inspect package/build manifests for test, build, and typecheck commands."
                    checked={cfg.projectAwareness.detectTestAndBuild}
                    disabled={!isAuthenticated}
                    onChange={(detectTestAndBuild) =>
                      void patchConfig({
                        projectAwareness: { detectTestAndBuild },
                      })
                    }
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Max Relevant Files (1–25)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={cfg.projectAwareness.maxRelevantFiles}
                      disabled={!isAuthenticated}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (n >= 1 && n <= 25) {
                          void patchConfig({
                            projectAwareness: { maxRelevantFiles: n },
                          });
                        }
                      }}
                      className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Excluded Directories
                    </label>
                    <input
                      type="text"
                      value={excludedDirsDraft}
                      disabled={!isAuthenticated}
                      onChange={(e) => setExcludedDirsDraft(e.target.value)}
                      onBlur={() =>
                        void patchConfig({
                          projectAwareness: {
                            excludedDirs: splitLinesOrCsv(excludedDirsDraft),
                          },
                        })
                      }
                      className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Excluded Files
                    </label>
                    <input
                      type="text"
                      value={excludedFilesDraft}
                      disabled={!isAuthenticated}
                      onChange={(e) => setExcludedFilesDraft(e.target.value)}
                      onBlur={() =>
                        void patchConfig({
                          projectAwareness: {
                            excludedFiles: splitLinesOrCsv(excludedFilesDraft),
                          },
                        })
                      }
                      className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                  </div>
                </div>

                {/* Per-Project Preferences Section */}
                <div className="space-y-3 border-t border-border pt-4">
                  <div>
                    <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                      Project-Specific Overrides (.slop-prompter.json)
                    </h4>
                    <p className="mt-0.5 text-[11px] text-ink-dim">
                      Isolated to one project directory without changing global defaults.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={projectRoot}
                      onChange={(e) => setProjectRoot(e.target.value)}
                      placeholder="C:\Users\you\projects\my-cpp-app"
                      className="min-w-[220px] flex-1 rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                    <button
                      type="button"
                      disabled={!isAuthenticated}
                      onClick={() => void handleLoadProject()}
                      className="rounded border border-border-strong bg-canvas px-3 py-1.5 font-mono text-xs text-ink hover:border-signal disabled:opacity-50"
                    >
                      Load Project
                    </button>
                  </div>

                  {projLocalMessage && (
                    <p className="text-[11px] text-signal">{projLocalMessage}</p>
                  )}

                  {projectLoaded && (
                    <div className="space-y-3 rounded border border-border bg-canvas p-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                            Project Mode Override
                          </label>
                          <select
                            value={projIntensity}
                            onChange={(e) =>
                              setProjIntensity(
                                e.target.value as AdaptiveEnhancementMode | ''
                              )
                            }
                            className="w-full rounded border border-border bg-surface px-2 py-1.5 font-mono text-xs text-ink"
                          >
                            <option value="">Inherit</option>
                            <option value="auto">Adaptive</option>
                            <option value="minimal">Minimal</option>
                            <option value="focused">Focused</option>
                            <option value="quick">Quick</option>
                            <option value="detailed">Detailed</option>
                            <option value="extreme">Extreme</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                            Project Personality Override
                          </label>
                          <select
                            value={projPersonality}
                            onChange={(e) =>
                              setProjPersonality(
                                e.target.value as PersonalityMode | ''
                              )
                            }
                            className="w-full rounded border border-border bg-surface px-2 py-1.5 font-mono text-xs text-ink"
                          >
                            <option value="">Inherit</option>
                            <option value="direct">Direct</option>
                            <option value="professional">Professional</option>
                            <option value="minimal_changes">Minimal Changes</option>
                            <option value="extremely_detailed">Extremely Detailed</option>
                            <option value="aggressive_execution">Aggressive Execution</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                          Preferred Languages (e.g. C++, Rust, TypeScript)
                        </label>
                        <input
                          type="text"
                          value={projLanguages}
                          onChange={(e) => setProjLanguages(e.target.value)}
                          placeholder="C++, CMake"
                          className="w-full rounded border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block font-mono text-[10px] uppercase text-ink-dim">
                          Custom Project Guidelines (one per line)
                        </label>
                        <textarea
                          rows={2}
                          value={projGuidelines}
                          onChange={(e) => setProjGuidelines(e.target.value)}
                          placeholder="Prefer C++20 RAII over raw pointers"
                          className="w-full rounded border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
                        />
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <ToggleRow
                          label="Use minimal changes"
                          description="Keep project edits focused and small."
                          checked={projMinimal}
                          onChange={setProjMinimal}
                        />
                        <ToggleRow
                          label="Avoid introducing new dependencies"
                          description="Prefer standard library / existing deps."
                          checked={projNoDeps}
                          onChange={setProjNoDeps}
                        />
                        <ToggleRow
                          label="Follow existing formatting"
                          description="Match codebase style conventions."
                          checked={projConventions}
                          onChange={setProjConventions}
                        />
                        <ToggleRow
                          label="Run tests before finishing"
                          description="Verify project suite prior to completion."
                          checked={projRunTests}
                          onChange={setProjRunTests}
                        />
                        <ToggleRow
                          label="Explain destructive changes first"
                          description="Warn before deleting files or data."
                          checked={projExplainDelete}
                          onChange={setProjExplainDelete}
                        />
                        <ToggleRow
                          label="Preserve existing architecture &amp; behavior"
                          description="Avoid unnecessary structural rewrites."
                          checked={projPreserveArch && projPreserveFunc}
                          onChange={(next) => {
                            setProjPreserveArch(next);
                            setProjPreserveFunc(next);
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleSaveProject()}
                        className="flex items-center gap-1.5 rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black hover:opacity-90"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Save Project Config</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'privacy' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Privacy, Logging &amp; Exclusions
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Local-only operation: prompts and project metadata never leave 127.0.0.1.
                  </p>
                </div>

                <div className="flex items-center justify-between rounded border border-signal/30 bg-signal-muted px-3 py-2.5">
                  <div>
                    <span className="block font-mono text-xs font-semibold text-signal">
                      External Telemetry: Permanently Disabled
                    </span>
                    <span className="block text-[11px] text-ink-muted">
                      Slop Prompter includes zero external analytics, cloud endpoints, or telemetry.
                    </span>
                  </div>
                  <span className="rounded border border-signal/50 px-2 py-0.5 font-mono text-[10px] uppercase text-signal">
                    Locked Off
                  </span>
                </div>

                <div className="space-y-2">
                  <ToggleRow
                    label="Local Session History"
                    description="Store recent local runtime enhancement metadata in memory."
                    checked={cfg.logging.localHistoryEnabled}
                    disabled={!isAuthenticated}
                    onChange={(localHistoryEnabled) =>
                      void patchConfig({ logging: { localHistoryEnabled } })
                    }
                  />
                  <ToggleRow
                    label="Diagnostic Logging"
                    description="Emit local runtime lifecycle diagnostics in memory."
                    checked={cfg.logging.enabled}
                    disabled={!isAuthenticated}
                    onChange={(enabled) =>
                      void patchConfig({ logging: { enabled } })
                    }
                  />
                  <ToggleRow
                    label="Include Raw Prompt Previews in History"
                    description="When disabled, only intent metadata and counts are stored."
                    checked={cfg.logging.logRawPrompts}
                    disabled={!isAuthenticated}
                    onChange={(logRawPrompts) =>
                      void patchConfig({ logging: { logRawPrompts } })
                    }
                  />
                  <ToggleRow
                    label="Skip Slash Commands &amp; Short Confirmations"
                    description="Bypass enhancement for /commands and yes/ok/lgtm acknowledgements."
                    checked={
                      cfg.exclusions.skipSlashCommands &&
                      cfg.exclusions.skipShortConfirmations
                    }
                    disabled={!isAuthenticated}
                    onChange={(skip) =>
                      void patchConfig({
                        exclusions: {
                          skipSlashCommands: skip,
                          skipShortConfirmations: skip,
                        },
                      })
                    }
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Diagnostic Log Level
                    </label>
                    <select
                      value={cfg.logging.level}
                      disabled={!isAuthenticated}
                      onChange={(e) =>
                        void patchConfig({
                          logging: { level: e.target.value as LogLevel },
                        })
                      }
                      className="w-full rounded border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
                    >
                      <option value="silent">Silent</option>
                      <option value="error">Error</option>
                      <option value="warn">Warn</option>
                      <option value="info">Info</option>
                      <option value="debug">Debug</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      History Retention Days (0 = Session Unlimited)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={cfg.logging.historyRetentionDays}
                      disabled={!isAuthenticated}
                      onChange={(e) => {
                        const historyRetentionDays = Number(e.target.value);
                        if (
                          historyRetentionDays >= 0 &&
                          historyRetentionDays <= 365
                        ) {
                          void patchConfig({
                            logging: { historyRetentionDays },
                          });
                        }
                      }}
                      className="w-full rounded border border-border bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Excluded Project Paths (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={excludedPathsDraft}
                      disabled={!isAuthenticated}
                      onChange={(e) => setExcludedPathsDraft(e.target.value)}
                      onBlur={() =>
                        void patchConfig({
                          exclusions: {
                            excludedPaths: importLines(excludedPathsDraft),
                          },
                        })
                      }
                      placeholder="C:\private\secrets-repo"
                      className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Ignored Prompt Regex Patterns (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={ignoredPatternsDraft}
                      disabled={!isAuthenticated}
                      onChange={(e) => setIgnoredPatternsDraft(e.target.value)}
                      onBlur={() =>
                        void patchConfig({
                          exclusions: {
                            ignoredPatterns: importLines(ignoredPatternsDraft),
                          },
                        })
                      }
                      placeholder="^PING$"
                      className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-canvas p-3">
                  <div>
                    <span className="block text-xs font-medium text-ink">
                      Clear Local Runtime History ({state.history.length} entries)
                    </span>
                    <span className="block text-[11px] text-ink-dim">
                      Removes stored runtime history and dedupe cache entries.
                    </span>
                  </div>
                  {!confirmClearHistory ? (
                    <button
                      type="button"
                      disabled={!isAuthenticated}
                      onClick={() => setConfirmClearHistory(true)}
                      className="rounded border border-red-500/40 px-3 py-1.5 font-mono text-xs text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                    >
                      Clear History
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void bridge.clearRuntimeHistory();
                          setConfirmClearHistory(false);
                        }}
                        className="rounded bg-red-600 px-3 py-1.5 font-mono text-xs font-semibold text-white"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="rounded border border-border px-3 py-1.5 font-mono text-xs text-ink-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'portability' && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Import, Export, Backup &amp; Recovery
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Export strips secrets automatically. Imports display a validated diff preview before saving.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadExport()}
                    className="flex items-center gap-1.5 rounded border border-border-strong bg-canvas px-3 py-2 font-mono text-xs text-ink hover:border-signal"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Clean JSON</span>
                  </button>

                  <button
                    type="button"
                    disabled={!isAuthenticated}
                    onClick={() => void bridge.backupConfig()}
                    className="flex items-center gap-1.5 rounded border border-border-strong bg-canvas px-3 py-2 font-mono text-xs text-ink hover:border-signal disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Backup</span>
                  </button>

                  <button
                    type="button"
                    disabled={!isAuthenticated}
                    onClick={() => void bridge.restoreConfig()}
                    className="flex items-center gap-1.5 rounded border border-border-strong bg-canvas px-3 py-2 font-mono text-xs text-ink hover:border-signal disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restore Backup</span>
                  </button>

                  {!confirmReset ? (
                    <button
                      type="button"
                      disabled={!isAuthenticated}
                      onClick={() => setConfirmReset(true)}
                      className="rounded border border-red-500/40 bg-canvas px-3 py-2 font-mono text-xs text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                    >
                      Reset to Defaults
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void bridge.resetConfig(sessionOnly);
                          setConfirmReset(false);
                        }}
                        className="rounded bg-red-600 px-3 py-2 font-mono text-xs font-semibold text-white"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded border border-border px-2.5 py-2 font-mono text-xs text-ink-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                {/* Import JSON + Diff Preview */}
                <div className="space-y-3 rounded border border-border bg-canvas p-4">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                    Paste JSON Configuration to Preview Import
                  </label>
                  <textarea
                    rows={5}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder='{"defaultIntensity": "extreme", "preferences": {"preferMinimalChanges": true}}'
                    className="w-full rounded border border-border bg-surface px-3 py-2 font-mono text-xs text-ink"
                  />

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!importText.trim()}
                      onClick={() => void handlePreviewImport()}
                      className="rounded border border-border-strong bg-surface px-3 py-1.5 font-mono text-xs text-ink hover:border-signal disabled:opacity-50"
                    >
                      Preview Diff
                    </button>
                    {importPreview && importPreview.ok && (
                      <button
                        type="button"
                        disabled={!isAuthenticated}
                        onClick={() => void handleApplyImport()}
                        className="rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
                      >
                        Apply Import ({importPreview.diff.length} changes)
                      </button>
                    )}
                  </div>

                  {importParseError && (
                    <p className="text-xs text-red-400">{importParseError}</p>
                  )}

                  {importPreview && (
                    <div className="space-y-2 border-t border-border pt-3 text-xs">
                      {!importPreview.ok && (
                        <ul className="list-disc pl-4 text-red-400">
                          {importPreview.errors.map((err) => (
                            <li key={err}>{err}</li>
                          ))}
                        </ul>
                      )}
                      {importPreview.warnings.length > 0 && (
                        <div className="rounded border border-border bg-surface px-2.5 py-2 text-[11px] text-ink-muted">
                          {importPreview.warnings.join(' ')}
                        </div>
                      )}
                      {importPreview.ok && importPreview.diff.length === 0 && (
                        <p className="text-ink-dim">
                          No changes detected against current configuration.
                        </p>
                      )}
                      {importPreview.diff.length > 0 && (
                        <div className="max-h-52 space-y-1.5 overflow-y-auto font-mono text-[11px]">
                          {importPreview.diff.map((diffItem) => (
                            <div
                              key={diffItem.path}
                              className="rounded border border-border bg-surface px-2.5 py-1.5"
                            >
                              <div className="font-semibold text-signal">
                                {diffItem.path}
                              </div>
                              <div className="text-ink-dim">
                                - {JSON.stringify(diffItem.before)}
                              </div>
                              <div className="text-ink">
                                + {JSON.stringify(diffItem.after)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function importLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}
