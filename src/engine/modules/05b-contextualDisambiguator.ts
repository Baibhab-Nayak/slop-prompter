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

export interface ContextualDisambiguationResult {
  ambiguityCandidates: AmbiguityCandidate[];
  unresolvedAmbiguities: TaggedItem[];
  selectedAmbiguityRequirement?: string;
}

export function disambiguateContext(
  normalized: NormalizedResult,
  slang: SlangRecognitionResult,
  profanity: ProfanityInterpretationResult,
  intent: IntentExtractionOutput,
  classification: TaskClassificationOutput,
  config: UserConfig
): ContextualDisambiguationResult {
  const lower = normalized.normalizedText.toLowerCase();
  const candidates: AmbiguityCandidate[] = [];
  const unresolved: TaggedItem[] = [];

  const pushCandidate = (c: AmbiguityCandidate) => {
    if (!candidates.some((existing) => existing.id === c.id)) {
      candidates.push(c);
    }
  };

  const pushUnresolved = (text: string, sourceFragment?: string) => {
    if (!unresolved.some((u) => u.text.toLowerCase() === text.toLowerCase())) {
      unresolved.push({
        id: `unr-${unresolved.length + 1}`,
        text,
        provenance: 'unresolved',
        sourceFragment,
      });
    }
  };

  const hasSpecificFileOrTech =
    intent.targets.some((t) => /[/.]/.test(t)) ||
    config.injectedContext.targetFiles.length > 0 ||
    intent.extractedIntent.technicalKeywords.length >= 2;

  // 1. "make it faster" / vague speed requests without concrete target
  if (
    /\b(?:make\s+(?:it|this|things)\s+faster|speed\s+(?:it|this)\s+up)\b/i.test(lower) &&
    !hasSpecificFileOrTech
  ) {
    const reason =
      '"Faster" can refer to runtime execution speed, page/asset loading time, UI animation timing, or a specific slow operation.';
    pushUnresolved(
      'The target performance dimension (runtime speed, load time, animation speed, or a specific query/operation) is unspecified.',
      'vague-faster'
    );
    pushCandidate({
      id: 'amb-fast-runtime',
      title: 'Improve Application Runtime Performance',
      description:
        'Profile render loops, state updates, or algorithmic bottlenecks causing sluggish execution.',
      reason,
      impliedCategory: 'code_optimization',
      injectedRequirement:
        'Focus on runtime CPU/memory bottlenecks and optimize slow computations or render cycles.',
    });
    pushCandidate({
      id: 'amb-fast-load',
      title: 'Reduce Initial Load & Network Time',
      description:
        'Optimize bundle size, asset loading, caching, or API payload size to speed up startup.',
      reason,
      impliedCategory: 'website_development',
      injectedRequirement:
        'Reduce initial page load time, bundle weight, and data-fetching latency.',
    });
    pushCandidate({
      id: 'amb-fast-anim',
      title: 'Increase UI Animation / Transition Speed',
      description:
        'Shorten transition durations and tighten interaction feedback so the UI feels snappier.',
      reason,
      impliedCategory: 'ui_ux',
      injectedRequirement:
        'Tighten UI animation durations and interaction transitions for snappier responsiveness.',
    });
    pushCandidate({
      id: 'amb-fast-op',
      title: 'Speed Up a Specific Operation',
      description:
        'Inspect the codebase to locate and optimize the slowest endpoint, query, or handler.',
      reason,
      impliedCategory: 'code_optimization',
      injectedRequirement:
        'Identify the primary slow operation or data query in the workspace and optimize its execution path.',
    });
  }

  // 2. "build me something cool" / "build some crazy shit" with no deliverable
  if (
    profanity.ambitiousCreationDetected ||
    /\b(?:build|create|make)\s+(?:me\s+)?something\s+(?:cool|sick|insane|fire|wild|crazy)\b/i.test(
      lower
    )
  ) {
    const reason =
      'The instruction expresses high creative ambition, but does not specify what product, tool, or feature to build.';
    pushUnresolved(
      'No concrete deliverable type (web app, CLI utility, component, or showcase site) was specified.',
      'open-creation'
    );
    pushCandidate({
      id: 'amb-build-webapp',
      title: 'Interactive Web Application / Tool',
      description:
        'Build a focused, interactive frontend utility with polished UX and practical state handling.',
      reason,
      impliedCategory: 'app_development',
      injectedRequirement:
        'Deliver a focused interactive web application with strong visual craft and clear user utility.',
    });
    pushCandidate({
      id: 'amb-build-site',
      title: 'High-Craft Showcase / Landing Experience',
      description:
        'Build a responsive, visually distinctive website with sharp typography and purposeful motion.',
      reason,
      impliedCategory: 'website_development',
      injectedRequirement:
        'Deliver a visually distinctive, responsive showcase website with refined typography and layout.',
    });
    pushCandidate({
      id: 'amb-build-cli',
      title: 'Developer Utility / Script',
      description:
        'Build a clean, modular developer tool or automation script in the workspace.',
      reason,
      impliedCategory: 'general_programming',
      injectedRequirement:
        'Deliver a practical, modular developer utility with clear CLI/API usage.',
    });
  }

  // 3. Authentication / session bug ambiguity
  if (/\b(auth|authentication|login|logged\s*out)\b/.test(lower) && !hasSpecificFileOrTech) {
    const reason =
      'Authentication failures commonly stem from either session/token expiration or request validation/CORS rejections.';
    pushCandidate({
      id: 'amb-auth-session',
      title: 'Session / Token Expiration Bug',
      description:
        'Investigate JWT/cookie expiry, refresh token rotation, or session storage invalidation.',
      reason,
      impliedCategory: 'debugging',
      injectedRequirement:
        'Focus debugging on session persistence, token expiration, and refresh-flow edge cases.',
    });
    pushCandidate({
      id: 'amb-auth-validation',
      title: 'Login Validation or Middleware Rejections',
      description:
        'Inspect auth middleware, CORS headers, or credential validation returning unexpected 401/403 responses.',
      reason,
      impliedCategory: 'debugging',
      injectedRequirement:
        'Inspect authentication middleware, request headers/CORS, and error responses causing unexpected logouts.',
    });
  }

  // 4. "make it better" / "fix it" / "fix this" with vague pronoun target
  if (
    (/\bmake\s+(?:it|this)\s+better\b|\bfix\s+(?:it|this|stuff|things)\b/i.test(lower) ||
      (slang.hasBrokenSlang && intent.targets.length === 0 && !hasSpecificFileOrTech)) &&
    candidates.length === 0
  ) {
    const reason =
      'The prompt uses vague references ("it"/"this"/"stuff") without naming a specific file, symptom, or component.';
    pushUnresolved(
      'The target component, file, or specific failure symptom is unspecified.',
      'vague-target'
    );
    pushCandidate({
      id: 'amb-fix-bug',
      title: 'Fix Broken Behaviour',
      description:
        'Inspect the active files for runtime bugs, console errors, or failing edge cases.',
      reason,
      impliedCategory: 'debugging',
      injectedRequirement:
        'Inspect the active files for runtime errors or broken behaviour and resolve the root cause.',
    });
    pushCandidate({
      id: 'amb-improve-ux',
      title: 'Improve Structure & Usability',
      description:
        'Refactor code structure and polish layout, spacing, or interaction ergonomics.',
      reason,
      impliedCategory: 'ui_ux',
      injectedRequirement:
        'Improve code clarity and visual/interaction usability without changing core functionality.',
    });
  }

  // 5. Vague aesthetic direction ("look expensive", "look insane") when no design details given
  if (
    /\blook\s+(?:expensive|insane|fire|sick)\b/i.test(lower) &&
    candidates.length === 0 &&
    !hasSpecificFileOrTech
  ) {
    const reason =
      'High-craft visual polish can emphasize restrained editorial minimalism or rich interactive motion.';
    pushCandidate({
      id: 'amb-style-minimal',
      title: 'Editorial Minimalism & Precision Typography',
      description:
        'Focus on crisp spacing, restrained contrast, strong hierarchy, and zero visual clutter.',
      reason,
      impliedCategory: 'ui_ux',
      injectedRequirement:
        'Prioritize precision typography, balanced whitespace, restrained color contrast, and crisp grid alignment.',
    });
    pushCandidate({
      id: 'amb-style-motion',
      title: 'Rich Interactive Polish & Micro-Animations',
      description:
        'Focus on purposeful transitions, hover/focus feedback, and dynamic visual depth.',
      reason,
      impliedCategory: 'ui_ux',
      injectedRequirement:
        'Prioritize smooth micro-interactions, responsive layout transitions, and tactile UI state feedback.',
    });
  }

  // Do NOT interrupt for trivial or specific technical prompts
  if (
    classification.primary === 'refactoring' &&
    hasSpecificFileOrTech &&
    candidates.length === 0
  ) {
    return { ambiguityCandidates: [], unresolvedAmbiguities: [] };
  }

  let selectedAmbiguityRequirement: string | undefined;
  if (config.selectedAmbiguityId) {
    const match = candidates.find((c) => c.id === config.selectedAmbiguityId);
    if (match) {
      selectedAmbiguityRequirement = match.injectedRequirement;
    }
  }

  if (
    unresolved.length === 0 &&
    candidates.length > 0 &&
    !selectedAmbiguityRequirement
  ) {
    pushUnresolved(
      'Multiple plausible interpretations exist; clarify which scope takes priority or proceed with the default assumption.',
      'multi-interpretation'
    );
  }

  return {
    ambiguityCandidates: candidates.slice(0, 4),
    unresolvedAmbiguities: unresolved,
    selectedAmbiguityRequirement,
  };
}
