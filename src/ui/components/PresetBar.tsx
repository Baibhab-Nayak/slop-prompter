import { SlidersHorizontal, Sparkles } from 'lucide-react';
import type { PromptPreset } from '../../engine/core/types';

interface PresetBarProps {
  presets: PromptPreset[];
  customCount: number;
  activePresetId?: string;
  onSelectPreset: (preset: PromptPreset) => void;
  onOpenPresetsModal: () => void;
}

export function PresetBar({
  presets,
  customCount,
  activePresetId,
  onSelectPreset,
  onOpenPresetsModal,
}: PresetBarProps) {
  const quickChips = presets.slice(0, 5);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-dim">
          <Sparkles className="h-3 w-3 text-signal" aria-hidden="true" />
          Presets:
        </span>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Quick prompt presets"
        >
          {quickChips.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => onSelectPreset(preset)}
                aria-pressed={isActive}
                className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-signal/60 bg-signal-muted text-signal'
                    : 'border-border bg-surface text-ink-muted hover:border-border-strong hover:text-ink'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenPresetsModal}
        className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
      >
        <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
        <span>All &amp; Custom Presets</span>
        {customCount > 0 && (
          <span className="rounded bg-signal-muted px-1.5 py-0.5 font-mono text-[10px] text-signal">
            {customCount}
          </span>
        )}
      </button>
    </div>
  );
}
