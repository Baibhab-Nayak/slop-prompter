# Slop Prompter Benchmark V2 — Fairness, Reproducibility & Integrity

## Controlled Equivalence Rules (`verifyControlledComparison`)

A comparison between Condition A (Without Slop Prompter) and Condition B (With Slop Prompter) is flagged `isControlled: true` **only** when both conditions share identical:
1. `platform` (`antigravity`, `claude-code`, or `codex`)
2. `model` (exact identifier)
3. `modelConfig` (temperature, effort, tool permissions)
4. `startingSnapshot` (exact starting repository commit/tag)
5. `executionMode`

If any condition differs, the run is marked **`Non-Controlled`** with explicit `nonControlledReasons`, and cross-platform aggregations warn when runs use differing models or settings.

---

## Anti-Manipulation & Honesty Guarantees

- **No Fabricated Numbers:** When zero controlled runs exist, the dashboard displays `"No Controlled Benchmark Runs Recorded Yet"` — never synthetic scores or promotional percentages.
- **Failed Runs Preserved:** Failed and incomplete runs remain in persistent history and count honestly toward run metrics (`failedTaskCount`, `status`).
- **Multi-Trial Variance:** Multiple trials per task record exact arithmetic mean (`baselineMeanScore`, `enhancedMeanScore`) and population standard deviation (`baselineStdDev`, `enhancedStdDev`).
- **Immutable Audit Trail:** Saved runs freeze `slopPrompterVersion`, `suiteVersion`, `scoringMethodologyVersion`, and `scoringWeights`.
- **Single-Task Disclaimer:** Every report states the exact `taskCount` evaluated so single-task trials are never presented as suite-wide proof.
