import { Columns2 } from 'lucide-react';
import type { PromptIR, TaggedItem } from '../../engine/core/types';

interface PromptComparisonProps {
  originalInput: string;
  enhancedPrompt: string;
  ir: PromptIR | null;
  assumptions: TaggedItem[];
  isPendingEngine: boolean;
}

export function PromptComparison({
  originalInput,
  enhancedPrompt,
  ir,
  assumptions,
  isPendingEngine,
}: PromptComparisonProps) {
  const hasEnhanced = enhancedPrompt.trim().length > 0;
  const addedRequirements = ir?.addedRequirements ?? [];
  const preservedConstraints = ir?.constraints ?? [];
  const resolvedSlop = [
    ...(ir?.typoCorrections.map((t) => `${t.original} → ${t.corrected}`) ?? []),
    ...(ir?.slopTranslations.map((s) => `${s.original} → ${s.interpreted}`) ?? []),
  ];

  return (
    <section
      aria-labelledby="comparison-heading"
      className="space-y-4 rounded-md border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Columns2 className="h-4 w-4 text-signal" aria-hidden="true" />
          <h3
            id="comparison-heading"
            className="font-mono text-xs font-semibold uppercase tracking-wider text-ink"
          >
            Prompt Comparison
          </h3>
        </div>
        {hasEnhanced && (
          <div className="flex items-center gap-3 font-mono text-[11px] text-ink-dim">
            <span>Original: {originalInput.length} chars</span>
            <span aria-hidden="true">→</span>
            <span className="text-signal">
              Enhanced: {enhancedPrompt.length} chars
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded border border-border bg-surface-subtle p-3">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-ink-dim">
            Before (Raw Input)
          </div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink-muted">
            {originalInput}
          </pre>
        </div>

        <div className="rounded border border-signal/30 bg-surface-subtle p-3">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-signal">
            After (Engineered Output)
          </div>
          {hasEnhanced ? (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink">
              {enhancedPrompt}
            </pre>
          ) : (
            <p className="font-mono text-xs leading-relaxed text-ink-dim">
              {isPendingEngine
                ? 'Awaiting engine output — or switch to Output and click "Edit Prompt" to test comparison.'
                : 'No enhanced output available yet.'}
            </p>
          )}
        </div>
      </div>

      {/* Structural Breakdown */}
      {ir && (
        <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-2">
          <div className="rounded border border-border bg-surface-subtle p-3">
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-sky-300">
              Added Requirements ({addedRequirements.length})
            </div>
            {addedRequirements.length > 0 ? (
              <ul className="space-y-1 text-xs text-ink-muted">
                {addedRequirements.map((item) => (
                  <li key={item.id}>• {item.text}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-dim">None needed.</p>
            )}
          </div>

          <div className="rounded border border-border bg-surface-subtle p-3">
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-emerald-300">
              Preserved Constraints ({preservedConstraints.length})
            </div>
            {preservedConstraints.length > 0 ? (
              <ul className="space-y-1 text-xs text-ink-muted">
                {preservedConstraints.map((item) => (
                  <li key={item.id}>• {item.text}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-dim">No explicit restrictions set.</p>
            )}
          </div>

          <div className="rounded border border-border bg-surface-subtle p-3">
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
              Identified Assumptions ({assumptions.length})
            </div>
            {assumptions.length > 0 ? (
              <ul className="space-y-1 text-xs text-ink-muted">
                {assumptions.map((item) => (
                  <li key={item.id}>• {item.text}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-dim">No implicit assumptions.</p>
            )}
          </div>

          <div className="rounded border border-border bg-surface-subtle p-3">
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Normalized Slang &amp; Clarified Ambiguity
            </div>
            {resolvedSlop.length > 0 || ir.unresolvedAmbiguities.length > 0 ? (
              <ul className="space-y-1 text-xs text-ink-muted">
                {resolvedSlop.map((entry, idx) => (
                  <li key={`slop-${idx}`}>• {entry}</li>
                ))}
                {ir.unresolvedAmbiguities.map((amb) => (
                  <li key={amb.id} className="text-amber-200">
                    • Flagged: {amb.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-ink-dim">
                Input had no slang substitutions or flagged ambiguities.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
