import type { InjectionIntensity } from '../../config/types';
import type { PromptIR, TransformationResult } from '../core/types';
import type { PhrasingStyle } from '../../shared/runtimeProtocol';
import type { ScannedProjectContext } from '../../context/projectScanner';
import type { AdaptiveDecision } from './adaptivePolicy';
import type { PreservationDecision } from './preservationPolicy';

export interface StructuredGuidanceBuckets {
  essentialInstructions: string[];
  relevantProjectContext: string[];
  explicitConstraints: string[];
  importantAssumptions: string[];
  optionalRecommendations: string[];
}

export interface BuiltContextInjection {
  buckets: StructuredGuidanceBuckets;
  items: string[];
  text: string;
  truncated: boolean;
  dedupedExistingRulesCount: number;
}

function normKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function toFactualStatement(line: string): string {
  const clean = line.trim().replace(/\.$/, '');
  if (/^Do not\s+/i.test(clean)) {
    return `Constraint active: ${clean.replace(/^Do not\s+/i, 'avoid ')}.`;
  }
  if (/^Avoid\s+/i.test(clean)) {
    return `Scope boundary: ${clean.charAt(0).toLowerCase()}${clean.slice(1)}.`;
  }
  if (/^Preserve\s+|^Limit\s+|^Follow\s+|^Run\s+|^Verify\s+/i.test(clean)) {
    return `Project preference: ${clean.charAt(0).toLowerCase()}${clean.slice(1)}.`;
  }
  return `${clean}.`;
}

function formatLineForPlatform(line: string, style: PhrasingStyle): string {
  if (style === 'factual_context') return toFactualStatement(line);
  if (style === 'compact_spec') return line.trim().replace(/\.$/, '');
  return line.trim();
}

export function buildContextInjection(params: {
  ir: PromptIR;
  engineResult: TransformationResult;
  adaptive: AdaptiveDecision;
  preservation: PreservationDecision;
  projectContext?: ScannedProjectContext | null;
  phrasingStyle: PhrasingStyle;
  maxCharsBudget: number;
  existingRuleHeadings?: string[];
  injectionIntensity?: InjectionIntensity;
  preserveOriginalPrompt?: boolean;
}): BuiltContextInjection {
  const {
    ir,
    engineResult,
    adaptive,
    preservation,
    projectContext,
    phrasingStyle,
    maxCharsBudget,
    existingRuleHeadings = [],
    injectionIntensity = 'balanced',
    preserveOriginalPrompt = true,
  } = params;

  const existingRuleSet = new Set(
    [
      ...existingRuleHeadings,
      ...(projectContext?.existingRuleHeadings ?? []),
    ].map(normKey)
  );

  const seenGlobal = new Set<string>();
  let dedupedExistingRulesCount = 0;

  const filterNew = (rawItems: string[]): string[] => {
    const accepted: string[] = [];
    for (const item of rawItems) {
      const key = normKey(item);
      if (!key) continue;
      if (existingRuleSet.has(key)) {
        dedupedExistingRulesCount += 1;
        continue;
      }
      if (seenGlobal.has(key)) continue;
      seenGlobal.add(key);
      accepted.push(item.trim());
    }
    return accepted;
  };

  // 1. Essential Instructions
  const essentialRaw: string[] = [];
  if (adaptive.level === 'clarification_required') {
    for (const q of adaptive.clarifyingQuestions.slice(0, 3)) {
      essentialRaw.push(`Clarification needed: ${q}`);
    }
    essentialRaw.push(
      `Interpreted objective (${adaptive.ambiguityKind}): ${ir.extractedIntent.primaryObjective}`
    );
  } else if (adaptive.level === 'minimal') {
    essentialRaw.push(
      preserveOriginalPrompt
        ? `Preserve exact request: ${ir.extractedIntent.primaryObjective}`
        : `Objective: ${ir.extractedIntent.primaryObjective}`
    );
  } else {
    essentialRaw.push(
      `Primary objective: ${ir.extractedIntent.primaryObjective}`
    );
    if (ir.extractedIntent.secondaryObjectives.length > 0) {
      essentialRaw.push(
        `Secondary objectives: ${ir.extractedIntent.secondaryObjectives.join('; ')}`
      );
    }
    if (adaptive.tradeoffNote) {
      essentialRaw.push(adaptive.tradeoffNote);
    }
  }

  // 2. Relevant Project Context (omit on minimal unless files matched directly)
  const contextRaw: string[] = [];
  if (projectContext) {
    if (projectContext.relevantFiles && projectContext.relevantFiles.length > 0) {
      contextRaw.push(
        `Relevant project files: ${projectContext.relevantFiles.join(', ')}`
      );
    }
    if (adaptive.level !== 'minimal') {
      const stack = [
        ...(projectContext.languages ?? []),
        ...(projectContext.frameworks ?? []),
      ];
      if (stack.length > 0) {
        contextRaw.push(`Detected stack: ${stack.join(', ')}`);
      }
      if (projectContext.testCommand) {
        contextRaw.push(`Test command: ${projectContext.testCommand}`);
      }
    }
  }

  // 3. Explicit Constraints (always highest retention priority!)
  const guardrailLimit =
    injectionIntensity === 'light'
      ? 2
      : injectionIntensity === 'thorough'
        ? 8
        : 4;
  const constraintsRaw = filterNew([
    ...preservation.explicitConstraints,
    ...(adaptive.level === 'minimal'
      ? []
      : preservation.preferenceGuardrails.slice(0, guardrailLimit)),
  ]);

  // 4. Important Assumptions (only when genuinely assumed and not trivial minimal)
  const assumptionsRaw =
    adaptive.level === 'minimal'
      ? []
      : filterNew(engineResult.assumptions.slice(0, 2).map((a) => a.text));

  // 5. Optional Recommendations (task-specific additions, capped and skipped on minimal)
  const optionalRaw: string[] =
    adaptive.level === 'minimal' ||
    adaptive.level === 'clarification_required' ||
    injectionIntensity === 'light'
      ? []
      : filterNew([
          ...ir.addedRequirements
            .slice(0, injectionIntensity === 'thorough' ? 5 : 3)
            .map((r) => r.text),
          ...ir.verificationSteps
            .slice(0, injectionIntensity === 'thorough' ? 3 : 2)
            .map((v) => v.text),
        ]);

  const buckets: StructuredGuidanceBuckets = {
    essentialInstructions: filterNew(essentialRaw),
    relevantProjectContext: filterNew(contextRaw),
    explicitConstraints: constraintsRaw,
    importantAssumptions: assumptionsRaw,
    optionalRecommendations: optionalRaw,
  };

  // Assemble in clean priority order for live agent injection:
  // Essential objective/clarification -> Explicit user constraints -> Relevant project context -> Preferences -> Assumptions -> Recommendations
  const prioritized = [
    ...buckets.essentialInstructions,
    ...buckets.explicitConstraints,
    ...buckets.relevantProjectContext,
    ...buckets.importantAssumptions,
    ...buckets.optionalRecommendations,
  ].map((line) => formatLineForPlatform(line, phrasingStyle));

  const header =
    phrasingStyle === 'factual_context'
      ? '[Slop Prompter Context]'
      : phrasingStyle === 'compact_spec'
        ? 'Slop Prompter Guidance:'
        : '## Slop Prompter Context Guidance';

  let runningChars = header.length + 1;
  const finalItems: string[] = [];
  let truncated = false;

  for (const item of prioritized) {
    const bullet = `- ${item}`;
    if (runningChars + bullet.length + 1 > maxCharsBudget) {
      truncated = true;
      break;
    }
    finalItems.push(item);
    runningChars += bullet.length + 1;
  }

  const text =
    finalItems.length > 0
      ? `${header}\n${finalItems.map((i) => `- ${i}`).join('\n')}`
      : header;

  return {
    buckets,
    items: finalItems,
    text,
    truncated,
    dedupedExistingRulesCount,
  };
}
