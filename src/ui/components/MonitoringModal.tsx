import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Eye,
  FileSearch,
  HeartPulse,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type {
  DeliveryStatus,
  IntegrationHealthRecord,
  IntegrationHealthStatus,
  PromptProcessingRecord,
  RedactedDiagnosticReport,
} from '../../shared/runtimeProtocol';
import type { RuntimeBridgeState } from '../hooks/useRuntimeBridge';

export type MonitoringTab =
  | 'overview'
  | 'activity'
  | 'analysis'
  | 'health'
  | 'stats'
  | 'diagnostics';

interface MonitoringModalProps {
  open: boolean;
  onClose: () => void;
  bridge: {
    state: RuntimeBridgeState;
    setConnection: (url: string, token: string) => void;
    clearNotice: () => void;
    refresh: (url?: string, token?: string) => Promise<void>;
    probeIntegrationHealth: () => Promise<void>;
    fetchActivity: (filter?: {
      platform?: string;
      status?: string;
      q?: string;
      from?: string;
      to?: string;
    }) => Promise<void>;
    deleteActivityRecord: (requestId: string) => Promise<boolean>;
    clearRuntimeHistory: () => Promise<boolean>;
    exportActivity: (
      requestIds: string[],
      format: 'json' | 'markdown'
    ) => Promise<{ content: string; count: number } | null>;
    runDiagnostics: () => Promise<RedactedDiagnosticReport | null>;
  };
}

const TABS: Array<{ id: MonitoringTab; label: string; icon: ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <Activity className="h-3.5 w-3.5" /> },
  { id: 'activity', label: 'Recent Activity', icon: <FileSearch className="h-3.5 w-3.5" /> },
  { id: 'analysis', label: 'Prompt Analysis', icon: <Eye className="h-3.5 w-3.5" /> },
  { id: 'health', label: 'Integration Health', icon: <HeartPulse className="h-3.5 w-3.5" /> },
  { id: 'stats', label: 'Runtime Stats', icon: <BarChart3 className="h-3.5 w-3.5" /> },
  { id: 'diagnostics', label: 'Diagnostics', icon: <Wrench className="h-3.5 w-3.5" /> },
];

const HEALTH_BADGE_STYLE: Record<IntegrationHealthStatus, string> = {
  healthy: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
  degraded: 'border-amber-500/50 bg-amber-500/10 text-amber-300',
  disconnected: 'border-red-500/40 bg-red-500/10 text-red-300',
  disabled: 'border-border bg-surface text-ink-dim',
  unsupported: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  unknown: 'border-border-strong bg-surface-subtle text-ink-muted',
};

const DELIVERY_BADGE_STYLE: Record<DeliveryStatus, string> = {
  delivered: 'border-signal/60 bg-signal-muted text-signal',
  skipped: 'border-border bg-surface text-ink-muted',
  timed_out: 'border-amber-500/50 bg-amber-500/10 text-amber-300',
  rejected: 'border-red-500/50 bg-red-500/10 text-red-300',
  unsupported: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  not_attempted: 'border-border bg-canvas text-ink-dim',
};

const PROVENANCE_LABEL: Record<string, string> = {
  received: 'Received',
  inferred: 'Inferred by engine',
  unavailable: 'Unavailable',
};

function formatUptime(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ${sec % 60}s`;
  const hr = Math.floor(min / 60);
  return `${hr}h ${min % 60}m`;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function MonitoringModal({
  open,
  onClose,
  bridge,
}: MonitoringModalProps) {
  const { state } = bridge;
  const [activeTab, setActiveTab] = useState<MonitoringTab>('overview');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showOpsLogs, setShowOpsLogs] = useState(false);
  const [inspectDiagnosticJson, setInspectDiagnosticJson] = useState(false);

  // Activity search/filter controls
  const [platformFilter, setPlatformFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const isAuthenticated = Boolean(state.connected && state.stats);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeRecord: PromptProcessingRecord | undefined =
    state.activityRecords.find((r) => r.requestId === selectedRequestId) ??
    state.activityRecords[0];

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleFilterActivity = () => {
    void bridge.fetchActivity({
      platform: platformFilter || undefined,
      status: statusFilter || undefined,
      q: searchQuery || undefined,
      from: fromDate ? `${fromDate}T00:00:00.000Z` : undefined,
      to: toDate ? `${toDate}T23:59:59.999Z` : undefined,
    });
  };

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExportSelected = async (format: 'json' | 'markdown') => {
    const ids =
      checkedIds.length > 0
        ? checkedIds
        : state.activityRecords.map((r) => r.requestId);
    const res = await bridge.exportActivity(ids, format);
    if (!res) return;
    downloadTextFile(
      format === 'markdown'
        ? 'slop-prompter-activity.md'
        : 'slop-prompter-activity.json',
      res.content,
      format === 'markdown'
        ? 'text/markdown;charset=utf-8'
        : 'application/json;charset=utf-8'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="monitoring-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded border border-border-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-canvas px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-signal" aria-hidden="true" />
            <div>
              <h2
                id="monitoring-modal-title"
                className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
              >
                Transparency &amp; Monitoring
              </h2>
              <p className="text-[11px] text-ink-dim">
                Inspect real processing decisions, adapter delivery, runtime metrics &amp; diagnostics
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void bridge.refresh()}
              disabled={state.checking}
              className="flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-muted hover:border-signal hover:text-ink disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${state.checking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close monitoring modal"
              className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Connection prompt when offline */}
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
                className="rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
              >
                {state.checking ? 'Connecting...' : 'Connect'}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-ink-dim">
              Monitoring never fabricates telemetry offline. Connect to your local runtime on{' '}
              <code className="font-mono text-ink">127.0.0.1</code> to inspect live processing records and health.
            </p>
          </div>
        )}

        {/* Notice/Error Strip */}
        {(state.error || state.notice) && (
          <div className="flex items-center justify-between border-b border-border bg-canvas px-4 py-2 text-xs sm:px-5">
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
            <button
              type="button"
              onClick={bridge.clearNotice}
              className="font-mono text-[10px] text-ink-dim hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Sidebar */}
          <nav
            aria-label="Monitoring Sections"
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

          {/* Main Content */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {/* 1. OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                      System Overview
                    </h3>
                    <p className="mt-1 text-xs text-ink-dim">
                      Live runtime state and verified session history. No simulated metrics.
                    </p>
                  </div>
                </div>

                {/* Live State */}
                <div>
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-signal">
                    Live Runtime State
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Runtime</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {!isAuthenticated
                          ? 'Disconnected'
                          : state.stats?.enabled
                            ? 'Ready'
                            : 'Paused'}
                      </div>
                    </div>
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Active Requests</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {state.stats ? state.stats.activeRequests : '—'}
                      </div>
                    </div>
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Avg Duration</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {state.stats ? `${state.stats.averageDurationMs} ms` : '—'}
                      </div>
                    </div>
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Uptime</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {state.stats ? formatUptime(state.stats.uptimeMs) : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Historical Session Summary */}
                <div>
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                    Historical Session Activity
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Completed</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {state.stats ? state.stats.completedRequests : '—'}
                      </div>
                    </div>
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Skipped</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {state.stats ? state.stats.skippedRequests : '—'}
                      </div>
                    </div>
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Failed / Timeouts</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {state.stats
                          ? `${state.stats.failedRequests} / ${state.stats.timeoutCount}`
                          : '—'}
                      </div>
                    </div>
                    <div className="rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[10px] text-ink-dim">Stored Records</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-ink">
                        {isAuthenticated
                          ? state.activityLocalEnabled
                            ? state.activityRecords.length
                            : 'History Disabled'
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Integration Health Quick Strip */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Integration Health Summary
                    </span>
                    <button
                      type="button"
                      disabled={!isAuthenticated}
                      onClick={() => void bridge.probeIntegrationHealth()}
                      className="font-mono text-[10px] text-signal hover:underline disabled:opacity-40"
                    >
                      Verify Live Paths
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {state.integrations.map((intg) => (
                      <div
                        key={intg.id}
                        className="flex items-center justify-between rounded border border-border bg-canvas px-3 py-2"
                      >
                        <div>
                          <div className="font-mono text-xs font-medium text-ink">
                            {intg.displayName}
                          </div>
                          <div className="text-[11px] text-ink-dim">
                            {intg.statusReason}
                          </div>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${HEALTH_BADGE_STYLE[intg.status]}`}
                        >
                          {intg.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 2. RECENT ACTIVITY */}
            {activeTab === 'activity' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                      Local Activity History &amp; Operational Logs
                    </h3>
                    <p className="mt-1 text-xs text-ink-dim">
                      Search, filter, inspect, delete, or export local processing records. Respects privacy settings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOpsLogs((prev) => !prev)}
                    className="rounded border border-border bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink-muted hover:text-ink"
                  >
                    {showOpsLogs
                      ? 'Show Prompt Activity'
                      : `Operational Logs (${state.logs.length})`}
                  </button>
                </div>

                {showOpsLogs ? (
                  <div className="space-y-2 rounded border border-border bg-canvas p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                      Operational Runtime Logs (Prompt Contents Never Logged Here)
                    </div>
                    {state.logs.length === 0 ? (
                      <p className="text-xs text-ink-dim">No operational logs recorded yet.</p>
                    ) : (
                      <div className="max-h-96 space-y-1.5 overflow-y-auto font-mono text-[11px]">
                        {state.logs.map((log, i) => (
                          <div
                            key={`${log.timestamp}-${i}`}
                            className="rounded border border-border bg-surface px-2.5 py-1.5"
                          >
                            <span className="text-ink-dim">{log.timestamp}</span>{' '}
                            <span className="text-signal uppercase">[{log.level}]</span>{' '}
                            <span className="text-ink">{log.event}</span>: {log.message}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {isAuthenticated && !state.activityLocalEnabled && (
                      <div className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                        Local activity history is currently disabled in Control Center → Privacy &amp; Data. New prompts are not retained.
                      </div>
                    )}

                    {/* Filter Bar */}
                    <div className="grid gap-2 sm:grid-cols-6">
                      <div className="relative sm:col-span-2">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-dim" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search objective, guidance, ID..."
                          className="w-full rounded border border-border bg-canvas py-1.5 pl-8 pr-2.5 font-mono text-xs text-ink"
                        />
                      </div>
                      <select
                        value={platformFilter}
                        onChange={(e) => setPlatformFilter(e.target.value)}
                        className="rounded border border-border bg-canvas px-2 py-1.5 font-mono text-xs text-ink"
                      >
                        <option value="">All Platforms</option>
                        <option value="antigravity">Antigravity</option>
                        <option value="claude-code">Claude Code</option>
                        <option value="codex">Codex</option>
                      </select>
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded border border-border bg-canvas px-2 py-1.5 font-mono text-xs text-ink"
                      >
                        <option value="">All Statuses</option>
                        <option value="enhanced">Enhanced</option>
                        <option value="needs_clarification">Needs Clarification</option>
                        <option value="skipped">Skipped</option>
                        <option value="fallback">Fallback</option>
                        <option value="error">Error</option>
                      </select>
                      <input
                        type="date"
                        value={fromDate}
                        aria-label="Filter from date"
                        onChange={(e) => setFromDate(e.target.value)}
                        className="rounded border border-border bg-canvas px-2 py-1.5 font-mono text-xs text-ink"
                      />
                      <input
                        type="date"
                        value={toDate}
                        aria-label="Filter to date"
                        onChange={(e) => setToDate(e.target.value)}
                        className="rounded border border-border bg-canvas px-2 py-1.5 font-mono text-xs text-ink"
                      />
                      <button
                        type="button"
                        disabled={!isAuthenticated}
                        onClick={handleFilterActivity}
                        className="sm:col-span-6 rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
                      >
                        Apply Filters
                      </button>
                    </div>

                    {/* Bulk Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!isAuthenticated || state.activityRecords.length === 0}
                          onClick={() => void handleExportSelected('json')}
                          className="flex items-center gap-1 rounded border border-border bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink hover:border-signal disabled:opacity-40"
                        >
                          <Download className="h-3 w-3" />
                          <span>
                            Export {checkedIds.length > 0 ? `(${checkedIds.length})` : 'All'} JSON
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={!isAuthenticated || state.activityRecords.length === 0}
                          onClick={() => void handleExportSelected('markdown')}
                          className="flex items-center gap-1 rounded border border-border bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink hover:border-signal disabled:opacity-40"
                        >
                          <Download className="h-3 w-3" />
                          <span>Export Markdown</span>
                        </button>
                      </div>

                      {!confirmClear ? (
                        <button
                          type="button"
                          disabled={!isAuthenticated || state.activityRecords.length === 0}
                          onClick={() => setConfirmClear(true)}
                          className="rounded border border-red-500/40 px-2.5 py-1 font-mono text-[11px] text-red-400 hover:bg-red-500/10 disabled:opacity-40"
                        >
                          Clear All History
                        </button>
                      ) : (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void bridge.clearRuntimeHistory();
                              setCheckedIds([]);
                              setConfirmClear(false);
                            }}
                            className="rounded bg-red-600 px-2.5 py-1 font-mono text-[11px] text-white"
                          >
                            Confirm Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClear(false)}
                            className="rounded border border-border px-2 py-1 font-mono text-[11px] text-ink-muted"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Records List */}
                    {state.activityRecords.length === 0 ? (
                      <div className="rounded border border-border bg-canvas p-6 text-center text-xs text-ink-dim">
                        No recorded activity entries yet.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {state.activityRecords.map((rec) => (
                          <div
                            key={rec.requestId}
                            className="flex flex-wrap items-center justify-between gap-3 rounded border border-border bg-canvas px-3 py-2.5"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={checkedIds.includes(rec.requestId)}
                                onChange={() => toggleChecked(rec.requestId)}
                                aria-label={`Select ${rec.requestId}`}
                                className="mt-1 accent-[#E5FF44]"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                                  <span className="font-semibold text-ink">
                                    {rec.platform}
                                  </span>
                                  <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-ink-muted">
                                    {rec.runtimeStatus}
                                  </span>
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] ${DELIVERY_BADGE_STYLE[rec.deliveryStatus]}`}
                                  >
                                    {rec.deliveryStatus}
                                  </span>
                                  <span className="text-ink-dim">{rec.durationMs}ms</span>
                                  <span className="text-ink-dim">
                                    {new Date(rec.timestamp).toLocaleTimeString()}
                                  </span>
                                </div>
                                <p className="mt-1 truncate text-xs text-ink-muted">
                                  {rec.originalPrompt
                                    ? rec.originalPrompt
                                    : rec.originalPromptRedacted
                                      ? `[Prompt omitted by privacy setting] ${rec.detectedIntent?.primaryObjective ?? ''}`
                                      : rec.detectedIntent?.primaryObjective ?? rec.deliveryNote}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRequestId(rec.requestId);
                                  setActiveTab('analysis');
                                }}
                                className="rounded border border-border-strong bg-surface px-2.5 py-1 font-mono text-[11px] text-ink hover:border-signal"
                              >
                                Inspect
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${rec.requestId}`}
                                onClick={() => void bridge.deleteActivityRecord(rec.requestId)}
                                className="rounded border border-border p-1 text-ink-dim hover:border-red-500/40 hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 3. PROMPT ANALYSIS (Before-and-After, Explanations, Slop Score, Delivery) */}
            {activeTab === 'analysis' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Prompt Processing Transparency &amp; Before/After Comparison
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Separates original prompt, supplementary guidance injected by adapter, engine decisions, and delivery verification.
                  </p>
                </div>

                {!activeRecord ? (
                  <div className="rounded border border-border bg-canvas p-6 text-center text-xs text-ink-dim">
                    Select an entry from Recent Activity (or trigger a prompt via an integration) to inspect its processing breakdown.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Record Selector */}
                    {state.activityRecords.length > 1 && (
                      <select
                        value={activeRecord.requestId}
                        onChange={(e) => setSelectedRequestId(e.target.value)}
                        className="w-full rounded border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                      >
                        {state.activityRecords.map((r) => (
                          <option key={r.requestId} value={r.requestId}>
                            {r.timestamp} · {r.platform} · {r.runtimeStatus} ({r.deliveryStatus})
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Delivery Banner */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-canvas p-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <span className="font-semibold text-ink">Delivery Status:</span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] uppercase ${DELIVERY_BADGE_STYLE[activeRecord.deliveryStatus]}`}
                          >
                            {activeRecord.deliveryStatus}
                          </span>
                          <span className="text-[11px] text-ink-dim">
                            ({activeRecord.deliveryMode === 'supplementary_context'
                              ? 'Supplementary context injection — original prompt NOT replaced'
                              : activeRecord.deliveryMode})
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted">{activeRecord.deliveryNote}</p>
                      </div>

                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              'guidance',
                              activeRecord.generatedGuidance.text || activeRecord.deliveryNote
                            )
                          }
                          className="flex items-center gap-1 rounded border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-ink hover:border-signal"
                        >
                          <ClipboardCopy className="h-3 w-3" />
                          <span>{copiedKey === 'guidance' ? 'Copied' : 'Copy Guidance'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              `${activeRecord.requestId}.md`,
                              [
                                `# Processing Record ${activeRecord.requestId}`,
                                `Platform: ${activeRecord.platform} | Status: ${activeRecord.runtimeStatus} | Delivery: ${activeRecord.deliveryStatus}`,
                                '',
                                '## Original Prompt',
                                activeRecord.originalPrompt ?? '_Redacted / Unavailable_',
                                '',
                                '## Supplementary Enhanced Guidance',
                                activeRecord.generatedGuidance.text || '_None_',
                                '',
                                '## Decision Explanations',
                                ...activeRecord.decisionExplanations.map((d) => `- ${d}`),
                              ].join('\n'),
                              'text/markdown;charset=utf-8'
                            )
                          }
                          className="flex items-center gap-1 rounded border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-ink hover:border-signal"
                        >
                          <Download className="h-3 w-3" />
                          <span>Export MD</span>
                        </button>
                      </div>
                    </div>

                    {/* Side-by-Side Comparison */}
                    <div className="grid gap-3 lg:grid-cols-2">
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="font-mono text-[11px] font-semibold uppercase text-ink">
                            Original Prompt
                          </span>
                          <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-ink-dim">
                            {PROVENANCE_LABEL[activeRecord.dataProvenance.originalPrompt]}
                          </span>
                        </div>
                        <pre className="whitespace-pre-wrap break-words font-mono text-xs text-ink-muted">
                          {activeRecord.originalPrompt
                            ? activeRecord.originalPrompt
                            : activeRecord.originalPromptRedacted
                              ? 'Prompt text omitted because "Include Raw Prompt Previews" is disabled.'
                              : 'Original prompt unavailable.'}
                        </pre>
                      </div>

                      <div className="rounded border border-signal/30 bg-canvas p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="font-mono text-[11px] font-semibold uppercase text-signal">
                            Enhanced Guidance (Injected Separately)
                          </span>
                          <span className="font-mono text-[10px] text-ink-dim">
                            {activeRecord.generatedGuidance.charCount} chars ·{' '}
                            {activeRecord.generatedGuidance.phrasingStyle}
                          </span>
                        </div>
                        <pre className="whitespace-pre-wrap break-words font-mono text-xs text-ink">
                          {activeRecord.generatedGuidance.text ||
                            'No guidance generated (request skipped or failed open).'}
                        </pre>
                      </div>
                    </div>

                    {/* Analysis Metadata + Provenance */}
                    <div className="grid gap-3 lg:grid-cols-2">
                      <div className="space-y-2 rounded border border-border bg-canvas p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] font-semibold uppercase text-ink">
                            Analysis &amp; Provenance
                          </span>
                          <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-ink-dim">
                            {PROVENANCE_LABEL[activeRecord.dataProvenance.intentAnalysis]}
                          </span>
                        </div>
                        <dl className="grid grid-cols-2 gap-x-2 gap-y-1.5 font-mono text-[11px]">
                          <dt className="text-ink-dim">Primary Objective:</dt>
                          <dd className="text-ink">
                            {activeRecord.detectedIntent?.primaryObjective ?? 'Unavailable'}
                          </dd>
                          <dt className="text-ink-dim">Task Category:</dt>
                          <dd className="text-ink">
                            {activeRecord.detectedIntent?.taskCategory ?? 'Unavailable'}
                          </dd>
                          <dt className="text-ink-dim">Mode / Adaptive:</dt>
                          <dd className="text-ink">
                            {activeRecord.selectedEnhancementMode} →{' '}
                            {activeRecord.selectedIntensity} ({activeRecord.adaptiveLevel ?? 'n/a'})
                          </dd>
                          <dt className="text-ink-dim">Personality:</dt>
                          <dd className="text-ink">{activeRecord.selectedPersonality}</dd>
                          <dt className="text-ink-dim">Project Context:</dt>
                          <dd className="text-ink">
                            {activeRecord.projectContextUsed.used
                              ? `${activeRecord.projectContextUsed.languages.join(', ') || 'Repo'} (${activeRecord.projectContextUsed.relevantFiles.length} files)`
                              : PROVENANCE_LABEL[activeRecord.dataProvenance.projectContext]}
                          </dd>
                          <dt className="text-ink-dim">Preferences Applied:</dt>
                          <dd className="text-ink">
                            {activeRecord.preferencesApplied.join(', ') || 'None'}
                          </dd>
                        </dl>
                        {activeRecord.detectedConstraints.length > 0 && (
                          <div className="border-t border-border pt-2">
                            <div className="font-mono text-[10px] uppercase text-ink-dim">
                              Preserved Constraints
                            </div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink-muted">
                              {activeRecord.detectedConstraints.map((c) => (
                                <li key={c}>{c}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Decision Explanations */}
                      <div className="space-y-2 rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[11px] font-semibold uppercase text-ink">
                          Why Slop Prompter Made These Decisions
                        </div>
                        <ul className="list-disc space-y-1.5 pl-4 text-xs text-ink-muted">
                          {activeRecord.decisionExplanations.map((exp) => (
                            <li key={exp}>{exp}</li>
                          ))}
                        </ul>
                        {activeRecord.detectedAmbiguities.length > 0 && (
                          <div className="border-t border-border pt-2">
                            <div className="font-mono text-[10px] uppercase text-amber-300">
                              Ambiguities Flagged
                            </div>
                            <ul className="mt-1 list-disc pl-4 text-xs text-amber-200">
                              {activeRecord.detectedAmbiguities.map((a) => (
                                <li key={a}>{a}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Slop Score Transparency */}
                    {activeRecord.slopScoreTransparency && (
                      <div className="space-y-3 rounded border border-border bg-canvas p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold uppercase text-ink">
                            Slop Score Breakdown ({activeRecord.slopScoreTransparency.inputScore}/100 ·{' '}
                            {activeRecord.slopScoreTransparency.label})
                          </span>
                          <span className="rounded border border-border px-2 py-0.5 font-mono text-[10px] text-ink-dim">
                            Heuristic indicator — not a measurement of intelligence
                          </span>
                        </div>

                        <p className="text-xs text-ink-muted">
                          {activeRecord.slopScoreTransparency.scoreChangeExplanation}
                        </p>

                        <div className="grid gap-2 font-mono text-[11px] sm:grid-cols-5">
                          <div>
                            <div className="text-ink-dim">Vagueness</div>
                            <div className="text-ink">
                              {activeRecord.slopScoreTransparency.factors.vaguenessPenalty}/30
                            </div>
                          </div>
                          <div>
                            <div className="text-ink-dim">Slang/Typos</div>
                            <div className="text-ink">
                              {activeRecord.slopScoreTransparency.factors.slangDensity}/20
                            </div>
                          </div>
                          <div>
                            <div className="text-ink-dim">Profanity/Rage</div>
                            <div className="text-ink">
                              {activeRecord.slopScoreTransparency.factors.profanityIntensity}/15
                            </div>
                          </div>
                          <div>
                            <div className="text-ink-dim">Missing Context</div>
                            <div className="text-ink">
                              {activeRecord.slopScoreTransparency.factors.missingContextPenalty}/20
                            </div>
                          </div>
                          <div>
                            <div className="text-ink-dim">Structure Deficit</div>
                            <div className="text-ink">
                              {activeRecord.slopScoreTransparency.factors.structuralDeficit}/15
                            </div>
                          </div>
                        </div>

                        <div className="grid gap-3 border-t border-border pt-2 sm:grid-cols-2">
                          <div>
                            <div className="font-mono text-[10px] uppercase text-ink-dim">
                              Problems Detected
                            </div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink-muted">
                              {activeRecord.slopScoreTransparency.detectedProblems.map(
                                (p) => (
                                  <li key={p}>{p}</li>
                                )
                              )}
                            </ul>
                          </div>
                          <div>
                            <div className="font-mono text-[10px] uppercase text-ink-dim">
                              Improvements Applied
                            </div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink-muted">
                              {activeRecord.slopScoreTransparency.suggestedImprovements.map(
                                (imp) => (
                                  <li key={imp}>{imp}</li>
                                )
                              )}
                            </ul>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. INTEGRATION HEALTH */}
            {activeTab === 'health' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                      Integration Health Monitor
                    </h3>
                    <p className="mt-1 text-xs text-ink-dim">
                      Verifies real adapter bundles, configuration validity, connectivity, and actual communication paths.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!isAuthenticated || state.checking}
                    onClick={() => void bridge.probeIntegrationHealth()}
                    className="flex items-center gap-1.5 rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Verify Communication Paths</span>
                  </button>
                </div>

                {/* Status Legend */}
                <div className="grid gap-2 rounded border border-border bg-canvas p-3 text-[11px] text-ink-dim sm:grid-cols-3">
                  <div>
                    <strong className="text-emerald-300">Healthy:</strong> Installed, valid config, zero failures, and verified adapter↔runtime path.
                  </div>
                  <div>
                    <strong className="text-amber-300">Degraded:</strong> Connected with recent failures, config warnings, or probe errors.
                  </div>
                  <div>
                    <strong className="text-red-300">Disconnected:</strong> Hooks missing or local runtime unreachable.
                  </div>
                  <div>
                    <strong className="text-ink-muted">Disabled:</strong> Explicitly disabled globally or per platform.
                  </div>
                  <div>
                    <strong className="text-rose-300">Unsupported:</strong> Compiled adapter script missing or capabilities forbid injection.
                  </div>
                  <div>
                    <strong className="text-ink">Unknown:</strong> Installed &amp; connected, awaiting first request or path verification.
                  </div>
                </div>

                <div className="space-y-3">
                  {state.integrations.map((item: IntegrationHealthRecord) => (
                    <div
                      key={item.id}
                      className="space-y-2 rounded border border-border bg-canvas p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs font-semibold text-ink">
                            {item.displayName}
                          </div>
                          <div className="text-xs text-ink-muted">{item.statusReason}</div>
                        </div>
                        <span
                          className={`rounded border px-2.5 py-0.5 font-mono text-[11px] uppercase ${HEALTH_BADGE_STYLE[item.status]}`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-ink-dim">
                        <span>Adapter Available: {String(item.adapterAvailable)}</span>
                        <span>Config Valid: {String(item.configValid)}</span>
                        <span>Runtime Connected: {String(item.runtimeConnected)}</span>
                        <span>Comm Verified: {String(item.communicationVerified)}</span>
                        <span>Recent Failures: {item.recentFailures}</span>
                        {item.lastSuccessAt && (
                          <span>
                            Last Success: {new Date(item.lastSuccessAt).toLocaleString()}
                          </span>
                        )}
                      </div>

                      {item.warnings.length > 0 && (
                        <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                          {item.warnings.join(' ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 5. RUNTIME STATISTICS */}
            {activeTab === 'stats' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Runtime Statistics &amp; Recent Errors
                  </h3>
                  <p className="mt-1 text-xs text-ink-dim">
                    Lightweight in-process counters from the active local runtime session.
                  </p>
                </div>

                {!state.stats ? (
                  <div className="rounded border border-border bg-canvas p-6 text-center text-xs text-ink-dim">
                    Connect to the local runtime to inspect runtime statistics.
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Uptime</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          {formatUptime(state.stats.uptimeMs)}
                        </div>
                      </div>
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Active Requests</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          {state.stats.activeRequests}
                        </div>
                      </div>
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Completed / Failed</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          {state.stats.completedRequests} / {state.stats.failedRequests}
                        </div>
                      </div>
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Timeouts / Skipped</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          {state.stats.timeoutCount} / {state.stats.skippedRequests}
                        </div>
                      </div>
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Avg Processing</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          {state.stats.averageDurationMs} ms
                        </div>
                      </div>
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Memory (RSS / Heap)</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          {state.stats.memoryUsage
                            ? `${formatMb(state.stats.memoryUsage.rssBytes)} / ${formatMb(state.stats.memoryUsage.heapUsedBytes)}`
                            : 'Unavailable'}
                        </div>
                      </div>
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Runtime Version</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          v{state.stats.runtimeVersion}
                        </div>
                      </div>
                      <div className="rounded border border-border bg-canvas p-3">
                        <div className="font-mono text-[10px] text-ink-dim">Protocol Version</div>
                        <div className="mt-1 font-mono text-sm font-semibold text-ink">
                          {state.stats.protocolVersion}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 rounded border border-border bg-canvas p-3">
                      <div className="font-mono text-[11px] font-semibold uppercase text-ink">
                        Recent Redacted Errors
                      </div>
                      {state.stats.recentErrors.length === 0 ? (
                        <p className="text-xs text-ink-dim">
                          Zero errors recorded in the current runtime session.
                        </p>
                      ) : (
                        <div className="space-y-1.5 font-mono text-[11px]">
                          {state.stats.recentErrors.map((err, idx) => (
                            <div
                              key={`${err.timestamp}-${idx}`}
                              className="rounded border border-red-500/30 bg-surface px-2.5 py-1.5 text-red-300"
                            >
                              {err.timestamp} [{err.code}] ({err.platform ?? 'unknown'}):{' '}
                              {err.message}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 6. DIAGNOSTICS */}
            {activeTab === 'diagnostics' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                      Diagnostics &amp; Secret-Redacted Report
                    </h3>
                    <p className="mt-1 text-xs text-ink-dim">
                      Runs live checks across connectivity, config validity, adapters, communication, Node.js, ports, and errors.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!isAuthenticated || state.checking}
                    onClick={() => void bridge.runDiagnostics()}
                    className="flex items-center gap-1.5 rounded bg-signal px-3 py-1.5 font-mono text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>{state.checking ? 'Running...' : 'Run Full Diagnostics'}</span>
                  </button>
                </div>

                {!state.diagnosticReport ? (
                  <div className="rounded border border-border bg-canvas p-6 text-center text-xs text-ink-dim">
                    Click &quot;Run Full Diagnostics&quot; to inspect your local Slop Prompter installation and export a clean report.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-signal/40 bg-signal-muted px-3 py-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-signal uppercase">
                          Overall: {state.diagnosticReport.overallStatus}
                        </span>
                        <span className="ml-2 text-ink-muted">
                          {state.diagnosticReport.privacyNotice}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setInspectDiagnosticJson((p) => !p)}
                          className="rounded border border-border bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink"
                        >
                          {inspectDiagnosticJson ? 'Hide Raw JSON' : 'Inspect Before Export'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              'slop-prompter-diagnostics.json',
                              JSON.stringify(state.diagnosticReport, null, 2),
                              'application/json;charset=utf-8'
                            )
                          }
                          className="flex items-center gap-1 rounded bg-signal px-2.5 py-1 font-mono text-[11px] font-semibold text-black"
                        >
                          <Download className="h-3 w-3" />
                          <span>Export JSON</span>
                        </button>
                      </div>
                    </div>

                    {inspectDiagnosticJson ? (
                      <pre className="max-h-96 overflow-auto rounded border border-border bg-canvas p-3 font-mono text-[11px] text-ink-muted">
                        {JSON.stringify(state.diagnosticReport, null, 2)}
                      </pre>
                    ) : (
                      <div className="space-y-2">
                        {state.diagnosticReport.checks.map((chk) => (
                          <div
                            key={chk.id}
                            className="flex flex-wrap items-start justify-between gap-2 rounded border border-border bg-canvas px-3 py-2"
                          >
                            <div>
                              <div className="font-mono text-xs font-medium text-ink">
                                {chk.label}
                              </div>
                              <div className="text-xs text-ink-muted">{chk.detail}</div>
                              {chk.recommendation && (
                                <div className="mt-0.5 font-mono text-[11px] text-amber-300">
                                  Fix: {chk.recommendation}
                                </div>
                              )}
                            </div>
                            <span
                              className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${
                                chk.status === 'pass'
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                  : chk.status === 'warn'
                                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                    : 'border-red-500/40 bg-red-500/10 text-red-300'
                              }`}
                            >
                              {chk.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
