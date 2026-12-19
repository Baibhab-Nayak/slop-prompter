import type { SlopGrade, SlopScoreReport, UserConfig } from '../core/types';
import { VAGUE_TOKENS } from '../dictionaries/slang';
import type { NormalizedResult } from '../modules/01-inputNormalizer';
import type { IntentExtractionOutput } from '../modules/02-intentExtractor';

function gradeForScore(score: number): { grade: SlopGrade; label: string } {
  if (score >= 80) return { grade: 'PURE_SLOP', label: 'Pure Slop' };
  if (score >= 60) return { grade: 'CHAOTIC', label: 'Chaotic' };
  if (score >= 40) return { grade: 'ROUGH', label: 'Rough Draft' };
  if (score >= 20) return { grade: 'DECENT', label: 'Decent' };
  return { grade: 'CLEAN', label: 'Suspiciously Clean' };
}

/**
 * Deterministic heuristic Slop Score (0–100).
 * Higher scores indicate greater vagueness, slang/profanity noise, or missing structure.
 * Explicitly marked `isHeuristic: true`—not a scientific measurement.
 */
export function computeSlopScore(
  normalized: NormalizedResult,
  intent: IntentExtractionOutput,
  config: UserConfig,
  finalPromptLength: number
): SlopScoreReport {
  const words = normalized.rawInput
    .toLowerCase()
    .split(/[^a-z0-9']+/i)
    .filter(Boolean);
  const wordCount = Math.max(1, words.length);

  // 1. Vagueness penalty (0 - 30)
  const vagueCount = words.filter((w) => VAGUE_TOKENS.has(w)).length;
  const vagueRatio = vagueCount / wordCount;
  let vaguenessPenalty = Math.round(vagueRatio * 24);
  if (wordCount <= 4) vaguenessPenalty += 12;
  else if (wordCount <= 8) vaguenessPenalty += 6;
  vaguenessPenalty = Math.min(30, vaguenessPenalty);

  // 2. Slang + typo density (0 - 20)
  const slangHits =
    normalized.slopTranslations.length + normalized.typoCorrections.length;
  const slangDensity = Math.min(
    20,
    Math.round((slangHits / Math.max(3, wordCount)) * 45)
  );

  // 3. Profanity + punctuation rage intensity (0 - 15)
  const profanityIntensity = Math.min(
    15,
    normalized.profanityCount * 5 +
      Math.min(5, Math.floor(normalized.punctuationIntensity / 2))
  );

  // 4. Missing context penalty (0 - 20)
  const hasTech =
    intent.extractedIntent.technicalKeywords.length > 0 ||
    config.injectedContext.techStack.length > 0;
  const hasFiles =
    intent.targets.length > 0 || config.injectedContext.targetFiles.length > 0;
  const hasConstraints = intent.extractedIntent.constraints.length > 0;
  let missingContextPenalty = 0;
  if (!hasTech) missingContextPenalty += 8;
  if (!hasFiles) missingContextPenalty += 6;
  if (!hasConstraints) missingContextPenalty += 6;

  // 5. Structural deficit (0 - 15)
  const hasLineBreaksOrBullets =
    /\n/.test(normalized.rawInput) || /[-*•]\s/.test(normalized.rawInput);
  const hasMultipleClauses =
    intent.extractedIntent.secondaryObjectives.length > 0 ||
    /[.;:]/.test(normalized.rawInput);
  let structuralDeficit = 15;
  if (hasLineBreaksOrBullets) structuralDeficit -= 8;
  if (hasMultipleClauses) structuralDeficit -= 4;
  if (wordCount >= 18) structuralDeficit -= 3;
  structuralDeficit = Math.max(0, structuralDeficit);

  const inputScore = Math.max(
    0,
    Math.min(
      100,
      vaguenessPenalty +
        slangDensity +
        profanityIntensity +
        missingContextPenalty +
        structuralDeficit
    )
  );

  const { grade, label } = gradeForScore(inputScore);

  return {
    inputScore,
    outputClarityScore: finalPromptLength > 0 ? Math.min(98, 70 + Math.floor(finalPromptLength / 200)) : null,
    grade,
    label,
    isHeuristic: true,
    factors: {
      vaguenessPenalty,
      slangDensity,
      profanityIntensity,
      missingContextPenalty,
      structuralDeficit,
    },
  };
}
