import type { TaskCategory } from '../core/types';
import { TASK_DEFINITIONS } from '../dictionaries/tasks';
import type { NormalizedResult } from './01-inputNormalizer';
import type { ProfanityInterpretationResult } from './01c-profanityInterpreter';
import type { IntentExtractionOutput } from './02-intentExtractor';

export interface TaskClassificationOutput {
  primary: TaskCategory;
  secondary?: TaskCategory;
  categories: TaskCategory[];
  confidence: number;
  scores: Partial<Record<TaskCategory, number>>;
}

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function classifyTask(
  normalized: NormalizedResult,
  intent: IntentExtractionOutput,
  profanity?: ProfanityInterpretationResult
): TaskClassificationOutput {
  const haystack = `${normalized.cleanWorkingText} ${profanity?.contextuallyResolvedText ?? ''} ${intent.extractedIntent.technicalKeywords.join(' ')}`.toLowerCase();
  const scores: Partial<Record<TaskCategory, number>> = {};
  const ranked: Array<{ category: TaskCategory; score: number }> = [];

  for (const def of TASK_DEFINITIONS) {
    let score = 0;
    for (const kw of def.keywords) {
      const pattern = new RegExp(`\\b${escapeRegex(kw.term)}\\b`, 'i');
      if (pattern.test(haystack)) {
        score += kw.weight;
      }
    }

    if (profanity?.taskHints.includes(def.category)) {
      score += 3;
    }

    if (score > 0) {
      scores[def.category] = Number(score.toFixed(2));
      ranked.push({ category: def.category, score });
    }
  }

  ranked.sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    return {
      primary: 'general_instructions',
      categories: ['general_instructions'],
      confidence: 0.35,
      scores: { general_instructions: 1 },
    };
  }

  const primary = ranked[0].category;
  const topScore = ranked[0].score;

  // Include multiple classifications when secondary categories score meaningfully (>= 45% of top score or >= 3)
  const categories: TaskCategory[] = [primary];
  for (let i = 1; i < ranked.length && categories.length < 4; i++) {
    const candidate = ranked[i];
    if (candidate.score >= Math.max(3, topScore * 0.45)) {
      categories.push(candidate.category);
    }
  }

  const secondary = categories[1];
  const confidence = Number(
    Math.min(0.96, 0.42 + topScore / 14).toFixed(2)
  );

  return {
    primary,
    secondary,
    categories,
    confidence,
    scores,
  };
}
