import type { TaskCategory } from '../core/types';
import {
  POSITIVE_PROFANITY_PHRASES,
  PROFANITY_LEXICON,
  SARCASM_PATTERNS,
  type ProfanityPolarity,
} from '../dictionaries/profanity';
import type { NormalizedResult } from './01-inputNormalizer';

export interface ProfanityInterpretationResult {
  detectedProfanity: string[];
  polarity: ProfanityPolarity | 'mixed';
  sarcasmDetected: boolean;
  frustrationScore: number; // 0 - 1
  emphasisBoost: number;    // 0 - 1
  extractedConstraints: string[];
  inferredTargets: string[];
  taskHints: TaskCategory[];
  scopeHint: 'localized' | 'broad' | 'ambitious_unscoped' | 'unspecified';
  ambitiousCreationDetected: boolean;
  /** Cleaned text where profanity placeholders/targets (e.g. "this shit") resolve to concrete nouns */
  contextuallyResolvedText: string;
}

const PRESERVE_PROFANITY_PATTERNS: Array<{
  regex: RegExp;
  buildConstraint: (match: RegExpMatchArray) => string;
}> = [
  {
    regex: /\bdon't\s+(?:touch|break|change|modify|mess\s+with)\s+(?:the\s+)?(?:fucking\s+|damn\s+|shitty\s+)?([a-zA-Z0-9_-]+(?:\s+(?!just\b|only\b|and\b|but\b|or\b|then\b|please\b|simply\b)[a-zA-Z0-9_-]+)?)/i,
    buildConstraint: (m) => `Do not modify or break ${m[1].trim()}`,
  },
  {
    regex: /\bdon't\s+(?:change|touch|break|remove)\s+(?:that|this)\s+(?:shit|crap)\b/i,
    buildConstraint: () => 'Preserve the referenced component or existing behaviour',
  },
  {
    regex: /\bwithout\s+(?:destroying|wrecking|breaking|touching)\s+(?:the\s+)?(?:fucking\s+)?([^,.;\n]+)/i,
    buildConstraint: (m) => `Preserve ${m[1].trim()} and avoid breaking unrelated functionality`,
  },
];

export function interpretProfanity(
  normalized: NormalizedResult
): ProfanityInterpretationResult {
  const text = normalized.normalizedText;
  const lower = text.toLowerCase();
  const tokens = lower.split(/[^a-z0-9']+/).filter(Boolean);

  const detectedSet = new Set<string>();
  let totalWeight = 0;
  let positiveMatches = 0;
  let negativeMatches = 0;

  for (const tok of tokens) {
    const entry = PROFANITY_LEXICON[tok];
    if (!entry) continue;
    detectedSet.add(entry.term);
    totalWeight += entry.baseWeight;
    if (entry.defaultPolarity === 'positive') positiveMatches += 1;
    if (entry.defaultPolarity === 'negative') negativeMatches += 1;
  }

  const sarcasmDetected = SARCASM_PATTERNS.some((p) => p.test(text));
  const hasPositivePhrase =
    !sarcasmDetected && POSITIVE_PROFANITY_PHRASES.some((p) => p.test(text));

  if (hasPositivePhrase) {
    positiveMatches += 2;
  }
  if (sarcasmDetected) {
    negativeMatches += 2;
  }

  // Contextual constraints from profanity-containing preservation clauses
  const extractedConstraints: string[] = [];
  for (const rule of PRESERVE_PROFANITY_PATTERNS) {
    const match = text.match(rule.regex);
    if (match) {
      extractedConstraints.push(rule.buildConstraint(match));
    }
  }

  // Contextual target & task hints
  const inferredTargets: string[] = [];
  const taskHints: TaskCategory[] = [];
  let scopeHint: ProfanityInterpretationResult['scopeHint'] = 'unspecified';
  let ambitiousCreationDetected = false;

  // e.g. "THIS FUCKING BUTTON DOESN'T WORK"
  const adjTargetMatch = text.match(
    /\b(?:this|the|that|my)\s+(?:fucking|damn|shitty|crappy)\s+([a-zA-Z0-9_-]+)/i
  );
  if (adjTargetMatch) {
    const targetWord = adjTargetMatch[1].toLowerCase();
    if (!['shit', 'crap', 'thing', 'stuff'].includes(targetWord)) {
      inferredTargets.push(targetWord);
    }
  }

  // Bug / dysfunction context: "this code is shit, fix it" / "wtf is this design fix this shit"
  const hasFailureVerb =
    /\b(?:doesn't\s+work|not\s+working|broken|broke|crash|crashed|crashing|fix|error|fail|failing|wtf)\b/i.test(
      lower
    );

  if (hasFailureVerb && detectedSet.size > 0) {
    negativeMatches += 1;
    if (/\b(design|ui|ux|layout|css|interface|look|website)\b/i.test(lower)) {
      taskHints.push('ui_ux');
    } else {
      taskHints.push('debugging');
    }
    if (inferredTargets.length > 0 || /\bbutton|just\s+fix\b/i.test(lower)) {
      scopeHint = 'localized';
    }
  }

  // "make this shit look professional" / "cool as fuck"
  if (
    /\bmake\s+(?:this|that)\s+(?:shit|crap)\s+look\s+/i.test(lower) ||
    /\blook\s+(?:cool|sick|insane|fire|professional)\s+as\s+(?:fuck|hell)\b/i.test(
      lower
    )
  ) {
    if (/\b(?:website|site|webpage)\b/i.test(lower)) {
      taskHints.push('website_development');
    }
    taskHints.push('ui_ux');
    scopeHint = 'broad';
  }

  // "build some crazy shit" / "build some wild shit"
  if (
    /\b(?:build|create|make)\s+(?:some\s+)?(?:crazy|wild|insane|cool|sick)\s+(?:shit|stuff)\b/i.test(
      lower
    )
  ) {
    ambitiousCreationDetected = true;
    taskHints.push('feature_implementation');
    scopeHint = 'ambitious_unscoped';
  }

  // "just fix the frontend" / "don't touch the fucking backend"
  if (/\bjust\s+fix\s+(?:the\s+)?frontend\b/i.test(lower)) {
    inferredTargets.push('frontend');
    scopeHint = 'localized';
  }

  // Resolve profanity expressions contextually into clean working text
  let contextuallyResolvedText = text;
  contextuallyResolvedText = contextuallyResolvedText
    // "make this shit look professional" -> "make this project interface look professional"
    .replace(
      /\bmake\s+(?:this|that)\s+(?:shit|crap)\s+look\b/gi,
      'make this interface look'
    )
    // "build some crazy shit" -> "build an ambitious and distinctive project"
    .replace(
      /\b(build|create|make)\s+(?:some\s+)?(crazy|wild|insane|cool|sick)\s+(?:shit|stuff)\b/gi,
      '$1 an ambitious $2 project'
    )
    // "this code is shit" -> "this code is broken"
    .replace(/\b(is|looks|feels)\s+(?:shit|shitty|crappy|trash|ass)\b/gi, '$1 broken or low quality')
    // "fix this shit" -> "fix this issue"
    .replace(/\bfix\s+(?:this|that)\s+(?:shit|crap)\b/gi, 'fix this issue')
    // "cool as fuck" / "sick as hell" -> "exceptionally cool/sick"
    .replace(
      /\b(cool|sick|clean|fast|good|great|insane|fire|awesome|nice)\s+as\s+(?:fuck|hell|shit)\b/gi,
      'exceptionally $1'
    )
    // "don't change that shit" -> "don't change that component"
    .replace(/\b(don't|do\s+not)\s+(change|touch|break|remove)\s+(?:that|this)\s+(?:shit|crap)\b/gi, '$1 $2 the referenced component')
    // "wtf is this design" -> "inspect issues in this design" (avoid splitting on "and")
    .replace(/\bwtf\s+is\s+(?:this|that)\s+/gi, 'inspect issues in this ')
    // Remove standalone adjectival / filler profanity ("fucking", "damn", "fuck", "shit") cleanly
    .replace(
      /\b(?:fucking|fucked|fucker|fuck|shit|shitty|bullshit|bs|damn|dammit|crap|crappy|asshole|stfu|bitch|bastard)\b/gi,
      ''
    )
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();

  // Compute polarity
  let polarity: ProfanityInterpretationResult['polarity'] = 'neutral';
  if (positiveMatches > 0 && negativeMatches === 0) {
    polarity = 'positive';
  } else if (negativeMatches > 0 && positiveMatches === 0) {
    polarity = 'negative';
  } else if (positiveMatches > 0 && negativeMatches > 0) {
    polarity = 'mixed';
  } else if (detectedSet.size > 0) {
    polarity = 'emphatic';
  }

  const frustrationScore =
    polarity === 'positive'
      ? 0
      : Number(
          Math.min(
            1,
            (negativeMatches > 0 ? 0.35 : 0) + totalWeight * 0.35
          ).toFixed(2)
        );

  const emphasisBoost = Number(
    Math.min(1, detectedSet.size * 0.25 + (hasPositivePhrase ? 0.35 : 0)).toFixed(2)
  );

  return {
    detectedProfanity: Array.from(detectedSet),
    polarity,
    sarcasmDetected,
    frustrationScore,
    emphasisBoost,
    extractedConstraints,
    inferredTargets: Array.from(new Set(inferredTargets)),
    taskHints: Array.from(new Set(taskHints)),
    scopeHint,
    ambitiousCreationDetected,
    contextuallyResolvedText,
  };
}
