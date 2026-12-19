import type {
  CritiqueIssue,
  GenerationMode,
  PromptIR,
  SlopScoreReport,
} from '../core/types';
import type { AdaptiveEnhancementMode } from '../../shared/runtimeProtocol';

export type AdaptiveLevel =
  | 'minimal'
  | 'focused'
  | 'detailed'
  | 'clarification_required';

export type AmbiguityClassification =
  | 'none'
  | 'harmless_ambiguity'
  | 'reasonable_tradeoff'
  | 'missing_information'
  | 'genuine_contradiction';

export interface AdaptiveDecision {
  level: AdaptiveLevel;
  mappedEngineMode: GenerationMode;
  reason: string;
  ambiguityKind: AmbiguityClassification;
  clarifyingQuestions: string[];
  tradeoffNote?: string;
}

const OPTIMIZATION_TRADEOFF_REGEX =
  /\b(?:faster|optimize|speed\s+up|reduce\s+latency)\b.*\bwithout\s+(?:changing|breaking|altering)\s+(?:its\s+|the\s+|existing\s+)?(?:behaviou?r|output|api|contract)\b/i;

export function classifyAmbiguityAndContradictions(
  ir: PromptIR,
  critique: CritiqueIssue[]
): {
  kind: AmbiguityClassification;
  clarifyingQuestions: string[];
  tradeoffNote?: string;
} {
  const contradictions = critique.filter((i) => i.axis === 'contradiction');
  const warningContradictions = contradictions.filter(
    (c) => c.severity === 'warning' || !c.autoFixed
  );

  if (warningContradictions.length > 0) {
    return {
      kind: 'genuine_contradiction',
      clarifyingQuestions: warningContradictions.map((c) => c.message),
    };
  }

  if (OPTIMIZATION_TRADEOFF_REGEX.test(ir.rawInput)) {
    return {
      kind: 'reasonable_tradeoff',
      clarifyingQuestions: [],
      tradeoffNote:
        'Performance optimization constrained to preserve observable behaviour and public outputs.',
    };
  }

  const wordCount = ir.rawInput.trim().split(/\s+/).filter(Boolean).length;
  const hasSpecificTargetNoun =
    ir.targets.length > 0 ||
    /\b(?:login|auth|authentication|navbar|header|footer|button|sidebar|modal|form|api|route|database|db|schema|dashboard|table|filtering|performance|test|tests|export|csv|pdf)\b/i.test(
      ir.rawInput
    );
  const isVagueShort =
    (ir.zeroContextActive && wordCount <= 4 && !hasSpecificTargetNoun) ||
    (wordCount <= 3 && !hasSpecificTargetNoun && ir.unresolvedAmbiguities.length > 0);

  if (
    isVagueShort &&
    (ir.ambiguityCandidates.length > 0 || ir.unresolvedAmbiguities.length > 0)
  ) {
    const questions = [...ir.unresolvedAmbiguities.map((u) => u.text)];
    if (ir.ambiguityCandidates.length > 0) {
      questions.push(
        `Choose priority scope: ${ir.ambiguityCandidates
          .slice(0, 3)
          .map((a) => a.title)
          .join(' vs. ')}.`
      );
    }
    return {
      kind: 'missing_information',
      clarifyingQuestions: questions,
    };
  }

  if (ir.ambiguityCandidates.length > 0) {
    return {
      kind: 'harmless_ambiguity',
      clarifyingQuestions: [],
    };
  }

  return {
    kind: 'none',
    clarifyingQuestions: [],
  };
}

export function decideAdaptiveLevel(params: {
  ir: PromptIR;
  slopScore: SlopScoreReport | null;
  critique: CritiqueIssue[];
  requestedMode: AdaptiveEnhancementMode;
  hasProjectTargets: boolean;
}): AdaptiveDecision {
  const { ir, slopScore, critique, requestedMode, hasProjectTargets } = params;
  const ambiguity = classifyAmbiguityAndContradictions(ir, critique);

  // Respect explicit user override modes
  if (requestedMode === 'quick') {
    return {
      level:
        ambiguity.kind === 'genuine_contradiction'
          ? 'clarification_required'
          : 'minimal',
      mappedEngineMode: 'quick',
      reason: 'User/runtime configured Quick (Minimal) enhancement mode.',
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote,
    };
  }
  if (requestedMode === 'extreme') {
    return {
      level:
        ambiguity.kind === 'genuine_contradiction'
          ? 'clarification_required'
          : 'detailed',
      mappedEngineMode: 'extreme',
      reason: 'User/runtime configured Extreme (Detailed) enhancement mode.',
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote,
    };
  }
  if (requestedMode === 'detailed') {
    return {
      level:
        ambiguity.kind === 'genuine_contradiction' ||
        ambiguity.kind === 'missing_information'
          ? 'clarification_required'
          : 'detailed',
      mappedEngineMode: 'detailed',
      reason: 'User/runtime configured Detailed enhancement mode.',
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote,
    };
  }

  // Automatic ('auto') decision:
  // Level 4: Genuine contradiction or critically vague missing info
  if (
    ambiguity.kind === 'genuine_contradiction' ||
    ambiguity.kind === 'missing_information'
  ) {
    return {
      level: 'clarification_required',
      mappedEngineMode: 'detailed',
      reason:
        ambiguity.kind === 'genuine_contradiction'
          ? 'Genuine conflicting instructions require clarification rather than guessing.'
          : 'Essential target or scope details are missing.',
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote,
    };
  }

  const wordCount = ir.rawInput.trim().split(/\s+/).filter(Boolean).length;
  const secondaryCount = ir.extractedIntent.secondaryObjectives.length;
  const hasExplicitAction = /\b(?:change|rename|set|update|color|colour|move|hide|show|remove|toggle|fix|add|build|refactor|optimize)\b/i.test(
    ir.rawInput
  );
  const inputSlop = slopScore?.inputScore ?? 50;

  // Level 3: Detailed for multi-requirement or complex architectural builds
  if (
    secondaryCount >= 2 ||
    wordCount >= 18 ||
    ir.extractedIntent.constraints.length >= 2 ||
    /\b(?:dashboard|architecture|authentication|export\s+functionality|full[- ]stack|pipeline|system)\b/i.test(
      ir.rawInput
    )
  ) {
    return {
      level: 'detailed',
      mappedEngineMode: 'detailed',
      reason:
        'Multi-requirement or complex engineering request; structured breakdown selected.',
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote,
    };
  }

  // Level 1: Minimal for clear, concrete, low-risk edits
  const hasClearExplicitTarget =
    hasProjectTargets ||
    /\b(?:button|colour|color|label|text|font|padding|margin|title|typo|icon)\b/i.test(
      ir.rawInput
    );
  const isClearTargetedEdit =
    wordCount <= 12 &&
    secondaryCount === 0 &&
    hasExplicitAction &&
    !ir.emotionalContext.profanityDetected &&
    ir.taskClassification.primary !== 'debugging' &&
    ir.taskClassification.primary !== 'bugfix' &&
    ir.taskClassification.primary !== 'security' &&
    ((!ir.zeroContextActive && inputSlop <= 42) || hasClearExplicitTarget);

  if (isClearTargetedEdit) {
    return {
      level: 'minimal',
      mappedEngineMode: 'quick',
      reason: 'Clear, specific instruction; minimal enhancement avoids bloat.',
      ambiguityKind: ambiguity.kind,
      clarifyingQuestions: ambiguity.clarifyingQuestions,
      tradeoffNote: ambiguity.tradeoffNote,
    };
  }

  // Level 2: Focused for standard bug reports, UI work, optimization, or informal prompts
  return {
    level: 'focused',
    mappedEngineMode: 'detailed',
    reason:
      'Focused enhancement selected for standard development, debugging, or informal task.',
    ambiguityKind: ambiguity.kind,
    clarifyingQuestions: ambiguity.clarifyingQuestions,
    tradeoffNote: ambiguity.tradeoffNote,
  };
}
