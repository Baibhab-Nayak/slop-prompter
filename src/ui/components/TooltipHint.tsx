import { HelpCircle } from 'lucide-react';
import { useId, useState } from 'react';

interface TooltipHintProps {
  label: string;
  description: string;
}

export function TooltipHint({ label, description }: TooltipHintProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`More info about ${label}`}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-sm text-ink-dim transition-colors hover:text-ink focus-visible:text-signal"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className="animate-fade-in pointer-events-none absolute bottom-full left-0 z-40 mb-2 w-60 max-w-[calc(100vw-2rem)] rounded border border-border-strong bg-surface-elevated px-3 py-2 text-left text-xs leading-relaxed text-ink shadow-xl sm:left-1/2 sm:-translate-x-1/2"
        >
          {description}
        </span>
      )}
    </span>
  );
}
