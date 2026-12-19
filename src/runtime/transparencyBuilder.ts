import type { RuntimeConfigV2 } from '../config/types';
import type { SlopScoreReport } from '../engine/core/types';
import type { StructuredGuidanceBuckets } from '../engine/v2/injectionManager';
import type {
  DeliveryStatus,
  PromptProcessingRecord,
  RuntimeErrorInfo,
  RuntimeProcessingStatus,
  RuntimeSkipReason,
  SlopScoreTransparency,
  UniversalEnhancementRequest,
} from '../shared/runtimeProtocol';
import type { ResolvedProjectContext } from './contextProvider';
import type { CoordinatedEnhancement } from './enhancementCoordinator';

const SECRET_KEY_REGEX =
  /(?:token|secret|password|passwd|apikey|api_key|credential|authorization|auth_header|private_key)/i;

const SECRET_VALUE_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  { regex: /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: 'Bearer [REDACTED]' },
  { regex: /\bsk-[A-Za-z0-9]{12,}\b/g, replacement: '[REDACTED_KEY]' },
  { regex: /\bgh[pousr]_[A-Za-z0-9]{12,}\b/g, replacement: '[REDACTED_GH_TOKEN]' },
  { regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g, replacement: '[REDACTED_API_KEY]' },
  {
    regex:
      /(\b(?:API_KEY|SECRET|TOKEN|PASSWORD|AUTH_TOKEN|ACCESS_KEY)\s*[:=]\s*["']?)[^\s"';]+(["']?)/gi,
    replacement: '$1[REDACTED]$2',
  },
];

export function redactTextSecrets(
  input: string
): { text: string; redactedCount: number } {
  let out = input;
  let count = 0;
  for (const rule of SECRET_VALUE_PATTERNS) {
    out = out.replace(rule.regex, (...args) => {
      count += 1;
      if (rule.replacement.includes('$1') && args.length >= 3) {
        return `${String(args[1])}[REDACTED]${String(args[2] ?? '')}`;
      }
      return rule.replacement;
    });
  }
  return { text: out, redactedCount: count };
}

export function redactObjectSecrets<T>(value: T): {
  sanitized: T;
  redactedCount: number;
} {
  let total = 0;

  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') {
      const res = redactTextSecrets(node);
      total += res.redactedCount;
      return res.text;
    }
    if (Array.isArray(node)) {
      return node.map(walk);
    }
    if (node && typeof node === 'object') {
      const obj: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(node)) {
        if (SECRET_KEY_REGEX.test(key)) {
          total += 1;
          obj[key] = '[REDACTED]';
          continue;
        }
        obj[key] = walk(val);
      }
      return obj;
    }
    return node;
  };

  return { sanitized: walk(value) as T, redactedCount: total };
}

export function buildSlopScoreTransparency(
  report?: SlopScoreReport | null,
  buckets?: StructuredGuidanceBuckets
): SlopScoreTransparency | undefined {
  if (!report) return undefined;

  const detectedProblems: string[] = [];
  if (report.factors.vaguenessPenalty >= 10) {
    detectedProblems.push(
      `High vagueness penalty (${report.factors.vaguenessPenalty}/30): brief or underspecified action verbs.`
    );
  }
  if (report.factors.slangDensity >= 6) {
    detectedProblems.push(
      `Informal slang/typo density (${report.factors.slangDensity}/20) required deterministic normalization.`
    );
  }
  if (report.factors.profanityIntensity >= 5) {
    detectedProblems.push(
      `Emotional emphasis or profanity (${report.factors.profanityIntensity}/15) normalized without expanding scope.`
    );
  }
  if (report.factors.missingContextPenalty >= 12) {
    detectedProblems.push(
      `Missing context penalty (${report.factors.missingContextPenalty}/20): omitted explicit stack, target files, or constraints.`
    );
  }
  if (report.factors.structuralDeficit >= 8) {
    detectedProblems.push(
      `Structural deficit (${report.factors.structuralDeficit}/15): single-block input lacked explicit sections or clauses.`
    );
  }
  if (detectedProblems.length === 0) {
    detectedProblems.push(
      'Original input showed clear structure and minimal ambiguity under heuristic factors.'
    );
  }

  const suggestedImprovements: string[] = [];
  if (buckets) {
    if (buckets.essentialInstructions.length > 0) {
      suggestedImprovements.push(
        `Added ${buckets.essentialInstructions.length} structured action/verification instruction(s).`
      );
    }
    if (buckets.explicitConstraints.length > 0) {
      suggestedImprovements.push(
        `Pinned ${buckets.explicitConstraints.length} explicit boundary or preservation constraint(s).`
      );
    }
    if (buckets.relevantProjectContext.length > 0) {
      suggestedImprovements.push(
        `Grounded request with ${buckets.relevantProjectContext.length} repository context item(s).`
      );
    }
    if (buckets.importantAssumptions.length > 0) {
      suggestedImprovements.push(
        `Surfaced ${buckets.importantAssumptions.length} explicit assumption(s) or clarifying question(s).`
      );
    }
  }
  if (suggestedImprovements.length === 0) {
    suggestedImprovements.push(
      'Retained direct instruction without adding extraneous scaffolding.'
    );
  }

  const scoreChangeExplanation =
    report.outputClarityScore !== null
      ? `Heuristic input score (${report.inputScore}/100, "${report.label}") measures raw vagueness, slang/profanity density, missing context, and structure; post-structuring clarity heuristic (${report.outputClarityScore}/100) reflects structured guidance framing. Not an objective intelligence metric.`
      : `Heuristic input score (${report.inputScore}/100, "${report.label}") is a deterministic indicator of raw prompt structure and specificity, not an objective quality guarantee.`;

  return {
    inputScore: report.inputScore,
    outputClarityScore: report.outputClarityScore,
    grade: report.grade,
    label: report.label,
    isHeuristic: true,
    factors: { ...report.factors },
    detectedProblems,
    suggestedImprovements,
    scoreChangeExplanation,
  };
}

export function buildDecisionExplanations(params: {
  request: UniversalEnhancementRequest;
  config: RuntimeConfigV2;
  coordinated: CoordinatedEnhancement;
  project: ResolvedProjectContext;
}): string[] {
  const { request, config, coordinated, project } = params;
  const explanations: string[] = [];
  const ir = coordinated.engineResult.ir;
  const taskCat = ir?.taskClassification.primary ?? 'unknown';

  // 1. Task classification explanation
  if (taskCat === 'debugging' || taskCat === 'bugfix') {
    explanations.push(
      `Detected a debugging/bug-fixing request (${taskCat}), so unrelated redesign instructions were avoided.`
    );
  } else if (taskCat !== 'unknown') {
    explanations.push(
      `Classified primary task category as "${taskCat}" and scoped guidance to matching engineering checks.`
    );
  }

  // 2. Adaptive intensity decision
  if (coordinated.adaptive.level === 'minimal') {
    explanations.push(
      `Kept enhancement minimal (${coordinated.adaptive.reason})`
    );
  } else if (coordinated.adaptive.level === 'clarification_required') {
    explanations.push(
      `Flagged ambiguity or conflict (${coordinated.adaptive.ambiguityKind}) instead of inventing missing requirements.`
    );
  } else {
    explanations.push(
      `Selected "${coordinated.adaptive.level}" enhancement depth (${coordinated.adaptive.reason})`
    );
  }

  // 3. Explicit constraints & Don't Break My Shit preservation
  if (coordinated.explicitConstraints.length > 0) {
    explanations.push(
      `Preserved ${coordinated.explicitConstraints.length} explicit constraint(s) and protection boundaries.`
    );
  } else if (config.preferences.dontBreakMyShit) {
    explanations.push(
      'Applied Don\'t Break My Shit preservation preferences while keeping your original request as authority.'
    );
  }

  // 4. Slang / profanity handling
  const slangCount = ir?.intentAnalysis?.detectedSlang.length ?? 0;
  const profanityCount = ir?.intentAnalysis?.detectedProfanity.length ?? 0;
  if (config.enhancement.interpretSlangAndProfanity && (slangCount > 0 || profanityCount > 0)) {
    explanations.push(
      'Interpreted informal/emphatic wording into literal engineering intent without automatically expanding change scope.'
    );
  } else if (!config.enhancement.interpretSlangAndProfanity) {
    explanations.push(
      'Slang/profanity interpretation disabled by configuration; processed prompt literally.'
    );
  }

  // 5. Project context grounding
  const scanned = project.scanned;
  const scannedLangs = scanned?.languages ?? [];
  const scannedFrameworks = scanned?.frameworks ?? [];
  const scannedFiles = scanned?.relevantFiles ?? [];
  const hasScannedData = Boolean(
    scanned &&
      (scannedLangs.length > 0 ||
        scannedFrameworks.length > 0 ||
        scannedFiles.length > 0 ||
        scanned.testCommand)
  );
  if (hasScannedData && scanned) {
    const parts: string[] = [];
    if (scannedLangs.length > 0) {
      parts.push(`stack (${scannedLangs.join(', ')})`);
    }
    if (scannedFiles.length > 0) {
      parts.push(`${scannedFiles.length} relevant file(s)`);
    }
    if (scanned.testCommand) {
      parts.push(`test command (${scanned.testCommand})`);
    }
    explanations.push(
      `Used bounded repository context [${parts.join(', ')}] to ground guidance.`
    );
  } else if (!config.projectAwareness.enabled) {
    explanations.push(
      'Project awareness disabled in configuration; generated repository-neutral guidance.'
    );
  } else if (!request.projectRoot) {
    explanations.push(
      'No repository root supplied by caller; generated project-neutral guidance without guessing stack details.'
    );
  }

  return explanations;
}

export function computeDeliveryInfo(params: {
  request: UniversalEnhancementRequest;
  status: RuntimeProcessingStatus;
  skipReason?: RuntimeSkipReason;
  guidanceText: string;
  error?: RuntimeErrorInfo;
}): {
  deliveryStatus: DeliveryStatus;
  deliveryMode: PromptProcessingRecord['deliveryMode'];
  deliveryNote: string;
} {
  const { request, status, skipReason, guidanceText, error } = params;

  if (status === 'skipped') {
    return {
      deliveryStatus: 'skipped',
      deliveryMode: 'skipped',
      deliveryNote: `Enhancement skipped (${skipReason ?? 'policy'}); original prompt passed through unchanged.`,
    };
  }

  if (status === 'fallback' || status === 'error') {
    if (error?.code === 'TIMEOUT') {
      return {
        deliveryStatus: 'timed_out',
        deliveryMode: 'skipped',
        deliveryNote: 'Runtime timed out before guidance completed; failed open so agent continues uninterrupted.',
      };
    }
    if (error?.code === 'VALIDATION_ERROR' || error?.code === 'MALFORMED_JSON') {
      return {
        deliveryStatus: 'rejected',
        deliveryMode: 'skipped',
        deliveryNote: `Request rejected (${error.code}): ${error.message}`,
      };
    }
    return {
      deliveryStatus: 'not_attempted',
      deliveryMode: 'skipped',
      deliveryNote: error?.message ?? 'Enhancement failed open without injecting guidance.',
    };
  }

  if (request.capabilities?.canInjectContext === false) {
    return {
      deliveryStatus: 'unsupported',
      deliveryMode: 'not_supported',
      deliveryNote: 'Caller capabilities reported context injection unsupported for this event.',
    };
  }

  if (!guidanceText.trim()) {
    return {
      deliveryStatus: 'skipped',
      deliveryMode: 'skipped',
      deliveryNote: 'No supplementary guidance generated.',
    };
  }

  return {
    deliveryStatus: 'delivered',
    deliveryMode: 'supplementary_context',
    deliveryNote:
      'Returned supplementary context guidance to caller (original user prompt preserved unmodified).',
  };
}

export function buildPromptProcessingRecord(params: {
  request: UniversalEnhancementRequest & { requestId: string };
  config: RuntimeConfigV2;
  coordinated?: CoordinatedEnhancement;
  project?: ResolvedProjectContext;
  status: RuntimeProcessingStatus;
  skipReason?: RuntimeSkipReason;
  guidanceText: string;
  durationMs: number;
  timestamp: string;
  error?: RuntimeErrorInfo;
  includeRawPrompt?: boolean;
}): PromptProcessingRecord {
  const {
    request,
    config,
    coordinated,
    project,
    status,
    skipReason,
    guidanceText,
    durationMs,
    timestamp,
    error,
    includeRawPrompt = true,
  } = params;

  const platformCfg = config.platforms[request.platform];
  const phrasingStyle =
    coordinated?.phrasingStyle ??
    request.capabilities?.phrasingStyle ??
    platformCfg?.capabilities.phrasingStyle ??
    'structured_bullets';

  const ir = coordinated?.engineResult.ir;
  const scanned = project?.scanned;
  const scannedLangs = scanned?.languages ?? [];
  const scannedFrameworks = scanned?.frameworks ?? [];
  const scannedFiles = scanned?.relevantFiles ?? [];
  const hasProjectCtx = Boolean(
    scanned &&
      (scannedLangs.length > 0 ||
        scannedFrameworks.length > 0 ||
        scannedFiles.length > 0)
  );

  const preferencesApplied: string[] = [];
  if (config.preferences.dontBreakMyShit) preferencesApplied.push('dontBreakMyShit');
  if (config.preferences.preferMinimalChanges) preferencesApplied.push('preferMinimalChanges');
  if (config.preferences.avoidUnrelatedEdits) preferencesApplied.push('avoidUnrelatedEdits');
  if (config.preferences.preserveExistingArchitecture) {
    preferencesApplied.push('preserveExistingArchitecture');
  }
  if (config.preferences.preserveExistingFunctionality) {
    preferencesApplied.push('preserveExistingFunctionality');
  }
  if (config.preferences.avoidUnnecessaryDependencies) {
    preferencesApplied.push('avoidUnnecessaryDependencies');
  }
  if (config.preferences.preserveBackwardCompatibility) {
    preferencesApplied.push('preserveBackwardCompatibility');
  }
  if (config.preferences.runRelevantTests) preferencesApplied.push('runRelevantTests');
  if (config.preferences.preferredLanguages.length > 0) {
    preferencesApplied.push(
      `preferredLanguages(${config.preferences.preferredLanguages.join(',')})`
    );
  }

  const delivery = computeDeliveryInfo({
    request,
    status,
    skipReason,
    guidanceText,
    error,
  });

  const decisionExplanations =
    coordinated && project
      ? buildDecisionExplanations({
          request,
          config,
          coordinated,
          project,
        })
      : [
          delivery.deliveryNote,
        ];

  const hasPromptText = Boolean(request.prompt && request.prompt.length > 0);

  return {
    requestId: request.requestId,
    timestamp,
    platform: request.platform,
    sessionId: request.sessionId,
    projectRoot: request.projectRoot,
    originalPrompt: includeRawPrompt ? request.prompt : undefined,
    originalPromptRedacted: hasPromptText && !includeRawPrompt,
    dataProvenance: {
      originalPrompt: hasPromptText ? 'received' : 'unavailable',
      sessionId: request.sessionId ? 'received' : 'unavailable',
      projectContext: hasProjectCtx
        ? 'received'
        : request.projectContext
          ? 'received'
          : 'unavailable',
      intentAnalysis: ir ? 'inferred' : 'unavailable',
      delivery: delivery.deliveryStatus === 'not_attempted' ? 'unavailable' : 'received',
    },
    detectedIntent: ir
      ? {
          primaryObjective: ir.extractedIntent.primaryObjective,
          secondaryObjectives: ir.extractedIntent.secondaryObjectives,
          taskCategory: ir.taskClassification.primary,
          changeIntensity: ir.intentAnalysis?.changeIntensity ?? 'moderate',
          emotionalTone: ir.intentAnalysis?.emotionalTone ?? 'Neutral',
        }
      : undefined,
    selectedEnhancementMode:
      request.enhancementMode ?? config.defaultIntensity,
    selectedIntensity:
      coordinated?.selectedIntensity ??
      (config.defaultIntensity === 'minimal' || config.defaultIntensity === 'quick'
        ? 'quick'
        : config.defaultIntensity === 'extreme'
          ? 'extreme'
          : 'detailed'),
    adaptiveLevel: coordinated?.adaptive.level,
    selectedPersonality:
      coordinated?.selectedPersonality ?? config.defaultPersonality,
    detectedConstraints:
      coordinated?.explicitConstraints ??
      (ir ? ir.constraints.map((c) => c.text) : []),
    detectedAmbiguities:
      coordinated?.engineResult.ambiguities.map((a) => a.title) ?? [],
    projectContextUsed: {
      used: hasProjectCtx,
      projectName: scanned?.projectName ?? request.projectContext?.projectName,
      languages: scanned?.languages ?? request.projectContext?.languages ?? [],
      frameworks: scanned?.frameworks ?? request.projectContext?.frameworks ?? [],
      relevantFiles:
        scanned?.relevantFiles ?? request.projectContext?.relevantFiles ?? [],
      existingRulesDeduped: coordinated?.dedupedExistingRulesCount ?? 0,
    },
    preferencesApplied,
    generatedGuidance: {
      text: guidanceText,
      charCount: guidanceText.length,
      phrasingStyle,
      truncated: coordinated?.truncated ?? false,
    },
    decisionExplanations,
    slopScoreTransparency: buildSlopScoreTransparency(
      coordinated?.engineResult.slopScore,
      coordinated?.guidanceBuckets
    ),
    durationMs,
    runtimeStatus: status,
    skipReason,
    deliveryStatus: delivery.deliveryStatus,
    deliveryMode: delivery.deliveryMode,
    deliveryNote: delivery.deliveryNote,
    warnings: coordinated?.warnings ?? [],
    error,
  };
}
