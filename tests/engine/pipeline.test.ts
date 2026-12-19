import { describe, expect, it } from 'vitest';
import {
  DEFAULT_USER_CONFIG,
  EngineValidationError,
  slopPrompterEngine,
} from '../../src/engine';

describe('slopPrompterEngine end-to-end pipeline', () => {
  it('handles very short prompts with safe assumptions', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'fix login',
      config: DEFAULT_USER_CONFIG,
    });

    expect(res.status).toBe('completed');
    expect(res.rawInput).toBe('fix login');
    expect(res.enhancedPrompt).toContain('Objective');
    expect(res.enhancedPrompt).toContain('Requirements');
    expect(res.enhancedPrompt).toContain('Verification & Reporting');
    expect(res.ambiguities.length).toBeGreaterThanOrEqual(1);
    expect(res.slopScore?.isHeuristic).toBe(true);
  });

  it('handles extremely vague prompts and surfaces unresolved ambiguity', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'make it better',
      config: DEFAULT_USER_CONFIG,
    });

    expect(res.status).toBe('completed');
    expect(res.ir?.zeroContextActive).toBe(true);
    expect(res.ir?.unresolvedAmbiguities.length).toBeGreaterThanOrEqual(1);
    expect(res.slopScore!.inputScore).toBeGreaterThanOrEqual(50);
  });

  it('handles profanity-heavy inputs without losing objective or DBMShit guardrails', () => {
    const res = slopPrompterEngine.transform({
      rawInput:
        'this fucking api is broken af pls fix this shit without wrecking prod',
      config: {
        ...DEFAULT_USER_CONFIG,
        dontBreakMyShit: true,
        brutalMode: true,
      },
    });

    expect(res.status).toBe('completed');
    expect(res.ir?.emotionalContext.profanityDetected).toBe(true);
    expect(res.ir?.emotionalContext.urgency).toBe('critical');
    expect(res.enhancedPrompt).not.toMatch(/\bfucking\b|\bshit\b/i);
    expect(res.enhancedPrompt).toContain('Preserve existing working functionality');
  });

  it('handles misspelled words accurately', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'make teh websit responsiv and add animatons plz',
      config: DEFAULT_USER_CONFIG,
    });

    expect(res.ir?.typoCorrections.length).toBeGreaterThanOrEqual(4);
    expect(res.enhancedPrompt.toLowerCase()).toContain('website');
    expect(res.enhancedPrompt.toLowerCase()).toContain('responsive');
    expect(res.enhancedPrompt.toLowerCase()).toContain('animations');
  });

  it('handles technical instructions with lower Slop Score than chaotic slop', () => {
    const slop = slopPrompterEngine.transform({
      rawInput: 'idk fix this broken thing rn pls',
      config: DEFAULT_USER_CONFIG,
    });

    const tech = slopPrompterEngine.transform({
      rawInput:
        'Refactor src/auth/jwt.ts to rotate refresh tokens using Redis;\n- Keep existing Express middleware contract unchanged.\n- Add unit tests in tests/auth.test.ts.',
      config: DEFAULT_USER_CONFIG,
    });

    expect(slop.slopScore!.inputScore).toBeGreaterThan(
      tech.slopScore!.inputScore
    );
    expect(tech.enhancedPrompt).toContain('src/auth/jwt.ts');
  });

  it('handles long chaotic inputs reliably', () => {
    const longInput = [
      'ok so basically the whole dashboard is laggy af when users filter 5000 rows in the table',
      'and also the sidebar overlaps on mobile screens and looks super mid',
      'idk why cpu spikes to 100% every time someone types in the search box',
      'pls fix perf and clean up the layout without breaking existing csv export or sorting',
    ].join(' ');

    const res = slopPrompterEngine.transform({
      rawInput: longInput,
      config: { ...DEFAULT_USER_CONFIG, mode: 'extreme' },
    });

    expect(res.status).toBe('completed');
    expect(res.enhancedPrompt).toContain('Planning & Implementation Workflow');
    expect(res.enhancedPrompt).toContain('Design Direction');
    expect(res.changes.length).toBeGreaterThanOrEqual(4);
  });

  it('adjusts structural depth cleanly across Quick, Detailed, and Extreme modes', () => {
    const input = 'optimize database query latency in src/repo/orders.ts';

    const quick = slopPrompterEngine.transform({
      rawInput: input,
      config: { ...DEFAULT_USER_CONFIG, mode: 'quick' },
    });
    const detailed = slopPrompterEngine.transform({
      rawInput: input,
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed' },
    });
    const extreme = slopPrompterEngine.transform({
      rawInput: input,
      config: { ...DEFAULT_USER_CONFIG, mode: 'extreme' },
    });

    expect(quick.enhancedPrompt.length).toBeLessThan(
      detailed.enhancedPrompt.length
    );
    expect(detailed.enhancedPrompt.length).toBeLessThan(
      extreme.enhancedPrompt.length
    );
    expect(quick.enhancedPrompt).not.toContain('Design Direction');
    expect(extreme.enhancedPrompt).toContain('Planning & Implementation Workflow');
  });

  it('throws EngineValidationError on empty input', () => {
    expect(() =>
      slopPrompterEngine.transform({
        rawInput: '   ',
        config: DEFAULT_USER_CONFIG,
      })
    ).toThrow(EngineValidationError);
  });

  it('supports deterministic adaptive iteration while preserving rawInput', () => {
    const initial = slopPrompterEngine.transform({
      rawInput: 'fix table filtering lag without breaking csv export',
      config: { ...DEFAULT_USER_CONFIG, mode: 'detailed' },
    });

    const shorter = slopPrompterEngine.iterate({
      previousResult: initial,
      action: 'shorter',
    });
    expect(shorter.config.mode).toBe('quick');
    expect(shorter.rawInput).toBe(initial.rawInput);

    const perfFocused = slopPrompterEngine.iterate({
      previousResult: initial,
      action: 'focus_performance',
    });
    expect(perfFocused.config.injectedContext.constraints).toContain(
      'Prioritize runtime performance, minimize unnecessary allocations/re-renders, and verify bottleneck impact.'
    );
  });
});
