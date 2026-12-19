import { HelpCircle } from 'lucide-react';
import type { AmbiguityCandidate } from '../../engine/core/types';

interface WhatDidYouMeanPanelProps {
  candidates: AmbiguityCandidate[];
  selectedId?: string;
  engineAvailable: boolean;
  onSelectCandidate: (candidate: AmbiguityCandidate) => void;
  onContinueDefault?: () => void;
}

export function WhatDidYouMeanPanel({
  candidates,
  selectedId,
  engineAvailable,
  onSelectCandidate,
  onContinueDefault,
}: WhatDidYouMeanPanelProps) {
  const sharedReason = candidates.find((c) => c.reason)?.reason;

  return (
    <section
      aria-labelledby="ambiguity-heading"
      className="rounded-md border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-amber-slop" aria-hidden="true" />
          <h3
            id="ambiguity-heading"
            className="font-mono text-xs font-semibold uppercase tracking-wider text-ink"
          >
            What Did You Mean?
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {candidates.length > 0 && (
            <span className="font-mono text-[11px] text-ink-dim">
              {candidates.length} interpretations
            </span>
          )}
          {onContinueDefault && candidates.length > 0 && !selectedId && (
            <button
              type="button"
              onClick={onContinueDefault}
              className="rounded border border-border px-2 py-0.5 font-mono text-[10px] text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
            >
              Continue with assumption
            </button>
          )}
        </div>
      </div>

      {sharedReason && (
        <p className="mt-2 text-xs leading-relaxed text-ink-muted">
          {sharedReason}
        </p>
      )}

      {candidates.length > 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {candidates.map((candidate) => {
            const selected = candidate.id === selectedId;
            return (
              <button
                key={candidate.id}
                type="button"
                onClick={() => onSelectCandidate(candidate)}
                aria-pressed={selected}
                className={`rounded border p-3 text-left transition-colors ${
                  selected
                    ? 'border-signal bg-signal-muted'
                    : 'border-border bg-surface-subtle hover:border-border-strong'
                }`}
              >
                <div className="text-xs font-semibold text-ink">
                  {candidate.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {candidate.description}
                </p>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="mt-2.5 text-xs leading-relaxed text-ink-dim">
          {engineAvailable
            ? 'No major ambiguity detected in this input.'
            : 'When an instruction is genuinely ambiguous (e.g., "fix auth"), interpretations will surface here.'}
        </p>
      )}
    </section>
  );
}
