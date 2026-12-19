import type {
  IntentAnalysis,
  PipelineStageTrace,
  PlatformTarget,
  PromptIR,
  TaggedItem,
  TransformationRequest,
  TransformationResult,
  UserConfig,
} from './types';
import { validateInput } from '../modules/00-inputValidator';
import { normalizeInput } from '../modules/01-inputNormalizer';
import { recognizeSlang } from '../modules/01b-slangRecognizer';
import { interpretProfanity } from '../modules/01c-profanityInterpreter';
import { detectEmotionalContext } from '../modules/01d-emotionalContextDetector';
import { extractIntent } from '../modules/02-intentExtractor';
import { classifyTask } from '../modules/03-taskClassifier';
import { expandContext } from '../modules/04-contextExpander';
import { identifyAssumptions } from '../modules/05-assumptionEngine';
import { buildInstructionBlueprint } from '../modules/06-instructionArchitect';
import { composeFinalPrompt } from '../modules/07-finalPromptComposer';
import { computeSlopScore } from '../scoring/slopScore';

function timed<T>(
  trace: PipelineStageTrace[],
  stage: string,
  fn: () => T,
  summarize: (res: T) => string
): T {
  const start = performance.now();
  const result = fn();
  const durationMs = Number((performance.now() - start).toFixed(2));
  trace.push({
    stage,
    durationMs,
    summary: summarize(result),
  });
  return result;
}

export function runPromptPipeline(
  request: TransformationRequest
): TransformationResult {
  const trace: PipelineStageTrace[] = [];
  const config = structuredClone(request.config);

  // 1. Input Validation
  const validated = timed(
    trace,
    'input_validation',
    () => validateInput(request.rawInput),
    (v) =>
      v.wasTruncated
        ? `Validated and truncated input from ${v.originalLength} chars.`
        : `Validated ${v.originalLength} chars.`
  );

  // 2. Input Normalization
  const normalized = timed(
    trace,
    'input_normalization',
    () => normalizeInput(validated.sanitizedInput),
    (n) =>
      `Normalized text (${n.typoCorrections.length} typos, ${n.slopTranslations.length} slang terms).`
  );

  // 3. Slang Recognition
  const slang = timed(
    trace,
    'slang_recognition',
    () => recognizeSlang(normalized),
    (s) =>
      `Recognized ${s.detectedSlang.length} slang expression(s) (praiseOnly=${s.isPurePraiseStatement}).`
  );

  // 4. Profanity Interpretation
  const profanity = timed(
    trace,
    'profanity_interpretation',
    () => interpretProfanity(normalized),
    (p) =>
      `Analyzed ${p.detectedProfanity.length} profanity token(s) (polarity=${p.polarity}, sarcasm=${p.sarcasmDetected}).`
  );

  // 5. Emotional Context & Intensity Detection
  const emotion = timed(
    trace,
    'emotional_context_detection',
    () => detectEmotionalContext(normalized, slang, profanity),
    (e) =>
      `Tone=${e.emotionalTone}, intensity=${e.changeIntensity}, frustration=${e.frustrationLevel}.`
  );

  // 6. Intent Extraction
  const intent = timed(
    trace,
    'intent_extraction',
    () => extractIntent(normalized, config.injectedContext, slang, profanity),
    (i) =>
      `Primary objective: "${i.extractedIntent.primaryObjective}" (+${i.extractedIntent.secondaryObjectives.length} secondary).`
  );

  // 7. Task Classification
  const classification = timed(
    trace,
    'task_classification',
    () => classifyTask(normalized, intent, profanity),
    (c) => `Classified as ${c.categories.join(', ')} (confidence ${c.confidence}).`
  );

  // 8. Context Expansion
  const expansion = timed(
    trace,
    'context_expansion',
    () => expandContext(normalized, intent, classification, config),
    (e) =>
      `Added ${e.addedRequirements.length} functional, ${e.nonFunctionalRequirements.length} non-functional, ${e.verificationSteps.length} checks.`
  );

  // 9. Assumption Identification & Contextual Disambiguation
  const assumptionOut = timed(
    trace,
    'assumption_and_disambiguation',
    () =>
      identifyAssumptions(
        normalized,
        intent,
        classification,
        config,
        slang,
        profanity
      ),
    (a) =>
      `Identified ${a.assumptions.length} assumptions, ${a.ambiguityCandidates.length} ambiguity candidates.`
  );

  const combinedConstraints = [
    ...intent.extractedIntent.constraints.map((text, idx) => ({
      id: `con-exp-${idx + 1}`,
      text,
      provenance: 'explicit' as const,
    })),
    ...expansion.preservationConstraints,
  ];

  // Deterministic rule-based reliability confidence (not an AI confidence score)
  let ruleConfidence = classification.confidence;
  if (intent.hasExplicitAction) ruleConfidence += 0.1;
  if (intent.targets.length > 0) ruleConfidence += 0.08;
  if (assumptionOut.unresolvedAmbiguities.length > 0) ruleConfidence -= 0.18;
  if (slang.hasUncertaintySlang && !assumptionOut.selectedAmbiguityRequirement) {
    ruleConfidence -= 0.08;
  }
  ruleConfidence = Number(Math.max(0.2, Math.min(0.95, ruleConfidence)).toFixed(2));

  const intentAnalysis: IntentAnalysis = {
    primaryIntent: intent.extractedIntent.primaryObjective,
    secondaryIntents: intent.extractedIntent.secondaryObjectives,
    taskCategory: classification.primary,
    emotionalTone: emotion.emotionalTone,
    frustrationLevel: emotion.frustrationLevel,
    urgencyLevel: emotion.urgencyLevel,
    emphasisLevel: emotion.emphasisLevel,
    changeIntensity: emotion.changeIntensity,
    detectedSlang: slang.detectedSlang,
    detectedProfanity: profanity.detectedProfanity,
    explicitConstraints: intent.extractedIntent.constraints,
    ambiguities: assumptionOut.unresolvedAmbiguities.map((a) => a.text),
    confidence: ruleConfidence,
  };

  const ir: PromptIR = {
    rawInput: request.rawInput,
    normalizedText: normalized.normalizedText,
    preservedTokens: normalized.preservedTokens,
    slopTranslations: normalized.slopTranslations,
    typoCorrections: normalized.typoCorrections,
    extractedIntent: intent.extractedIntent,
    emotionalContext: {
      frustrationLevel: emotion.frustrationLevel,
      urgency: normalized.urgencySignal,
      profanityDetected: profanity.detectedProfanity.length > 0,
      painTargets: normalized.painTargets,
    },
    taskClassification: {
      primary: classification.primary,
      secondary: classification.secondary,
      categories: classification.categories,
      confidence: classification.confidence,
    },
    goals: [
      {
        id: 'goal-primary',
        text: intent.extractedIntent.primaryObjective,
        provenance: 'explicit',
      },
      ...intent.extractedIntent.secondaryObjectives.map((text, idx) => ({
        id: `goal-sec-${idx + 1}`,
        text,
        provenance: 'explicit' as const,
      })),
    ],
    targets: intent.targets.map((text, idx) => ({
      id: `tgt-${idx + 1}`,
      text,
      provenance: 'explicit' as const,
    })),
    constraints: combinedConstraints,
    desiredOutcomes: intent.extractedIntent.desiredOutcomes.map((text, idx) => ({
      id: `out-${idx + 1}`,
      text,
      provenance: 'inferred' as const,
    })),
    existingFunctionality: intent.extractedIntent.existingFunctionalityRefs.map(
      (text, idx) => ({
        id: `ext-${idx + 1}`,
        text,
        provenance: 'explicit' as const,
      })
    ),
    addedRequirements: expansion.addedRequirements,
    nonFunctionalRequirements: expansion.nonFunctionalRequirements,
    errorHandlingGuidance: expansion.errorHandlingGuidance,
    completionConditions: expansion.completionConditions,
    assumptions: assumptionOut.assumptions,
    unresolvedAmbiguities: assumptionOut.unresolvedAmbiguities,
    verificationSteps: expansion.verificationSteps,
    ambiguityCandidates: assumptionOut.ambiguityCandidates,
    zeroContextActive: expansion.zeroContextActive,
    intentAnalysis,
  };

  // 10. Instruction Architecture
  const blueprint = timed(
    trace,
    'instruction_architecture',
    () =>
      buildInstructionBlueprint(
        ir,
        config,
        expansion.projectContextNotes,
        assumptionOut.selectedAmbiguityRequirement
      ),
    (sections) => `Built ${sections.length} instruction sections (${config.mode} / ${config.personality}).`
  );

  // 11. Quality Controller & Final Prompt Assembly (bounded 2-pass validation + platform adaptation)
  const composed = timed(
    trace,
    'quality_controller_and_assembly',
    () => composeFinalPrompt(blueprint, ir, config),
    (c) =>
      `Status=${c.validationReport.statusLabel}, assembled ${c.finalPrompt.length} char prompt.`
  );

  const slopScore = computeSlopScore(
    normalized,
    intent,
    config,
    composed.finalPrompt.length
  );

  const createdAt = new Date().toISOString();
  const id = `prompt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    createdAt,
    status: 'completed',
    rawInput: request.rawInput,
    enhancedPrompt: composed.finalPrompt,
    config,
    ir,
    slopScore,
    changes: composed.changes,
    assumptions: ir.assumptions,
    ambiguities: ir.ambiguityCandidates,
    critique: composed.issues,
    validationReport: composed.validationReport,
    intentAnalysis,
    revisions: [
      {
        id: `rev-1-${Date.now()}`,
        label: `Initial (${config.mode} · ${config.personality})`,
        createdAt,
        enhancedPrompt: composed.finalPrompt,
        config: structuredClone(config),
      },
    ],
    trace,
  };
}

function buildProjectContextNotesFromConfig(
  ir: PromptIR,
  config: UserConfig
): string[] {
  const notes: string[] = [];
  const ctx = config.injectedContext;
  if (ctx.techStack.length > 0) {
    notes.push(`Target stack: ${ctx.techStack.join(', ')}.`);
  } else if (ir.extractedIntent.technicalKeywords.length > 0) {
    notes.push(
      `Detected technical terms: ${ir.extractedIntent.technicalKeywords.join(', ')}.`
    );
  }
  if (ctx.targetFiles.length > 0) {
    notes.push(`Target files/paths: ${ctx.targetFiles.join(', ')}.`);
  }
  if (ctx.additionalNotes.trim()) {
    notes.push(`Project notes: ${ctx.additionalNotes.trim()}`);
  }
  if (ir.zeroContextActive) {
    notes.push(
      'Minimal technical context was provided; inspect the existing repository structure, package manifests, and conventions before implementing changes.'
    );
  }
  return notes;
}

function renderFromIR(
  ir: PromptIR,
  config: UserConfig,
  projectContextNotes: string[],
  selectedAmbiguityRequirement?: string
) {
  const blueprint = buildInstructionBlueprint(
    ir,
    config,
    projectContextNotes,
    selectedAmbiguityRequirement
  );
  const composed = composeFinalPrompt(blueprint, ir, config);
  return { blueprint, composed };
}

/**
 * Re-renders the prompt cleanly when the user edits or removes assumptions
 * without discarding original intent or requiring a full regeneration.
 */
export function rebuildWithAssumptions(
  previousResult: TransformationResult,
  nextAssumptions: TaggedItem[]
): TransformationResult {
  if (!previousResult.ir) return previousResult;

  const updatedIr: PromptIR = {
    ...previousResult.ir,
    assumptions: nextAssumptions,
  };

  const projectContextNotes = buildProjectContextNotesFromConfig(
    updatedIr,
    previousResult.config
  );
  const { composed } = renderFromIR(
    updatedIr,
    previousResult.config,
    projectContextNotes
  );

  const nextRevisions = [
    ...(previousResult.revisions ?? []),
    {
      id: `rev-asm-${Date.now()}`,
      label: `Updated assumptions (${nextAssumptions.length})`,
      createdAt: new Date().toISOString(),
      enhancedPrompt: composed.finalPrompt,
      config: structuredClone(previousResult.config),
    },
  ];

  return {
    ...previousResult,
    enhancedPrompt: composed.finalPrompt,
    ir: updatedIr,
    assumptions: nextAssumptions,
    changes: composed.changes,
    critique: composed.issues,
    validationReport: composed.validationReport,
    revisions: nextRevisions,
  };
}

/**
 * Regenerates the prompt for another platform directly from the platform-neutral
 * intermediate representation (`ir`), preventing any intent or context loss.
 */
export function switchPlatformFromResult(
  previousResult: TransformationResult,
  platform: PlatformTarget
): TransformationResult {
  const nextConfig: UserConfig = {
    ...structuredClone(previousResult.config),
    platform,
  };

  if (!previousResult.ir) {
    return runPromptPipeline({
      rawInput: previousResult.rawInput,
      config: nextConfig,
    });
  }

  const projectContextNotes = buildProjectContextNotesFromConfig(
    previousResult.ir,
    nextConfig
  );

  let selectedAmbiguityRequirement: string | undefined;
  if (nextConfig.selectedAmbiguityId) {
    selectedAmbiguityRequirement = previousResult.ambiguities.find(
      (a) => a.id === nextConfig.selectedAmbiguityId
    )?.injectedRequirement;
  }

  const { composed } = renderFromIR(
    previousResult.ir,
    nextConfig,
    projectContextNotes,
    selectedAmbiguityRequirement
  );

  return {
    ...previousResult,
    config: nextConfig,
    enhancedPrompt: composed.finalPrompt,
    changes: composed.changes,
    critique: composed.issues,
    validationReport: composed.validationReport,
    revisions: [
      ...(previousResult.revisions ?? []),
      {
        id: `rev-plat-${Date.now()}`,
        label: `Switched platform (${platform})`,
        createdAt: new Date().toISOString(),
        enhancedPrompt: composed.finalPrompt,
        config: structuredClone(nextConfig),
      },
    ],
  };
}
