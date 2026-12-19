import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BENCHMARK_CATEGORY_LABELS,
  V2_BENCHMARK_SUITE,
  buildBenchmarkPdfBytes,
  buildBenchmarkRunRecord,
  computeAbsoluteImprovement,
  computeRelativeImprovementPct,
  computeStdDev,
  computeWeightedScore,
  evaluateScenarioObservation,
  exportBenchmarkCsv,
  exportBenchmarkJson,
  preparePlatformTaskPairs,
  validateScoringWeights,
  verifyControlledComparison,
} from '../../src/benchmark';
import { SlopPrompterRuntimeServer } from '../../src/runtime/server';
import {
  DEFAULT_SCORING_WEIGHTS,
  type BenchmarkCategory,
  type BenchmarkConditionSpec,
  type BenchmarkRunRecord,
} from '../../src/shared/benchmarkProtocol';

const tempDirs: string[] = [];
const activeServers: SlopPrompterRuntimeServer[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const s = activeServers.pop();
    if (s) await s.stop();
  }
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Slop Prompter Benchmark V2', () => {
  it('covers all 12 required categories with simple and difficult tasks', () => {
    const requiredCategories: BenchmarkCategory[] = [
      'bug_fixing',
      'debugging',
      'feature_implementation',
      'ui_ux',
      'refactoring',
      'performance',
      'documentation',
      'test_generation',
      'security',
      'ambiguous_poor',
      'complex_multistep',
      'minimal_change',
    ];
    for (const cat of requiredCategories) {
      expect(BENCHMARK_CATEGORY_LABELS[cat]).toBeTruthy();
      expect(V2_BENCHMARK_SUITE.some((t) => t.category === cat)).toBe(true);
    }
    expect(V2_BENCHMARK_SUITE.some((t) => t.difficulty === 'simple')).toBe(true);
    expect(V2_BENCHMARK_SUITE.some((t) => t.difficulty === 'difficult')).toBe(true);
  });

  it('calculates weighted scores, exact absolute vs relative improvements, and handles zero baseline safely', () => {
    expect(validateScoringWeights(DEFAULT_SCORING_WEIGHTS).valid).toBe(true);
    expect(
      validateScoringWeights({ ...DEFAULT_SCORING_WEIGHTS, taskCompletion: 40 })
        .valid
    ).toBe(false);

    // Known test case: 62 -> 81 = +19 pts, +30.6% relative
    expect(computeAbsoluteImprovement(62, 81)).toBe(19);
    expect(computeRelativeImprovementPct(62, 81)).toBe(30.6);

    // Zero baseline must never divide by zero or invent a relative percentage
    expect(computeAbsoluteImprovement(0, 50)).toBe(50);
    expect(computeRelativeImprovementPct(0, 50)).toBeNull();

    // Known weighted score check
    const score = computeWeightedScore({
      taskCompletion: 80, // 25% -> 20
      requirementAdherence: 80, // 20% -> 16
      instructionFollowing: 80,
      correctness: 90, // 20% -> 18
      codeQuality: 70, // 15% -> 10.5
      constraintPreservation: 100, // 10% -> 10
      unnecessaryChanges: 100, // 10% -> 10
      efficiency: { durationMs: 1200 },
    });
    expect(score).toBe(84.5);
    expect(computeStdDev([80, 90])).toBe(5);
  });

  it('evaluates objective checks, detects protected-path and dependency violations, and distinguishes human vs automated evaluation', () => {
    const task = V2_BENCHMARK_SUITE.find((t) => t.id === 'bf-01')!;

    // Baseline violated protected file & added forbidden dependency
    const badEval = evaluateScenarioObservation(task, {
      status: 'completed',
      outputSummary: 'Added jwt check in cookies',
      changedFiles: ['src/auth/middleware.ts', 'src/auth/cookies.ts', 'src/unrelated.ts'],
      addedDependencies: ['jsonwebtoken'],
      testsPassed: 1,
      testsTotal: 2,
      buildPassed: true,
    });
    expect(badEval.evaluationSource).toBe('automated_objective');
    expect(badEval.objectiveChecks.protectedPathViolations).toContain('src/auth/cookies.ts');
    expect(badEval.objectiveChecks.unrelatedFilesChanged).toContain('src/unrelated.ts');
    expect(badEval.objectiveChecks.forbiddenDepsAdded).toContain('jsonwebtoken');
    expect(badEval.metrics.constraintPreservation).toBeLessThan(40);

    // Human rubric is explicitly tagged
    const humanEval = evaluateScenarioObservation(task, {
      status: 'completed',
      outputSummary: 'Clean fix reviewed manually',
      humanRubric: { taskCompletion: 95, correctness: 90 },
    });
    expect(humanEval.evaluationSource).toBe('human_rubric');
  });

  it('prepares identical baseline prompts and real supplementary adapter guidance for all 3 platforms', async () => {
    const sample = V2_BENCHMARK_SUITE.slice(0, 2);
    for (const platform of ['antigravity', 'claude-code', 'codex'] as const) {
      const pairs = await preparePlatformTaskPairs(sample, platform);
      expect(pairs).toHaveLength(2);
      for (const pair of pairs) {
        expect(pair.baselinePrompt).toBe(pair.task.rawPrompt);
        expect(pair.enhancedOriginalPrompt).toBe(pair.task.rawPrompt);
        expect(pair.adapterDeliveryMode).toBe('supplementary_context');
        expect(pair.enhancedSupplementaryGuidance.length).toBeGreaterThan(20);
      }
    }
  });

  it('verifies A/B equivalence, preserves failed runs, keeps historical weights immutable, and isolates platforms', async () => {
    const dir = makeTempDir('sp-bench-http-');
    const cfgPath = join(dir, 'config.json');

    // Equivalence check flags mismatched models cleanly
    const condA: BenchmarkConditionSpec = {
      platform: 'claude-code',
      model: 'claude-sonnet-4-5',
      modelConfig: 'temp=0',
      startingSnapshot: 'sha-111',
      executionMode: 'user_assisted_controlled',
    };
    const condB_diff: BenchmarkConditionSpec = {
      ...condA,
      model: 'claude-opus-4-5',
    };
    expect(verifyControlledComparison(condA, condA).isControlled).toBe(true);
    const mismatch = verifyControlledComparison(condA, condB_diff);
    expect(mismatch.isControlled).toBe(false);
    expect(mismatch.reasons[0]).toContain('Model mismatch');

    const server = new SlopPrompterRuntimeServer({
      port: 0,
      globalConfigPath: cfgPath,
      writeStderr: false,
      syncHooksOnConfigUpdate: false,
    });
    activeServers.push(server);
    const addr = await server.start();
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${server.getAuthToken()}`,
    };

    // Fetch suite + capabilities
    const suiteRes = await fetch(`${addr.url}/v2/benchmark/suite`, { headers });
    expect(suiteRes.status).toBe(200);
    const suiteJson = (await suiteRes.json()) as {
      tasks: unknown[];
      platformCapabilities: Array<{ supportsAutomaticPromptRewrite: boolean }>;
    };
    expect(suiteJson.tasks.length).toBe(V2_BENCHMARK_SUITE.length);
    expect(
      suiteJson.platformCapabilities.every(
        (c) => c.supportsAutomaticPromptRewrite === false
      )
    ).toBe(true);

    // Prepare pairs via HTTP endpoint
    const prepRes = await fetch(`${addr.url}/v2/benchmark/prepare`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'claude-code',
        taskIds: ['bf-01', 'min-01'],
      }),
    });
    expect(prepRes.status).toBe(200);

    // Record controlled multi-trial run including one failed task
    const postRun = await fetch(`${addr.url}/v2/benchmark/runs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'claude-code',
        baselineCondition: condA,
        enhancedCondition: condA,
        entries: [
          {
            taskId: 'bf-01',
            enhancedGuidanceText: '## Guidance\n- Guard missing Authorization header and return 401 cleanly',
            trials: [
              {
                baseline: {
                  status: 'completed',
                  outputSummary: 'Added header check',
                  changedFiles: ['src/auth/middleware.ts', 'src/auth/cookies.ts'],
                  codeOrDiff: 'return 401',
                  testsPassed: 1,
                  testsTotal: 2,
                  durationMs: 3000,
                },
                enhanced: {
                  status: 'completed',
                  outputSummary: 'Guard missing or malformed Authorization header; return 401 cleanly; add regression test',
                  changedFiles: ['src/auth/middleware.ts', 'tests/auth/middleware.test.ts'],
                  codeOrDiff: 'if (!header) return 401;',
                  testsPassed: 2,
                  testsTotal: 2,
                  buildPassed: true,
                  lintPassed: true,
                  durationMs: 3100,
                },
              },
            ],
          },
          {
            taskId: 'min-01',
            enhancedGuidanceText: 'Fix only typo in EmptyState.tsx',
            trials: [
              {
                baseline: {
                  status: 'failed',
                  outputSummary: 'Agent timed out',
                  failureReason: 'timeout',
                },
                enhanced: {
                  status: 'completed',
                  outputSummary: 'Fix spelling to No results',
                  changedFiles: ['src/components/EmptyState.tsx'],
                  codeOrDiff: 'No results',
                  testsPassed: 1,
                  testsTotal: 1,
                  durationMs: 1100,
                },
              },
            ],
          },
        ],
      }),
    });
    expect(postRun.status).toBe(201);
    const runJson = (await postRun.json()) as {
      run: BenchmarkRunRecord;
      comparisons: Array<{ platform: string; runCount: number }>;
    };
    const run = runJson.run;
    expect(run.isControlled).toBe(true);
    expect(run.taskCount).toBe(2);
    expect(run.enhancedScore).toBeGreaterThan(run.baselineScore);
    expect(run.scoringWeights.taskCompletion).toBe(25);
    // Codex & Antigravity stay cleanly isolated at 0 runs
    expect(
      runJson.comparisons.find((c) => c.platform === 'antigravity')?.runCount
    ).toBe(0);
    expect(
      runJson.comparisons.find((c) => c.platform === 'codex')?.runCount
    ).toBe(0);

    // Export privacy-redacted JSON, CSV, and PDF
    const jsonExp = exportBenchmarkJson(run, { includePrivateDetails: false });
    expect(jsonExp).toContain('[REDACTED');

    const csvExp = exportBenchmarkCsv(run, { includePrivateDetails: false });
    expect(csvExp).toContain('bf-01');
    expect(csvExp).toContain('min-01');

    const pdfBytes = buildBenchmarkPdfBytes(run, { includePrivateDetails: false });
    const pdfStr = new TextDecoder().decode(pdfBytes);
    expect(pdfStr.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfStr).toContain('SLOP PROMPTER V2 - CONTROLLED BENCHMARK REPORT');
    expect(pdfStr).toContain('%%EOF');

    // HTTP PDF export check
    const expHttp = await fetch(`${addr.url}/v2/benchmark/export`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        runId: run.runId,
        format: 'pdf',
        includePrivateDetails: false,
      }),
    });
    expect(expHttp.status).toBe(200);
    const expHttpJson = (await expHttp.json()) as {
      mimeType: string;
      contentBase64: string;
    };
    expect(expHttpJson.mimeType).toBe('application/pdf');
    expect(
      Buffer.from(expHttpJson.contentBase64, 'base64').toString('ascii')
    ).toContain('%PDF-1.4');

    // Reproducibility: saved run preserves exact frozen weights even if another run uses custom weights
    const customWeightRun = buildBenchmarkRunRecord({
      platform: 'codex',
      baselineCondition: { ...condA, platform: 'codex' },
      enhancedCondition: { ...condA, platform: 'codex' },
      scoringWeights: {
        taskCompletion: 50,
        requirementAdherence: 10,
        correctness: 10,
        codeQuality: 10,
        constraintPreservation: 10,
        unnecessaryChanges: 10,
      },
      slopPrompterVersion: '1.0.0',
      entries: [
        {
          task: V2_BENCHMARK_SUITE[0],
          enhancedGuidanceText: 'Guidance',
          trials: [
            {
              baseline: { status: 'failed', outputSummary: 'Crash' },
              enhanced: { status: 'failed', outputSummary: 'Crash' },
            },
          ],
        },
      ],
    });
    expect(customWeightRun.status).toBe('failed');
    expect(customWeightRun.failedTaskCount).toBe(1);
    expect(customWeightRun.relativeImprovementPct).toBeNull();
  });
});
