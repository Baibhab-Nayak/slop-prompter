import { Check, ListChecks, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type {
  AssumptionCategory,
  ClassifiedAssumption,
  PromptIR,
  Provenance,
  TaggedItem,
} from '../../engine/core/types';

interface AssumptionDisplayProps {
  assumptions: TaggedItem[];
  classifiedAssumptions?: ClassifiedAssumption[];
  ir: PromptIR | null;
  engineAvailable: boolean;
  onUpdateAssumptions?: (next: TaggedItem[]) => void;
}

const ASSUMPTION_CATEGORY_LABEL: Record<AssumptionCategory, string> = {
  supported: 'supported',
  low_risk_default: 'low-risk default',
  uncertain: 'uncertain',
  critical_missing: 'critical missing',
};

const PROVENANCE_STYLES: Record<Provenance, string> = {
  explicit: 'border-ok/40 bg-ok/10 text-emerald-200',
  inferred: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  assumed: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  unresolved: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
};

export function AssumptionDisplay({
  assumptions,
  classifiedAssumptions,
  ir,
  engineAvailable,
  onUpdateAssumptions,
}: AssumptionDisplayProps) {
  const categoryMap = new Map(
    (classifiedAssumptions ?? []).map((c) => [c.id, c.category])
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const startEdit = (item: TaggedItem) => {
    setEditingId(item.id);
    setEditValue(item.text);
  };

  const saveEdit = (id: string) => {
    if (!onUpdateAssumptions || !editValue.trim()) {
      setEditingId(null);
      return;
    }
    const next = assumptions.map((a) =>
      a.id === id ? { ...a, text: editValue.trim() } : a
    );
    onUpdateAssumptions(next);
    setEditingId(null);
  };

  const removeAssumption = (id: string) => {
    if (!onUpdateAssumptions) return;
    onUpdateAssumptions(assumptions.filter((a) => a.id !== id));
  };

  const explicitItems = ir?.goals ?? [];
  const inferredItems = ir?.addedRequirements ?? [];
  const unresolvedItems = ir?.unresolvedAmbiguities ?? [];

  return (
    <section
      aria-labelledby="assumptions-heading"
      className="rounded-md border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-signal" aria-hidden="true" />
          <h3
            id="assumptions-heading"
            className="font-mono text-xs font-semibold uppercase tracking-wider text-ink"
          >
            Requirements, Assumptions &amp; Questions
          </h3>
        </div>
        <span className="font-mono text-[11px] text-ink-dim">
          {assumptions.length} adjustable
        </span>
      </div>

      <div className="mt-4 space-y-4">
        {/* 1. Explicit Requirements */}
        {explicitItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
              Explicit Requirements ({explicitItems.length})
            </div>
            <ul className="space-y-1.5">
              {explicitItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded border border-border bg-surface-subtle p-2.5 text-xs text-ink"
                >
                  <span>{item.text}</span>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${PROVENANCE_STYLES.explicit}`}
                  >
                    explicit
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 2. Inferred Requirements */}
        {inferredItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-sky-300">
              Inferred Requirements ({inferredItems.length})
            </div>
            <ul className="space-y-1.5">
              {inferredItems.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded border border-border bg-surface-subtle p-2.5 text-xs text-ink-muted"
                >
                  <span>{item.text}</span>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${PROVENANCE_STYLES.inferred}`}
                  >
                    inferred
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 3. Adjustable Assumptions */}
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
            Assumptions ({assumptions.length})
          </div>
          {assumptions.length > 0 ? (
            <ul className="space-y-1.5">
              {assumptions.map((item) => (
                <li
                  key={item.id}
                  className="rounded border border-border bg-surface-subtle p-2.5"
                >
                  {editingId === item.id ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        aria-label="Edit assumption"
                        className="flex-1 rounded border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-signal focus:outline-none"
                      />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => saveEdit(item.id)}
                          aria-label="Save assumption"
                          className="rounded bg-signal px-2 py-1 text-[11px] font-semibold text-canvas"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel editing assumption"
                          className="rounded border border-border px-2 py-1 text-[11px] text-ink-muted"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs leading-relaxed text-ink">
                        {item.text}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${PROVENANCE_STYLES.assumed}`}
                        >
                          {categoryMap.has(item.id)
                            ? ASSUMPTION_CATEGORY_LABEL[categoryMap.get(item.id)!]
                            : 'assumed'}
                        </span>
                        {onUpdateAssumptions && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              aria-label="Edit assumption"
                              className="rounded p-1 text-ink-dim hover:bg-surface hover:text-ink"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeAssumption(item.id)}
                              aria-label="Remove assumption"
                              className="rounded p-1 text-ink-dim hover:bg-surface hover:text-danger"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs leading-relaxed text-ink-dim">
              {engineAvailable
                ? 'No implicit assumptions active.'
                : 'Assumptions will appear once the engine runs.'}
            </p>
          )}
        </div>

        {/* 4. Unresolved Questions */}
        {unresolvedItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
              Unresolved Questions ({unresolvedItems.length})
            </div>
            <ul className="space-y-1.5">
              {unresolvedItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded border border-border bg-surface-subtle p-2.5 text-xs text-ink-muted"
                >
                  <span>{item.text}</span>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${PROVENANCE_STYLES.unresolved}`}
                  >
                    unresolved
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
