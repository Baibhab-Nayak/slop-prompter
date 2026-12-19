import {
  PROFANITY_WORDS,
  SAFE_TYPO_MAP,
  SLANG_EXPANSIONS,
} from '../dictionaries/slang';
import { TECHNICAL_KEYWORDS } from '../dictionaries/techStack';

export interface NormalizedResult {
  rawInput: string;
  normalizedText: string;
  cleanWorkingText: string;
  preservedTokens: Record<string, string>;
  typoCorrections: Array<{ original: string; corrected: string }>;
  slopTranslations: Array<{ original: string; interpreted: string }>;
  profanityCount: number;
  urgencySignal: 'low' | 'normal' | 'high' | 'critical';
  punctuationIntensity: number;
  painTargets: string[];
}

const PROTECTED_PATTERNS = [
  /```[\s\S]*?```/g,
  /`[^`\n]+`/g,
  /https?:\/\/[^\s)]+/gi,
  /(?:[a-zA-Z0-9_.-]+\/)+[a-zA-Z0-9_.-]+(?:\.[a-zA-Z0-9]+)?/g,
  /\b[a-zA-Z0-9_-]+\.(?:ts|tsx|js|jsx|py|rs|go|css|html|json|md|sql|yaml|yml|toml|c|cpp|h)\b/gi,
];

function restorePreserved(
  text: string,
  preservedTokens: Record<string, string>
): string {
  let out = text;
  for (const [token, original] of Object.entries(preservedTokens)) {
    out = out.split(token).join(original);
  }
  return out;
}

export function normalizeInput(rawInput: string): NormalizedResult {
  const preservedTokens: Record<string, string> = {};
  let tokenIndex = 0;
  let masked = rawInput;

  for (const pattern of PROTECTED_PATTERNS) {
    masked = masked.replace(pattern, (match) => {
      const placeholder = `__TOK_${tokenIndex++}__`;
      preservedTokens[placeholder] = match;
      return placeholder;
    });
  }

  // Measure punctuation intensity before collapsing
  const exclMatches = masked.match(/!+/g) ?? [];
  const questMatches = masked.match(/\?+/g) ?? [];
  const punctuationIntensity =
    exclMatches.reduce((acc, m) => acc + m.length, 0) +
    questMatches.reduce((acc, m) => acc + m.length, 0);

  // Normalize typography & whitespace safely
  masked = masked
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\r\n/g, '\n')
    .replace(/!{2,}/g, '!')
    .replace(/\?{2,}/g, '?')
    .replace(/\.{4,}/g, '...')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const typoCorrections: Array<{ original: string; corrected: string }> = [];
  const slopTranslations: Array<{ original: string; interpreted: string }> = [];
  let profanityCount = 0;
  let highUrgencyHits = 0;
  let criticalUrgencyHits = 0;
  const painTargets: string[] = [];

  // Process word tokens while preserving punctuation and __TOK_n__ placeholders
  const words = masked.split(/(\s+)/);
  const cleanTokens: string[] = [];
  const normalizedTokens: string[] = [];

  for (const part of words) {
    if (/^\s+$/.test(part) || part.includes('__TOK_')) {
      cleanTokens.push(part);
      normalizedTokens.push(part);
      continue;
    }

    const match = part.match(/^([^a-zA-Z0-9']*)([a-zA-Z0-9']+)([^a-zA-Z0-9']*)$/);
    if (!match) {
      cleanTokens.push(part);
      normalizedTokens.push(part);
      continue;
    }

    const [, prefix, core, suffix] = match;
    const lower = core.toLowerCase();

    // Preserve technical keywords as-is
    if (TECHNICAL_KEYWORDS.has(lower)) {
      cleanTokens.push(part);
      normalizedTokens.push(part);
      continue;
    }

    if (lower === 'prod' || lower === 'production') {
      criticalUrgencyHits += 1;
    }
    if (lower === 'asap' || lower === 'urgent' || lower === 'immediately') {
      highUrgencyHits += 1;
    }

    // Track profanity cleanly without letting filler words pollute objectives
    if (PROFANITY_WORDS.has(lower)) {
      profanityCount += 1;
      normalizedTokens.push(part);
      // Drop pure filler profanity from cleanWorkingText unless it ends a sentence
      if (suffix) {
        cleanTokens.push(suffix);
      }
      continue;
    }

    // Safe spelling correction
    let currentCore = core;
    if (SAFE_TYPO_MAP[lower]) {
      const corrected = SAFE_TYPO_MAP[lower];
      typoCorrections.push({ original: core, corrected });
      currentCore = corrected;
    }

    const currentLower = currentCore.toLowerCase();
    normalizedTokens.push(`${prefix}${currentCore}${suffix}`);

    // Slang expansion into working text for downstream intent extraction
    const slang = SLANG_EXPANSIONS[currentLower];
    if (slang) {
      slopTranslations.push({ original: core, interpreted: slang.meaning });
      const expanded = slang.keepInNormalized ? currentCore : slang.meaning;
      cleanTokens.push(`${prefix}${expanded}${suffix}`);
    } else {
      cleanTokens.push(`${prefix}${currentCore}${suffix}`);
    }
  }

  const normalizedText = restorePreserved(
    normalizedTokens.join('').replace(/[ \t]+/g, ' ').trim(),
    preservedTokens
  );

  const cleanWorkingText = restorePreserved(
    cleanTokens
      .join('')
      .replace(/[ \t]+/g, ' ')
      .replace(/\s+([,.!?;:])/g, '$1')
      .trim(),
    preservedTokens
  );

  // Extract immediate pain targets near error/broken indicators
  const lowerWorking = cleanWorkingText.toLowerCase();
  if (/\b(auth|authentication|login|session)\b/.test(lowerWorking)) {
    painTargets.push('authentication');
  }
  if (/\b(db|database|sql|query)\b/.test(lowerWorking)) {
    painTargets.push('database');
  }
  if (/\b(ui|layout|mobile|card|cards|css)\b/.test(lowerWorking)) {
    painTargets.push('ui/layout');
  }

  let urgencySignal: 'low' | 'normal' | 'high' | 'critical' = 'normal';
  if (criticalUrgencyHits > 0 && (profanityCount > 0 || highUrgencyHits > 0)) {
    urgencySignal = 'critical';
  } else if (highUrgencyHits > 0 || profanityCount >= 2 || punctuationIntensity >= 4) {
    urgencySignal = 'high';
  }

  return {
    rawInput,
    normalizedText,
    cleanWorkingText: cleanWorkingText || normalizedText,
    preservedTokens,
    typoCorrections,
    slopTranslations,
    profanityCount,
    urgencySignal,
    punctuationIntensity,
    painTargets,
  };
}
