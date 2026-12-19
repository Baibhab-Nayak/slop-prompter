import type {
  ChangeSummaryItem,
  CritiqueIssue,
  InstructionSection,
  PromptIR,
  UserConfig,
  ValidationReport,
} from '../core/types';
import { TASK_DEFINITION_MAP } from '../dictionaries/tasks';
import { runQualityController } from './09-qualityController';

export interface ComposedPromptResult {
  finalPrompt: string;
  changes: ChangeSummaryItem[];
  issues: CritiqueIssue[];
  validationReport: ValidationReport;
}

export function composeFinalPrompt(
  sections: InstructionSection[],
  ir: PromptIR,
  config: UserConfig
): ComposedPromptResult {
  const controlled = runQualityController(sections, ir, config);
  const finalPrompt = controlled.adaptedPrompt;

  const changes: ChangeSummaryItem[] = [];

  changes.push({
    id: 'chg-objective',
    category: 'objective',
    title: 'Identified actual objective',
    detail:
      ir.extractedIntent.secondaryObjectives.length > 0
        ? `Separated primary objective ("${ir.extractedIntent.primaryObjective}") and ${ir.extractedIntent.secondaryObjectives.length} secondary objective(s).`
        : `Extracted primary objective: "${ir.extractedIntent.primaryObjective}".`,
  });

  const catLabels = ir.taskClassification.categories
    .map((c) => TASK_DEFINITION_MAP[c]?.label ?? c)
    .join(' + ');

  changes.push({
    id: 'chg-classification',
    category: 'requirements',
    title: `Classified task (${catLabels})`,
    detail: `Applied ${config.mode} generation depth with task-specific context expansion (${ir.addedRequirements.length} contextual item(s)).`,
  });

  if (ir.typoCorrections.length > 0 || ir.slopTranslations.length > 0) {
    changes.push({
      id: 'chg-normalization',
      category: 'implementation',
      title: 'Normalized slang and spelling',
      detail: `Resolved ${ir.typoCorrections.length} typo(s) and ${ir.slopTranslations.length} slang/shorthand term(s) while preserving technical terms.`,
    });
  }

  if (ir.assumptions.length > 0) {
    changes.push({
      id: 'chg-assumptions',
      category: 'requirements',
      title: 'Separated assumptions from explicit requirements',
      detail: `Listed ${ir.assumptions.length} explicit assumption(s) separately so they can be verified or adjusted.`,
    });
  }

  if (config.dontBreakMyShit || ir.constraints.length > 0) {
    changes.push({
      id: 'chg-preservation',
      category: 'preservation',
      title: 'Added preservation & constraint guardrails',
      detail: config.dontBreakMyShit
        ? 'Included inspect-first and non-regression rules via Don’t Break My Shit mode.'
        : `Included ${ir.constraints.length} explicit constraint(s).`,
    });
  }

  if (ir.verificationSteps.length > 0) {
    changes.push({
      id: 'chg-verification',
      category: 'verification',
      title: 'Added verification criteria',
      detail: `Added ${ir.verificationSteps.length} actionable completion check(s).`,
    });
  }

  changes.push({
    id: 'chg-platform-adapter',
    category: 'platform_adaptation',
    title: `Adapted structure for ${controlled.displayName}`,
    detail:
      controlled.adaptationNotes.length > 0
        ? controlled.adaptationNotes.join(' ')
        : `Structured sections and workflow framing for ${controlled.displayName}.`,
  });

  if (controlled.validationReport.autoCorrections.length > 0) {
    changes.push({
      id: 'chg-quality-repair',
      category: 'preservation',
      title: `Quality Controller applied ${controlled.validationReport.autoCorrections.length} automatic correction(s)`,
      detail: controlled.validationReport.autoCorrections.join(' '),
    });
  }

  return {
    finalPrompt,
    changes,
    issues: controlled.issues,
    validationReport: controlled.validationReport,
  };
}
