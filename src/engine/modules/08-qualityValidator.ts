import type {
  CritiqueIssue,
  InstructionSection,
  PromptIR,
  UserConfig,
} from '../core/types';

export interface QualityValidationOutput {
  validatedSections: InstructionSection[];
  issues: CritiqueIssue[];
}

export interface ForbiddenDirectives {
  forbidAnimations: boolean;
  forbidNewDependencies: boolean;
  forbiddenLayers: string[];
}

export function extractForbiddenDirectives(ir: PromptIR): ForbiddenDirectives {
  const combined = [
    ir.rawInput,
    ...ir.extractedIntent.constraints,
    ...ir.constraints.map((c) => c.text),
  ]
    .join('\n')
    .toLowerCase();

  const forbidAnimations =
    /\b(?:don't|do\s+not|no|without|never|avoid)\s+(?:use\s+|add\s+|include\s+)?animations?\b/i.test(
      combined
    );

  const forbidNewDependencies =
    /\b(?:no|without|don't|do\s+not|avoid)\s+(?:adding\s+|installing\s+)?(?:new|external)\s+(?:deps|dependencies|packages|libraries)\b/i.test(
      combined
    );

  const forbiddenLayers: string[] = [];
  const layerMatch = combined.matchAll(
    /\b(?:don't|do\s+not|never|avoid)\s+(?:touch|modify|change|edit|refactor|break)(?:ing)?\s+(?:the\s+)?(backend|frontend|database|db|api|auth|authentication|pagination|routing|schema)\b/gi
  );
  for (const m of layerMatch) {
    const layer = m[1].toLowerCase();
    if (!forbiddenLayers.includes(layer)) {
      forbiddenLayers.push(layer);
    }
  }

  return {
    forbidAnimations,
    forbidNewDependencies,
    forbiddenLayers,
  };
}

function isPreservationBullet(text: string): boolean {
  return /^(?:do not|avoid|never|preserve|keep|explicitly protect|inspect)\b/i.test(
    text.trim()
  );
}

/**
 * Deterministic Priority-Aware Validator (Stage 08):
 * Enforces the 6-level instruction priority hierarchy:
 * 1. Explicit instructions -> 2. Explicit constraints -> 3. User settings ->
 * 4. Contextually supported requirements -> 5. Assumptions -> 6. Default templates.
 */
export function validateQuality(
  sections: InstructionSection[],
  ir: PromptIR,
  config?: UserConfig
): QualityValidationOutput {
  const issues: CritiqueIssue[] = [];
  const seenBullets = new Set<string>();
  const validatedSections: InstructionSection[] = [];
  const forbidden = extractForbiddenDirectives(ir);
  const lowerRaw = ir.rawInput.toLowerCase();

  // 1. Prune empty sections, enforce priority constraints over templates, and deduplicate
  for (const section of sections) {
    if (section.items.length === 0) {
      issues.push({
        id: `q-empty-${section.id}`,
        axis: 'organization',
        severity: 'info',
        message: `Pruned empty section "${section.heading}".`,
        autoFixed: true,
      });
      continue;
    }

    const dedupedItems: string[] = [];
    for (const item of section.items) {
      const trimmed = item.trim();
      const lowerItem = trimmed.toLowerCase();
      const isExplicit = trimmed.startsWith('[Explicit]');

      // Priority 2 overrides Priority 4/5/6: remove template items introducing forbidden animations
      if (
        forbidden.forbidAnimations &&
        !isExplicit &&
        !isPreservationBullet(trimmed) &&
        /\b(?:animations?|transitions?|motion)\b/i.test(lowerItem)
      ) {
        issues.push({
          id: `q-forbid-anim-${section.id}-${dedupedItems.length}`,
          axis: 'contradiction',
          severity: 'info',
          message: `Removed default instruction referencing animations because animations are explicitly disabled.`,
          autoFixed: true,
        });
        continue;
      }

      // Priority 2 overrides Priority 4/5/6: remove unauthorized edits to forbidden layers
      if (
        forbidden.forbiddenLayers.length > 0 &&
        !isExplicit &&
        !isPreservationBullet(trimmed)
      ) {
        const violatedLayer = forbidden.forbiddenLayers.find((layer) =>
          new RegExp(
            `\\b(?:modify|refactor|change|update|rewrite|restructure|optimize)\\b[^.\\n]{0,35}\\b${layer}\\b`,
            'i'
          ).test(lowerItem)
        );
        if (violatedLayer) {
          issues.push({
            id: `q-forbid-layer-${section.id}-${dedupedItems.length}`,
            axis: 'contradiction',
            severity: 'info',
            message: `Removed instruction affecting restricted "${violatedLayer}" layer.`,
            autoFixed: true,
          });
          continue;
        }
      }

      // Priority 2 overrides Priority 4/5/6: remove dependency-installing suggestions
      if (
        forbidden.forbidNewDependencies &&
        !isExplicit &&
        !isPreservationBullet(trimmed) &&
        /\b(?:install|add)\s+(?:a\s+|new\s+)?(?:package|library|dependency)\b/i.test(
          lowerItem
        )
      ) {
        issues.push({
          id: `q-forbid-dep-${section.id}-${dedupedItems.length}`,
          axis: 'contradiction',
          severity: 'info',
          message: 'Removed suggestion to add external dependencies.',
          autoFixed: true,
        });
        continue;
      }

      const normalizedKey = lowerItem.replace(/[.\s]+$/g, '');
      if (seenBullets.has(normalizedKey)) {
        issues.push({
          id: `q-dup-${section.id}-${dedupedItems.length}`,
          axis: 'unnecessary',
          severity: 'info',
          message: `Removed duplicate instruction: "${trimmed}"`,
          autoFixed: true,
        });
        continue;
      }
      seenBullets.add(normalizedKey);
      dedupedItems.push(trimmed);
    }

    if (dedupedItems.length > 0) {
      validatedSections.push({
        ...section,
        items: dedupedItems,
      });
    }
  }

  // 2. Verify original intent preservation (Priority 1)
  const objectiveSection = validatedSections.find((s) => s.id === 'objective');
  const primaryText = ir.extractedIntent.primaryObjective.trim();
  if (!primaryText) {
    issues.push({
      id: 'q-missing-obj',
      axis: 'missing_requirement',
      severity: 'error',
      message: 'Could not identify a primary objective from input.',
      autoFixed: false,
    });
  } else if (
    objectiveSection &&
    !objectiveSection.items.some((item) =>
      item.toLowerCase().includes(primaryText.toLowerCase())
    )
  ) {
    objectiveSection.items.unshift(`Primary objective: ${primaryText}.`);
    issues.push({
      id: 'q-restored-obj',
      axis: 'missing_requirement',
      severity: 'info',
      message: 'Restored missing primary objective during validation.',
      autoFixed: true,
    });
  }

  // 3. Verify explicit constraints survived into output (Priority 2)
  const allOutputText = validatedSections
    .flatMap((s) => s.items)
    .join('\n')
    .toLowerCase();

  for (const constraint of ir.extractedIntent.constraints) {
    if (!allOutputText.includes(constraint.toLowerCase())) {
      let targetSec =
        validatedSections.find((s) => s.id === 'restrictions') ??
        validatedSections.find((s) => s.id === 'constraints');
      if (!targetSec) {
        targetSec = {
          id: 'constraints',
          heading: 'Technical Constraints',
          items: [],
          priority: 7,
        };
        validatedSections.push(targetSec);
      }
      targetSec.items.push(constraint);
      issues.push({
        id: `q-restored-con-${targetSec.items.length}`,
        axis: 'missing_requirement',
        severity: 'info',
        message: `Restored explicit constraint "${constraint}" to preserve user boundaries.`,
        autoFixed: true,
      });
    }
  }

  // 4. Verify assumptions remain clearly separated from explicit requirements (Priority 5)
  if (
    ir.assumptions.length > 0 &&
    !validatedSections.some((s) => s.id === 'assumptions')
  ) {
    validatedSections.push({
      id: 'assumptions',
      heading: 'Assumptions (Adjustable)',
      items: ir.assumptions.map((a) => a.text),
      priority: 10,
    });
    issues.push({
      id: 'q-restored-assumptions',
      axis: 'unsupported_assumption',
      severity: 'info',
      message:
        'Added explicit Assumptions section so assumptions stay distinct from explicit requirements.',
      autoFixed: true,
    });
  }

  // 5. Detect genuine user-level contradictions (never silently guess!)
  // 5a. Complete rewrite vs preservation ("Rewrite everything from scratch. Don't break anything that already works.")
  const hasRewrite =
    /\b(?:complete(?:ly)?\s+rewrite|rewrite\s+(?:the\s+entire\s+project|everything|this|it)\s+from\s+scratch|start\s+from\s+scratch|nuke)\b/i.test(
      lowerRaw
    );
  const hasPreserveInRaw =
    /\b(?:don't\s+break|do\s+not\s+break|keep\s+.*\s+working|without\s+breaking|preserve)\b/i.test(
      lowerRaw
    );
  const hasPreserve =
    hasPreserveInRaw ||
    ir.constraints.some((c) =>
      /preserve|do not break|keep|avoid unnecessary rewrites/i.test(c.text)
    );
  if (hasRewrite && hasPreserve) {
    issues.push({
      id: 'q-contradiction-scope',
      axis: 'contradiction',
      severity: 'warning',
      message:
        'Potential conflict: the request asks for a full rewrite from scratch while also requiring existing working behaviour to stay intact.',
      autoFixed: false,
    });
  }

  // 5b. Minimal design vs heavy animations/visual effects ("Make the website minimal, but add lots of animations and visual effects.")
  const wantsMinimal =
    /\b(?:minimal|minimalist|barebones|simple\s+and\s+clean|understated)\b/i.test(
      lowerRaw
    );
  const wantsHeavyEffects =
    /\b(?:lots\s+of\s+animations|heavy\s+animations|crazy\s+animations|as\s+many\s+animations(?:\s+as\s+possible)?|visual\s+effects|flashy|elaborate\s+effects)\b/i.test(
      lowerRaw
    );
  if (wantsMinimal && wantsHeavyEffects) {
    issues.push({
      id: 'q-contradiction-design',
      axis: 'contradiction',
      severity: 'warning',
      message:
        'Possible design conflict: "minimal" appearance vs. heavy animations/visual effects may pull in opposite directions—clarify which takes priority.',
      autoFixed: false,
    });
  }

  // 5b2. Immutable files vs implementing in current application
  const forbidsFileEdits =
    /\b(?:don't|do\s+not|never|avoid)\s+(?:modify|edit|change|touch)(?:ing)?\s+(?:any\s+)?existing\s+files?\b/i.test(
      lowerRaw
    );
  const requestsInPlaceChange =
    /\b(?:implement|add|build|update|modify|fix)\b[^.\n]{0,60}\b(?:in\s+the\s+current|in\s+the\s+existing|in\s+this)\b/i.test(
      lowerRaw
    );
  if (forbidsFileEdits && requestsInPlaceChange) {
    issues.push({
      id: 'q-contradiction-immutable-files',
      axis: 'contradiction',
      severity: 'warning',
      message:
        'Genuine contradiction: the request forbids modifying existing files while asking to implement changes inside the current application.',
      autoFixed: false,
    });
  }

  // 5c. Explicit positive + negative feature contradiction (e.g. "add animations" + "don't use animations")
  if (
    forbidden.forbidAnimations &&
    /\b(?:add|include|with)\s+animations?\b/i.test(lowerRaw)
  ) {
    issues.push({
      id: 'q-contradiction-anim-explicit',
      axis: 'contradiction',
      severity: 'warning',
      message:
        'Explicit conflict: the input both requests animations and forbids using animations.',
      autoFixed: false,
    });
  }

  // 5d. Resolve setting/template vs personality tension (Priority 3 over Priority 6)
  if (config?.personality === 'minimal_changes') {
    const objSec = validatedSections.find((s) => s.id === 'objective');
    if (objSec) {
      const beforeLen = objSec.items.length;
      objSec.items = objSec.items.filter(
        (item) => !/Broad structural\/visual improvements/i.test(item)
      );
      if (objSec.items.length < beforeLen) {
        issues.push({
          id: 'q-resolve-personality-conflict',
          axis: 'contradiction',
          severity: 'info',
          message:
            'Resolved tension between broad-change phrasing and Minimal Changes personality.',
          autoFixed: true,
        });
      }
    }
  }

  // 6. Verify actionability & completion criteria
  if (!validatedSections.some((s) => s.id === 'verification')) {
    validatedSections.push({
      id: 'verification',
      heading: 'Verification Criteria',
      items: ['Verify all requested changes work as expected without regressions.'],
      priority: 12,
    });
    issues.push({
      id: 'q-added-verify',
      axis: 'missing_requirement',
      severity: 'info',
      message: 'Added baseline verification criteria so completion can be checked.',
      autoFixed: true,
    });
  }

  // 7. Flag unresolved ambiguities
  if (ir.unresolvedAmbiguities.length > 0) {
    issues.push({
      id: 'q-ambiguity',
      axis: 'ambiguity',
      severity: 'warning',
      message: `${ir.unresolvedAmbiguities.length} unresolved ambiguity item(s) flagged for clarification.`,
      autoFixed: false,
    });
  }

  validatedSections.sort((a, b) => a.priority - b.priority);

  return {
    validatedSections,
    issues,
  };
}
