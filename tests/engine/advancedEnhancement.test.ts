import { describe, expect, it } from 'vitest';
import {
  DEFAULT_USER_CONFIG,
  slopPrompterEngine,
  type GenerationMode,
  type PersonalityMode,
} from '../../src/engine';

const ALL_MODES: GenerationMode[] = ['quick', 'detailed', 'extreme'];
const ALL_PERSONALITIES: PersonalityMode[] = [
  'professional',
  'direct',
  'extremely_detailed',
  'aggressive_execution',
  'minimal_changes',
];

describe('Advanced Prompt Enhancement System (Prompt 05)', () => {
  it('expands vague website/portfolio requests responsibly without inventing personal data', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'Make me a portfolio website.',
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed' },
    });

    const lower = res.enhancedPrompt.toLowerCase();
    expect(lower).toContain('responsive');
    expect(lower).toContain('navigation');
    expect(lower).toContain('project showcase');
    expect(lower).toContain('do not invent user identity');
  });

  it('produces a comprehensive flagship Extreme Mode brief for futuristic dashboard without fake business metrics', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'build me a crazy futuristic dashboard',
      config: { ...DEFAULT_USER_CONFIG, mode: 'extreme' },
    });

    expect(res.enhancedPrompt).toContain('Design Direction');
    expect(res.enhancedPrompt).toContain('Requirements');
    expect(res.enhancedPrompt).toContain('Non-Functional Requirements');
    expect(res.enhancedPrompt).toContain('Planning & Implementation Workflow');
    expect(res.enhancedPrompt).toContain('Verification & Reporting');
    expect(res.enhancedPrompt).toContain('Completion Conditions');
    expect(res.enhancedPrompt.toLowerCase()).toContain('data presentation');
    expect(res.enhancedPrompt.toLowerCase()).toContain('accessibility');
  });

  it('expands robotics requests with architecture, electronics, control, power, and safety', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'Help me build a robot.',
      config: { ...DEFAULT_USER_CONFIG, mode: 'extreme' },
    });

    const lower = res.enhancedPrompt.toLowerCase();
    expect(lower).toContain('system architecture');
    expect(lower).toContain('mechanical');
    expect(lower).toContain('electronics');
    expect(lower).toContain('control system');
    expect(lower).toContain('power');
    expect(lower).toContain('safety');
    // Should NOT dump irrelevant web/UI design sections into robotics
    expect(res.enhancedPrompt).not.toContain('Design Direction');
  });

  it('expands simple debugging instructions with root-cause and minimal-fix discipline', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'Fix this error.',
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed', dontBreakMyShit: true },
    });

    const lower = res.enhancedPrompt.toLowerCase();
    expect(lower).toContain('root cause');
    expect(lower).toContain('smallest appropriate fix');
    expect(lower).toContain('unrelated modifications');
  });

  it('handles Zero-Context inputs with conservative assumptions and What Did You Mean options', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'make something cool',
      config: { ...DEFAULT_USER_CONFIG, zeroContextMode: true },
    });

    expect(res.ir?.zeroContextActive).toBe(true);
    expect(res.assumptions.length).toBeGreaterThanOrEqual(1);
    expect(res.ambiguities.length).toBeGreaterThanOrEqual(2);
    expect(res.enhancedPrompt).toContain('Assumptions (Adjustable)');
  });

  it('handles multiple objectives and explicit constraints without dropping any', () => {
    const res = slopPrompterEngine.transform({
      rawInput:
        'fix login session timeout and add dark mode toggle without adding external dependencies',
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed' },
    });

    expect(res.ir?.goals.length).toBeGreaterThanOrEqual(2);
    expect(res.enhancedPrompt.toLowerCase()).toContain('login session timeout');
    expect(res.enhancedPrompt.toLowerCase()).toContain('dark mode toggle');
    expect(res.enhancedPrompt.toLowerCase()).toContain('external dependencies');
  });

  it('adapts Don’t Break My Shit to scope and avoids contradictory restrictions on explicit full rewrites', () => {
    const frontendScoped = slopPrompterEngine.transform({
      rawInput: 'fix the card layout in frontend css',
      config: { ...DEFAULT_USER_CONFIG, dontBreakMyShit: true, mode: 'detailed' },
    });
    expect(frontendScoped.enhancedPrompt.toLowerCase()).toContain(
      'backend endpoints'
    );

    const explicitRewrite = slopPrompterEngine.transform({
      rawInput: 'completely rewrite this module from scratch in TypeScript',
      config: { ...DEFAULT_USER_CONFIG, dontBreakMyShit: true, mode: 'detailed' },
    });
    expect(explicitRewrite.enhancedPrompt.toLowerCase()).not.toContain(
      'avoid unnecessary rewrites'
    );
  });

  it('produces distinct structural outputs across all 3 modes and all 5 personalities', () => {
    const outputs = new Set<string>();

    for (const mode of ALL_MODES) {
      for (const personality of ALL_PERSONALITIES) {
        const res = slopPrompterEngine.transform({
          rawInput: 'add search filtering to the user table and optimize speed',
          config: { ...DEFAULT_USER_CONFIG, mode, personality },
        });
        expect(res.status).toBe('completed');
        expect(res.enhancedPrompt.length).toBeGreaterThan(80);
        outputs.add(`${mode}:${personality}:${res.enhancedPrompt}`);
      }
    }

    // Every mode + personality combination yields a meaningfully distinct prompt
    expect(outputs.size).toBe(ALL_MODES.length * ALL_PERSONALITIES.length);
  });

  it('supports full Adaptive Iteration and maintains session revision history', () => {
    let current = slopPrompterEngine.transform({
      rawInput: 'build a settings modal for user notifications',
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed' },
    });
    expect(current.revisions?.length).toBe(1);

    current = slopPrompterEngine.iterate({
      previousResult: current,
      action: 'focus_design',
    });
    current = slopPrompterEngine.iterate({
      previousResult: current,
      action: 'add_error_handling',
    });
    current = slopPrompterEngine.iterate({
      previousResult: current,
      action: 'specific_testing',
    });
    current = slopPrompterEngine.iterate({
      previousResult: current,
      action: 'lock_architecture',
    });

    expect(current.revisions?.length).toBe(5);
    expect(current.rawInput).toBe('build a settings modal for user notifications');
    expect(current.config.personality).toBe('minimal_changes');
    expect(current.enhancedPrompt.toLowerCase()).toContain('error handling');
    expect(current.enhancedPrompt.toLowerCase()).toContain('regression');
  });

  it('supports Prompt Repair diagnostics and structural reconstruction', () => {
    const weakPrompt = [
      'Make the app 100% bug-free and perfect everything immediately.',
      'Fix the dashboard loading speed.',
      'Fix the dashboard loading speed.',
      'Rewrite everything from scratch without changing anything in the existing code.',
    ].join('\n');

    const repaired = slopPrompterEngine.repair!(weakPrompt, DEFAULT_USER_CONFIG);

    const categories = repaired.diagnostics.map((d) => d.category);
    expect(categories).toContain('unnecessary_repetition');
    expect(categories).toContain('unrealistic_expectations');
    expect(categories).toContain('contradictions');
    expect(categories).toContain('missing_completion_criteria');
    expect(repaired.repairedPrompt).toContain('Verification & Reporting');
    expect(repaired.repairedPrompt).not.toContain('100% bug-free');
  });

  it('allows removing or modifying assumptions and updates final prompt cleanly', () => {
    const initial = slopPrompterEngine.transform({
      rawInput: 'Make me a portfolio website.',
      config: DEFAULT_USER_CONFIG,
    });
    expect(initial.assumptions.length).toBeGreaterThan(1);

    const reduced = initial.assumptions.slice(0, 1);
    const updated = slopPrompterEngine.updateAssumptions!(initial, reduced);

    expect(updated.assumptions.length).toBe(1);
    expect(updated.enhancedPrompt).toContain(reduced[0].text);
    expect(updated.enhancedPrompt).not.toContain(initial.assumptions[1].text);
  });
});
