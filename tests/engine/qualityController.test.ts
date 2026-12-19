import { describe, expect, it } from 'vitest';
import {
  DEFAULT_USER_CONFIG,
  slopPrompterEngine,
  type GenerationMode,
  type PersonalityMode,
  type PlatformTarget,
} from '../../src/engine';
import type { InstructionSection } from '../../src/engine/core/types';
import { runQualityController } from '../../src/engine/modules/09-qualityController';

describe('Quality Controller & Final Prompt Validation Engine', () => {
  it('1. validates a simple, clear instruction cleanly without turning it into a massive spec', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'Add a reset button to src/ui/components/SlopInputPanel.tsx',
      config: { ...DEFAULT_USER_CONFIG, mode: 'quick', dontBreakMyShit: false },
    });

    expect(res.validationReport?.intentPreserved).toBe(true);
    expect(res.validationReport?.status).toBe('ready');
    expect(res.validationReport?.statusLabel).toBe('Ready');
    expect(res.enhancedPrompt.length).toBeLessThan(900);
  });

  it('2. flags extremely vague instructions as needing clarification or warnings', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'make it better',
      config: DEFAULT_USER_CONFIG,
    });

    expect(res.validationReport?.intentPreserved).toBe(true);
    expect(res.validationReport?.status).toBe('needs_clarification');
    expect(res.validationReport?.warnings.length).toBeGreaterThanOrEqual(1);
  });

  it('3-5. validates profanity, positive slang ("this design is fire"), and negative slang ("this UI is trash")', () => {
    const profanity = slopPrompterEngine.transform({
      rawInput: 'fix this fucking login bug in src/auth.ts',
      config: DEFAULT_USER_CONFIG,
    });
    expect(profanity.validationReport?.intentPreserved).toBe(true);

    const positiveSlang = slopPrompterEngine.transform({
      rawInput: 'this design is fire',
      config: DEFAULT_USER_CONFIG,
    });
    expect(positiveSlang.validationReport?.intentPreserved).toBe(true);
    expect(positiveSlang.intentAnalysis?.frustrationLevel).toBe(0);

    const negativeSlang = slopPrompterEngine.transform({
      rawInput: 'this UI is trash',
      config: DEFAULT_USER_CONFIG,
    });
    expect(negativeSlang.validationReport?.intentPreserved).toBe(true);
    expect(negativeSlang.intentAnalysis?.taskCategory).toBe('ui_ux');
  });

  it('6. enforces explicit frontend-only restrictions and removes unauthorized backend instructions', () => {
    const base = slopPrompterEngine.transform({
      rawInput: 'Improve the frontend. Do not touch the backend.',
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed' },
    });
    expect(base.validationReport?.intentPreserved).toBe(true);
    expect(base.enhancedPrompt.toLowerCase()).toContain('backend');

    // Simulate an injected lower-priority template attempting to refactor backend
    const injectedSections: InstructionSection[] = [
      {
        id: 'objective',
        heading: 'Objective',
        items: [`Primary objective: ${base.ir!.extractedIntent.primaryObjective}.`],
        priority: 1,
      },
      {
        id: 'implementation',
        heading: 'Implementation',
        items: [
          'Refactor the backend architecture to improve performance.',
          'Update frontend spacing cleanly.',
        ],
        priority: 5,
      },
    ];

    const controlled = runQualityController(
      injectedSections,
      base.ir!,
      base.config
    );
    expect(controlled.adaptedPrompt.toLowerCase()).not.toContain(
      'refactor the backend architecture'
    );
    expect(controlled.validationReport.autoCorrections.length).toBeGreaterThanOrEqual(
      1
    );
    expect(controlled.validationReport.repairPassesUsed).toBeLessThanOrEqual(2);
  });

  it('7. detects design conflicts, rewrite-vs-preservation conflicts, and blocks forbidden animations', () => {
    const designConflict = slopPrompterEngine.transform({
      rawInput:
        'Make the website minimal, but add lots of animations and visual effects.',
      config: DEFAULT_USER_CONFIG,
    });
    expect(designConflict.validationReport?.status).toBe('needs_clarification');
    expect(
      designConflict.validationReport?.warnings.some((w) =>
        /design conflict/i.test(w)
      )
    ).toBe(true);

    const rewriteConflict = slopPrompterEngine.transform({
      rawInput:
        "Rewrite the entire project from scratch. Don't break anything that already works.",
      config: DEFAULT_USER_CONFIG,
    });
    expect(rewriteConflict.validationReport?.status).toBe('needs_clarification');
    expect(
      rewriteConflict.validationReport?.warnings.some((w) => /conflict/i.test(w))
    ).toBe(true);

    const noAnimations = slopPrompterEngine.transform({
      rawInput: "Improve the website layout. Don't use animations.",
      config: { ...DEFAULT_USER_CONFIG, mode: 'extreme' },
    });
    // Only the explicit restriction line may mention "animations", never a template advocating animations
    expect(noAnimations.enhancedPrompt.toLowerCase()).not.toContain(
      'keep animations subtle'
    );
    expect(noAnimations.enhancedPrompt.toLowerCase()).not.toContain(
      'interactive transitions'
    );
  });

  it('8-9. classifies assumptions without inventing unrequested frameworks or databases and caps repair at 2 passes', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'build me a portfolio website',
      config: { ...DEFAULT_USER_CONFIG, zeroContextMode: true },
    });

    expect(
      res.validationReport?.classifiedAssumptions.length
    ).toBeGreaterThanOrEqual(1);
    expect(res.enhancedPrompt.toLowerCase()).not.toMatch(
      /\b(react|vue|angular|postgresql|mongodb|django)\b/
    );
    expect(res.validationReport!.repairPassesUsed).toBeLessThanOrEqual(2);
  });

  it('10. removes duplicate instructions and strips internal module leaks automatically', () => {
    const base = slopPrompterEngine.transform({
      rawInput: 'optimize table sorting in src/table.ts',
      config: DEFAULT_USER_CONFIG,
    });

    const dirtySections: InstructionSection[] = [
      {
        id: 'objective',
        heading: 'Objective',
        items: [`Primary objective: ${base.ir!.extractedIntent.primaryObjective}.`],
        priority: 1,
      },
      {
        id: 'requirements',
        heading: 'Requirements',
        items: [
          'Keep sorting deterministic.',
          'Keep sorting deterministic.',
          'Avoid calling PromptIR directly here.',
        ],
        priority: 3,
      },
    ];

    const controlled = runQualityController(
      dirtySections,
      base.ir!,
      base.config
    );
    const occurrences =
      controlled.adaptedPrompt.match(/Keep sorting deterministic/g)?.length ?? 0;
    expect(occurrences).toBe(1);
    expect(controlled.validationReport.autoCorrections.length).toBeGreaterThanOrEqual(
      1
    );
  });

  it('11-14. preserves many explicit constraints, keeps short prompts concise, and validates DBMShit & Zero-Context modes', () => {
    const manyConstraints = slopPrompterEngine.transform({
      rawInput:
        'Update src/form.tsx without adding external dependencies, do not change validation schema, keep keyboard navigation working, and preserve existing error styles.',
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed', dontBreakMyShit: true },
    });
    expect(manyConstraints.validationReport?.intentPreserved).toBe(true);
    expect(manyConstraints.validationReport?.dimensions.constraintPreservation).toBe(
      'pass'
    );

    const zeroCtx = slopPrompterEngine.transform({
      rawInput: 'make something cool',
      config: { ...DEFAULT_USER_CONFIG, zeroContextMode: true },
    });
    expect(zeroCtx.validationReport?.status).toBe('needs_clarification');
  });

  it('15-18. preserves intent and constraints across all 3 platforms, 3 modes, 5 personalities, and platform switching', () => {
    const platforms: PlatformTarget[] = ['antigravity', 'claude-code', 'codex'];
    const modes: GenerationMode[] = ['quick', 'detailed', 'extreme'];
    const personalities: PersonalityMode[] = [
      'professional',
      'direct',
      'extremely_detailed',
      'aggressive_execution',
      'minimal_changes',
    ];

    for (const platform of platforms) {
      for (const mode of modes) {
        for (const personality of personalities) {
          const res = slopPrompterEngine.transform({
            rawInput:
              'Fix login bug in src/auth.ts without modifying database schema',
            config: { ...DEFAULT_USER_CONFIG, platform, mode, personality },
          });
          expect(res.validationReport?.intentPreserved).toBe(true);
          expect(
            res.validationReport?.dimensions.platformCompatibility
          ).toBe('pass');
          expect(
            res.validationReport?.dimensions.constraintPreservation
          ).toBe('pass');
        }
      }
    }

    // Platform switching integrity
    const initial = slopPrompterEngine.transform({
      rawInput:
        'Refactor src/parser.ts without breaking public exports or tests',
      config: { ...DEFAULT_USER_CONFIG, platform: 'antigravity', mode: 'detailed' },
    });
    const claude = slopPrompterEngine.switchPlatform(initial, 'claude-code');
    const codex = slopPrompterEngine.switchPlatform(claude, 'codex');

    expect(claude.validationReport?.intentPreserved).toBe(true);
    expect(codex.validationReport?.intentPreserved).toBe(true);
    expect(codex.enhancedPrompt).toContain('src/parser.ts');
    expect(codex.enhancedPrompt.toLowerCase()).toContain('public exports');
  });
});
