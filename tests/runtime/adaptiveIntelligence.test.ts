import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ProjectAwarenessScanner,
  SlopPrompterRuntime,
} from '../../src/runtime';

const tempDirs: string[] = [];

function makeTempWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'slop-v2-intel-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Slop Prompter V2 Automatic Prompt Intelligence & Adaptive Enhancement', () => {
  it('selects Level 1 (minimal) for clear simple edits without unnecessary expansion', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const { response } = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'Change the button colour to blue.',
    });

    expect(response.status).toBe('enhanced');
    expect(response.adaptiveLevel).toBe('minimal');
    expect(response.selectedIntensity).toBe('quick');
    expect(response.enhancedGuidance.charCount).toBeLessThan(260);
    expect(response.enhancedGuidance.text.toLowerCase()).toContain('button');
    expect(response.durationMs).toBeLessThan(100);
  });

  it('selects Level 2 (focused) for ordinary bug reports and keeps constraints intact', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const { response } = await runtime.enhance({
      platform: 'claude-code',
      prompt: 'Fix the login bug.',
    });

    expect(response.adaptiveLevel).toBe('focused');
    expect(response.detectedIntent?.taskCategory).toBe('debugging');
    expect(response.enhancedGuidance.buckets?.essentialInstructions.length).toBeGreaterThan(0);
    expect(response.preservedRequirements.join(' ').toLowerCase()).toContain('login');
  });

  it('selects Level 3 (detailed) for complex multi-requirement builds', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const { response } = await runtime.enhance({
      platform: 'codex',
      prompt:
        'Build a dashboard with analytics, user authentication, export functionality and responsive layouts.',
    });

    expect(response.status).toBe('enhanced');
    expect(response.adaptiveLevel).toBe('detailed');
    const reqText = response.preservedRequirements.join(' ').toLowerCase();
    expect(reqText).toContain('analytics');
    expect(reqText).toContain('authentication');
    expect(reqText).toContain('export');
    expect(reqText).toContain('responsive');
  });

  it('selects Level 4 (clarification_required) for overly vague or contradictory prompts without inventing scope', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const vague = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'make it better',
    });
    expect(vague.response.status).toBe('needs_clarification');
    expect(vague.response.adaptiveLevel).toBe('clarification_required');
    expect(vague.response.ambiguityClassification).toBe('missing_information');

    const animConflict = await runtime.enhance({
      platform: 'antigravity',
      prompt:
        'Make the website completely minimal but add as many animations as possible.',
    });
    expect(animConflict.response.status).toBe('needs_clarification');
    expect(animConflict.response.ambiguityClassification).toBe('genuine_contradiction');

    const immutableConflict = await runtime.enhance({
      platform: 'claude-code',
      prompt:
        "Don't modify existing files, but implement the feature in the current application.",
    });
    expect(immutableConflict.response.status).toBe('needs_clarification');
    expect(immutableConflict.response.ambiguityClassification).toBe(
      'genuine_contradiction'
    );
  });

  it('distinguishes optimization trade-offs from contradictions cleanly', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const { response } = await runtime.enhance({
      platform: 'codex',
      prompt: 'Make it faster without changing its behaviour.',
    });

    expect(response.status).toBe('enhanced');
    expect(response.ambiguityClassification).toBe('reasonable_tradeoff');
    expect(response.enhancedGuidance.text.toLowerCase()).toContain('observable behaviour');
  });

  it('preserves slang and profanity intelligence cleanly (positive praise vs UI goal vs broken cooked)', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const praise = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'this design is fire',
    });
    expect(praise.response.detectedIntent?.primaryObjective.toLowerCase()).toContain(
      'preserve'
    );

    const uiGoal = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'make this UI fire',
    });
    expect(uiGoal.response.detectedIntent?.taskCategory).toBe('ui_ux');

    const cooked = await runtime.enhance({
      platform: 'claude-code',
      prompt: 'bro this entire thing is cooked',
    });
    expect(cooked.response.detectedIntent?.taskCategory).not.toBe('ui_ux');

    const fButton = await runtime.enhance({
      platform: 'codex',
      prompt: "this fucking button doesn't work",
    });
    expect(fButton.response.detectedIntent?.taskCategory).toBe('debugging');
    expect(fButton.response.enhancedGuidance.text).not.toMatch(/\bfucking\b/i);
  });

  it('applies DBMShit 2.0 explicit restrictions and persistent preferences accurately', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const navbar = await runtime.enhance({
      platform: 'antigravity',
      prompt: "Fix the navbar but don't change anything else.",
    });
    expect(
      navbar.response.preservedConstraints.some((c) =>
        /unrelated components|anything else/i.test(c)
      )
    ).toBe(true);

    const authDb = await runtime.enhance({
      platform: 'claude-code',
      prompt: "Fix authentication but don't touch the database.",
    });
    expect(
      authDb.response.preservedConstraints.some((c) =>
        /database schema/i.test(c)
      )
    ).toBe(true);
    expect(
      authDb.response.preservedConstraints.some((c) =>
        /cannot be satisfied without database changes/i.test(c)
      )
    ).toBe(true);
  });

  it('collects cached Project Awareness, ignores secrets, and deduplicates existing instruction headings', async () => {
    const workspace = makeTempWorkspace();
    mkdirSync(join(workspace, 'src', 'auth'), { recursive: true });
    writeFileSync(
      join(workspace, 'package.json'),
      JSON.stringify({
        name: 'demo-app',
        type: 'module',
        scripts: { test: 'vitest run', build: 'vite build' },
        dependencies: { react: '^18.0.0' },
        devDependencies: { typescript: '^5.7.0', vitest: '^5.0.0' },
      }),
      'utf8'
    );
    writeFileSync(
      join(workspace, 'src', 'auth', 'login.ts'),
      'export const login = () => true;',
      'utf8'
    );
    writeFileSync(
      join(workspace, '.env'),
      'SUPER_SECRET_API_KEY=do_not_expose_12345',
      'utf8'
    );
    writeFileSync(
      join(workspace, 'AGENTS.md'),
      '# Project Rules\n- Avoid adding unnecessary dependencies.\n',
      'utf8'
    );

    const scanner = new ProjectAwarenessScanner();
    const firstScan = scanner.scan(workspace, 'fix bug in login');
    expect(firstScan).not.toBeNull();
    expect(firstScan?.cacheHit).toBe(false);
    expect(firstScan?.languages).toContain('TypeScript');
    expect(firstScan?.frameworks).toContain('react');
    expect(firstScan?.testCommand).toBe('npm test');
    expect(firstScan?.relevantFiles).toContain('src/auth/login.ts');
    expect(firstScan?.relevantFiles).not.toContain('.env');

    const secondScan = scanner.scan(workspace, 'fix login error');
    expect(secondScan?.cacheHit).toBe(true);

    // End-to-end runtime uses projectRoot, never leaks .env, and dedupes AGENTS.md bullet
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(workspace, '.global-config.json'),
    });
    const { response } = await runtime.enhance({
      platform: 'codex',
      projectRoot: workspace,
      prompt: 'fix bug in login handler',
    });

    expect(response.enhancedGuidance.text).toContain('src/auth/login.ts');
    expect(response.enhancedGuidance.text).toContain('npm test');
    expect(response.enhancedGuidance.text).not.toContain('SUPER_SECRET_API_KEY');
    expect(response.enhancedGuidance.text).not.toContain(
      'Avoid adding unnecessary dependencies'
    );

    // Also ensure zero duplicate lines inside guidance items
    const items = response.enhancedGuidance.items.map((i) => i.toLowerCase());
    expect(new Set(items).size).toBe(items.length);
  });

  it('supports security and testing categories and missing project context safely', async () => {
    const dir = makeTempWorkspace();
    const runtime = new SlopPrompterRuntime({
      globalConfigPath: join(dir, 'config.json'),
    });

    const sec = await runtime.enhance({
      platform: 'claude-code',
      projectRoot: join(dir, 'nonexistent-folder'),
      prompt: 'harden auth endpoint against xss and sql injection vulnerabilities',
    });
    expect(sec.httpStatus).toBe(200);
    expect(sec.response.detectedIntent?.taskCategory).toBe('security');

    const tst = await runtime.enhance({
      platform: 'antigravity',
      prompt: 'add vitest unit tests and coverage for checkout flow',
    });
    expect(tst.response.detectedIntent?.taskCategory).toBe('testing');
  });
});
