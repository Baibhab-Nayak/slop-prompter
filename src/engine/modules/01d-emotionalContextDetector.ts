import type { ChangeIntensity, EmotionalTone } from '../core/types';
import { TECHNICAL_KEYWORDS } from '../dictionaries/techStack';
import type { NormalizedResult } from './01-inputNormalizer';
import type { SlangRecognitionResult } from './01b-slangRecognizer';
import type { ProfanityInterpretationResult } from './01c-profanityInterpreter';

export interface EmotionalContextResult {
  emotionalTone: EmotionalTone;
  frustrationLevel: number;
  urgencyLevel: number;
  emphasisLevel: number;
  changeIntensity: ChangeIntensity;
  isUrgentFixLocalized: boolean;
  capitalizationRatio: number;
}

const FRUSTRATION_WITHOUT_PROFANITY_PATTERNS: RegExp[] = [
  /\bkeeps?\s+(?:failing|crashing|breaking|logging\s+out|hanging)\b/i,
  /\bnothing\s+works\b/i,
  /\bstill\s+(?:broken|failing|not\s+working)\b/i,
  /\bi(?:'ve|\s+have)\s+tried\s+everything\b/i,
  /\blosing\s+my\s+mind\b/i,
  /\bwhy\s+(?:does|won't|is)\s+(?:this|it)\b/i,
  /\bfor\s+hours\b/i,
];

const CONSERVATIVE_INTENSITY_REGEX =
  /\b(?:slightly|subtle|subtly|minor|small|tiny|little|tweak|lowkey|conservative|minimal)\b/i;

const BROAD_INTENSITY_REGEX =
  /\b(?:completely\s+redesign|full\s+redesign|overhaul|rethink|every\s+page|across\s+the\s+app)\b/i;

const AMBITIOUS_INTENSITY_REGEX =
  /\b(?:best\s+looking|world[- ]class|absolutely\s+insane|expensive|next\s+level|mind[- ]blowing|insane|fire|goated|cool\s+as\s+(?:fuck|hell)|crazy\s+(?:shit|project))\b/i;

function computeNonTechCapsRatio(rawInput: string): number {
  const words = rawInput
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w.length >= 2);
  if (words.length === 0) return 0;

  let capsWords = 0;
  let eligibleWords = 0;

  for (const w of words) {
    const lower = w.toLowerCase();
    if (
      TECHNICAL_KEYWORDS.has(lower) ||
      ['ui', 'ux', 'api', 'sql', 'db', 'asap', 'id', 'url', 'http', 'https'].includes(
        lower
      )
    ) {
      continue;
    }
    eligibleWords += 1;
    if (w === w.toUpperCase() && /[A-Z]/.test(w)) {
      capsWords += 1;
    }
  }

  if (eligibleWords === 0) return 0;
  return Number((capsWords / eligibleWords).toFixed(2));
}

export function detectEmotionalContext(
  normalized: NormalizedResult,
  slang: SlangRecognitionResult,
  profanity: ProfanityInterpretationResult
): EmotionalContextResult {
  const text = normalized.normalizedText;
  const lower = text.toLowerCase();

  const capitalizationRatio = computeNonTechCapsRatio(normalized.rawInput);
  const highCaps = capitalizationRatio >= 0.45;

  const hasUrgencyWords =
    /\b(?:now|asap|immediately|urgent|urgently|right\s+now|prod\s+is\s+down|production\s+down)\b/i.test(
      lower
    ) || slang.hasUrgencySlang;

  const hasFrustrationPhrasing = FRUSTRATION_WITHOUT_PROFANITY_PATTERNS.some(
    (p) => p.test(lower)
  );

  const hasFailureSignal =
    /\b(?:broken|broke|crash|crashed|crashing|error|fail|failing|doesn't\s+work|not\s+working|wtf)\b/i.test(
      lower
    ) || slang.hasBrokenSlang;

  const hasPositiveSignal =
    profanity.polarity === 'positive' ||
    slang.isPurePraiseStatement ||
    (!hasFailureSignal &&
      !profanity.sarcasmDetected &&
      /\b(?:cool|awesome|fire|sick|insane|goated|expensive|amazing|love)\b/i.test(
        lower
      ));

  // Frustration score (separates anger/dysfunction from positive caps/profanity)
  let frustrationLevel = profanity.frustrationScore;
  if (hasFrustrationPhrasing) {
    frustrationLevel = Math.max(frustrationLevel, 0.55);
  }
  if (highCaps && hasFailureSignal && !hasPositiveSignal) {
    frustrationLevel = Math.min(1, frustrationLevel + 0.3);
  }
  if (normalized.punctuationIntensity >= 3 && hasFailureSignal) {
    frustrationLevel = Math.min(1, frustrationLevel + 0.15);
  }
  if (hasPositiveSignal && !hasFailureSignal && !profanity.sarcasmDetected) {
    frustrationLevel = 0;
  }
  frustrationLevel = Number(Math.min(1, frustrationLevel).toFixed(2));

  // Urgency score
  let urgencyLevel = 0.15;
  if (normalized.urgencySignal === 'critical') urgencyLevel = 0.95;
  else if (normalized.urgencySignal === 'high') urgencyLevel = 0.72;
  if (hasUrgencyWords) urgencyLevel = Math.max(urgencyLevel, 0.8);
  if (highCaps && hasUrgencyWords) urgencyLevel = Math.min(1, urgencyLevel + 0.15);
  urgencyLevel = Number(Math.min(1, urgencyLevel).toFixed(2));

  // Emphasis score
  let emphasisLevel = 0.15;
  if (highCaps) emphasisLevel += 0.35;
  if (normalized.punctuationIntensity >= 2) emphasisLevel += 0.15;
  if (slang.hasEmphasisSlang) emphasisLevel += 0.25;
  if (/\b(?:absolutely|extremely|super|really|very|best)\b/i.test(lower)) {
    emphasisLevel += 0.2;
  }
  emphasisLevel = Math.min(1, emphasisLevel + profanity.emphasisBoost * 0.4);
  emphasisLevel = Number(emphasisLevel.toFixed(2));

  // Classify EmotionalTone across the 5 canonical categories
  let emotionalTone: EmotionalTone = 'Neutral';
  if (urgencyLevel >= 0.75 && !hasPositiveSignal) {
    emotionalTone = 'Urgent';
  } else if (frustrationLevel >= 0.4 || profanity.sarcasmDetected) {
    emotionalTone = 'Frustrated';
  } else if (hasPositiveSignal && (emphasisLevel >= 0.45 || slang.isPurePraiseStatement)) {
    emotionalTone = slang.isPurePraiseStatement ? 'Excited' : 'Highly Emphatic';
  } else if (emphasisLevel >= 0.5 || highCaps) {
    emotionalTone = 'Highly Emphatic';
  } else if (hasPositiveSignal) {
    emotionalTone = 'Excited';
  }

  // Separate Change Intensity from emotion & urgency!
  let changeIntensity: ChangeIntensity = 'moderate';
  if (
    CONSERVATIVE_INTENSITY_REGEX.test(lower) ||
    slang.hasConservativeModifier ||
    profanity.scopeHint === 'localized'
  ) {
    changeIntensity = 'conservative';
  } else if (
    AMBITIOUS_INTENSITY_REGEX.test(lower) ||
    slang.hasAmbitiousSlang ||
    profanity.ambitiousCreationDetected
  ) {
    changeIntensity = 'ambitious';
  } else if (BROAD_INTENSITY_REGEX.test(lower) || profanity.scopeHint === 'broad') {
    changeIntensity = 'broad';
  }

  // Urgent bug fixes like "FIX THIS SHIT NOW" prioritize the fix without expanding scope
  const isUrgentFixCommand =
    /\bfix\b/i.test(lower) && (hasUrgencyWords || profanity.detectedProfanity.length > 0);
  const isUrgentFixLocalized =
    (hasFailureSignal || isUrgentFixCommand) &&
    (urgencyLevel >= 0.7 || frustrationLevel >= 0.4);
  if (isUrgentFixLocalized && changeIntensity === 'moderate') {
    changeIntensity = 'conservative';
  }

  return {
    emotionalTone,
    frustrationLevel,
    urgencyLevel,
    emphasisLevel,
    changeIntensity,
    isUrgentFixLocalized,
    capitalizationRatio,
  };
}
