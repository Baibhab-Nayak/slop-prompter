import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_CONFIG, slopPrompterEngine } from '../../src/engine';

describe('Intent Intelligence Engine (Prompt 04)', () => {
  it('1. handles profanity-heavy debugging instructions with localized scope and intact objective', () => {
    const res = slopPrompterEngine.transform({
      rawInput: "THIS FUCKING BUTTON DOESN'T WORK",
      config: DEFAULT_USER_CONFIG,
    });

    const ia = res.intentAnalysis!;
    expect(ia.taskCategory).toBe('debugging');
    expect(ia.emotionalTone).toBe('Frustrated');
    expect(ia.changeIntensity).toBe('conservative');
    expect(ia.detectedProfanity).toContain('fucking');
    expect(res.ir?.targets.map((t) => t.text)).toContain('button');
    expect(res.enhancedPrompt.toLowerCase()).toContain('button');
  });

  it('2. distinguishes positive profanity without falsely flagging frustration', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'MAKE THIS WEBSITE LOOK COOL AS FUCK',
      config: DEFAULT_USER_CONFIG,
    });

    const ia = res.intentAnalysis!;
    expect(ia.frustrationLevel).toBe(0);
    expect(ia.emotionalTone).toBe('Highly Emphatic');
    expect(ia.changeIntensity).toBe('ambitious');
    expect(ia.taskCategory).toBe('website_development');
    expect(res.enhancedPrompt.toLowerCase()).toContain('visual');
  });

  it('3. handles negative profanity in UI complaints without losing target or objective', () => {
    const res = slopPrompterEngine.transform({
      rawInput: 'wtf is this design fix this shit',
      config: DEFAULT_USER_CONFIG,
    });

    const ia = res.intentAnalysis!;
    expect(ia.taskCategory).toBe('ui_ux');
    expect(ia.emotionalTone).toBe('Frustrated');
    expect(ia.frustrationLevel).toBeGreaterThanOrEqual(0.4);
    expect(ia.primaryIntent.toLowerCase()).toContain('design');
  });

  it('4. interprets slang contextually (imperative goal vs declarative praise vs broken)', () => {
    const imperative = slopPrompterEngine.transform({
      rawInput: 'bro make this website look absolutely insane',
      config: DEFAULT_USER_CONFIG,
    });
    expect(imperative.intentAnalysis?.detectedSlang).toEqual(
      expect.arrayContaining(['bro', 'insane'])
    );
    expect(imperative.intentAnalysis?.changeIntensity).toBe('ambitious');
    expect(imperative.intentAnalysis?.primaryIntent).not.toMatch(/\bbro\b/i);

    const praise = slopPrompterEngine.transform({
      rawInput: 'this UI is fire',
      config: DEFAULT_USER_CONFIG,
    });
    expect(praise.intentAnalysis?.emotionalTone).toBe('Excited');
    expect(praise.intentAnalysis?.frustrationLevel).toBe(0);
    expect(praise.intentAnalysis?.primaryIntent.toLowerCase()).toContain('preserve');

    const broken = slopPrompterEngine.transform({
      rawInput: 'this project is cooked',
      config: DEFAULT_USER_CONFIG,
    });
    expect(broken.intentAnalysis?.detectedSlang).toContain('cooked');
    expect(broken.ambiguities.length).toBeGreaterThanOrEqual(1);
  });

  it('5. detects frustration without profanity and prioritizes urgent fixes locally', () => {
    const frustratedNoSwears = slopPrompterEngine.transform({
      rawInput:
        "this keeps crashing every time and nothing works, I've tried everything",
      config: DEFAULT_USER_CONFIG,
    });
    expect(frustratedNoSwears.intentAnalysis?.emotionalTone).toBe('Frustrated');
    expect(frustratedNoSwears.intentAnalysis?.detectedProfanity.length).toBe(0);

    const urgentFix = slopPrompterEngine.transform({
      rawInput: 'FIX THIS SHIT NOW',
      config: DEFAULT_USER_CONFIG,
    });
    expect(urgentFix.intentAnalysis?.emotionalTone).toBe('Urgent');
    expect(urgentFix.intentAnalysis?.changeIntensity).toBe('conservative');
  });

  it('6. surfaces non-trivial ambiguities with explanation for "make it faster" and open creation', () => {
    const faster = slopPrompterEngine.transform({
      rawInput: 'make it faster bro',
      config: DEFAULT_USER_CONFIG,
    });
    expect(faster.ambiguities.length).toBeGreaterThanOrEqual(3);
    expect(faster.ambiguities[0].reason).toBeTruthy();

    const selected = slopPrompterEngine.transform({
      rawInput: 'make it faster bro',
      config: {
        ...DEFAULT_USER_CONFIG,
        selectedAmbiguityId: faster.ambiguities[0].id,
      },
    });
    expect(selected.enhancedPrompt).toContain(
      faster.ambiguities[0].injectedRequirement
    );

    const openBuild = slopPrompterEngine.transform({
      rawInput: 'build me something cool idk just make it look expensive',
      config: DEFAULT_USER_CONFIG,
    });
    expect(openBuild.ambiguities.length).toBeGreaterThanOrEqual(2);
    expect(openBuild.intentAnalysis?.changeIntensity).toBe('ambitious');
  });

  it('7. separates change intensity from task type and emotion', () => {
    const mild = slopPrompterEngine.transform({
      rawInput: 'slightly improve the design',
      config: DEFAULT_USER_CONFIG,
    });
    const broad = slopPrompterEngine.transform({
      rawInput: 'completely redesign this ugly interface',
      config: DEFAULT_USER_CONFIG,
    });
    const ambitious = slopPrompterEngine.transform({
      rawInput: 'MAKE THIS THE BEST LOOKING WEBSITE POSSIBLE',
      config: DEFAULT_USER_CONFIG,
    });

    expect(mild.intentAnalysis?.changeIntensity).toBe('conservative');
    expect(broad.intentAnalysis?.changeIntensity).toBe('broad');
    expect(ambitious.intentAnalysis?.changeIntensity).toBe('ambitious');
    expect(ambitious.intentAnalysis?.frustrationLevel).toBe(0);
  });

  it('8. extracts explicit preservation constraints even inside profanity', () => {
    const backendLock = slopPrompterEngine.transform({
      rawInput: "don't touch the fucking backend just fix the frontend",
      config: DEFAULT_USER_CONFIG,
    });
    expect(
      backendLock.intentAnalysis?.explicitConstraints.some((c) =>
        /backend/i.test(c)
      )
    ).toBe(true);
    expect(
      backendLock.intentAnalysis?.explicitConstraints.some((c) =>
        /backend just\b/i.test(c)
      )
    ).toBe(false);
    expect(backendLock.intentAnalysis?.changeIntensity).toBe('conservative');
    expect(backendLock.intentAnalysis?.primaryIntent.toLowerCase()).toContain(
      'frontend'
    );

    const keepAll = slopPrompterEngine.transform({
      rawInput:
        'this code is fucking broken fix it without destroying everything else',
      config: DEFAULT_USER_CONFIG,
    });
    expect(
      keepAll.intentAnalysis?.explicitConstraints.some((c) =>
        /unrelated|everything else/i.test(c)
      )
    ).toBe(true);
    expect(keepAll.intentAnalysis?.taskCategory).toBe('debugging');
  });

  it('9. handles mixed technical and informal language without interrupting trivial clarity', () => {
    const res = slopPrompterEngine.transform({
      rawInput:
        'yo bro refactor src/auth/jwt.ts rn without breaking Express middleware, lowkey clean it up',
      config: DEFAULT_USER_CONFIG,
    });

    expect(res.intentAnalysis?.taskCategory).toBe('refactoring');
    expect(res.intentAnalysis?.changeIntensity).toBe('conservative');
    expect(res.ir?.targets.map((t) => t.text)).toContain('src/auth/jwt.ts');
    expect(res.ambiguities.length).toBe(0);
  });

  it('10. detects sarcasm and contradictory scope instructions cleanly', () => {
    const sarcasm = slopPrompterEngine.transform({
      rawInput: 'oh great, this shit crashed again',
      config: DEFAULT_USER_CONFIG,
    });
    expect(sarcasm.intentAnalysis?.emotionalTone).toBe('Frustrated');

    const contradiction = slopPrompterEngine.transform({
      rawInput:
        'rewrite everything from scratch without breaking existing auth flow',
      config: DEFAULT_USER_CONFIG,
    });
    expect(
      contradiction.critique.some((issue) => issue.axis === 'contradiction')
    ).toBe(true);
  });

  it('11. strips transition conjunctions, preserves website target, and avoids double periods', () => {
    const contrast = slopPrompterEngine.transform({
      rawInput: 'Make the website minimal, but add lots of animations and visual effects.',
      config: DEFAULT_USER_CONFIG,
    });
    expect(contrast.enhancedPrompt).not.toContain('[Explicit] But ');

    const websiteVisual = slopPrompterEngine.transform({
      rawInput: 'bro make this website look absolutely insane',
      config: DEFAULT_USER_CONFIG,
    });
    expect(websiteVisual.enhancedPrompt.toLowerCase()).toContain('website');

    const robot = slopPrompterEngine.transform({
      rawInput: 'Help me build a robot.',
      config: DEFAULT_USER_CONFIG,
    });
    expect(robot.enhancedPrompt).not.toContain('Build a robot..');
  });
});
