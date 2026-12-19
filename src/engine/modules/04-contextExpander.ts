import type { TaggedItem, UserConfig } from '../core/types';
import { TASK_DEFINITION_MAP } from '../dictionaries/tasks';
import type { NormalizedResult } from './01-inputNormalizer';
import type { IntentExtractionOutput } from './02-intentExtractor';
import type { TaskClassificationOutput } from './03-taskClassifier';

export interface ContextExpansionOutput {
  addedRequirements: TaggedItem[];
  nonFunctionalRequirements: TaggedItem[];
  errorHandlingGuidance: TaggedItem[];
  completionConditions: TaggedItem[];
  preservationConstraints: TaggedItem[];
  verificationSteps: TaggedItem[];
  projectContextNotes: string[];
  zeroContextActive: boolean;
}

function makeId(prefix: string, index: number): string {
  return `${prefix}-${index + 1}`;
}

export function expandContext(
  normalized: NormalizedResult,
  intent: IntentExtractionOutput,
  classification: TaskClassificationOutput,
  config: UserConfig
): ContextExpansionOutput {
  const addedRequirements: TaggedItem[] = [];
  const nonFunctionalRequirements: TaggedItem[] = [];
  const errorHandlingGuidance: TaggedItem[] = [];
  const completionConditions: TaggedItem[] = [];
  const preservationConstraints: TaggedItem[] = [];
  const verificationSteps: TaggedItem[] = [];
  const projectContextNotes: string[] = [];

  const lower = normalized.cleanWorkingText.toLowerCase();
  const categories = classification.categories;
  const isDashboard = /\bdashboard\b/i.test(lower);
  const isPortfolio = /\bportfolio\b/i.test(lower);

  const maxPerCategory =
    config.mode === 'quick'
      ? 2
      : config.mode === 'detailed'
        ? 4
        : 6;

  // 1. Pull strictly relevant expansions from the classified categories
  const seenReq = new Set<string>();
  const seenVerify = new Set<string>();

  const pushExpanded = (text: string, source: string) => {
    const key = text.toLowerCase();
    if (seenReq.has(key)) return;
    seenReq.add(key);
    addedRequirements.push({
      id: makeId('exp', addedRequirements.length),
      text,
      provenance: 'inferred',
      sourceFragment: source,
    });
  };

  for (const category of categories.slice(0, 2)) {
    const def = TASK_DEFINITION_MAP[category];
    if (!def) continue;

    for (const item of def.contextExpansions.slice(0, maxPerCategory)) {
      pushExpanded(item, category);
    }

    const verifyLimit = config.mode === 'quick' ? 1 : 2;
    for (const check of def.verificationCriteria.slice(0, verifyLimit)) {
      const key = check.toLowerCase();
      if (!seenVerify.has(key)) {
        seenVerify.add(key);
        verificationSteps.push({
          id: makeId('ver', verificationSteps.length),
          text: check,
          provenance: 'inferred',
          sourceFragment: category,
        });
      }
    }
  }

  // Domain-specific high-value functional expansions (only when relevant!)
  if (isDashboard) {
    pushExpanded(
      'Structure layout with clear navigation, modular cards/widgets, and scannable data presentation.',
      'dashboard'
    );
    pushExpanded(
      'Support clear interactive states (loading, empty, error, filter/selection feedback) without visual clutter.',
      'dashboard'
    );
  }
  if (isPortfolio) {
    pushExpanded(
      'Include clear navigation structure and a structured project showcase section without inventing personal history.',
      'portfolio'
    );
  }

  // 2. Non-functional requirements (calibrated to relevant domains & mode)
  const isWebOrUi =
    categories.includes('website_development') ||
    categories.includes('ui_ux') ||
    categories.includes('app_development');

  if (config.mode !== 'quick' || config.personality === 'extremely_detailed') {
    if (isWebOrUi) {
      nonFunctionalRequirements.push({
        id: makeId('nfr', nonFunctionalRequirements.length),
        text: 'Responsiveness & mobile compatibility: ensure clean layout adaptation across desktop, tablet, and mobile screens.',
        provenance: 'inferred',
      });
      nonFunctionalRequirements.push({
        id: makeId('nfr', nonFunctionalRequirements.length),
        text: 'Accessibility: preserve keyboard navigation, visible focus states, semantic landmarks, and sufficient contrast.',
        provenance: 'inferred',
      });
    }
    if (
      categories.includes('code_optimization') ||
      isWebOrUi ||
      config.mode === 'extreme'
    ) {
      nonFunctionalRequirements.push({
        id: makeId('nfr', nonFunctionalRequirements.length),
        text: 'Performance & maintainability: avoid unnecessary re-renders, blocking work, or duplicated logic.',
        provenance: 'inferred',
      });
    }
  }

  // 3. Error handling guidance (for software/app/debugging/hardware/robotics in detailed/extreme)
  const needsErrorHandling =
    categories.includes('debugging') ||
    categories.includes('app_development') ||
    categories.includes('feature_implementation') ||
    categories.includes('general_programming') ||
    categories.includes('hardware_embedded') ||
    categories.includes('robotics_engineering');

  if (needsErrorHandling && (config.mode !== 'quick' || config.personality === 'extremely_detailed')) {
    errorHandlingGuidance.push({
      id: makeId('err', errorHandlingGuidance.length),
      text: 'Validate boundary inputs and handle failure paths explicitly with clear, recoverable error states instead of silent failures.',
      provenance: 'inferred',
    });
    if (config.mode === 'extreme') {
      errorHandlingGuidance.push({
        id: makeId('err', errorHandlingGuidance.length),
        text: 'Ensure asynchronous or external operations handle timeouts, null/empty payloads, and partial failures safely.',
        provenance: 'inferred',
      });
    }
  }

  // 4. Completion conditions
  completionConditions.push({
    id: makeId('done', completionConditions.length),
    text: 'All explicit requirements are implemented and verified without breaking existing behaviour.',
    provenance: 'inferred',
  });
  if (config.mode === 'extreme' || config.personality === 'aggressive_execution') {
    completionConditions.push({
      id: makeId('done', completionConditions.length),
      text: 'Type checking, relevant tests, and edge-case verification pass with any unresolved items explicitly reported.',
      provenance: 'inferred',
    });
  }

  // 5. Integrate user-injected context cleanly
  const ctx = config.injectedContext;
  if (ctx.techStack.length > 0) {
    projectContextNotes.push(`Target stack: ${ctx.techStack.join(', ')}.`);
  } else if (intent.extractedIntent.technicalKeywords.length > 0) {
    projectContextNotes.push(
      `Detected technical terms: ${intent.extractedIntent.technicalKeywords.join(', ')}.`
    );
  }

  if (ctx.targetFiles.length > 0) {
    projectContextNotes.push(`Target files/paths: ${ctx.targetFiles.join(', ')}.`);
  }
  if (ctx.additionalNotes.trim()) {
    projectContextNotes.push(`Project notes: ${ctx.additionalNotes.trim()}`);
  }

  // 6. Determine Zero-Context state
  const hasInjectedContext =
    ctx.techStack.length > 0 ||
    ctx.targetFiles.length > 0 ||
    ctx.constraints.length > 0 ||
    ctx.additionalNotes.trim().length > 0;

  const rawWordCount = normalized.rawInput.trim().split(/\s+/).filter(Boolean).length;
  const isLowSpecificity =
    intent.extractedIntent.technicalKeywords.length === 0 &&
    intent.targets.length === 0 &&
    rawWordCount <= 12;

  const zeroContextActive =
    config.zeroContextMode || (!hasInjectedContext && isLowSpecificity);

  if (zeroContextActive) {
    projectContextNotes.push(
      'Minimal technical context was provided; inspect the existing repository structure, package manifests, and conventions before implementing changes.'
    );
  }

  // 7. Don't Break My Shit Mode (adaptive & conflict-aware)
  const explicitCompleteRewrite =
    /\b(?:complete(?:ly)?\s+rewrite|rewrite\s+(?:this|it|everything)\s+from\s+scratch|start\s+from\s+scratch|build\s+from\s+scratch)\b/i.test(
      normalized.rawInput
    ) && intent.extractedIntent.existingFunctionalityRefs.length === 0;

  const hasPreservationLanguage =
    intent.extractedIntent.existingFunctionalityRefs.length > 0 ||
    intent.extractedIntent.constraints.some((c) => /preserve|avoid|do not/i.test(c));

  const shouldEnforcePreservation =
    hasPreservationLanguage ||
    ((config.dontBreakMyShit || config.personality === 'minimal_changes') &&
      !explicitCompleteRewrite);

  if (shouldEnforcePreservation) {
    preservationConstraints.push({
      id: makeId('pres', preservationConstraints.length),
      text: 'Inspect the existing project structure, architecture, and relevant dependencies before modifying any code.',
      provenance: config.dontBreakMyShit ? 'inferred' : 'explicit',
    });
    preservationConstraints.push({
      id: makeId('pres', preservationConstraints.length),
      text: 'Preserve existing working functionality, public contracts, and project conventions.',
      provenance: config.dontBreakMyShit ? 'inferred' : 'explicit',
    });
    preservationConstraints.push({
      id: makeId('pres', preservationConstraints.length),
      text: 'Avoid unnecessary rewrites, unrelated changes, or unrequested dependencies.',
      provenance: 'inferred',
    });

    // Task-adapted isolation guidance
    const mentionsFrontendOnly =
      /\bfrontend\b/i.test(lower) && !/\bbackend\b/i.test(lower)
        ? true
        : isWebOrUi && /\b(ui|css|layout|card|button)\b/i.test(lower);
    const mentionsBackendOnly =
      /\bbackend\b|\bapi\b|\bdatabase\b|\bsql\b/i.test(lower) &&
      !/\bfrontend\b|\bui\b/i.test(lower);

    if (mentionsFrontendOnly) {
      preservationConstraints.push({
        id: makeId('pres', preservationConstraints.length),
        text: 'Keep changes scoped to the frontend/UI layer and avoid modifying unrelated backend endpoints or data schemas.',
        provenance: 'inferred',
      });
    } else if (mentionsBackendOnly) {
      preservationConstraints.push({
        id: makeId('pres', preservationConstraints.length),
        text: 'Preserve existing API contracts and avoid breaking frontend consumers or unrelated modules.',
        provenance: 'inferred',
      });
    }

    if (config.mode !== 'quick' || config.personality === 'minimal_changes') {
      preservationConstraints.push({
        id: makeId('pres', preservationConstraints.length),
        text: 'Check for regressions, run relevant tests, and explicitly report anything that remains unresolved.',
        provenance: 'inferred',
      });
    }
  }

  if (intent.extractedIntent.existingFunctionalityRefs.length > 0) {
    preservationConstraints.push({
      id: makeId('pres', preservationConstraints.length),
      text: `Explicitly protect referenced existing behaviour: ${intent.extractedIntent.existingFunctionalityRefs.join(', ')}.`,
      provenance: 'explicit',
    });
  }

  return {
    addedRequirements,
    nonFunctionalRequirements,
    errorHandlingGuidance,
    completionConditions,
    preservationConstraints,
    verificationSteps,
    projectContextNotes,
    zeroContextActive,
  };
}
