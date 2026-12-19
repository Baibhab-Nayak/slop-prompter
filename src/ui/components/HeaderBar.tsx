import {
  Activity,
  FlaskConical,
  Github,
  History,
  Menu,
  Sliders,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';

interface HeaderBarProps {
  historyCount: number;
  contextCount: number;
  activeSection: 'workspace' | 'results' | 'benchmark';
  hasResult: boolean;
  runtimeConnected?: boolean;
  onNavigateWorkspace: () => void;
  onNavigateResults: () => void;
  onNavigateBenchmark?: () => void;
  onOpenRepair: () => void;
  onOpenContext: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenControlCenter?: () => void;
  onOpenMonitor?: () => void;
}

export function HeaderBar({
  historyCount,
  contextCount,
  activeSection,
  hasResult,
  runtimeConnected,
  onNavigateWorkspace,
  onNavigateResults,
  onNavigateBenchmark,
  onOpenRepair,
  onOpenContext,
  onOpenHistory,
  onOpenSettings,
  onOpenControlCenter,
  onOpenMonitor,
}: HeaderBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-canvas/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Brand Identity */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onNavigateWorkspace();
          }}
          className="group flex items-center gap-3 rounded-sm focus-visible:outline-none"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded border border-border-strong bg-surface transition-colors group-hover:border-signal/60">
            <svg
              width="18"
              height="18"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6 10H15M6 16H12M6 22H14"
                stroke="#6B7280"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M17 16H26M26 16L22 12M26 16L22 20"
                stroke="#E5FF44"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="flex flex-col">
            <span className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold tracking-tight text-ink">
                SLOP PROMPTER
              </span>
              <span className="hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink-dim sm:inline-block">
                Local
              </span>
            </span>
            <span className="hidden text-[11px] text-ink-dim md:block">
              Garbage in. Great prompts out.
            </span>
          </span>
        </a>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          <button
            type="button"
            onClick={onNavigateWorkspace}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              activeSection === 'workspace'
                ? 'bg-surface-elevated text-ink'
                : 'text-ink-muted hover:bg-surface hover:text-ink'
            }`}
          >
            Composer
          </button>

          <button
            type="button"
            onClick={onNavigateResults}
            disabled={!hasResult}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              activeSection === 'results' && hasResult
                ? 'bg-surface-elevated text-ink'
                : 'text-ink-muted hover:bg-surface hover:text-ink'
            }`}
          >
            Output
          </button>

          {onNavigateBenchmark && (
            <button
              type="button"
              onClick={onNavigateBenchmark}
              className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                activeSection === 'benchmark'
                  ? 'bg-surface-elevated text-signal'
                  : 'text-ink-muted hover:bg-surface hover:text-ink'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Benchmark</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRepair}
            className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Repair</span>
          </button>

          <button
            type="button"
            onClick={onOpenContext}
            className="flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <span>Context</span>
            {contextCount > 0 && (
              <span className="rounded bg-signal-muted px-1.5 py-0.5 font-mono text-[10px] text-signal">
                {contextCount}
              </span>
            )}
          </button>

          <span className="mx-1.5 h-4 w-px bg-border" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>History</span>
            {historyCount > 0 && (
              <span className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Settings</span>
          </button>

          {onOpenControlCenter && (
            <button
              type="button"
              onClick={onOpenControlCenter}
              className="flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-signal/60 hover:text-signal"
            >
              <Sliders className="h-3.5 w-3.5 text-signal" aria-hidden="true" />
              <span>Control Center</span>
              {runtimeConnected && (
                <span
                  aria-label="Runtime connected"
                  className="h-1.5 w-1.5 rounded-full bg-signal"
                />
              )}
            </button>
          )}

          {onOpenMonitor && (
            <button
              type="button"
              onClick={onOpenMonitor}
              className="flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-signal/60 hover:text-signal"
            >
              <Activity className="h-3.5 w-3.5 text-signal" aria-hidden="true" />
              <span>Monitor</span>
            </button>
          )}

          <a
            href="https://github.com/slop-prompter/slop-prompter"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Slop Prompter GitHub repository"
            className="flex items-center gap-1.5 rounded border border-border px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
          >
            <Github className="h-3.5 w-3.5" aria-hidden="true" />
            <span>GitHub</span>
          </a>
        </nav>

        {/* Mobile Actions */}
        <div className="flex items-center gap-1.5 md:hidden">
          <button
            type="button"
            onClick={onOpenHistory}
            aria-label="Open prompt history"
            className="flex h-9 w-9 items-center justify-center rounded border border-border bg-surface text-ink-muted hover:text-ink"
          >
            <History className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="flex h-9 w-9 items-center justify-center rounded border border-border bg-surface text-ink-muted hover:text-ink"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="animate-fade-in border-t border-border bg-surface px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => {
                onNavigateWorkspace();
                setMobileMenuOpen(false);
              }}
              className="rounded px-3 py-2 text-left text-sm font-medium text-ink hover:bg-surface-elevated"
            >
              Composer
            </button>
            <button
              type="button"
              disabled={!hasResult}
              onClick={() => {
                onNavigateResults();
                setMobileMenuOpen(false);
              }}
              className="rounded px-3 py-2 text-left text-sm font-medium text-ink hover:bg-surface-elevated disabled:opacity-40"
            >
              Output
            </button>
            {onNavigateBenchmark && (
              <button
                type="button"
                onClick={() => {
                  onNavigateBenchmark();
                  setMobileMenuOpen(false);
                }}
                className="rounded px-3 py-2 text-left text-sm font-medium text-signal hover:bg-surface-elevated"
              >
                Benchmark
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onOpenRepair();
                setMobileMenuOpen(false);
              }}
              className="rounded px-3 py-2 text-left text-sm font-medium text-ink hover:bg-surface-elevated"
            >
              Repair Prompt
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenContext();
                setMobileMenuOpen(false);
              }}
              className="flex items-center justify-between rounded px-3 py-2 text-left text-sm font-medium text-ink hover:bg-surface-elevated"
            >
              <span>Context Injection</span>
              {contextCount > 0 && (
                <span className="rounded bg-signal-muted px-1.5 py-0.5 font-mono text-xs text-signal">
                  {contextCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                setMobileMenuOpen(false);
              }}
              className="rounded px-3 py-2 text-left text-sm font-medium text-ink hover:bg-surface-elevated"
            >
              Settings
            </button>
            {onOpenControlCenter && (
              <button
                type="button"
                onClick={() => {
                  onOpenControlCenter();
                  setMobileMenuOpen(false);
                }}
                className="flex items-center justify-between rounded px-3 py-2 text-left text-sm font-medium text-signal hover:bg-surface-elevated"
              >
                <span>V2 Control Center</span>
                {runtimeConnected && (
                  <span className="h-2 w-2 rounded-full bg-signal" />
                )}
              </button>
            )}
            {onOpenMonitor && (
              <button
                type="button"
                onClick={() => {
                  onOpenMonitor();
                  setMobileMenuOpen(false);
                }}
                className="flex items-center justify-between rounded px-3 py-2 text-left text-sm font-medium text-ink hover:bg-surface-elevated"
              >
                <span>Transparency &amp; Monitor</span>
              </button>
            )}
            <a
              href="https://github.com/slop-prompter/slop-prompter"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              <span>GitHub Repository</span>
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
