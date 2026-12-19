import type {
  AmbiguityCandidate,
  TaggedItem,
  UserConfig,
} from '../core/types';
import type { NormalizedResult } from './01-inputNormalizer';
import type { SlangRecognitionResult } from './01b-slangRecognizer';
import type { ProfanityInterpretationResult } from './01c-profanityInterpreter';
import type { IntentExtractionOutput } from './02-intentExtractor';
import type { TaskClassificationOutput } from './03-taskClassifier';
import { disambiguateContext } from './05b-contextualDisambiguator';

export interface AssumptionEngineOutput {
  assumptions: TaggedItem[];
  unresolvedAmbiguities: TaggedItem[];
  ambiguityCandidates: AmbiguityCandidate[];
  selectedAmbiguityRequirement?: string;
}

export function identifyAssumptions(
  normalized: NormalizedResult,
  intent: IntentExtractionOutput,
  classification: TaskClassificationOutput,
  config: UserConfig,
  slang?: SlangRecognitionResult,
  profanity?: ProfanityInterpretationResult
): AssumptionEngineOutput {
  const lower = normalized.cleanWorkingText.toLowerCase();
  const assumptions: TaggedItem[] = [];
  const unresolvedAmbiguities: TaggedItem[] = [];

  const pushAssumption = (text: string, sourceFragment?: string) => {
    if (assumptions.some((a) => a.text.toLowerCase() === text.toLowerCase())) {
      return;
    }
    assumptions.push({
      id: `asm-${assumptions.length + 1}`,
      text,
      provenance: 'assumed',
      sourceFragment,
    });
  };

  const pushUnresolved = (text: string, sourceFragment?: string) => {
    if (
      unresolvedAmbiguities.some(
        (u) => u.text.toLowerCase() === text.toLowerCase()
      )
    ) {
      return;
    }
    unresolvedAmbiguities.push({
      id: `unr-${unresolvedAmbiguities.length + 1}`,
      text,
      provenance: 'unresolved',
      sourceFragment,
    });
  };

  // Portfolio website specific safe assumptions (explicitly avoiding fabricated personal data)
  if (/\bportfolio\b/.test(lower)) {
    pushAssumption('Include a responsive layout across desktop, tablet, and mobile.', 'portfolio');
    pushAssumption('Use clean, modern typography and clear visual hierarchy.', 'portfolio');
    pushAssumption('Include standard site navigation and a structured project showcase section.', 'portfolio');
    pushAssumption(
      'Use clearly marked placeholder entries for bio, work history, and project details—do not invent user identity, employment history, or personal achievements.',
      'portfolio-safety'
    );
  }

  // General website / UI assumptions when stack and target file extension aren't specified
  const hasFrontendFileTarget = intent.targets.some((t) =>
    /\.(?:tsx|jsx|ts|js|vue|svelte|html|css|scss)$/i.test(t)
  );
  if (
    (classification.categories.includes('website_development') ||
      classification.categories.includes('ui_ux')) &&
    config.injectedContext.techStack.length === 0 &&
    intent.extractedIntent.technicalKeywords.length === 0 &&
    !hasFrontendFileTarget
  ) {
    pushAssumption(
      'Follow the repository’s existing frontend stack and styling conventions without assuming an unstated framework.',
      'stack-gap'
    );
  }

  // Dark mode / settings persistence assumptions
  if (/\bdark\s*mode\b/.test(lower) && /\bsave\b|\bpersist\b/.test(lower)) {
    pushAssumption(
      'Persist theme preference locally (e.g., localStorage) and respect initial system preference if unset.',
      'persistence'
    );
  }

  if (
    /\b(lag|lags|slow|perf|performance|cpu)\b/.test(lower) &&
    intent.targets.length === 0
  ) {
    pushUnresolved(
      'Target module, dataset size, or bottleneck metric is not explicitly quantified.',
      'perf-metric-gap'
    );
  }

  if (
    config.injectedContext.targetFiles.length === 0 &&
    intent.targets.length === 0 &&
    classification.primary !== 'creative_tasks' &&
    classification.primary !== 'research'
  ) {
    pushAssumption(
      'Discover exact target files and entry points by inspecting the workspace before modifying code.',
      'target-discovery'
    );
  }

  const disambiguation =
    slang && profanity
      ? disambiguateContext(
          normalized,
          slang,
          profanity,
          intent,
          classification,
          config
        )
      : {
          ambiguityCandidates: [],
          unresolvedAmbiguities: [],
          selectedAmbiguityRequirement: undefined,
        };

  for (const item of disambiguation.unresolvedAmbiguities) {
    pushUnresolved(item.text, item.sourceFragment);
  }

  return {
    assumptions,
    unresolvedAmbiguities,
    ambiguityCandidates: disambiguation.ambiguityCandidates,
    selectedAmbiguityRequirement: disambiguation.selectedAmbiguityRequirement,
  };
}
