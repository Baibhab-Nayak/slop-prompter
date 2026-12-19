import { BookmarkPlus, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PRESET_CATEGORY_LABELS } from '../../engine';
import type { PresetCategory, PromptPreset } from '../../engine/core/types';
import type { PresetMutationResult } from '../../storage/localStore';

interface PresetsModalProps {
  open: boolean;
  builtInPresets: PromptPreset[];
  customPresets: PromptPreset[];
  currentInput: string;
  activePresetId?: string;
  onClose: () => void;
  onSelectPreset: (preset: PromptPreset) => void;
  onCreatePreset: (input: {
    name: string;
    description: string;
    sampleInput: string;
  }) => PresetMutationResult;
  onUpdatePreset: (
    id: string,
    patch: { name: string; description: string; sampleInput: string }
  ) => PresetMutationResult;
  onDeletePreset: (id: string) => void;
}

type CategoryFilter = 'all' | PresetCategory;

export function PresetsModal({
  open,
  builtInPresets,
  customPresets,
  currentInput,
  activePresetId,
  onClose,
  onSelectPreset,
  onCreatePreset,
  onUpdatePreset,
  onDeletePreset,
}: PresetsModalProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sampleInput, setSampleInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setShowForm(false);
      setEditingId(null);
      setFormError(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const allPresets = [...customPresets, ...builtInPresets];
  const visiblePresets =
    category === 'all'
      ? allPresets
      : allPresets.filter((p) => p.category === category);

  const openCreateForm = (prefillCurrentInput = false) => {
    setEditingId(null);
    setName('');
    setDescription('');
    setSampleInput(prefillCurrentInput ? currentInput : '');
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (preset: PromptPreset) => {
    setEditingId(preset.id);
    setName(preset.name);
    setDescription(preset.description);
    setSampleInput(preset.sampleInput);
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingId
      ? onUpdatePreset(editingId, { name, description, sampleInput })
      : onCreatePreset({ name, description, sampleInput });

    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setShowForm(false);
    setEditingId(null);
    setFormError(null);
    setCategory('custom');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="presets-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-md border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-signal" aria-hidden="true" />
            <h2
              id="presets-modal-title"
              className="font-mono text-sm font-semibold uppercase tracking-wider text-ink"
            >
              Prompt Presets &amp; Custom Templates
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close presets modal"
            className="rounded p-1 text-ink-muted hover:bg-surface-elevated hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Preset categories">
            {(
              [
                { id: 'all', label: `All (${allPresets.length})` },
                { id: 'software_development', label: 'Software Dev' },
                { id: 'web_development', label: 'Web Dev' },
                { id: 'engineering_technical', label: 'Engineering' },
                { id: 'custom', label: `Custom (${customPresets.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={category === tab.id}
                onClick={() => setCategory(tab.id)}
                className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                  category === tab.id
                    ? 'border-signal/60 bg-signal-muted text-signal'
                    : 'border-border bg-surface-subtle text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {currentInput.trim().length > 0 && (
              <button
                type="button"
                onClick={() => openCreateForm(true)}
                className="inline-flex items-center gap-1 rounded border border-border bg-surface-subtle px-2.5 py-1 text-xs text-ink-muted hover:border-border-strong hover:text-ink"
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Current Input</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openCreateForm(false)}
              className="inline-flex items-center gap-1 rounded bg-signal px-3 py-1 text-xs font-semibold text-canvas hover:bg-signal-hover"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Custom Preset</span>
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="space-y-3 rounded-md border border-signal/40 bg-surface-subtle p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                  {editingId ? 'Edit Custom Preset' : 'Create Custom Preset'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setFormError(null);
                  }}
                  className="text-xs text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="preset-name"
                    className="mb-1 block font-mono text-[11px] uppercase text-ink-muted"
                  >
                    Preset Name
                  </label>
                  <input
                    id="preset-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g. API Endpoint Fix"
                    className="w-full rounded border border-border bg-surface px-3 py-1.5 text-xs text-ink focus:border-signal focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="preset-desc"
                    className="mb-1 block font-mono text-[11px] uppercase text-ink-muted"
                  >
                    Description
                  </label>
                  <input
                    id="preset-desc"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional short note..."
                    className="w-full rounded border border-border bg-surface px-3 py-1.5 text-xs text-ink focus:border-signal focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="preset-input"
                  className="mb-1 block font-mono text-[11px] uppercase text-ink-muted"
                >
                  Starter Prompt Template
                </label>
                <textarea
                  id="preset-input"
                  rows={3}
                  value={sampleInput}
                  onChange={(e) => {
                    setSampleInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Enter starter instruction text..."
                  className="w-full resize-y rounded border border-border bg-surface p-2.5 font-mono text-xs text-ink focus:border-signal focus:outline-none"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs text-rose-200">
                  {formError}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded bg-signal px-4 py-1.5 text-xs font-semibold text-canvas hover:bg-signal-hover"
                >
                  {editingId ? 'Save Preset Changes' : 'Save Custom Preset'}
                </button>
              </div>
            </form>
          )}

          {visiblePresets.length > 0 ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visiblePresets.map((preset) => {
                const isActive = preset.id === activePresetId;
                return (
                  <li
                    key={preset.id}
                    className={`flex flex-col justify-between rounded border p-3.5 transition-colors ${
                      isActive
                        ? 'border-signal/60 bg-signal-muted/40'
                        : 'border-border bg-surface-subtle'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-ink">
                            {preset.name}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] uppercase text-ink-dim">
                            {PRESET_CATEGORY_LABELS[preset.category]}
                          </div>
                        </div>

                        {preset.isCustom && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditForm(preset)}
                              aria-label={`Edit preset ${preset.name}`}
                              className="rounded p-1 text-ink-dim hover:bg-surface hover:text-ink"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeletePreset(preset.id)}
                              aria-label={`Delete preset ${preset.name}`}
                              className="rounded p-1 text-ink-dim hover:bg-surface hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                        {preset.description}
                      </p>
                      <p className="mt-2 line-clamp-2 rounded border border-border/70 bg-surface p-2 font-mono text-[11px] text-ink-dim">
                        {preset.sampleInput}
                      </p>
                    </div>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectPreset(preset);
                          onClose();
                        }}
                        className="rounded border border-border-strong bg-surface px-3 py-1 text-xs font-medium text-ink hover:border-signal/60 hover:text-signal"
                      >
                        Use Preset
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded border border-dashed border-border p-6 text-center">
              <p className="text-xs font-medium text-ink-muted">
                No custom presets saved yet.
              </p>
              <p className="mt-1 text-xs text-ink-dim">
                Click &quot;New Custom Preset&quot; above to create reusable
                starter instructions stored locally in your browser.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
