import type {
  InstructionSection,
  PersonalityMode,
  PromptIR,
  TaskCategory,
  UserConfig,
} from '../core/types';
import { TASK_DEFINITION_MAP } from '../dictionaries/tasks';

function roleLineFor(
  category: TaskCategory,
  personality: PersonalityMode
): string {
  const roleByCategory: Partial<Record<TaskCategory, string>> = {
    website_development: 'Act as a senior frontend web engineer.',
    app_development: 'Act as a senior full-stack software engineer.',
    ui_ux: 'Act as a senior UI/UX engineer focused on clarity and usability.',
    debugging: 'Act as a senior debugging and reliability engineer.',
    code_optimization: 'Act as a senior performance engineering specialist.',
    refactoring: 'Act as a principal software engineer focused on clean architecture.',
    feature_implementation: 'Act as a senior software engineer.',
    documentation: 'Act as a staff technical writer and software engineer.',
    research: 'Act as a principal engineering researcher.',
    hardware_embedded: 'Act as a senior embedded systems and firmware engineer.',
    robotics_engineering: 'Act as a senior robotics and control systems engineer.',
    creative_tasks: 'Act as a sharp technical creative director.',
    general_programming: 'Act as a senior software engineer.',
    general_instructions: 'Act as a senior engineering assistant.',
  };

  const base = roleByCategory[category] ?? 'Act as a senior software engineer.';
  switch (personality) {
    case 'professional':
      return `${base} Deliver a well-structured, maintainable, production-grade solution.`;
    case 'direct':
      return `${base} Focus on direct, actionable execution.`;
    case 'extremely_detailed':
      return `${base} Provide thorough technical reasoning, modular implementation steps, and comprehensive edge-case coverage.`;
    case 'aggressive_execution':
      return `${base} Execute decisively, resolve all stated requirements completely, and verify every deliverable without leaving half-finished work.`;
    case 'minimal_changes':
      return `${base} Prioritize minimal, surgical diffs that preserve existing architecture and working behaviour.`;
  }
}

function uniqueItems(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

function splitConstraintsAndRestrictions(
  constraints: PromptIR['constraints']
): { technicalConstraints: string[]; restrictions: string[] } {
  const technicalConstraints: string[] = [];
  const restrictions: string[] = [];

  for (const c of constraints) {
    if (/^(?:do not|avoid|never|preserve|keep|explicitly protect)/i.test(c.text)) {
      restrictions.push(c.text);
    } else {
      technicalConstraints.push(c.text);
    }
  }
  return { technicalConstraints, restrictions };
}

export function buildInstructionBlueprint(
  ir: PromptIR,
  config: UserConfig,
  projectContextNotes: string[],
  selectedAmbiguityRequirement?: string
): InstructionSection[] {
  const sections: InstructionSection[] = [];
  const primaryCat = ir.taskClassification.primary;
  const categories = ir.taskClassification.categories;
  const isUiOrWeb =
    categories.includes('website_development') ||
    categories.includes('ui_ux');
  const isDashboard = /\bdashboard\b/i.test(ir.rawInput);
  const personality = config.personality;

  const isDetailedDepth =
    config.mode !== 'quick' || personality === 'extremely_detailed';
  const isExtremeDepth = config.mode === 'extreme';

  const categoryLabels = categories
    .map((c) => TASK_DEFINITION_MAP[c]?.label ?? c)
    .join(', ');

  // 1. Objective / Role & Objective
  const objectiveItems: string[] = [];
  if (personality !== 'direct' || config.mode !== 'quick') {
    objectiveItems.push(roleLineFor(primaryCat, personality));
  }
  objectiveItems.push(`Primary objective: ${ir.extractedIntent.primaryObjective}.`);
  for (const sec of ir.extractedIntent.secondaryObjectives) {
    objectiveItems.push(`Secondary objective: ${sec}.`);
  }
  if (selectedAmbiguityRequirement) {
    objectiveItems.push(`Clarified priority: ${selectedAmbiguityRequirement}`);
  }

  const intensity = ir.intentAnalysis?.changeIntensity;
  if (personality === 'minimal_changes') {
    objectiveItems.push(
      'Execution stance: Keep the change footprint minimal and strictly localized to existing module boundaries.'
    );
  } else if (personality === 'aggressive_execution') {
    objectiveItems.push(
      'Execution stance: Complete the full implementation end-to-end and verify every path before reporting done.'
    );
  } else if (intensity === 'conservative') {
    objectiveItems.push(
      'Change scope: Apply a targeted, conservative modification without expanding into unrelated refactoring.'
    );
  } else if (intensity === 'ambitious') {
    objectiveItems.push(
      'Quality expectation: Aim for high-craft execution and standout polish while respecting existing constraints.'
    );
  } else if (intensity === 'broad') {
    objectiveItems.push(
      'Change scope: Broad structural/visual improvements are requested; preserve working behaviour where constrained.'
    );
  }

  if (config.brutalMode && ir.emotionalContext.urgency !== 'normal') {
    objectiveItems.push(
      `Priority note: Treat this as ${ir.emotionalContext.urgency}-urgency remediation without expanding into unrequested destructive rewrites.`
    );
  }

  sections.push({
    id: 'objective',
    heading:
      config.mode === 'quick' && personality === 'direct'
        ? 'Objective'
        : 'Role & Objective',
    items: uniqueItems(objectiveItems),
    priority: 1,
  });

  // 2. Project Context (only when relevant)
  if (
    projectContextNotes.length > 0 ||
    ir.targets.length > 0 ||
    isExtremeDepth
  ) {
    const contextItems = [...projectContextNotes];
    if (ir.targets.length > 0) {
      contextItems.push(
        `Identified target areas: ${ir.targets.map((t) => t.text).join(', ')}.`
      );
    }
    if (isExtremeDepth) {
      contextItems.push(`Task classification: ${categoryLabels}.`);
    }
    if (contextItems.length > 0) {
      sections.push({
        id: 'context',
        heading: 'Project Context',
        items: uniqueItems(contextItems),
        priority: 2,
      });
    }
  }

  // 3. Functional Requirements
  const functionalItems: string[] = [];
  for (const req of ir.extractedIntent.explicitRequirements) {
    functionalItems.push(`[Explicit] ${req}`);
  }
  const expansionLimit =
    config.mode === 'quick'
      ? personality === 'extremely_detailed'
        ? 4
        : 2
      : config.mode === 'detailed'
        ? 4
        : 6;
  for (const exp of ir.addedRequirements.slice(0, expansionLimit)) {
    functionalItems.push(exp.text);
  }

  sections.push({
    id: 'requirements',
    heading:
      isExtremeDepth || personality === 'professional'
        ? 'Functional Requirements'
        : 'Requirements',
    items: uniqueItems(functionalItems),
    priority: 3,
  });

  // 4. Non-Functional Requirements (when relevant in Detailed/Extreme or Professional/Extremely Detailed)
  const nfrs = ir.nonFunctionalRequirements ?? [];
  if (
    nfrs.length > 0 &&
    (isExtremeDepth ||
      (config.mode === 'detailed' &&
        (personality === 'professional' ||
          personality === 'extremely_detailed')))
  ) {
    sections.push({
      id: 'non-functional',
      heading: 'Non-Functional Requirements',
      items: uniqueItems(nfrs.map((n) => n.text)),
      priority: 4,
    });
  }

  // 5. Design Direction (only relevant for UI/UX, Website Dev, or Dashboard)
  if ((isUiOrWeb || isDashboard) && isDetailedDepth) {
    const designItems = isDashboard
      ? [
          'Visual direction: Establish a crisp visual hierarchy, restrained contrast, and readable typography without decorative clutter.',
          'Layout & navigation: Structure clear navigation, grid alignment, and scannable panel grouping.',
          'Components & data presentation: Design modular cards/tables/charts with clear labels, units, and empty/loading states.',
          'Interactions & responsiveness: Provide subtle, responsive transitions and clean adaptation across desktop, tablet, and mobile.',
        ]
      : [
          'Maintain clean visual hierarchy, consistent spacing, and legible typography.',
          'Ensure responsive alignment across mobile, tablet, and desktop viewports.',
          ...ir.desiredOutcomes.map((d) => d.text),
        ];
    sections.push({
      id: 'design',
      heading: isExtremeDepth ? 'Design Direction' : 'Design Requirements',
      items: uniqueItems(designItems),
      priority: 5,
    });
  } else if (ir.desiredOutcomes.length > 0 && isDetailedDepth) {
    sections.push({
      id: 'expected-behaviour',
      heading: 'Expected Behaviour',
      items: uniqueItems(ir.desiredOutcomes.map((d) => d.text)),
      priority: 5,
    });
  }

  // 6. Implementation Approach (priority shifts up for minimal_changes preservation)
  if (isDetailedDepth || personality === 'minimal_changes') {
    const implSteps: string[] = [];
    if (config.dontBreakMyShit || ir.zeroContextActive || personality === 'minimal_changes') {
      implSteps.push(
        'Inspect relevant files, existing abstractions, and configuration before editing.'
      );
    }
    if (personality === 'minimal_changes') {
      implSteps.push(
        'Make the smallest targeted change necessary to satisfy the objective; avoid touching unrelated files.'
      );
    } else {
      implSteps.push(
        'Implement changes cleanly within existing module boundaries without introducing unnecessary complexity.'
      );
    }
    if (isExtremeDepth || personality === 'extremely_detailed') {
      implSteps.push(
        'Break the solution into focused, single-purpose helpers and avoid duplicating existing repo utilities.'
      );
      implSteps.push(
        'Document non-obvious invariants briefly while preserving existing comments and docstrings.'
      );
    }
    sections.push({
      id: 'implementation',
      heading: isExtremeDepth
        ? 'Implementation Approach'
        : 'Implementation Instructions',
      items: uniqueItems(implSteps),
      priority: personality === 'minimal_changes' ? 7 : 6,
    });
  }

  // 7. Technical Constraints & Restrictions
  const { technicalConstraints, restrictions } = splitConstraintsAndRestrictions(
    ir.constraints
  );

  if (technicalConstraints.length > 0) {
    sections.push({
      id: 'constraints',
      heading: 'Technical Constraints',
      items: uniqueItems(technicalConstraints),
      priority: personality === 'minimal_changes' ? 5 : 7,
    });
  }

  if (restrictions.length > 0) {
    sections.push({
      id: 'restrictions',
      heading:
        isExtremeDepth || personality === 'minimal_changes'
          ? 'Restrictions & Preservation Guardrails'
          : 'Constraints & Restrictions',
      items: uniqueItems(restrictions),
      priority: personality === 'minimal_changes' ? 4 : 8,
    });
  }

  // 8. Error Handling (relevant in Extreme or Extremely Detailed when applicable)
  const errGuidance = ir.errorHandlingGuidance ?? [];
  if (
    errGuidance.length > 0 &&
    (isExtremeDepth || personality === 'extremely_detailed')
  ) {
    sections.push({
      id: 'error-handling',
      heading: 'Error Handling & Edge Cases',
      items: uniqueItems(errGuidance.map((e) => e.text)),
      priority: 9,
    });
  }

  // 9. Reasonable Assumptions (strictly separated from requirements)
  if (ir.assumptions.length > 0) {
    sections.push({
      id: 'assumptions',
      heading: 'Assumptions (Adjustable)',
      items: uniqueItems(ir.assumptions.map((a) => a.text)),
      priority: 10,
    });
  }

  // 10. Unresolved Questions / Ambiguities
  if (ir.unresolvedAmbiguities.length > 0 && config.mode !== 'quick') {
    sections.push({
      id: 'ambiguities',
      heading: 'Unresolved Questions',
      items: uniqueItems(ir.unresolvedAmbiguities.map((u) => u.text)),
      priority: 11,
    });
  }

  // 11. Verification Criteria
  const verifyItems = ir.verificationSteps.map((v) => v.text);
  if (isExtremeDepth || personality === 'aggressive_execution') {
    verifyItems.push(
      'Run type checking, linters, and relevant automated tests after all edits and confirm zero regressions.'
    );
  }
  if (verifyItems.length > 0) {
    sections.push({
      id: 'verification',
      heading: 'Verification Criteria',
      items: uniqueItems(verifyItems),
      priority: personality === 'aggressive_execution' ? 6 : 12,
    });
  }

  // 12. Completion Conditions (Extreme Mode or Aggressive Execution / Professional)
  const completion = ir.completionConditions ?? [];
  if (
    completion.length > 0 &&
    (isExtremeDepth ||
      personality === 'aggressive_execution' ||
      (config.mode === 'detailed' && personality === 'professional'))
  ) {
    sections.push({
      id: 'completion',
      heading: 'Completion Conditions',
      items: uniqueItems(completion.map((c) => c.text)),
      priority: 13,
    });
  }

  return sections.sort((a, b) => a.priority - b.priority);
}
