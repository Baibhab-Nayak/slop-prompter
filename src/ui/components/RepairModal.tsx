import { AlertCircle, Check, Copy, Wrench, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  RepairResult,
  TransformationResult,
  UserConfig,
} from '../../engine/core/types';

interface RepairModalProps {
  open: boolean;
  config: UserConfig;
  onClose: () => void;
  onRepair: (rawExistingPrompt: string, config: UserConfig) => RepairResult | null;
  onUseInWorkbench: (result: TransformationResult) => void;
}

export function RepairModal({
  open,
  config,
  onClose,
  onRepair,
  onUseInWorkbench,
}: RepairModalProps) {
  const [inputPrompt, setInputPrompt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [repairResult, setRepairResult] = useState<RepairResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleRunRepair = () => {
    if (!inputPrompt.trim()) {
      setError('Paste an existing prompt to diagnose and repair.');
      return;
    }
    setError(null);
    const out = onRepair(inputPrompt, config);
    setRepairResult(out);
  };

  const handleCopy = async () => {
    if (!repairResult?.repairedPrompt) return;
    try {
      await navigator.clipboard.writeText(repairResult.repairedPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="repair-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-md border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-signal" aria-hidden="true" />
            <h2
              id="repair-modal-title"
              className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
            >
              Prompt Repair
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prompt repair modal"
            className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="space-y-2">
            <label
              htmlFor="repair-input"
              className="block font-mono text-xs uppercase tracking-wider text-ink-muted"
            >
              Paste an existing weak or broken prompt
            </label>
            <textarea
              id="repair-input"
              rows={5}
              value={inputPrompt}
              onChange={(e) => {
                setInputPrompt(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste a rambling, contradictory, or vague prompt that isn't getting good results..."
              className="w-full resize-y rounded border border-border bg-surface-subtle p-3 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-dim focus:border-signal focus:outline-none"
            />
            {error && (
              <p
                role="alert"
                className="flex items-center gap-2 text-xs text-rose-200"
              >
                <AlertCircle className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunRepair}
                className="rounded bg-signal px-4 py-2 text-xs font-semibold text-canvas hover:bg-signal-hover"
              >
                Diagnose &amp; Repair
              </button>
            </div>
          </div>

          {repairResult && (
            <div className="space-y-4 border-t border-border pt-4">
              {/* Diagnostics */}
              <div className="space-y-2">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  What Changed &amp; Diagnosed Issues ({repairResult.diagnostics.length})
                </h3>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {repairResult.diagnostics.map((diag) => (
                    <li
                      key={diag.id}
                      className="rounded border border-border bg-surface-subtle p-3"
                    >
                      <div className="text-xs font-semibold text-ink">
                        {diag.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {diag.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Original vs Repaired */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="rounded border border-border bg-surface-subtle p-3">
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-ink-dim">
                    Original Prompt
                  </div>
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink-muted">
                    {repairResult.originalPrompt}
                  </pre>
                </div>

                <div className="rounded border border-signal/40 bg-surface-subtle p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-signal">
                      Repaired Prompt
                    </span>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 rounded border border-border bg-surface px-2 py-0.5 text-[11px] text-ink hover:border-signal/60"
                    >
                      {copied ? (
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
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink">
                    {repairResult.repairedPrompt}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-border px-5 py-3.5">
          <span className="font-mono text-[11px] text-ink-dim">
            Deterministic structural repair · Local only
          </span>
          <div className="flex items-center gap-2">
            {repairResult && (
              <button
                type="button"
                onClick={() => {
                  onUseInWorkbench(repairResult.transformationResult);
                  onClose();
                }}
                className="rounded border border-signal/50 bg-signal-muted px-3.5 py-1.5 text-xs font-medium text-signal hover:bg-signal hover:text-canvas"
              >
                Open in Workbench
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-border px-3.5 py-1.5 text-xs text-ink-muted hover:text-ink"
            >
              Close
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
