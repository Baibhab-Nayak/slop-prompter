import { FolderCode, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { InjectedContext } from '../../engine/core/types';

interface ContextInjectorDrawerProps {
  open: boolean;
  context: InjectedContext;
  onClose: () => void;
  onChangeContext: (next: InjectedContext) => void;
  onResetContext: () => void;
}

export function ContextInjectorDrawer({
  open,
  context,
  onClose,
  onChangeContext,
  onResetContext,
}: ContextInjectorDrawerProps) {
  const [stackInput, setStackInput] = useState('');
  const [fileInput, setFileInput] = useState('');
  const [constraintInput, setConstraintInput] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const addItem = (
    field: 'techStack' | 'targetFiles' | 'constraints',
    value: string,
    clearFn: (v: string) => void
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (context[field].includes(trimmed)) {
      clearFn('');
      return;
    }
    onChangeContext({
      ...context,
      [field]: [...context[field], trimmed],
    });
    clearFn('');
  };

  const removeItem = (
    field: 'techStack' | 'targetFiles' | 'constraints',
    item: string
  ) => {
    onChangeContext({
      ...context,
      [field]: context[field].filter((x) => x !== item),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="context-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <FolderCode className="h-4 w-4 text-signal" aria-hidden="true" />
            <h2
              id="context-drawer-title"
              className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
            >
              Context Injection
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close context injection drawer"
            className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <p className="text-xs leading-relaxed text-ink-muted">
            Inject optional project details so the engine doesn&apos;t have to
            guess your stack, files, or hard boundaries. Saved locally in your
            browser.
          </p>

          {/* Tech Stack */}
          <div className="space-y-2">
            <label
              htmlFor="ctx-stack-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-ink-muted"
            >
              Tech Stack &amp; Runtime
            </label>
            <div className="flex gap-2">
              <input
                id="ctx-stack-input"
                type="text"
                value={stackInput}
                onChange={(e) => setStackInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addItem('techStack', stackInput, setStackInput);
                  }
                }}
                placeholder="e.g. React 18, TypeScript, Postgres"
                className="flex-1 rounded border border-border bg-surface-subtle px-3 py-2 text-xs text-ink placeholder:text-ink-dim focus:border-signal focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addItem('techStack', stackInput, setStackInput)}
                aria-label="Add tech stack item"
                className="rounded border border-border bg-surface-elevated px-2.5 text-ink hover:border-signal/60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {context.techStack.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {context.techStack.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded border border-border bg-surface-subtle px-2 py-1 font-mono text-[11px] text-ink"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeItem('techStack', tag)}
                      aria-label={`Remove ${tag}`}
                      className="text-ink-dim hover:text-danger"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Target Files */}
          <div className="space-y-2">
            <label
              htmlFor="ctx-files-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-ink-muted"
            >
              Target Files / Directories
            </label>
            <div className="flex gap-2">
              <input
                id="ctx-files-input"
                type="text"
                value={fileInput}
                onChange={(e) => setFileInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addItem('targetFiles', fileInput, setFileInput);
                  }
                }}
                placeholder="e.g. src/auth/session.ts"
                className="flex-1 rounded border border-border bg-surface-subtle px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-dim focus:border-signal focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addItem('targetFiles', fileInput, setFileInput)}
                aria-label="Add target file"
                className="rounded border border-border bg-surface-elevated px-2.5 text-ink hover:border-signal/60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {context.targetFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {context.targetFiles.map((file) => (
                  <span
                    key={file}
                    className="inline-flex items-center gap-1 rounded border border-border bg-surface-subtle px-2 py-1 font-mono text-[11px] text-ink"
                  >
                    {file}
                    <button
                      type="button"
                      onClick={() => removeItem('targetFiles', file)}
                      aria-label={`Remove ${file}`}
                      className="text-ink-dim hover:text-danger"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Hard Constraints */}
          <div className="space-y-2">
            <label
              htmlFor="ctx-constraints-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-ink-muted"
            >
              Hard Constraints
            </label>
            <div className="flex gap-2">
              <input
                id="ctx-constraints-input"
                type="text"
                value={constraintInput}
                onChange={(e) => setConstraintInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addItem('constraints', constraintInput, setConstraintInput);
                  }
                }}
                placeholder="e.g. No new npm packages"
                className="flex-1 rounded border border-border bg-surface-subtle px-3 py-2 text-xs text-ink placeholder:text-ink-dim focus:border-signal focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  addItem('constraints', constraintInput, setConstraintInput)
                }
                aria-label="Add constraint"
                className="rounded border border-border bg-surface-elevated px-2.5 text-ink hover:border-signal/60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {context.constraints.length > 0 && (
              <ul className="space-y-1.5">
                {context.constraints.map((item) => (
                  <li
                    key={item}
                    className="flex items-center justify-between gap-2 rounded border border-border bg-surface-subtle px-2.5 py-1.5 text-xs text-ink"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => removeItem('constraints', item)}
                      aria-label={`Remove constraint ${item}`}
                      className="text-ink-dim hover:text-danger"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Additional Notes */}
          <div className="space-y-2">
            <label
              htmlFor="ctx-notes-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-ink-muted"
            >
              Architecture / Repo Notes
            </label>
            <textarea
              id="ctx-notes-input"
              rows={4}
              value={context.additionalNotes}
              onChange={(e) =>
                onChangeContext({ ...context, additionalNotes: e.target.value })
              }
              placeholder="Optional conventions, test commands, or things the coding agent must know..."
              className="w-full resize-y rounded border border-border bg-surface-subtle p-3 text-xs leading-relaxed text-ink placeholder:text-ink-dim focus:border-signal focus:outline-none"
            />
          </div>
        </div>

        <footer className="flex items-center justify-between border-t border-border px-5 py-3.5">
          <button
            type="button"
            onClick={onResetContext}
            className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Context</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-signal px-4 py-1.5 text-xs font-semibold text-canvas hover:bg-signal-hover"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
