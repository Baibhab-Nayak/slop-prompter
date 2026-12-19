import { describe, expect, it } from 'vitest';
import {
  DEFAULT_USER_CONFIG,
  getAdapter,
  listAdapters,
  registerAdapter,
  slopPrompterEngine,
  type GenerationMode,
  type PersonalityMode,
  type PlatformAdapter,
  type PlatformTarget,
} from '../../src/engine';

const PLATFORMS: PlatformTarget[] = ['antigravity', 'claude-code', 'codex'];

function runAllPlatforms(
  rawInput: string,
  overrides: Partial<typeof DEFAULT_USER_CONFIG> = {}
) {
  return Object.fromEntries(
    PLATFORMS.map((platform) => [
      platform,
      slopPrompterEngine.transform({
        rawInput,
        config: {
          ...DEFAULT_USER_CONFIG,
          ...overrides,
          platform,
        },
      }),
    ])
  ) as Record<PlatformTarget, ReturnType<typeof slopPrompterEngine.transform>>;
}

describe('Platform-Specific Prompt Adapter System (Prompt 06)', () => {
  it('1. transforms identical portfolio + animation input into meaningfully different platform structures while keeping intent identical', () => {
    const out = runAllPlatforms(
      'bro build me a sick portfolio website with crazy animations'
    );

    const ag = out.antigravity.enhancedPrompt;
    const cc = out['claude-code'].enhancedPrompt;
    const cx = out.codex.enhancedPrompt;

    // Meaningful structural differences (not just platform name swap)
    expect(ag).toContain('## Task Understanding & Objective');
    expect(ag).toContain('## Planning & Implementation Workflow');
    expect(ag).toMatch(/\n1\.\s+/); // Antigravity uses numbered workflow steps

    expect(cc).toContain('## Task');
    expect(cc).toContain('## Repository Exploration & Existing Architecture');
    expect(cc).toContain('## Constraints & Preservation Rules');

    expect(cx).toContain('## Task Objective');
    expect(cx).toContain('## Repository Context & Relevant Files');
    expect(cx).toContain('## Expected Code Changes');
    expect(cx).toContain('## Testing & Verification');

    // Underlying intent preserved and identical across all three
    for (const p of PLATFORMS) {
      const lower = out[p].enhancedPrompt.toLowerCase();
      expect(lower).toContain('portfolio');
      expect(lower).toContain('animations');
      expect(out[p].ir?.goals[0].text).toBe(
        out.antigravity.ir?.goals[0].text
      );
    }
  });

  it('2. adapts simple feature requests without unnecessary planning overhead on trivial quick tasks', () => {
    const out = runAllPlatforms('add copy button to src/App.tsx', {
      mode: 'quick',
      dontBreakMyShit: false,
    });

    expect(out.antigravity.enhancedPrompt).not.toContain(
      'outline a brief implementation plan'
    );
    expect(out['claude-code'].enhancedPrompt).not.toContain(
      'Explore the relevant repository directories'
    );
    expect(out.codex.enhancedPrompt).toContain('Relevant Files: src/App.tsx');
  });

  it('3. adapts complex application development, bug fixing, UI/UX, and refactoring across all three platforms', () => {
    const scenarios = [
      'build a multi-tenant analytics application with role permissions and billing webhooks',
      'fix intermittent 401 session logout bug in src/auth/session.ts',
      'improve dashboard card spacing and mobile responsiveness',
      'refactor src/utils/parser.ts to separate tokenization from validation without changing outputs',
    ];

    for (const rawInput of scenarios) {
      const out = runAllPlatforms(rawInput, { mode: 'detailed' });
      expect(out.antigravity.enhancedPrompt).not.toBe(
        out['claude-code'].enhancedPrompt
      );
      expect(out['claude-code'].enhancedPrompt).not.toBe(
        out.codex.enhancedPrompt
      );
      expect(out.antigravity.enhancedPrompt).not.toBe(out.codex.enhancedPrompt);
    }
  });

  it('4. supports Extreme Mode, Minimal Changes personality, and Don’t Break My Shit mode across all adapters', () => {
    const extremeOut = runAllPlatforms(
      'build a realtime telemetry dashboard with filtering and export',
      { mode: 'extreme', personality: 'professional' }
    );
    for (const p of PLATFORMS) {
      expect(extremeOut[p].enhancedPrompt).toContain('Non-Functional Requirements');
      expect(extremeOut[p].enhancedPrompt).toMatch(/Completion|Final Reporting/);
    }

    const minimalOut = runAllPlatforms(
      'fix sorting bug in src/table.ts without touching pagination',
      { mode: 'detailed', personality: 'minimal_changes', dontBreakMyShit: true }
    );
    for (const p of PLATFORMS) {
      const prompt = minimalOut[p].enhancedPrompt;
      expect(prompt.toLowerCase()).toContain('minimal');
      expect(prompt.toLowerCase()).toContain('pagination');
      // Minimal Changes elevates preservation guardrails before implementation
      const idxPres = prompt.indexOf('Preservation');
      const idxImpl = prompt.search(/Implementation|Patch Plan/i);
      expect(idxPres).toBeGreaterThan(-1);
      expect(idxImpl).toBeGreaterThan(idxPres);
    }
  });

  it('5. supports all 5 personalities x 3 modes on every adapter without contradictions', () => {
    const modes: GenerationMode[] = ['quick', 'detailed', 'extreme'];
    const personalities: PersonalityMode[] = [
      'professional',
      'direct',
      'extremely_detailed',
      'aggressive_execution',
      'minimal_changes',
    ];

    for (const platform of PLATFORMS) {
      for (const mode of modes) {
        for (const personality of personalities) {
          const res = slopPrompterEngine.transform({
            rawInput: 'add dark mode toggle and save preference locally',
            config: { ...DEFAULT_USER_CONFIG, platform, mode, personality },
          });
          expect(res.status).toBe('completed');
          expect(res.enhancedPrompt).toContain('dark mode');
        }
      }
    }
  });

  it('6. handles ambiguous instructions and multiple requirements consistently across adapters', () => {
    const out = runAllPlatforms(
      'make it faster and add export to CSV without breaking filters'
    );

    for (const p of PLATFORMS) {
      expect(out[p].ambiguities.length).toBeGreaterThanOrEqual(2);
      expect(out[p].enhancedPrompt.toLowerCase()).toContain('export to csv');
      expect(out[p].enhancedPrompt.toLowerCase()).toContain('filters');
    }
  });

  it('7. switches platforms cleanly via IR without losing constraints, context, or edited assumptions', () => {
    const initial = slopPrompterEngine.transform({
      rawInput: 'Make me a portfolio website.',
      config: {
        ...DEFAULT_USER_CONFIG,
        platform: 'antigravity',
        mode: 'detailed',
        injectedContext: {
          techStack: ['React', 'TypeScript'],
          targetFiles: ['src/pages/Home.tsx'],
          constraints: ['Keep bundle size under 150KB'],
          additionalNotes: 'Use existing CSS tokens.',
        },
      },
    });

    // User edits assumptions before switching platform
    const trimmedAssumptions = initial.assumptions.slice(0, 1);
    const withEditedAssumptions = slopPrompterEngine.updateAssumptions!(
      initial,
      trimmedAssumptions
    );

    const switchedClaude = slopPrompterEngine.switchPlatform(
      withEditedAssumptions,
      'claude-code'
    );
    expect(switchedClaude.config.platform).toBe('claude-code');
    expect(switchedClaude.enhancedPrompt).toContain('## Task');
    expect(switchedClaude.enhancedPrompt).toContain('Keep bundle size under 150KB');
    expect(switchedClaude.enhancedPrompt).toContain('src/pages/Home.tsx');
    expect(switchedClaude.assumptions.length).toBe(1);

    const switchedCodex = slopPrompterEngine.switchPlatform(
      switchedClaude,
      'codex'
    );
    expect(switchedCodex.config.platform).toBe('codex');
    expect(switchedCodex.enhancedPrompt).toContain('## Task Objective');
    expect(switchedCodex.enhancedPrompt).toContain('Relevant Files: src/pages/Home.tsx');
    expect(switchedCodex.enhancedPrompt).toContain('Keep bundle size under 150KB');
    expect(switchedCodex.assumptions.length).toBe(1);
  });

  it('8. does not invent unsupported platform commands or magic flags', () => {
    const out = runAllPlatforms('fix build errors in src/main.tsx', {
      mode: 'extreme',
    });
    for (const p of PLATFORMS) {
      expect(out[p].enhancedPrompt).not.toMatch(/--dangerously|\/compact|codex\s+--/i);
    }
  });

  it('9. provides a clean adapter registry extension point for future coding agents', () => {
    const builtInIds = listAdapters().map((a) => a.id);
    expect(builtInIds).toEqual(
      expect.arrayContaining(['antigravity', 'claude-code', 'codex'])
    );

    const customAdapter: PlatformAdapter = {
      id: 'cursor-preview',
      config: {
        ...getAdapter('codex').config,
        id: 'cursor-preview',
        displayName: 'Cursor Preview',
      },
      adapt(sections, ir, config) {
        return getAdapter('codex').adapt(sections, ir, config);
      },
    };

    registerAdapter(customAdapter);
    expect(getAdapter('cursor-preview').config.displayName).toBe('Cursor Preview');
  });
});
