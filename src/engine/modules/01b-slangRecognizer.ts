import {
  CONTEXTUAL_SLANG_DICTIONARY,
  type SlangRole,
} from '../dictionaries/slang';
import type { NormalizedResult } from './01-inputNormalizer';

export interface SlangMatch {
  term: string;
  role: SlangRole;
  interpretedMeaning: string;
  context: 'imperative_goal' | 'declarative_praise' | 'failure_state' | 'modifier' | 'filler' | 'shorthand';
}

export interface SlangRecognitionResult {
  detectedSlang: string[];
  matches: SlangMatch[];
  isPurePraiseStatement: boolean;
  hasConservativeModifier: boolean;
  hasEmphasisSlang: boolean;
  hasAmbitiousSlang: boolean;
  hasBrokenSlang: boolean;
  hasUncertaintySlang: boolean;
  hasUrgencySlang: boolean;
}

const IMPERATIVE_LEAD_REGEX =
  /\b(?:make|build|create|design|turn|upgrade|keep|get)\b/i;
const FAILURE_CONTEXT_REGEX =
  /\b(?:crash|crashed|crashing|broken|broke|error|fail|failing|bug|issue|not\s+working|doesn't\s+work|going)\b/i;
const COPULA_PRAISE_REGEX =
  /\b(?:is|looks|feels|seems|runs|works)\s+(?:so\s+|lowkey\s+|highkey\s+|pretty\s+|super\s+|really\s+|absolutely\s+)?(fire|sick|insane|goated|cracked|wild|crazy|snappy)\b/i;

export function recognizeSlang(
  normalized: NormalizedResult
): SlangRecognitionResult {
  const text = normalized.normalizedText;
  const lower = text.toLowerCase();
  const strippedNounDesign = lower.replace(
    /\b(?:this|the|that|my|your|our|its)\s+design\b/gi,
    ''
  );
  const hasImperative = IMPERATIVE_LEAD_REGEX.test(strippedNounDesign);
  const hasFailure = FAILURE_CONTEXT_REGEX.test(lower);

  const tokens = lower.split(/[^a-z0-9']+/).filter(Boolean);
  const detectedSet = new Set<string>();
  const matches: SlangMatch[] = [];

  let hasConservativeModifier = false;
  let hasEmphasisSlang = false;
  let hasAmbitiousSlang = false;
  let hasBrokenSlang = false;
  let hasUncertaintySlang = false;
  let hasUrgencySlang = false;
  let praiseSignalCount = 0;

  for (const tok of tokens) {
    const entry = CONTEXTUAL_SLANG_DICTIONARY[tok];
    if (!entry) continue;

    detectedSet.add(entry.term);

    let context: SlangMatch['context'] = 'shorthand';
    let interpretedMeaning = entry.defaultMeaning;

    if (entry.role === 'filler') {
      context = 'filler';
    } else if (entry.role === 'conservative_modifier') {
      context = 'modifier';
      hasConservativeModifier = true;
    } else if (entry.role === 'emphasis') {
      context = 'modifier';
      hasEmphasisSlang = true;
    } else if (entry.role === 'urgency') {
      context = 'modifier';
      hasUrgencySlang = true;
    } else if (entry.role === 'uncertainty') {
      context = 'modifier';
      hasUncertaintySlang = true;
    } else if (entry.role === 'broken_or_bad') {
      context = 'failure_state';
      hasBrokenSlang = true;
    } else if (entry.role === 'quality_praise_or_goal') {
      const copulaMatch = COPULA_PRAISE_REGEX.exec(lower);
      const isDeclarativePraise =
        Boolean(copulaMatch && copulaMatch[1] === tok) &&
        !hasImperative &&
        !hasFailure;

      if (isDeclarativePraise && entry.declarativePraiseMeaning) {
        context = 'declarative_praise';
        interpretedMeaning = entry.declarativePraiseMeaning;
        praiseSignalCount += 1;
      } else if (hasFailure && entry.failureMeaning) {
        context = 'failure_state';
        interpretedMeaning = entry.failureMeaning;
        hasBrokenSlang = true;
      } else {
        context = 'imperative_goal';
        interpretedMeaning = entry.imperativeMeaning ?? entry.defaultMeaning;
        hasAmbitiousSlang = true;
      }
    }

    matches.push({
      term: entry.term,
      role: entry.role,
      interpretedMeaning,
      context,
    });
  }

  // Only pure praise when declarative praise exists and no fix/change/build request accompanies it
  const hasAnyActionVerb =
    /\b(?:fix|make|build|create|add|update|change|refactor|optimize|design|improve|remove|help|write|clean)\b/i.test(
      strippedNounDesign
    );
  const isPurePraiseStatement =
    praiseSignalCount > 0 && !hasAnyActionVerb && !hasBrokenSlang;

  return {
    detectedSlang: Array.from(detectedSet),
    matches,
    isPurePraiseStatement,
    hasConservativeModifier,
    hasEmphasisSlang,
    hasAmbitiousSlang,
    hasBrokenSlang,
    hasUncertaintySlang,
    hasUrgencySlang,
  };
}
