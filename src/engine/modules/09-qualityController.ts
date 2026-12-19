import { getAdapter } from '../adapters/registry';
import type {
  AssumptionCategory,
  ClassifiedAssumption,
  CritiqueIssue,
  InstructionSection,
  PromptIR,
  QualityDimensions,
  UserConfig,
  ValidationReport,
  ValidationStatus,
} from '../core/types';
import {
  extractForbiddenDirectives,
  validateQuality,
} from './08-qualityValidator';

const MAX_REPAIR_PASSES = 2;

const INTERNAL_LEAK_PATTERNS = [
  /\bPromptIR\b/,
  /\bInstructionSection\b/,
  /\bslopPrompterEngine\b/,
  /\b0[0-9]-[a-zA-Z]+\b/,
];

const UNREQUESTED_TECH_CANDIDATES = [
  'react',
  'vue',
  'angular',
  'svelte',
  'next.js',
  'django',
  'flask',
  'fastapi',
  'express',
  'postgresql',
  'postgres',
  'mysql',
  'mongodb',
  'redis',
  'python',
  'rust',
  'golang',
];

function checkIntentPreservation(
  formattedPrompt: string,
  ir: PromptIR
): { preserved: boolean; missingItems: string[] } {
  const lowerOut = formattedPrompt.toLowerCase();
  const missingItems: string[] = [];

  const primary = ir.extractedIntent.primaryObjective.trim();
  if (primary && !lowerOut.includes(primary.toLowerCase())) {
    missingItems.push(primary);
  }

  for (const sec of ir.extractedIntent.secondaryObjectives) {
    if (sec.trim() && !lowerOut.includes(sec.trim().toLowerCase())) {
      missingItems.push(sec);
    }
  }

  for (const constraint of ir.extractedIntent.constraints) {
    if (constraint.trim() && !lowerOut.includes(constraint.trim().toLowerCase())) {
      missingItems.push(constraint);
    }
  }

  for (const target of ir.targets) {
    if (/[/.]/.test(target.text) && !lowerOut.includes(target.text.toLowerCase())) {
      missingItems.push(target.text);
    }
  }

  return {
    preserved: missingItems.length === 0,
    missingItems,
  };
}

function classifyAssumptions(
  ir: PromptIR,
  config: UserConfig
): ClassifiedAssumption[] {
  return ir.assumptions.map((assumption) => {
    const lower = assumption.text.toLowerCase();
    let category: AssumptionCategory = 'low_risk_default';

    if (
      assumption.sourceFragment === 'target-discovery' ||
      config.injectedContext.techStack.length > 0
    ) {
      category = 'supported';
    } else if (
      assumption.sourceFragment === 'portfolio-safety' ||
      assumption.sourceFragment === 'portfolio' ||
      assumption.sourceFragment === 'persistence'
    ) {
      category = 'low_risk_default';
    } else if (
      assumption.sourceFragment === 'stack-gap' &&
      ir.zeroContextActive &&
      ir.unresolvedAmbiguities.length > 0
    ) {
      category = 'uncertain';
    }

    // Critical missing if an assumption had to guess around missing metrics or targets in zero-context
    if (
      /\bdo not invent\b/.test(lower) === false &&
      ir.unresolvedAmbiguities.length > 0 &&
      ir.targets.length === 0 &&
      category === 'uncertain'
    ) {
      category = 'critical_missing';
    }

    return {
      id: assumption.id,
      text: assumption.text,
      category,
    };
  });
}

function detectUnrequestedFabricatedTech(
  formattedPrompt: string,
  ir: PromptIR,
  config: UserConfig
): string[] {
  const allowedSource = [
    ir.rawInput,
    ...config.injectedContext.techStack,
    ...config.injectedContext.targetFiles,
    config.injectedContext.additionalNotes,
    ...ir.extractedIntent.technicalKeywords,
  ]
    .join(' ')
    .toLowerCase();

  const lowerOut = formattedPrompt.toLowerCase();
  const fabricated: string[] = [];

  for (const tech of UNREQUESTED_TECH_CANDIDATES) {
    const regex = new RegExp(`\\b${tech.replace('.', '\\.')}\\b`, 'i');
    if (regex.test(lowerOut) && !regex.test(allowedSource)) {
      fabricated.push(tech);
    }
  }

  return fabricated;
}

function scrubPostAdaptationViolations(
  sections: InstructionSection[],
  ir: PromptIR,
  fabricatedTech: string[]
): { updatedSections: InstructionSection[]; repairs: string[] } {
  const forbidden = extractForbiddenDirectives(ir);
  const repairs: string[] = [];

  const updatedSections = sections.map((sec) => {
    const nextItems = sec.items.filter((item) => {
      const lower = item.toLowerCase();
      const isExplicit = item.startsWith('[Explicit]');
      if (isExplicit) return true;

      if (
        forbidden.forbidAnimations &&
        !/^(?:do not|avoid|never|preserve)/i.test(lower) &&
        /\b(?:animations?|transitions?|motion)\b/i.test(lower)
      ) {
        repairs.push('Removed animation suggestion that violated explicit restriction.');
        return false;
      }

      if (fabricatedTech.some((tech) => new RegExp(`\\b${tech}\\b`, 'i').test(lower))) {
        repairs.push('Removed unrequested technology reference not present in user context.');
        return false;
      }

      if (INTERNAL_LEAK_PATTERNS.some((pattern) => pattern.test(item))) {
        repairs.push('Removed internal implementation identifier from user-facing prompt.');
        return false;
      }

      return true;
    });

    return {
      ...sec,
      items: nextItems,
    };
  });

  return { updatedSections, repairs };
}

export interface QualityControlledOutput {
  validatedSections: InstructionSection[];
  adaptedPrompt: string;
  displayName: string;
  adaptationNotes: string[];
  issues: CritiqueIssue[];
  validationReport: ValidationReport;
}

/**
 * Quality Controller & Final Prompt Validation Engine:
 * Runs deterministic validation, intent-preservation checks, assumption classification,
 * 8-dimension evaluation, and bounded automatic repair (maximum 2 passes).
 */
export function runQualityController(
  initialSections: InstructionSection[],
  ir: PromptIR,
  config: UserConfig
): QualityControlledOutput {
  const adapter = getAdapter(config.platform);
  const allIssues: CritiqueIssue[] = [];
  const autoCorrections: string[] = [];

  let currentSections = initialSections.map((s) => ({
    ...s,
    items: [...s.items],
  }));

  let repairPassesUsed = 0;
  let adapted = adapter.adapt(currentSections, ir, config);
  let validatedSections = currentSections;

  for (let pass = 1; pass <= MAX_REPAIR_PASSES; pass++) {
    const validation = validateQuality(currentSections, ir, config);
    validatedSections = validation.validatedSections;

    for (const issue of validation.issues) {
      if (!allIssues.some((i) => i.message === issue.message)) {
        allIssues.push(issue);
      }
      if (issue.autoFixed && !autoCorrections.includes(issue.message)) {
        autoCorrections.push(issue.message);
      }
    }

    adapted = adapter.adapt(validatedSections, ir, config);

    // Post-adaptation integrity checks
    const fabricatedTech = detectUnrequestedFabricatedTech(
      adapted.formattedPrompt,
      ir,
      config
    );
    const forbidden = extractForbiddenDirectives(ir);
    const leakedForbiddenAnimation =
      forbidden.forbidAnimations &&
      adapted.sections.some((sec) =>
        sec.items.some(
          (it) =>
            !it.startsWith('[Explicit]') &&
            !/^(?:do not|avoid|never|preserve)/i.test(it) &&
            /\b(?:animations?|transitions?|motion)\b/i.test(it)
        )
      );

    const internalLeakFound = INTERNAL_LEAK_PATTERNS.some((p) =>
      p.test(adapted.formattedPrompt)
    );

    if (
      (fabricatedTech.length > 0 || leakedForbiddenAnimation || internalLeakFound) &&
      pass < MAX_REPAIR_PASSES
    ) {
      const scrubbed = scrubPostAdaptationViolations(
        validatedSections,
        ir,
        fabricatedTech
      );
      currentSections = scrubbed.updatedSections;
      for (const msg of scrubbed.repairs) {
        if (!autoCorrections.includes(msg)) autoCorrections.push(msg);
      }
      repairPassesUsed = pass;
      continue;
    }

    if (autoCorrections.length > 0 && repairPassesUsed === 0) {
      repairPassesUsed = pass;
    }
    break;
  }

  // Final Intent Preservation & Integrity Evaluation
  const intentCheck = checkIntentPreservation(adapted.formattedPrompt, ir);
  const internalLeaks = INTERNAL_LEAK_PATTERNS.some((p) =>
    p.test(adapted.formattedPrompt)
  );
  const classifiedAssumptions = classifyAssumptions(ir, config);

  const unresolvedContradictions = allIssues.filter(
    (i) => i.axis === 'contradiction' && !i.autoFixed
  );

  // 8-Dimension Evaluation
  const dimensions: QualityDimensions = {
    intentFidelity: intentCheck.preserved ? 'pass' : 'fail',
    clarity:
      adapted.formattedPrompt.trim().length > 0 && !internalLeaks
        ? ir.unresolvedAmbiguities.length > 0 && !config.selectedAmbiguityId
          ? 'warn'
          : 'pass'
        : 'fail',
    completeness:
      validatedSections.some((s) => s.id === 'objective') &&
      validatedSections.some((s) => s.id === 'requirements')
        ? 'pass'
        : 'warn',
    actionability: validatedSections.some((s) => s.id === 'verification')
      ? 'pass'
      : 'warn',
    consistency: unresolvedContradictions.length === 0 ? 'pass' : 'warn',
    relevance: internalLeaks ? 'fail' : 'pass',
    constraintPreservation:
      ir.extractedIntent.constraints.every((c) =>
        adapted.formattedPrompt.toLowerCase().includes(c.toLowerCase())
      )
        ? 'pass'
        : 'fail',
    platformCompatibility:
      adapted.platform === config.platform && adapted.sections.length > 0
        ? 'pass'
        : 'fail',
  };

  // Plain-language warnings
  const warnings: string[] = [];
  if (!intentCheck.preserved) {
    warnings.push(
      `Some explicit details could not be verified in the final prompt: ${intentCheck.missingItems.join(', ')}.`
    );
  }
  for (const c of unresolvedContradictions) {
    warnings.push(c.message);
  }
  if (ir.unresolvedAmbiguities.length > 0 && !config.selectedAmbiguityId) {
    warnings.push(
      'Some parts of your request have multiple interpretations—review "What Did You Mean?" or adjust the listed assumptions.'
    );
  }
  if (
    classifiedAssumptions.some(
      (a) => a.category === 'uncertain' || a.category === 'critical_missing'
    )
  ) {
    warnings.push(
      'Missing technical context required conservative assumptions; verify them before running your coding agent.'
    );
  }

  const hasCriticalMissingInformation =
    classifiedAssumptions.some((a) => a.category === 'critical_missing') ||
    (ir.zeroContextActive &&
      ir.unresolvedAmbiguities.length > 0 &&
      ir.targets.length === 0 &&
      !config.selectedAmbiguityId);

  // Final Status
  let status: ValidationStatus = 'ready';
  if (
    !intentCheck.preserved ||
    dimensions.constraintPreservation === 'fail' ||
    unresolvedContradictions.length > 0 ||
    (hasCriticalMissingInformation && !config.selectedAmbiguityId)
  ) {
    status = 'needs_clarification';
  } else if (
    warnings.length > 0 ||
    classifiedAssumptions.some((a) => a.category !== 'supported')
  ) {
    status = 'ready_with_warnings';
  }

  const statusLabel =
    status === 'ready'
      ? 'Ready'
      : status === 'ready_with_warnings'
        ? 'Ready with warnings'
        : 'Needs clarification';

  return {
    validatedSections,
    adaptedPrompt: adapted.formattedPrompt,
    displayName: adapted.displayName,
    adaptationNotes: adapted.adaptationNotes,
    issues: allIssues,
    validationReport: {
      status,
      statusLabel,
      warnings,
      autoCorrections,
      repairPassesUsed,
      dimensions,
      classifiedAssumptions,
      intentPreserved: intentCheck.preserved,
    },
  };
}
