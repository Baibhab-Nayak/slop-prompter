import {
  ArrowRight,
  Flame,
  Loader2,
  Plus,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type {
  GenerationMode,
  PersonalityMode,
  PlatformTarget,
  UserConfig,
} from '../../engine/core/types';
import { TooltipHint } from './TooltipHint';

interface ControlStripProps {
  config: UserConfig;
  showHints: boolean;
  isGenerating: boolean;
  contextItemCount: number;
  onChangeConfig: (patch: Partial<UserConfig>) => void;
  onOpenContextDrawer: () => void;
  onGenerate: () => void;
}

const PLATFORMS: Array<{
  id: PlatformTarget;
  label: string;
  hint: string;
}> = [
  {
    id: 'antigravity',
    label: 'Antigravity',
    hint: 'Agentic brief with workspace inspection, plan discipline, and verification.',
  },
  {
    id: 'claude-code',
    label: 'Claude Code',
    hint: 'Concise terminal-agent directives with read-first and minimal-diff framing.',
  },
  {
    id: 'codex',
    label: 'Codex',
    hint: 'Specification-first engineering brief with acceptance criteria and edge cases.',
  },
];

const MODES: Array<{
  id: GenerationMode;
  label: string;
  hint: string;
}> = [
  {
    id: 'quick',
    label: 'Quick',
    hint: 'Short, straightforward, immediately actionable instructions.',
  },
  {
    id: 'detailed',
    label: 'Detailed',
    hint: 'Comprehensive requirements, implementation guidance, and verification steps.',
  },
  {
    id: 'extreme',
    label: 'Extreme',
    hint: 'Full engineering brief with architecture, constraints, edge cases, and testing.',
  },
];

const PERSONALITIES: Array<{ id: PersonalityMode; label: string }> = [
  { id: 'direct', label: 'Direct' },
  { id: 'professional', label: 'Professional' },
  { id: 'extremely_detailed', label: 'Extremely Detailed' },
  { id: 'aggressive_execution', label: 'Aggressive Execution' },
  { id: 'minimal_changes', label: 'Minimal Changes' },
];

export function ControlStrip({
  config,
  showHints,
  isGenerating,
  contextItemCount,
  onChangeConfig,
  onOpenContextDrawer,
  onGenerate,
}: ControlStripProps) {
  const activePlatform = PLATFORMS.find((p) => p.id === config.platform);
  const activeMode = MODES.find((m) => m.id === config.mode);

  return (
    <div className="space-y-4 rounded-md border border-border bg-surface p-4 sm:p-5">
      {/* Primary Segmented Controls */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Target Platform */}
        <fieldset className="space-y-2">
          <div className="flex items-center justify-between">
            <legend className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Target Platform
            </legend>
            {showHints && activePlatform && (
              <span className="hidden text-[11px] text-ink-dim sm:inline">
                {activePlatform.label}
              </span>
            )}
          </div>
          <div
            role="radiogroup"
            aria-label="Target platform"
            className="grid grid-cols-3 gap-1 rounded border border-border bg-surface-subtle p-1"
          >
            {PLATFORMS.map((platform) => {
              const selected = config.platform === platform.id;
              return (
                <button
                  key={platform.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeConfig({ platform: platform.id })}
                  className={`rounded-sm px-2.5 py-2 text-xs font-medium transition-colors sm:text-[13px] ${
                    selected
                      ? 'bg-surface-elevated text-signal ring-1 ring-signal/40'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {platform.label}
                </button>
              );
            })}
          </div>
          {showHints && activePlatform && (
            <p className="text-xs text-ink-dim">{activePlatform.hint}</p>
          )}
        </fieldset>

        {/* Generation Mode */}
        <fieldset className="space-y-2">
          <div className="flex items-center justify-between">
            <legend className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Generation Mode
            </legend>
            {showHints && activeMode && (
              <span className="hidden text-[11px] text-ink-dim sm:inline">
                {activeMode.label}
              </span>
            )}
          </div>
          <div
            role="radiogroup"
            aria-label="Generation mode"
            className="grid grid-cols-3 gap-1 rounded border border-border bg-surface-subtle p-1"
          >
            {MODES.map((mode) => {
              const selected = config.mode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeConfig({ mode: mode.id })}
                  className={`rounded-sm px-2.5 py-2 text-xs font-medium transition-colors sm:text-[13px] ${
                    selected
                      ? 'bg-surface-elevated text-signal ring-1 ring-signal/40'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
          {showHints && activeMode && (
            <p className="text-xs text-ink-dim">{activeMode.hint}</p>
          )}
        </fieldset>
      </div>

      <hr className="border-border" />

      {/* Guardrail Toggles & Secondary Options */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Don't Break My Shit */}
          <div className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-subtle px-2.5 py-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={config.dontBreakMyShit}
              onClick={() =>
                onChangeConfig({ dontBreakMyShit: !config.dontBreakMyShit })
              }
              className="flex items-center gap-2 text-xs font-medium text-ink"
            >
              <ShieldAlert
                className={`h-3.5 w-3.5 ${
                  config.dontBreakMyShit ? 'text-signal' : 'text-ink-dim'
                }`}
                aria-hidden="true"
              />
              <span>Don&apos;t Break My Shit</span>
              <span
                aria-hidden="true"
                className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  config.dontBreakMyShit ? 'bg-signal' : 'bg-border-strong'
                }`}
              >
                <span
                  className={`h-3 w-3 rounded-full bg-canvas transition-transform ${
                    config.dontBreakMyShit ? 'translate-x-3' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
            <TooltipHint
              label="Don't Break My Shit"
              description="Instructs the coding agent to inspect existing code first, preserve working functionality, avoid unnecessary rewrites, and verify changes."
            />
          </div>

          {/* Brutal Mode */}
          <div className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-subtle px-2.5 py-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={config.brutalMode}
              onClick={() => onChangeConfig({ brutalMode: !config.brutalMode })}
              className="flex items-center gap-2 text-xs font-medium text-ink"
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  config.brutalMode ? 'text-amber-slop' : 'text-ink-dim'
                }`}
                aria-hidden="true"
              />
              <span>Brutal Mode</span>
              <span
                aria-hidden="true"
                className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  config.brutalMode ? 'bg-amber-slop' : 'bg-border-strong'
                }`}
              >
                <span
                  className={`h-3 w-3 rounded-full bg-canvas transition-transform ${
                    config.brutalMode ? 'translate-x-3' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
            <TooltipHint
              label="Brutal Mode"
              description="Interprets aggressive, frustrated, or profanity-heavy instructions at full urgency without misreading anger as permission for destructive rewrites."
            />
          </div>

          {/* Zero-Context Mode */}
          <div className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-subtle px-2.5 py-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={config.zeroContextMode}
              onClick={() =>
                onChangeConfig({ zeroContextMode: !config.zeroContextMode })
              }
              className="flex items-center gap-2 text-xs font-medium text-ink"
            >
              <Sparkles
                className={`h-3.5 w-3.5 ${
                  config.zeroContextMode ? 'text-signal' : 'text-ink-dim'
                }`}
                aria-hidden="true"
              />
              <span>Zero-Context Mode</span>
              <span
                aria-hidden="true"
                className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  config.zeroContextMode ? 'bg-signal' : 'bg-border-strong'
                }`}
              >
                <span
                  className={`h-3 w-3 rounded-full bg-canvas transition-transform ${
                    config.zeroContextMode ? 'translate-x-3' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
            <TooltipHint
              label="Zero-Context Mode"
              description="Forces useful starting instructions with clearly labeled assumptions and workspace inspection steps when your input lacks context."
            />
          </div>
        </div>

        {/* Personality + Context Injection + Generate CTA */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label htmlFor="personality-select" className="sr-only">
              Prompt personality
            </label>
            <select
              id="personality-select"
              value={config.personality}
              onChange={(e) =>
                onChangeConfig({
                  personality: e.target.value as PersonalityMode,
                })
              }
              className="rounded border border-border bg-surface-subtle px-2.5 py-2 text-xs font-medium text-ink focus:border-signal focus:outline-none"
            >
              {PERSONALITIES.map((p) => (
                <option key={p.id} value={p.id}>
                  Tone: {p.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenContextDrawer}
            className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-subtle px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Context</span>
            {contextItemCount > 0 && (
              <span className="rounded bg-signal-muted px-1.5 py-0.5 font-mono text-[10px] text-signal">
                {contextItemCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating}
            className="ml-auto inline-flex w-full items-center justify-center gap-2 rounded bg-signal px-5 py-2.5 text-sm font-semibold text-canvas transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Structuring...</span>
              </>
            ) : (
              <>
                <span>Generate Prompt</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
