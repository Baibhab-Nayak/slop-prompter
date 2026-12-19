import type { ExtractedIntent, InjectedContext } from '../core/types';
import { TECHNICAL_KEYWORDS } from '../dictionaries/techStack';
import type { NormalizedResult } from './01-inputNormalizer';
import type { SlangRecognitionResult } from './01b-slangRecognizer';
import type { ProfanityInterpretationResult } from './01c-profanityInterpreter';

export interface IntentExtractionOutput {
  extractedIntent: ExtractedIntent;
  targets: string[];
  hasExplicitAction: boolean;
}

const CONSTRAINT_REGEX =
  /\b(without\s+[^,.;\n]+|don't\s+[^,.;\n]+|do\s+not\s+[^,.;\n]+|never\s+[^,.;\n]+|no\s+(?:new|external|breaking)\s+[^,.;\n]+|keep\s+[^,.;\n]+?\s+working|preserve\s+[^,.;\n]+|must\s+(?:not\s+)?[^,.;\n]+)\b/gi;

const EXISTING_REF_REGEX =
  /\b(existing\s+[a-zA-Z0-9_-]+(?:\s+[a-zA-Z0-9_-]+)?|current\s+[a-zA-Z0-9_-]+(?:\s+[a-zA-Z0-9_-]+)?|working\s+[a-zA-Z0-9_-]+)\b/gi;

const OUTCOME_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\bmore\s+professional\b/i,
    label: 'Professional, polished visual presentation',
  },
  {
    pattern: /\b(?:expensive|high[- ]craft)\b/i,
    label: 'Refined, high-craft visual design with strong hierarchy and spacing',
  },
  {
    pattern: /\b(?:insane|fire|sick|goated)\b/i,
    label: 'Standout visual polish and high-quality execution',
  },
  {
    pattern: /\bfast\s+and\s+responsive\b|\bsnappy\b/i,
    label: 'Fast, responsive interaction without visible lag',
  },
  {
    pattern: /\bresponsive\b|\bon\s+mobile\b/i,
    label: 'Clean responsive layout across desktop and mobile viewports',
  },
  {
    pattern: /\bclean(?:er)?\b/i,
    label: 'Clean, uncluttered structure and visual clarity',
  },
  {
    pattern: /\bstabilit|\breliab|\bstop\s+crashing|\bkeep\s+getting\s+logged\s+out/i,
    label: 'Stable, predictable runtime behaviour without unexpected failures',
  },
  {
    pattern: /\bperformance\b|\blatency\b|\bcpu\s+spikes|\blag/i,
    label: 'Reduced latency and resource overhead under load',
  },
];

function capitalizeFirst(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function uniqueStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function stripConversationalFillers(text: string): string {
  return text
    .replace(/^(?:hey|hi|yo|bro|bruh|ngl|tbh|fr|ok\s+so\s+basically|ok\s+so|so)\b[,\s]*/gi, '')
    .replace(/\b(?:bro|bruh|ngl|tbh)\b[,\s]*/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function refineClauseToObjective(
  clause: string,
  slang?: SlangRecognitionResult
): string {
  const trimmed = stripConversationalFillers(clause)
    .replace(/^(?:but|yet|however|then)\s+/i, '')
    .replace(/^(please|kindly|can you|could you|i need you to|i want to|help me|just)\s+/i, '')
    .replace(/[.!?]+$/g, '')
    .trim();

  if (!trimmed) return '';

  if (slang?.isPurePraiseStatement) {
    return `Preserve and build upon the existing praised behaviour (${trimmed})`;
  }

  if (/^make\s+(?:my\s+|the\s+|this\s+)?website\s+look\s+(?:more\s+)?professional$/i.test(trimmed)) {
    return 'Improve the website visual design and layout for a more professional appearance';
  }
  const insaneDesignMatch = trimmed.match(
    /^make\s+(?:my\s+|the\s+|this\s+)?(website|site|ui|interface|design)\s+look\s+(?:absolutely\s+)?(?:insane|fire|sick|goated|expensive|exceptionally\s+cool)$/i
  );
  if (insaneDesignMatch) {
    const noun = /website|site/i.test(insaneDesignMatch[1]) ? 'website' : 'interface';
    return `Significantly elevate the visual quality, layout polish, and design craft of the ${noun}`;
  }
  if (/^(?:inspect\s+and\s+fix\s+this\s+design|fix\s+(?:this\s+)?design)$/i.test(trimmed)) {
    return 'Inspect and fix visual, layout, and usability defects in the design';
  }
  if (/^add\s+animations?$/i.test(trimmed)) {
    return 'Add smooth, purposeful UI animations';
  }
  if (/^fix\s+(?:the\s+)?(auth|authentication)$/i.test(trimmed)) {
    return 'Diagnose and fix authentication behaviour';
  }
  if (/^make\s+(?:it|this)\s+better$/i.test(trimmed)) {
    return 'Improve the quality, structure, and usability of the target code or interface';
  }
  if (/^make\s+(?:it|this)\s+faster$/i.test(trimmed)) {
    return 'Identify bottlenecks and improve speed/performance of the target workflow';
  }

  return capitalizeFirst(trimmed);
}

function splitClauses(text: string): string[] {
  return text
    .split(/(?:\n+|;\s*|\.\s+|\s+and\s+also\s+|\s+and\s+then\s+|\s+also\s+|\s+plus\s+|,\s+(?:and\s+)?|\s+and\s+)/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function extractIntent(
  normalized: NormalizedResult,
  injectedContext?: InjectedContext,
  slang?: SlangRecognitionResult,
  profanity?: ProfanityInterpretationResult
): IntentExtractionOutput {
  // Prefer contextually resolved text from ProfanityInterpreter when available
  const workingSource =
    profanity?.contextuallyResolvedText ?? normalized.cleanWorkingText;

  // Apply slang replacements for shorthand/broken tokens cleanly on working text
  const working = stripConversationalFillers(workingSource);

  // 1. Extract constraints directly + merge contextual profanity constraints
  const rawConstraints = working.match(CONSTRAINT_REGEX) ?? [];
  const formattedConstraints = rawConstraints.map((c) => {
    const clean = c
      .trim()
      .replace(
        /\s+just\s+(?:fix|update|change|improve|refactor|make|add|do|focus|work|keep|leave)\b.*$/i,
        ''
      )
      .trim();
    if (/^without\s+/i.test(clean)) {
      return `Avoid ${clean.replace(/^without\s+/i, '')}`;
    }
    if (/^don't\s+/i.test(clean) || /^do\s+not\s+/i.test(clean)) {
      return `Do not ${clean.replace(/^(?:don't|do\s+not)\s+/i, '')}`;
    }
    if (/^keep\s+/i.test(clean)) {
      return `Preserve ${clean.replace(/^keep\s+/i, '')}`;
    }
    return capitalizeFirst(clean);
  });

  if (profanity?.extractedConstraints.length) {
    formattedConstraints.push(...profanity.extractedConstraints);
  }
  if (injectedContext?.constraints.length) {
    formattedConstraints.push(...injectedContext.constraints);
  }

  // 2. Extract existing functionality references
  const existingRefs = uniqueStrings([
    ...(working.match(EXISTING_REF_REGEX) ?? []),
  ]);

  // 3. Extract desired outcomes
  const desiredOutcomes: string[] = [];
  if (!slang?.isPurePraiseStatement) {
    for (const entry of OUTCOME_PATTERNS) {
      if (entry.pattern.test(working) || entry.pattern.test(normalized.normalizedText)) {
        desiredOutcomes.push(entry.label);
      }
    }
  }

  // 4. Extract technical keywords and targets
  const technicalKeywords: string[] = [];
  const tokens = working
    .toLowerCase()
    .split(/[^a-z0-9.+_-]+/)
    .filter(Boolean);
  for (const tok of tokens) {
    if (TECHNICAL_KEYWORDS.has(tok)) {
      technicalKeywords.push(tok);
    }
  }
  for (const preserved of Object.values(normalized.preservedTokens)) {
    if (!preserved.startsWith('```') && !/[/.]/.test(preserved)) {
      technicalKeywords.push(preserved.replace(/^`|`$/g, ''));
    }
  }
  if (injectedContext?.techStack.length) {
    technicalKeywords.push(...injectedContext.techStack);
  }

  const targets = uniqueStrings([
    ...(injectedContext?.targetFiles ?? []),
    ...Object.values(normalized.preservedTokens).filter((val) =>
      /[/.]/.test(val)
    ),
    ...(profanity?.inferredTargets ?? []),
    ...normalized.painTargets,
  ]);

  // 5. Split clauses into primary + secondary objectives while stripping trailing/leading negative clauses
  const objectiveFriendlyText = working
    .replace(/\bbut\s+(?:keep|don't|do\s+not|without)\s+[^.;\n]+/gi, '')
    .replace(/\bwithout\s+[^,.;\n]+/gi, '')
    .replace(/\bdon't\s+(?:touch|change|break|modify)\s+[^,.;\n]+?(?=\s+just\b|[.;,\n]|$)/gi, '');

  const rawClauses = splitClauses(objectiveFriendlyText)
    .map((c) => c.trim())
    .filter(
      (c) =>
        c.length > 2 &&
        !/^(?:honestly|candidly|to be honest|with an unknown root cause|as a high priority|please|idk)$/i.test(
          c
        )
    );

  const refinedObjectives = uniqueStrings(
    rawClauses
      .map((clause) => refineClauseToObjective(clause, slang))
      .filter((c) => c.length > 0)
  );

  // Prioritize actionable fix/build clauses over pure status complaints like "this code is broken"
  const actionableFirst = [...refinedObjectives].sort((a, b) => {
    const aAction = /\b(fix|diagnose|improve|add|build|create|refactor|optimize|elevate|inspect|update|write|design)\b/i.test(a)
      ? 0
      : 1;
    const bAction = /\b(fix|diagnose|improve|add|build|create|refactor|optimize|elevate|inspect|update|write|design)\b/i.test(b)
      ? 0
      : 1;
    return aAction - bAction;
  });

  const primaryObjective =
    actionableFirst[0] ??
    capitalizeFirst(normalized.normalizedText.slice(0, 140));
  const secondaryObjectives = actionableFirst.slice(1);

  const explicitRequirements = uniqueStrings([
    primaryObjective,
    ...secondaryObjectives,
  ]);

  const requestedChanges = uniqueStrings(
    actionableFirst.filter((item) =>
      /\b(add|fix|improve|update|refactor|optimize|remove|build|create|implement|design|diagnose|redesign|document|test|write|elevate|inspect)\b/i.test(
        item
      )
    )
  );

  const hasExplicitAction = requestedChanges.length > 0;

  return {
    extractedIntent: {
      primaryObjective,
      secondaryObjectives,
      explicitRequirements,
      constraints: uniqueStrings(formattedConstraints),
      desiredOutcomes: uniqueStrings(desiredOutcomes),
      existingFunctionalityRefs: existingRefs,
      technicalKeywords: uniqueStrings(technicalKeywords),
      requestedChanges:
        requestedChanges.length > 0 ? requestedChanges : [primaryObjective],
    },
    targets,
    hasExplicitAction,
  };
}
