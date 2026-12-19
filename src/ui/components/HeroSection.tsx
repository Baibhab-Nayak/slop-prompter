interface HeroSectionProps {
  engineAvailable: boolean;
}

export function HeroSection({ engineAvailable }: HeroSectionProps) {
  return (
    <section
      id="top"
      aria-labelledby="hero-heading"
      className="pt-8 pb-6 sm:pt-10 sm:pb-8"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              engineAvailable ? 'bg-ok' : 'bg-amber-slop'
            }`}
            aria-hidden="true"
          />
          {engineAvailable
            ? 'Local Engine Ready · Zero API Keys'
            : 'UI Workbench Ready · Engine Scheduled (Prompt 03)'}
        </span>
        <span className="font-mono text-[11px] text-ink-dim">
          Antigravity · Claude Code · Codex
        </span>
      </div>

      <h1
        id="hero-heading"
        className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl sm:leading-[1.12]"
      >
        Your prompt is a mess.
        <br />
        <span className="text-signal">Let&apos;s fix that.</span>
      </h1>

      <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
        Type whatever you want. We&apos;ll turn it into instructions your coding
        agent can actually understand.
      </p>
    </section>
  );
}
