import {
  Check,
  Copy,
  Download,
  FileText,
  Pencil,
  RefreshCw,
  Sliders,
  Terminal,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AmbiguityCandidate,
  IterationAction,
  PlatformTarget,
  TaggedItem,
  TransformationResult,
} from '../../engine/core/types';
import {
  buildExportFilename,
  formatAsMarkdown,
  formatAsTxt,
  formatMetadataAndInput,
  triggerFileDownload,
} from '../../storage/exportUtils';
import { AssumptionDisplay } from './AssumptionDisplay';
import { PromptComparison } from './PromptComparison';
import { SlopScoreCard } from './SlopScoreCard';
import { WhatDidYouMeanPanel } from './WhatDidYouMeanPanel';

interface ResultsSectionProps {
  result: TransformationResult;
  engineAvailable: boolean;
  pendingReason?: string;
  onRegenerate: () => void;
  onSwitchPlatform: (platform: PlatformTarget) => void;
  onIterate: (action: IterationAction, customInstruction?: string) => void;
  onUpdateManualPrompt: (edited: string) => void;
  onUpdateAssumptions?: (assumptions: TaggedItem[]) => void;
  onSelectRevision?: (revisionId: string) => void;
  onSelectAmbiguity: (candidate: AmbiguityCandidate) => void;
}

type ResultsTab = 'output' | 'compare' | 'diagnostics';

const PLATFORM_OPTIONS: Array<{ id: PlatformTarget; label: string }> = [
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
];

const ITERATION_ACTIONS: Array<{ id: IterationAction; label: string }> = [
  { id: 'more_detailed', label: 'More detailed' },
  { id: 'shorter', label: 'Make shorter' },
  { id: 'focus_design', label: 'Focus on design' },
  { id: 'focus_performance', label: 'Prioritize performance' },
  { id: 'lock_architecture', label: "Don't change architecture" },
  { id: 'add_error_handling', label: 'Add error handling' },
  { id: 'simpler_implementation', label: 'Simpler implementation' },
  { id: 'specific_testing', label: 'Specific testing' },
];

export function ResultsSection({
  result,
  engineAvailable,
  pendingReason,
  onRegenerate,
  onSwitchPlatform,
  onIterate,
  onUpdateManualPrompt,
  onUpdateAssumptions,
  onSelectRevision,
  onSelectAmbiguity,
}: ResultsSectionProps) {
  const [activeTab, setActiveTab] = useState<ResultsTab>('output');
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(result.enhancedPrompt);
  const [showIterateMenu, setShowIterateMenu] = useState(false);
  const [customIteration, setCustomIteration] = useState('');
  const [dismissedAmbiguityBanner, setDismissedAmbiguityBanner] = useState(false);

  useEffect(() => {
    setDraftText(result.enhancedPrompt);
    setIsEditing(false);
    setDismissedAmbiguityBanner(false);
  }, [result.id, result.enhancedPrompt]);

  const hasPromptText = result.enhancedPrompt.trim().length > 0;
  const isPendingEngine = result.status === 'engine_pending';

  const handleCopy = async () => {
    if (!hasPromptText) return;
    try {
      await navigator.clipboard.writeText(result.enhancedPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleExport = (
    format: 'txt' | 'md',
    kind: 'prompt' | 'metadata' = 'prompt'
  ) => {
    if (!hasPromptText) return;
    const payload = {
      originalInput: result.rawInput,
      enhancedPrompt: result.enhancedPrompt,
      platform: result.config.platform,
      mode: result.config.mode,
      personality: result.config.personality,
      createdAt: result.createdAt,
    };

    const filename = buildExportFilename(payload, format, kind);
    const mimeType =
      format === 'txt'
        ? 'text/plain;charset=utf-8'
        : 'text/markdown;charset=utf-8';
    const content =
      kind === 'metadata'
        ? formatMetadataAndInput(payload, format)
        : format === 'txt'
          ? formatAsTxt(payload)
          : formatAsMarkdown(payload);

    triggerFileDownload(content, filename, mimeType);
  };

  const handleSaveEdit = () => {
    onUpdateManualPrompt(draftText);
    setIsEditing(false);
  };

  const handleCustomIterate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customIteration.trim()) return;
    onIterate('custom', customIteration.trim());
    setCustomIteration('');
  };

  const activeContextCount =
    result.config.injectedContext.techStack.length +
    result.config.injectedContext.targetFiles.length +
    result.config.injectedContext.constraints.length +
    (result.config.injectedContext.additionalNotes.trim() ? 1 : 0);

  return (
    <section
      id="results-section"
      aria-labelledby="results-heading"
      className="animate-fade-in space-y-5 pt-4"
    >
      {/* Results Toolbar */}
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="results-heading"
              className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
            >
              Results Workbench
            </h2>
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${
                isPendingEngine
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : result.validationReport?.status === 'needs_clarification'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    : result.validationReport?.status === 'ready_with_warnings'
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                      : 'border-ok/40 bg-ok/10 text-emerald-200'
              }`}
            >
              {isPendingEngine
                ? 'Engine Pending'
                : result.validationReport?.statusLabel ?? 'Ready'}
            </span>
            {result.validationReport &&
              result.validationReport.autoCorrections.length > 0 && (
                <span className="rounded border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  Auto-corrected ({result.validationReport.autoCorrections.length})
                </span>
              )}
          </div>
          <p className="font-mono text-[11px] text-ink-dim">
            Mode: <span className="text-ink-muted">{result.config.mode}</span> ·
            Tone:{' '}
            <span className="text-ink-muted">{result.config.personality}</span>
            {result.config.dontBreakMyShit && ' · DBMShit On'}
            {result.config.brutalMode && ' · Brutal On'}
            {result.config.zeroContextMode && ' · Zero-Context On'}
          </p>
          {result.intentAnalysis && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="rounded border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                Intent detected
              </span>
              {result.intentAnalysis.emotionalTone !== 'Neutral' && (
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                    result.intentAnalysis.emotionalTone === 'Frustrated' ||
                    result.intentAnalysis.emotionalTone === 'Urgent'
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                      : 'border-border bg-surface-subtle text-ink-muted'
                  }`}
                >
                  {result.intentAnalysis.emotionalTone === 'Frustrated'
                    ? 'Frustration detected'
                    : `Tone: ${result.intentAnalysis.emotionalTone}`}
                </span>
              )}
              {result.ambiguities.length > 0 && !result.config.selectedAmbiguityId && (
                <button
                  type="button"
                  onClick={() => setActiveTab('diagnostics')}
                  className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-200 transition-colors hover:border-amber-400"
                >
                  Ambiguous instruction ({result.ambiguities.length})
                </button>
              )}
              {result.assumptions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('diagnostics')}
                  className="rounded border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
                >
                  Assumptions made ({result.assumptions.length})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Switch Platform + Regenerate */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Switch target platform"
            className="inline-flex rounded border border-border bg-surface-subtle p-0.5"
          >
            {PLATFORM_OPTIONS.map((p) => {
              const selected = result.config.platform === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSwitchPlatform(p.id)}
                  aria-pressed={selected}
                  className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'bg-surface-elevated text-signal'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-elevated"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Regenerate</span>
          </button>
        </div>
      </div>

      {/* Compact Validation Warning / Auto-Correction Notice */}
      {result.validationReport &&
        (result.validationReport.warnings.length > 0 ||
          result.validationReport.autoCorrections.length > 0) && (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-md border border-border bg-surface-subtle px-4 py-3 text-xs sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="space-y-1">
              {result.validationReport.warnings.length > 0 && (
                <ul className="space-y-0.5 text-amber-200">
                  {result.validationReport.warnings.map((w, idx) => (
                    <li key={`vw-${idx}`}>• {w}</li>
                  ))}
                </ul>
              )}
              {result.validationReport.autoCorrections.length > 0 && (
                <p className="text-ink-muted">
                  Automatic corrections applied (
                  {result.validationReport.repairPassesUsed || 1} pass):{' '}
                  {result.validationReport.autoCorrections[0]}
                  {result.validationReport.autoCorrections.length > 1
                    ? ` (+${result.validationReport.autoCorrections.length - 1} more)`
                    : ''}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('diagnostics')}
              className="shrink-0 self-start rounded border border-border px-2.5 py-1 font-mono text-[10px] text-ink-muted hover:border-border-strong hover:text-ink"
            >
              Review checks
            </button>
          </div>
        )}

      {/* Sub-navigation tabs */}
      <div
        role="tablist"
        aria-label="Results views"
        className="flex items-center gap-1 overflow-x-auto border-b border-border"
      >
        {(
          [
            { id: 'output', label: 'Original & Enhanced' },
            { id: 'compare', label: 'Side-by-Side Compare' },
            { id: 'diagnostics', label: 'Assumptions & Ambiguity' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-signal text-signal'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'output' && (
        <div className="space-y-5">
          {result.ambiguities.length > 0 &&
            !result.config.selectedAmbiguityId &&
            !dismissedAmbiguityBanner && (
              <WhatDidYouMeanPanel
                candidates={result.ambiguities}
                selectedId={result.config.selectedAmbiguityId}
                engineAvailable={engineAvailable}
                onSelectCandidate={onSelectAmbiguity}
                onContinueDefault={() => setDismissedAmbiguityBanner(true)}
              />
            )}

          {/* Original vs Enhanced Primary Pair */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* ORIGINAL PROMPT */}
            <article className="flex flex-col rounded-md border border-border bg-surface-subtle lg:col-span-5">
              <header className="flex items-center justify-between border-b border-border px-4 py-3">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Original Prompt
                </span>
                <span className="rounded border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-dim">
                  RAW INPUT
                </span>
              </header>
              <div className="flex-1 p-4">
                <pre className="max-h-[360px] overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink-muted">
                  {result.rawInput}
                </pre>
              </div>
              <footer className="border-t border-border/70 px-4 py-2 font-mono text-[11px] text-ink-dim">
                {result.rawInput.length.toLocaleString()} characters · verbatim
              </footer>
            </article>

            {/* ENHANCED PROMPT */}
            <article className="flex flex-col rounded-md border border-signal/40 bg-surface lg:col-span-7">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-signal" aria-hidden="true" />
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    Enhanced Prompt
                  </span>
                  <span className="rounded bg-signal-muted px-2 py-0.5 font-mono text-[10px] uppercase text-signal">
                    {result.config.platform}
                  </span>
                </div>

                {/* Action Strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    disabled={!hasPromptText}
                    className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-signal/60 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                        <span className="text-ok">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDraftText(result.enhancedPrompt);
                      setIsEditing((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isEditing
                        ? 'border-signal bg-signal-muted text-signal'
                        : 'border-border bg-surface-subtle text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isEditing ? 'Close Editor' : 'Edit Prompt'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowIterateMenu((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                      showIterateMenu
                        ? 'border-signal bg-signal-muted text-signal'
                        : 'border-border bg-surface-subtle text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Improve Further</span>
                  </button>
                </div>
              </header>

              {/* Live Copy Announcement for Screen Readers */}
              <div className="sr-only" aria-live="polite">
                {copied ? 'Enhanced prompt copied to clipboard.' : ''}
              </div>

              {/* Adaptive Iteration Strip */}
              {showIterateMenu && (
                <div className="animate-fade-in space-y-2.5 border-b border-border bg-surface-subtle px-4 py-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                      Adaptive Iteration
                    </span>
                    {!engineAvailable && (
                      <span className="font-mono text-[10px] text-amber-200">
                        Connects in Prompt 03
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ITERATION_ACTIONS.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        disabled={!engineAvailable}
                        onClick={() => onIterate(action.id)}
                        className="rounded border border-border bg-surface px-2.5 py-1 text-xs text-ink-muted transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleCustomIterate} className="flex gap-2">
                    <input
                      type="text"
                      value={customIteration}
                      onChange={(e) => setCustomIteration(e.target.value)}
                      disabled={!engineAvailable}
                      placeholder={
                        engineAvailable
                          ? 'Custom refinement (e.g. "keep SQL unchanged")'
                          : 'Custom refinements unlock once engine is wired'
                      }
                      className="flex-1 rounded border border-border bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-dim focus:border-signal focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!engineAvailable || !customIteration.trim()}
                      className="rounded bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Apply
                    </button>
                  </form>

                  {result.revisions && result.revisions.length > 1 && onSelectRevision && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="font-mono text-[10px] uppercase text-ink-dim">
                        Session revisions:
                      </span>
                      {result.revisions.map((rev, idx) => (
                        <button
                          key={rev.id}
                          type="button"
                          onClick={() => onSelectRevision(rev.id)}
                          className={`rounded border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                            rev.enhancedPrompt === result.enhancedPrompt
                              ? 'border-signal/60 bg-signal-muted text-signal'
                              : 'border-border bg-surface text-ink-muted hover:text-ink'
                          }`}
                        >
                          v{idx + 1}: {rev.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Body: Either inline editor, completed prompt, or honest Prompt 03 pending state */}
              <div className="flex-1 p-4">
                {isEditing ? (
                  <div className="space-y-3">
                    <label htmlFor="manual-prompt-editor" className="sr-only">
                      Edit enhanced prompt
                    </label>
                    <textarea
                      id="manual-prompt-editor"
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      rows={11}
                      placeholder="Draft or refine the structured prompt directly..."
                      className="w-full resize-y rounded border border-border bg-surface-subtle p-3 font-mono text-xs leading-relaxed text-ink focus:border-signal focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftText(result.enhancedPrompt);
                          setIsEditing(false);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-border px-3 py-1.5 text-xs text-ink-muted hover:text-ink"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveEdit}
                        className="inline-flex items-center gap-1 rounded bg-signal px-3.5 py-1.5 text-xs font-semibold text-canvas hover:bg-signal-hover"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save Changes</span>
                      </button>
                    </div>
                  </div>
                ) : hasPromptText ? (
                  <pre className="max-h-[380px] overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink">
                    {result.enhancedPrompt}
                  </pre>
                ) : (
                  <div className="space-y-4 rounded border border-dashed border-border-strong bg-surface-subtle p-4">
                    <div className="space-y-1">
                      <div className="font-mono text-xs font-semibold text-amber-200">
                        Prompt Engine Pending (Stage 03)
                      </div>
                      <p className="text-xs leading-relaxed text-ink-muted">
                        {pendingReason ??
                          'The 12-module deterministic transformation engine will be implemented in Prompt 03. No synthetic or hardcoded prompt output is fabricated here.'}
                      </p>
                    </div>

                    <div className="rounded border border-border bg-surface p-3">
                      <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                        Captured Request Contract Ready for Engine
                      </div>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[11px] sm:grid-cols-3">
                        <div>
                          <dt className="text-ink-dim">Platform</dt>
                          <dd className="text-ink">{result.config.platform}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-dim">Mode</dt>
                          <dd className="text-ink">{result.config.mode}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-dim">Personality</dt>
                          <dd className="text-ink">{result.config.personality}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-dim">Don&apos;t Break My Shit</dt>
                          <dd className="text-ink">
                            {result.config.dontBreakMyShit ? 'enabled' : 'disabled'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-ink-dim">Brutal Mode</dt>
                          <dd className="text-ink">
                            {result.config.brutalMode ? 'enabled' : 'disabled'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-ink-dim">Zero-Context</dt>
                          <dd className="text-ink">
                            {result.config.zeroContextMode ? 'enabled' : 'disabled'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-ink-dim">Injected Context</dt>
                          <dd className="text-ink">{activeContextCount} items</dd>
                        </div>
                      </dl>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1.5 rounded border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-signal/60"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Draft / Edit Manually</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Export Footer */}
              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-surface-subtle px-4 py-2.5">
                <span className="font-mono text-[11px] text-ink-dim">
                  {hasPromptText
                    ? `${result.enhancedPrompt.length.toLocaleString()} characters`
                    : 'Export enables once enhanced text is present'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!hasPromptText}
                    onClick={() => handleExport('txt', 'prompt')}
                    className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Export TXT</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasPromptText}
                    onClick={() => handleExport('md', 'prompt')}
                    className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Export Markdown</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasPromptText}
                    title="Export original input and generation metadata separately"
                    onClick={() => handleExport('md', 'metadata')}
                    className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 font-mono text-[11px] text-ink-dim transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span>+ Metadata</span>
                  </button>
                </div>
              </footer>
            </article>
          </div>

          {/* Slop Score + What Changed Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SlopScoreCard
                report={result.slopScore}
                engineAvailable={engineAvailable}
              />
            </div>

            <section
              aria-labelledby="what-changed-heading"
              className="rounded-md border border-border bg-surface p-4 sm:p-5 lg:col-span-6"
            >
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-signal" aria-hidden="true" />
                <h3
                  id="what-changed-heading"
                  className="font-mono text-xs font-semibold uppercase tracking-wider text-ink"
                >
                  What the System Changed
                </h3>
              </div>

              {result.changes.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {result.changes.map((change) => (
                    <li
                      key={change.id}
                      className="rounded border border-border bg-surface-subtle p-3"
                    >
                      <div className="text-xs font-semibold text-ink">
                        {change.title}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                        {change.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-3 space-y-2">
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {engineAvailable
                      ? 'No structural transformations were recorded.'
                      : 'Once Prompt 03 connects the 12-stage pipeline, this panel will itemize exact transformations:'}
                  </p>
                  <ul className="grid grid-cols-1 gap-1.5 font-mono text-[11px] text-ink-dim sm:grid-cols-2">
                    <li className="rounded border border-border/70 bg-surface-subtle px-2.5 py-1.5">
                      • Identified actual objective
                    </li>
                    <li className="rounded border border-border/70 bg-surface-subtle px-2.5 py-1.5">
                      • Expanded missing requirements
                    </li>
                    <li className="rounded border border-border/70 bg-surface-subtle px-2.5 py-1.5">
                      • Added implementation steps
                    </li>
                    <li className="rounded border border-border/70 bg-surface-subtle px-2.5 py-1.5">
                      • Added preservation guardrails
                    </li>
                  </ul>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === 'compare' && (
        <PromptComparison
          originalInput={result.rawInput}
          enhancedPrompt={result.enhancedPrompt}
          ir={result.ir}
          assumptions={result.assumptions}
          isPendingEngine={isPendingEngine}
        />
      )}

      {activeTab === 'diagnostics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <WhatDidYouMeanPanel
              candidates={result.ambiguities}
              selectedId={result.config.selectedAmbiguityId}
              engineAvailable={engineAvailable}
              onSelectCandidate={onSelectAmbiguity}
            />
            <AssumptionDisplay
              assumptions={result.assumptions}
              classifiedAssumptions={result.validationReport?.classifiedAssumptions}
              ir={result.ir}
              engineAvailable={engineAvailable}
              onUpdateAssumptions={onUpdateAssumptions}
            />
          </div>

          {(result.critique.length > 0 || result.validationReport) && (
            <section
              aria-labelledby="critique-heading"
              className="space-y-3 rounded-md border border-border bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="critique-heading"
                  className="font-mono text-xs font-semibold uppercase tracking-wider text-ink"
                >
                  Quality Validation &amp; Self-Critique
                </h3>
                <span className="font-mono text-[10px] text-ink-dim">
                  Deterministic rule checks ·{' '}
                  {result.validationReport?.statusLabel ?? 'Checked'}
                </span>
              </div>
              {result.validationReport && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(result.validationReport.dimensions).map(
                    ([dim, dimStatus]) => (
                      <span
                        key={dim}
                        className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                          dimStatus === 'pass'
                            ? 'border-ok/30 bg-ok/10 text-emerald-200'
                            : dimStatus === 'warn'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        }`}
                      >
                        {dim}: {dimStatus}
                      </span>
                    )
                  )}
                </div>
              )}
              {result.critique.length > 0 && (
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {result.critique.map((issue) => (
                    <li
                      key={issue.id}
                      className="flex items-start justify-between gap-2 rounded border border-border bg-surface-subtle p-2.5 text-xs text-ink-muted"
                    >
                      <span>{issue.message}</span>
                      <span className="shrink-0 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-dim">
                        {issue.autoFixed ? 'auto-fixed' : issue.severity}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </section>
  );
}
