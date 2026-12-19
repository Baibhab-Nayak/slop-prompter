import { Gauge, Info } from 'lucide-react';
import type { SlopGrade, SlopScoreReport } from '../../engine/core/types';

interface SlopScoreCardProps {
  report: SlopScoreReport | null;
  engineAvailable: boolean;
}

const GRADE_META: Record<
  SlopGrade,
  { title: string; colorClass: string; barClass: string; quip: string }
> = {
  PURE_SLOP: {
    title: 'Pure Slop',
    colorClass: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
    barClass: 'bg-rose-500',
    quip: 'Maximum chaos. Zero structure. Right where we shine.',
  },
  CHAOTIC: {
    title: 'Chaotic',
    colorClass: 'text-amber-200 border-amber-500/40 bg-amber-500/10',
    barClass: 'bg-amber-slop',
    quip: 'Mostly vibes and frustration. Needs heavy scaffolding.',
  },
  ROUGH: {
    title: 'Rough Draft',
    colorClass: 'text-yellow-200 border-yellow-500/40 bg-yellow-500/10',
    barClass: 'bg-yellow-400',
    quip: 'The core idea is visible, but missing constraints and checks.',
  },
  DECENT: {
    title: 'Decent',
    colorClass: 'text-emerald-200 border-emerald-500/40 bg-emerald-500/10',
    barClass: 'bg-ok',
    quip: 'Surprisingly coherent. Mostly needs platform framing.',
  },
  CLEAN: {
    title: 'Suspiciously Clean',
    colorClass: 'text-signal border-signal/40 bg-signal-muted',
    barClass: 'bg-signal',
    quip: 'Did you actually read the docs before typing this?',
  },
};

const SCALE_PREVIEW: Array<{ grade: SlopGrade; range: string }> = [
  { grade: 'PURE_SLOP', range: '80–100' },
  { grade: 'CHAOTIC', range: '60–79' },
  { grade: 'ROUGH', range: '40–59' },
  { grade: 'DECENT', range: '20–39' },
  { grade: 'CLEAN', range: '0–19' },
];

export function SlopScoreCard({ report, engineAvailable }: SlopScoreCardProps) {
  const gradeInfo = report ? GRADE_META[report.grade] : null;

  return (
    <section
      aria-labelledby="slop-score-heading"
      className="rounded-md border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-signal" aria-hidden="true" />
          <h3
            id="slop-score-heading"
            className="font-mono text-xs font-semibold uppercase tracking-wider text-ink"
          >
            Slop Score
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-ink-dim">
          <Info className="h-3 w-3" aria-hidden="true" />
          Heuristic score · Not a scientific measurement
        </span>
      </div>

      {report && gradeInfo ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold text-ink">
                  {report.inputScore}
                </span>
                <span className="font-mono text-xs text-ink-dim">/ 100 slop</span>
              </div>
              <p className="mt-1 text-xs text-ink-muted">{gradeInfo.quip}</p>
            </div>
            <span
              className={`rounded border px-2.5 py-1 font-mono text-xs font-medium ${gradeInfo.colorClass}`}
            >
              {gradeInfo.title}
            </span>
          </div>

          <div
            className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
            role="progressbar"
            aria-valuenow={report.inputScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Input slop score"
          >
            <div
              className={`h-full transition-all duration-300 ${gradeInfo.barClass}`}
              style={{ width: `${Math.min(100, Math.max(0, report.inputScore))}%` }}
            />
          </div>

          <dl className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-5">
            <div className="rounded border border-border bg-surface-subtle px-2.5 py-1.5">
              <dt className="font-mono text-[10px] text-ink-dim">Vagueness</dt>
              <dd className="font-mono text-xs font-medium text-ink">
                {report.factors.vaguenessPenalty}
              </dd>
            </div>
            <div className="rounded border border-border bg-surface-subtle px-2.5 py-1.5">
              <dt className="font-mono text-[10px] text-ink-dim">Slang</dt>
              <dd className="font-mono text-xs font-medium text-ink">
                {report.factors.slangDensity}
              </dd>
            </div>
            <div className="rounded border border-border bg-surface-subtle px-2.5 py-1.5">
              <dt className="font-mono text-[10px] text-ink-dim">Profanity</dt>
              <dd className="font-mono text-xs font-medium text-ink">
                {report.factors.profanityIntensity}
              </dd>
            </div>
            <div className="rounded border border-border bg-surface-subtle px-2.5 py-1.5">
              <dt className="font-mono text-[10px] text-ink-dim">No Context</dt>
              <dd className="font-mono text-xs font-medium text-ink">
                {report.factors.missingContextPenalty}
              </dd>
            </div>
            <div className="rounded border border-border bg-surface-subtle px-2.5 py-1.5">
              <dt className="font-mono text-[10px] text-ink-dim">Structure Gap</dt>
              <dd className="font-mono text-xs font-medium text-ink">
                {report.factors.structuralDeficit}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-xs leading-relaxed text-ink-muted">
            {engineAvailable
              ? 'Generate a prompt to calculate its heuristic Slop Score.'
              : 'Slop Score evaluation will activate when the deterministic scoring module connects in Prompt 03. No fake scores are shown.'}
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {SCALE_PREVIEW.map(({ grade, range }) => (
              <div
                key={grade}
                className="rounded border border-border/80 bg-surface-subtle px-2 py-1.5"
              >
                <div className="font-mono text-[10px] text-ink-dim">{range}</div>
                <div className="mt-0.5 font-mono text-[11px] font-medium text-ink-muted">
                  {GRADE_META[grade].title}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
