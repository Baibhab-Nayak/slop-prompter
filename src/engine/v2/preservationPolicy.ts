import type { ProjectPreferencesConfig } from '../../config/types';
import type { PromptIR } from '../core/types';
import type { ScannedProjectContext } from '../../context/projectScanner';

export interface PreservationDecision {
  explicitConstraints: string[];
  preferenceGuardrails: string[];
  feasibilityWarnings: string[];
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

/**
 * Don't Break My Shit 2.0:
 * Protects explicit prompt restrictions first, then merges persistent project preferences
 * without blocking the user's actual requested fix.
 */
export function buildPreservationPolicy(params: {
  ir: PromptIR;
  preferences: ProjectPreferencesConfig;
  projectContext?: ScannedProjectContext | null;
  isMinimalLevel: boolean;
}): PreservationDecision {
  const { ir, preferences, projectContext, isMinimalLevel } = params;
  const lowerRaw = ir.rawInput.toLowerCase();

  const explicitConstraints = [...ir.extractedIntent.constraints];
  const preferenceGuardrails: string[] = [];
  const feasibilityWarnings: string[] = [];

  // Detect explicit complete rewrite so preferences don't create nonsense restrictions
  const isExplicitRewrite =
    /\b(?:complete(?:ly)?\s+rewrite|rewrite\s+.*\s+from\s+scratch|start\s+from\s+scratch)\b/i.test(
      lowerRaw
    );

  // Detect isolated component lock ("fix the navbar but don't change anything else")
  const strictScopeLock =
    /\b(?:don't|do\s+not|without)\s+(?:change|chang(?:ing)|touch|touching|modify|modifying)\s+anything\s+else\b/i.test(
      lowerRaw
    );
  if (strictScopeLock) {
    const targetNoun = ir.targets[0]?.text;
    if (targetNoun) {
      explicitConstraints.push(
        `Limit edits strictly to ${targetNoun} and preserve unrelated components.`
      );
    } else {
      explicitConstraints.push(
        'Limit edits strictly to the explicitly requested component and avoid touching unrelated files.'
      );
    }
  }

  // Detect protected DB/backend boundary paired with backend/auth/persistence task
  const forbidsDatabase =
    /\b(?:don't|do\s+not|never|avoid|without)\s+(?:touch|modify|change|alter)(?:ing)?\s+(?:the\s+)?(?:database|db|schema|migrations?)\b/i.test(
      lowerRaw
    );
  if (forbidsDatabase) {
    explicitConstraints.push(
      'Preserve the database schema and avoid database migrations.'
    );
    if (/\b(?:auth|authentication|login|session|user|token|migration)\b/i.test(lowerRaw)) {
      explicitConstraints.push(
        'Identify and report any requirement that genuinely cannot be satisfied without database changes rather than modifying the schema.'
      );
    }
  }

  // Protected paths from project/global config
  for (const path of preferences.protectedPaths) {
    explicitConstraints.push(`Do not modify protected path: ${path}`);
  }

  // Explicit prompt requests for adding a package override avoidUnnecessaryDependencies
  const promptRequestsNewDep =
    /\b(?:install|add\s+(?:package|library|dependency)|use\s+npm|pip\s+install)\b/i.test(
      lowerRaw
    );

  if (!isMinimalLevel && preferences.dontBreakMyShit) {
    if (preferences.preserveExistingFunctionality) {
      preferenceGuardrails.push(
        'Preserve existing working functionality across affected workflows.'
      );
    }
    if (preferences.avoidUnrelatedEdits) {
      preferenceGuardrails.push(
        'Avoid unrelated file modifications outside the requested task scope.'
      );
    }
    if (preferences.preserveExistingArchitecture && !isExplicitRewrite) {
      preferenceGuardrails.push(
        'Preserve existing architecture and module boundaries.'
      );
    }
    if (preferences.avoidUnrelatedRefactoring && !isExplicitRewrite) {
      preferenceGuardrails.push(
        'Avoid unnecessary refactoring of working code.'
      );
    }
    if (preferences.followExistingConventions) {
      preferenceGuardrails.push(
        projectContext?.conventions.length
          ? `Follow existing repository conventions (${projectContext.conventions.join(', ')}).`
          : 'Follow existing repository coding conventions.'
      );
    }
    if (preferences.explainBeforeDeletingFiles) {
      preferenceGuardrails.push(
        'Explain destructive changes before deleting any existing files.'
      );
    }
    if (preferences.avoidUnnecessaryDependencies && !promptRequestsNewDep) {
      preferenceGuardrails.push('Avoid adding unnecessary dependencies.');
    }
    if (preferences.preserveBackwardCompatibility && !isExplicitRewrite) {
      preferenceGuardrails.push(
        'Preserve backward compatibility for existing public interfaces.'
      );
    }
    if (preferences.runRelevantTests) {
      const testCmd = projectContext?.testCommand;
      preferenceGuardrails.push(
        testCmd
          ? `Run relevant verification (${testCmd}) after modifications.`
          : 'Verify changes with relevant tests after modifications.'
      );
    }
  }

  for (const preferredLang of preferences.preferredLanguages) {
    preferenceGuardrails.push(`Prefer ${preferredLang} where compatible with the repository.`);
  }
  for (const custom of preferences.customGuidelines) {
    preferenceGuardrails.push(custom);
  }

  return {
    explicitConstraints: uniqueStrings(explicitConstraints),
    preferenceGuardrails: uniqueStrings(preferenceGuardrails),
    feasibilityWarnings,
  };
}
