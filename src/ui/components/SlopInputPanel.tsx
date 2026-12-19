import { AlertCircle, CornerDownLeft, Eraser } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface SlopInputPanelProps {
  value: string;
  error: string | null;
  onChange: (value: string) => void;
  onClear: () => void;
  onSubmit: () => void;
  maxLength?: number;
}

export function SlopInputPanel({
  value,
  error,
  onChange,
  onClear,
  onSubmit,
  maxLength = 12000,
}: SlopInputPanelProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (error && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [error]);

  const charCount = value.length;
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;
  const lineCount = value ? value.split(/\r?\n/).length : 0;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onSubmit();
    } else if (e.key === 'Escape' && value.length > 0 && e.shiftKey) {
      e.preventDefault();
      onClear();
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor="slop-input"
          className="font-mono text-xs font-medium uppercase tracking-wider text-ink-muted"
        >
          Raw Input
        </label>
        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-[11px] text-ink-dim sm:inline">
            <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted">
              Ctrl
            </kbd>{' '}
            +{' '}
            <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted">
              Enter
            </kbd>{' '}
            to generate
          </span>
          <button
            type="button"
            onClick={onClear}
            disabled={charCount === 0}
            aria-label="Clear input"
            className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 font-mono text-[11px] text-ink-muted transition-colors hover:border-border-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Eraser className="h-3 w-3" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div
        className={`rounded-md border bg-surface transition-colors ${
          error
            ? 'border-danger focus-within:border-danger'
            : 'border-border focus-within:border-signal/70'
        }`}
      >
        <textarea
          ref={textareaRef}
          id="slop-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={maxLength}
          rows={7}
          placeholder="Drop your absolute slop here..."
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'slop-input-error' : 'slop-input-stats'}
          className="min-h-[180px] w-full resize-y bg-transparent px-4 py-3.5 font-mono text-sm leading-relaxed text-ink placeholder:text-ink-dim focus:outline-none sm:text-[15px]"
        />

        <div
          id="slop-input-stats"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-surface-subtle px-4 py-2 font-mono text-[11px] text-ink-dim"
        >
          <div className="flex items-center gap-3">
            <span>
              {charCount.toLocaleString()} / {maxLength.toLocaleString()} chars
            </span>
            <span aria-hidden="true">·</span>
            <span>{wordCount} words</span>
            <span aria-hidden="true">·</span>
            <span>{lineCount} lines</span>
          </div>
          <span className="inline-flex items-center gap-1 text-ink-dim">
            <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
            <span>Slang, profanity, half-baked fragments welcome</span>
          </span>
        </div>
      </div>

      {error && (
        <p
          id="slop-input-error"
          role="alert"
          className="animate-fade-in flex items-center gap-2 rounded border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
