import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  FolderOpen,
  History,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  GenerationMode,
  HistoryEntry,
  PlatformTarget,
} from '../../engine/core/types';

interface HistoryDrawerProps {
  open: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onOpenInEditor: (entry: HistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearHistory: () => void;
}

export function HistoryDrawer({
  open,
  entries,
  onClose,
  onOpenInEditor,
  onDeleteEntry,
  onClearHistory,
}: HistoryDrawerProps) {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformTarget>(
    'all'
  );
  const [modeFilter, setModeFilter] = useState<'all' | GenerationMode>('all');
  const [viewingEntry, setViewingEntry] = useState<HistoryEntry | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) {
      setViewingEntry(null);
      setConfirmClear(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewingEntry) {
          setViewingEntry(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, viewingEntry, onClose]);

  if (!open) return null;

  const filtered = entries.filter((entry) => {
    if (platformFilter !== 'all' && entry.config.platform !== platformFilter) {
      return false;
    }
    if (modeFilter !== 'all' && entry.config.mode !== modeFilter) {
      return false;
    }
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.rawInput.toLowerCase().includes(q) ||
      entry.enhancedPrompt.toLowerCase().includes(q) ||
      entry.config.platform.toLowerCase().includes(q) ||
      entry.config.mode.toLowerCase().includes(q)
    );
  });

  const handleCopy = async (entry: HistoryEntry) => {
    try {
      await navigator.clipboard.writeText(entry.enhancedPrompt);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failure in restricted context
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            {viewingEntry ? (
              <button
                type="button"
                onClick={() => setViewingEntry(null)}
                aria-label="Back to history list"
                className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <History className="h-4 w-4 text-signal" aria-hidden="true" />
            )}
            <h2
              id="history-drawer-title"
              className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
            >
              {viewingEntry ? 'Inspect History Entry' : 'Prompt History'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history drawer"
            className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {viewingEntry ? (
          /* Read-only inspection view that does NOT overwrite current working session */
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-surface-subtle px-3 py-2 font-mono text-[11px] text-ink-muted">
              <span>
                {viewingEntry.config.platform} · {viewingEntry.config.mode} ·{' '}
                {viewingEntry.config.personality}
              </span>
              <span>
                {new Date(viewingEntry.createdAt).toLocaleString()}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                Original Input
              </div>
              <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded border border-border bg-surface-subtle p-3 font-mono text-xs text-ink-muted">
                {viewingEntry.rawInput}
              </pre>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-signal">
                  Generated Prompt
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(viewingEntry)}
                  className="inline-flex items-center gap-1 rounded border border-border bg-surface-subtle px-2 py-0.5 text-[11px] text-ink hover:border-signal/60"
                >
                  {copiedId === viewingEntry.id ? (
                    <>
                      <Check className="h-3 w-3 text-ok" aria-hidden="true" />
                      <span className="text-ok">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded border border-signal/30 bg-surface-subtle p-3 font-mono text-xs leading-relaxed text-ink">
                {viewingEntry.enhancedPrompt}
              </pre>
            </div>

            {viewingEntry.assumptions && viewingEntry.assumptions.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                  Saved Assumptions ({viewingEntry.assumptions.length})
                </div>
                <ul className="space-y-1 rounded border border-border bg-surface-subtle p-3 text-xs text-ink-muted">
                  {viewingEntry.assumptions.map((a) => (
                    <li key={a.id}>• {a.text}</li>
                  ))}
                </ul>
              </div>
            )}

            {viewingEntry.validationWarnings &&
              viewingEntry.validationWarnings.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                    Validation Warnings
                  </div>
                  <ul className="space-y-1 rounded border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    {viewingEntry.validationWarnings.map((w, i) => (
                      <li key={`hw-${i}`}>• {w}</li>
                    ))}
                  </ul>
                </div>
              )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setViewingEntry(null)}
                className="rounded border border-border px-3 py-1.5 text-xs text-ink-muted hover:text-ink"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenInEditor(viewingEntry);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded bg-signal px-3.5 py-1.5 text-xs font-semibold text-canvas hover:bg-signal-hover"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Load into Editor</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Search & Filters */}
            <div className="space-y-2.5 border-b border-border px-5 py-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-dim"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search input, output, platform..."
                  aria-label="Search prompt history"
                  className="w-full rounded border border-border bg-surface-subtle py-2 pl-8 pr-3 text-xs text-ink placeholder:text-ink-dim focus:border-signal focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="hist-platform-filter" className="sr-only">
                    Filter by platform
                  </label>
                  <select
                    id="hist-platform-filter"
                    value={platformFilter}
                    onChange={(e) =>
                      setPlatformFilter(e.target.value as 'all' | PlatformTarget)
                    }
                    className="w-full rounded border border-border bg-surface-subtle px-2.5 py-1.5 text-xs text-ink focus:border-signal focus:outline-none"
                  >
                    <option value="all">All Platforms</option>
                    <option value="antigravity">Antigravity</option>
                    <option value="claude-code">Claude Code</option>
                    <option value="codex">Codex</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="hist-mode-filter" className="sr-only">
                    Filter by generation mode
                  </label>
                  <select
                    id="hist-mode-filter"
                    value={modeFilter}
                    onChange={(e) =>
                      setModeFilter(e.target.value as 'all' | GenerationMode)
                    }
                    className="w-full rounded border border-border bg-surface-subtle px-2.5 py-1.5 text-xs text-ink focus:border-signal focus:outline-none"
                  >
                    <option value="all">All Modes</option>
                    <option value="quick">Quick</option>
                    <option value="detailed">Detailed</option>
                    <option value="extreme">Extreme</option>
                  </select>
                </div>
              </div>
            </div>

            {/* History List */}
            <div className="flex-1 overflow-y-auto p-5">
              {filtered.length > 0 ? (
                <ul className="space-y-3">
                  {filtered.map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded border border-border bg-surface-subtle p-3"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-ink-dim">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded border border-border bg-surface px-1.5 py-0.5 uppercase text-ink-muted">
                            {entry.config.platform}
                          </span>
                          <span className="rounded border border-border bg-surface px-1.5 py-0.5 uppercase text-ink-muted">
                            {entry.config.mode}
                          </span>
                        </div>
                        <span>
                          {new Date(entry.createdAt).toLocaleString()}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 font-mono text-xs font-medium text-ink">
                        {entry.rawInput}
                      </p>
                      <p className="mt-1 line-clamp-2 font-mono text-[11px] text-ink-dim">
                        {entry.enhancedPrompt}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onOpenInEditor(entry);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:border-signal/60"
                          >
                            <FolderOpen className="h-3 w-3" aria-hidden="true" />
                            <span>Open</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setViewingEntry(entry)}
                            className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>View</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(entry)}
                            className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 text-[11px] text-ink-muted hover:text-ink"
                          >
                            {copiedId === entry.id ? (
                              <>
                                <Check className="h-3 w-3 text-ok" aria-hidden="true" />
                                <span className="text-ok">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label={`Delete history entry ${entry.rawInput.slice(0, 24)}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-ink-dim hover:text-danger"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded border border-dashed border-border p-6 text-center">
                  <p className="text-xs font-medium text-ink-muted">
                    {entries.length === 0
                      ? 'No saved transformations yet.'
                      : 'No history entries match your filters.'}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-dim">
                    {entries.length === 0
                      ? 'Successful prompt generations are saved locally in your browser when auto-save is enabled.'
                      : 'Try clearing your search query or changing the platform/mode filters.'}
                  </p>
                </div>
              )}
            </div>

            <footer className="flex items-center justify-between border-t border-border px-5 py-3.5">
              <span className="font-mono text-[11px] text-ink-dim">
                Stored locally · {entries.length}/100
              </span>

              {confirmClear ? (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-rose-200">Clear all?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClear(false);
                    }}
                    className="rounded bg-danger px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded border border-border px-2 py-1 text-[11px] text-ink-muted"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={entries.length === 0}
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear History</span>
                </button>
              )}
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
