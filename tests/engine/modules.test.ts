import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_CONFIG } from '../../src/engine';
import {
  EngineValidationError,
  validateInput,
} from '../../src/engine/modules/00-inputValidator';
import { normalizeInput } from '../../src/engine/modules/01-inputNormalizer';
import { extractIntent } from '../../src/engine/modules/02-intentExtractor';
import { classifyTask } from '../../src/engine/modules/03-taskClassifier';
import { identifyAssumptions } from '../../src/engine/modules/05-assumptionEngine';

describe('00-inputValidator', () => {
  it('rejects empty and whitespace-only inputs', () => {
    expect(() => validateInput('')).toThrow(EngineValidationError);
    expect(() => validateInput('   \n\t  ')).toThrow(EngineValidationError);
  });

  it('truncates excessively long inputs safely without crashing', () => {
    const huge = 'a'.repeat(30000);
    const res = validateInput(huge);
    expect(res.wasTruncated).toBe(true);
    expect(res.originalLength).toBe(30000);
    expect(res.sanitizedInput.length).toBe(24000);
  });
});

describe('01-inputNormalizer', () => {
  it('cleans excessive whitespace, punctuation, and safe typos while preserving technical tokens', () => {
    const raw =
      'make   teh websit   responsiv   for `src/App.tsx`  and add animatons plz!!!!';
    const norm = normalizeInput(raw);

    expect(norm.rawInput).toBe(raw);
    expect(norm.normalizedText).toContain('the website responsive');
    expect(norm.normalizedText).toContain('`src/App.tsx`');
    expect(norm.normalizedText).toContain('animations please!');
    expect(norm.typoCorrections.length).toBeGreaterThanOrEqual(4);
  });

  it('detects profanity and preserves technical terms without corrupting identifiers', () => {
    const raw = 'this fucking TypeScript API in src/auth/jwt.ts is borked af';
    const norm = normalizeInput(raw);

    expect(norm.profanityCount).toBe(1);
    expect(norm.cleanWorkingText).toContain('TypeScript');
    expect(norm.cleanWorkingText).toContain('src/auth/jwt.ts');
    expect(norm.cleanWorkingText).not.toMatch(/\bfucking\b/i);
  });
});

describe('02-intentExtractor', () => {
  it('extracts primary objective, secondary objectives, and desired outcomes for compound requests', () => {
    const norm = normalizeInput(
      'make my website look more professional and add animations'
    );
    const intent = extractIntent(norm);

    expect(intent.extractedIntent.primaryObjective).toMatch(/professional/i);
    expect(intent.extractedIntent.secondaryObjectives.length).toBeGreaterThanOrEqual(1);
    expect(intent.extractedIntent.secondaryObjectives[0]).toMatch(/animations/i);
    expect(intent.extractedIntent.desiredOutcomes.length).toBeGreaterThanOrEqual(1);
  });

  it('extracts constraints and existing functionality references', () => {
    const norm = normalizeInput(
      'refactor src/auth/jwt.ts to rotate refresh tokens without breaking existing Express middleware'
    );
    const intent = extractIntent(norm);

    expect(intent.extractedIntent.technicalKeywords).toContain('express');
    expect(intent.targets).toContain('src/auth/jwt.ts');
    expect(
      intent.extractedIntent.constraints.some((c) =>
        /breaking existing Express middleware/i.test(c)
      )
    ).toBe(true);
    expect(intent.extractedIntent.existingFunctionalityRefs).toContain(
      'existing Express middleware'
    );
  });
});

describe('03-taskClassifier', () => {
  it('supports multi-classification when a request spans multiple domains', () => {
    const norm = normalizeInput(
      'make my website look more professional and add animations'
    );
    const intent = extractIntent(norm);
    const cls = classifyTask(norm, intent);

    expect(cls.categories).toContain('website_development');
    expect(cls.categories).toContain('ui_ux');
  });

  it('classifies hardware/embedded and robotics requests accurately', () => {
    const hwNorm = normalizeInput(
      'esp32 i2c sensor firmware keeps hanging inside ISR'
    );
    const hwCls = classifyTask(hwNorm, extractIntent(hwNorm));
    expect(hwCls.primary).toBe('hardware_embedded');

    const roboNorm = normalizeInput(
      'ros2 odometry and pid motor control loop oscillates on lidar input'
    );
    const roboCls = classifyTask(roboNorm, extractIntent(roboNorm));
    expect(roboCls.primary).toBe('robotics_engineering');
  });

  it('classifies documentation, research, and creative tasks', () => {
    const docNorm = normalizeInput('write readme documentation for the api');
    expect(classifyTask(docNorm, extractIntent(docNorm)).primary).toBe(
      'documentation'
    );

    const resNorm = normalizeInput(
      'research and compare tradeoffs between postgres and sqlite'
    );
    expect(classifyTask(resNorm, extractIntent(resNorm)).primary).toBe(
      'research'
    );

    const crNorm = normalizeInput(
      'brainstorm tagline and naming ideas for our brand'
    );
    expect(classifyTask(crNorm, extractIntent(crNorm)).primary).toBe(
      'creative_tasks'
    );
  });
});

describe('05-assumptionEngine', () => {
  it('generates safe assumptions for portfolio websites without inventing personal history', () => {
    const norm = normalizeInput('build me a portfolio website');
    const intent = extractIntent(norm);
    const cls = classifyTask(norm, intent);
    const out = identifyAssumptions(norm, intent, cls, DEFAULT_USER_CONFIG);

    const combined = out.assumptions.map((a) => a.text.toLowerCase()).join(' ');
    expect(combined).toContain('responsive');
    expect(combined).toContain('typography');
    expect(combined).toContain('project showcase');
    expect(combined).toContain('do not invent user identity');
  });
});
