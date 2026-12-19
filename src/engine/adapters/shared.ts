import type {
  InstructionSection,
  PromptIR,
  UserConfig,
} from '../core/types';
import type { AdaptedPromptOutput, PlatformConfig } from './types';

function dedupeStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase().replace(/[.\s]+$/g, '');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function formatContextItems(
  items: string[],
  style: PlatformConfig['contextFormatStyle']
): string[] {
  if (style !== 'key_value') return items;

  return items.map((item) => {
    if (item.startsWith('Target stack:')) {
      return `Stack: ${item.replace(/^Target stack:\s*/i, '')}`;
    }
    if (item.startsWith('Target files/paths:')) {
      return `Relevant Files: ${item.replace(/^Target files\/paths:\s*/i, '')}`;
    }
    if (item.startsWith('Detected technical terms:')) {
      return `Tech Signals: ${item.replace(/^Detected technical terms:\s*/i, '')}`;
    }
    if (item.startsWith('Identified target areas:')) {
      const val = item.replace(/^Identified target areas:\s*/i, '');
      return /[/.]/.test(val)
        ? `Relevant Files: ${val}`
        : `Target Areas: ${val}`;
    }
    if (item.startsWith('Task classification:')) {
      return `Classification: ${item.replace(/^Task classification:\s*/i, '')}`;
    }
    if (item.startsWith('Project notes:')) {
      return `Notes: ${item.replace(/^Project notes:\s*/i, '')}`;
    }
    return item;
  });
}

function isSimpleQuickTask(ir: PromptIR, config: UserConfig): boolean {
  return (
    config.mode === 'quick' &&
    ir.goals.length <= 1 &&
    ir.extractedIntent.constraints.length <= 1 &&
    config.personality !== 'extremely_detailed'
  );
}

/**
 * Shared deterministic adapter renderer driven purely by PlatformConfig.
 * Guarantees intent, requirements, constraints, and assumptions are preserved
 * while adapting structure, ordering, workflow guidance, and formatting per platform.
 */
export function renderWithPlatformConfig(
  sections: InstructionSection[],
  ir: PromptIR,
  config: UserConfig,
  platformConfig: PlatformConfig
): AdaptedPromptOutput {
  const cloned = sections.map((s) => ({
    ...s,
    items: [...s.items],
  }));

  const sectionMap = new Map<string, InstructionSection>();
  for (const sec of cloned) {
    sectionMap.set(sec.id, sec);
  }

  const adaptationNotes: string[] = [];
  const simpleQuick = isSimpleQuickTask(ir, config);
  const hasExplicitTargets =
    ir.targets.length > 0 || config.injectedContext.targetFiles.length > 0;

  // 1. Apply platform exploration guidance (if configured and appropriate)
  if (platformConfig.explorationGuidance) {
    const exp = platformConfig.explorationGuidance;
    const shouldSkip =
      exp.skipWhenQuickWithTargets && config.mode === 'quick' && hasExplicitTargets;

    if (!shouldSkip) {
      const existing = sectionMap.get(exp.sectionId);
      if (existing) {
        existing.items = dedupeStrings([...exp.items, ...existing.items]);
      } else {
        sectionMap.set(exp.sectionId, {
          id: exp.sectionId,
          heading:
            platformConfig.sectionHeadingOverrides[exp.sectionId] ??
            'Repository Context',
          items: [...exp.items],
          priority: 2,
        });
      }
      adaptationNotes.push(
        `Included ${platformConfig.displayName} exploration guidance.`
      );
    }
  }

  // 2. Apply platform planning / workflow guidance (skipped on trivial quick tasks if configured)
  if (platformConfig.planningGuidance) {
    const plan = platformConfig.planningGuidance;
    if (plan.includeWhenQuickSimple || !simpleQuick) {
      const existing = sectionMap.get(plan.sectionId);
      if (existing) {
        existing.items = dedupeStrings([...plan.items, ...existing.items]);
      } else if (config.mode !== 'quick' || config.personality === 'extremely_detailed') {
        sectionMap.set(plan.sectionId, {
          id: plan.sectionId,
          heading:
            platformConfig.sectionHeadingOverrides[plan.sectionId] ??
            'Implementation Approach',
          items: [...plan.items],
          priority: 5,
        });
      }
      adaptationNotes.push(
        `Applied ${platformConfig.displayName} planning & workflow framing.`
      );
    } else {
      adaptationNotes.push(
        `Skipped heavy planning overhead for simple quick task on ${platformConfig.displayName}.`
      );
    }
  }

  // 3. Apply platform verification & reporting guidance
  const verifySection = sectionMap.get('verification');
  if (verifySection) {
    const extras =
      config.mode === 'quick'
        ? platformConfig.verificationGuidance.slice(0, 1)
        : platformConfig.verificationGuidance;
    verifySection.items = dedupeStrings([...verifySection.items, ...extras]);
  }

  if (
    platformConfig.reportingGuidance &&
    platformConfig.reportingGuidance.length > 0 &&
    config.mode !== 'quick'
  ) {
    const targetSec =
      sectionMap.get('completion') ?? sectionMap.get('verification');
    if (targetSec) {
      targetSec.items = dedupeStrings([
        ...targetSec.items,
        ...platformConfig.reportingGuidance,
      ]);
    }
  }

  // 4. Order sections according to platformConfig.sectionOrder while honoring personality emphasis
  const orderIndex = new Map<string, number>();
  platformConfig.sectionOrder.forEach((id, idx) => orderIndex.set(id, idx));

  const orderedSections = Array.from(sectionMap.values())
    .filter((s) => s.items.length > 0)
    .sort((a, b) => {
      // Minimal Changes keeps restrictions/constraints elevated even across adapters
      if (config.personality === 'minimal_changes') {
        if (a.id === 'restrictions' && b.id !== 'objective') return -1;
        if (b.id === 'restrictions' && a.id !== 'objective') return 1;
      }
      // Aggressive Execution elevates verification/completion slightly before assumptions
      if (config.personality === 'aggressive_execution') {
        if (a.id === 'verification' && b.id === 'assumptions') return -1;
        if (b.id === 'verification' && a.id === 'assumptions') return 1;
      }

      const idxA = orderIndex.get(a.id) ?? 100 + a.priority;
      const idxB = orderIndex.get(b.id) ?? 100 + b.priority;
      return idxA - idxB;
    })
    .map((sec) => {
      const heading =
        platformConfig.sectionHeadingOverrides[sec.id] ?? sec.heading;
      const formattedItems =
        sec.id === 'context'
          ? formatContextItems(sec.items, platformConfig.contextFormatStyle)
          : sec.items;

      return {
        ...sec,
        heading,
        items: dedupeStrings(formattedItems),
      };
    });

  // 5. Render final formatted prompt
  const blocks: string[] = [];
  for (const section of orderedSections) {
    const useNumbered =
      platformConfig.bulletStyle === 'numbered_steps_for_impl' &&
      (section.id === 'implementation' || section.id === 'verification');

    const lines = section.items.map((item, index) =>
      useNumbered ? `${index + 1}. ${item}` : `- ${item}`
    );
    blocks.push(`## ${section.heading}\n${lines.join('\n')}`);
  }

  return {
    platform: platformConfig.id,
    displayName: platformConfig.displayName,
    formattedPrompt: blocks.join('\n\n').trim(),
    sections: orderedSections,
    adaptationNotes,
  };
}
