import type {
  ChangeSummaryItem,
  RepairDiagnostic,
  RepairResult,
  UserConfig,
} from './types';
import { validateInput } from '../modules/00-inputValidator';
import { runPromptPipeline } from './pipeline';

const UNREALISTIC_PATTERNS: Array<{ pattern: RegExp; phrase: string }> = [
  { pattern: /\b100%\s*bug[- ]?free\b/i, phrase: '100% bug-free' },
  { pattern: /\bzero\s+(?:bugs|latency|errors)\b/i, phrase: 'zero bugs/latency' },
  { pattern: /\bnever\s+fail(?:s)?\b/i, phrase: 'never fail' },
  { pattern: /\bperfect\s+everything\b/i, phrase: 'perfect everything' },
  { pattern: /\bsolve\s+everything\b/i, phrase: 'solve everything' },
];

function deduplicateLines(text: string): {
  dedupedText: string;
  removedCount: number;
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const kept: string[] = [];
  let removedCount = 0;

  for (const line of lines) {
    const key = line
      .toLowerCase()
      .replace(/^[-*•\d.)\s]+/, '')
      .replace(/[.!?\s]+$/g, '');
    if (!key) continue;
    if (seen.has(key)) {
      removedCount += 1;
      continue;
    }
    seen.add(key);
    kept.push(line);
  }

  return {
    dedupedText: kept.join('\n'),
    removedCount,
  };
}

export function repairPrompt(
  rawExistingPrompt: string,
  config: UserConfig
): RepairResult {
  const validated = validateInput(rawExistingPrompt);
  const original = validated.sanitizedInput;
  const lower = original.toLowerCase();

  const diagnostics: RepairDiagnostic[] = [];

  // 1. Check unnecessary repetition
  const { dedupedText, removedCount } = deduplicateLines(original);
  if (removedCount > 0) {
    diagnostics.push({
      id: 'rep-duplication',
      category: 'unnecessary_repetition',
      severity: 'warning',
      title: `Removed ${removedCount} duplicate instruction line(s)`,
      detail:
        'Repeated instructions dilute signal and increase the risk of conflicting edits.',
    });
  }

  // 2. Check poor instruction hierarchy (long wall of text without structure)
  const hasStructure =
    /(?:^|\n)\s*(?:#{1,3}\s|[-*•]\s|\d+\.\s)/m.test(original);
  if (original.length > 160 && !hasStructure) {
    diagnostics.push({
      id: 'rep-hierarchy',
      category: 'poor_hierarchy',
      severity: 'warning',
      title: 'Unstructured wall of text',
      detail:
        'Long prompt lacked clear sections for Objective, Requirements, Constraints, and Verification.',
    });
  }

  // 3. Check missing completion / verification criteria
  const hasVerification =
    /\b(verify|verification|test|tests|unit test|check|confirm|acceptance|criteria|assert|ensure)\b/i.test(
      lower
    );
  if (!hasVerification) {
    diagnostics.push({
      id: 'rep-completion',
      category: 'missing_completion_criteria',
      severity: 'warning',
      title: 'Missing completion & verification criteria',
      detail:
        'Original prompt did not tell the coding agent how to verify the work is done.',
    });
  }

  // 4. Check missing constraints
  const hasConstraints =
    /\b(without|don't|do not|never|avoid|preserve|keep|constraint|must not|limit)\b/i.test(
      lower
    );
  if (!hasConstraints) {
    diagnostics.push({
      id: 'rep-constraints',
      category: 'missing_constraints',
      severity: 'info',
      title: 'Missing scope & safety constraints',
      detail:
        'Added non-regression boundaries so the agent does not touch unrelated working code.',
    });
  }

  // 5. Check unrealistic expectations
  const unrealisticHits = UNREALISTIC_PATTERNS.filter((u) =>
    u.pattern.test(original)
  ).map((u) => u.phrase);
  if (unrealisticHits.length > 0) {
    diagnostics.push({
      id: 'rep-unrealistic',
      category: 'unrealistic_expectations',
      severity: 'warning',
      title: 'Unrealistic or unverifiable absolutes',
      detail: `Replaced absolute expectations (${unrealisticHits.join(', ')}) with concrete, testable verification steps.`,
    });
  }

  // 6. Check contradictions
  const hasRewrite =
    /\b(rewrite\s+everything|start\s+from\s+scratch|nuke)\b/i.test(lower);
  const hasKeep =
    /\b(preserve|keep\s+everything|don't\s+change\s+anything|without\s+changing\s+anything|without\s+modifying|without\s+breaking)\b/i.test(
      lower
    );
  if (hasRewrite && hasKeep) {
    diagnostics.push({
      id: 'rep-contradiction',
      category: 'contradictions',
      severity: 'error',
      title: 'Contradictory scope directives',
      detail:
        'Prompt requests both a full rewrite and preserving existing code; prioritized safe preservation unless explicitly scoped.',
    });
  }

  // Strip unrealistic absolute phrases cleanly before running repair pipeline
  let cleanedForPipeline = dedupedText;
  for (const entry of UNREALISTIC_PATTERNS) {
    cleanedForPipeline = cleanedForPipeline.replace(entry.pattern, 'reliable and tested');
  }

  const transformationResult = runPromptPipeline({
    rawInput: cleanedForPipeline,
    config,
  });

  // 7. Surface ambiguity or missing requirement findings from pipeline IR
  if ((transformationResult.ambiguities.length ?? 0) > 0) {
    diagnostics.push({
      id: 'rep-ambiguity',
      category: 'ambiguous_instructions',
      severity: 'warning',
      title: 'Ambiguous instructions detected',
      detail:
        transformationResult.ir?.unresolvedAmbiguities[0]?.text ??
        'Prompt leaves multiple plausible interpretations.',
    });
  }

  if (
    !transformationResult.ir?.targets.length &&
    transformationResult.ir?.zeroContextActive
  ) {
    diagnostics.push({
      id: 'rep-missing-req',
      category: 'missing_requirements',
      severity: 'info',
      title: 'Missing target files or technical context',
      detail:
        'Added workspace inspection instructions and explicitly labeled assumptions.',
    });
  }

  const whatChanged: ChangeSummaryItem[] = [
    ...diagnostics.map((d, idx) => ({
      id: `rep-chg-${idx + 1}`,
      category: 'requirements' as const,
      title: d.title,
      detail: d.detail,
    })),
    ...transformationResult.changes,
  ];

  return {
    originalPrompt: rawExistingPrompt,
    repairedPrompt: transformationResult.enhancedPrompt,
    diagnostics,
    whatChanged,
    transformationResult: {
      ...transformationResult,
      rawInput: rawExistingPrompt,
      changes: whatChanged,
    },
  };
}
