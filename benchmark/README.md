# Slop Prompter — Full Benchmark Report

**Run ID:** `run-2026-12-19T06-59-18-030Z`  
**Engine Version:** `1.0.0`  
**Dataset:** `105` fixed inputs across `15` categories (`benchmark/dataset/cases.json`)  
**Total Transformations:** `945` (`105` cases × `3` generation modes × `3` platform adapters)

---

## 1. Benchmark Purpose

This benchmark evaluates whether Slop Prompter's local deterministic engine reliably turns short, chaotic, slang-heavy, profanity-laden, or ambiguous instructions into structured coding-agent briefs without:
- Losing explicit requirements or restrictions.
- Adding duplicate instructions or off-domain boilerplate.
- Inventing unrequested frameworks or personal history.

## 2. Dataset & Methodology

`benchmark/dataset/cases.json` contains **105 cases** (7 per category across 15 categories):
`extremely_vague`, `short_incomplete`, `slang_heavy`, `profanity_heavy`, `frustrated_broken`, `technical_programming`, `website_ui_ux`, `debugging`, `robotics_embedded`, `complex_multi_requirement`, `contradictory`, `explicit_restrictions`, `well_written`, `ambiguous`, and `multiple_tasks`.

Every case is executed deterministically across:
- **Generation Modes:** `quick`, `detailed`, `extreme`
- **Platform Adapters:** `antigravity`, `claude-code`, `codex`
- **Default Safeguards:** `dontBreakMyShit: true`, `personality: 'direct'`

### Metric Definitions
- **Prompt Expansion:** Relative word-count increase `((generated - original) / original) * 100`. Longer is *not* treated as inherently better.
- **Requirement Preservation:** Percentage of explicit requirement phrases from the case spec retained in the generated prompt.
- **Constraint Preservation:** Percentage of explicit restrictions retained in the generated prompt.
- **Unnecessary Assumptions:** Assumptions attached to `well_written` inputs that already gave clear targets/files.
- **Redundancy:** Count of exact/near-duplicate bullet directives inside a single generated prompt.
- **Unnecessary Expansion:** Off-domain or explicitly forbidden template instructions (e.g., responsive UI directives inside a robotics hardware brief, or animation suggestions when animations are forbidden).
- **Pass Criteria:** A run passes only if `intentPreserved === true`, `requirementPreservationRate === 1`, `constraintPreservationRate === 1`, `unnecessaryExpansionCount === 0`, and `redundancyCount === 0`.

---

## 3. Overall Results

| Metric | Actual Value |
| :--- | :--- |
| Total Runs | **945** |
| Passed Runs | **900 (95.24%)** |
| Failed Runs | **45 (4.76%)** |
| Avg Original Length | **10.42 words** |
| Avg Generated Length | **299.40 words** (`+4,030.92%`) |
| Requirement Preservation Rate | **96.51%** |
| Constraint Preservation Rate | **100.00%** |
| Avg Assumptions / Prompt | **0.91** (`0` on well-written inputs) |
| Avg Duplicate Bullets / Prompt | **0.00** |
| Avg Unnecessary Expansions / Prompt | **0.00** |
| Ambiguity Detection Rate (Overall) | **15.24%** (`85.71%` on `ambiguous` category) |
| Mean Generation Time | **0.52 ms** (`p95`: `0.96 ms`) |

---

## 4. Generation Mode Comparison

| Mode | Runs | Avg Words | Expansion | Req Preserved | Constraint Preserved | Pass Rate | Mean Time |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `quick` | 315 | 177.23 | +2,326.77% | 96.51% | 100% | 95.24% | 0.53 ms |
| `detailed` | 315 | 294.03 | +3,963.10% | 96.51% | 100% | 95.24% | 0.49 ms |
| `extreme` | 315 | 426.93 | +5,802.89% | 96.51% | 100% | 95.24% | 0.54 ms |

---

## 5. Platform Adapter Comparison

| Platform | Runs | Avg Words | Req Preserved | Constraint Preserved | Pass Rate | Mean Time |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `antigravity` | 315 | 307.35 | 96.51% | 100% | 95.24% | 0.61 ms |
| `claude-code` | 315 | 306.52 | 96.51% | 100% | 95.24% | 0.49 ms |
| `codex` | 315 | 284.32 | 96.51% | 100% | 95.24% | 0.46 ms |

Codex produces ~7.5% more compact output (`284.32` words) than Antigravity (`307.35`) and Claude Code (`306.52`) while preserving the exact same requirement and constraint rates.

---

## 6. Category-Level Results

| Category | Pass Rate | Req % | Constraint % | Avg Words | Ambiguity % |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `short_incomplete` | 100.00% | 100.00% | N/A | 263.94 | 14.29% |
| `slang_heavy` | 100.00% | 100.00% | N/A | 328.65 | 28.57% |
| `profanity_heavy` | 100.00% | 100.00% | 100.00% | 348.11 | 42.86% |
| `frustrated_broken` | 100.00% | 100.00% | N/A | 280.79 | 14.29% |
| `technical_programming` | 100.00% | 100.00% | 100.00% | 284.56 | 0.00% |
| `website_ui_ux` | 100.00% | 100.00% | N/A | 343.95 | 0.00% |
| `debugging` | 100.00% | 100.00% | N/A | 284.24 | 14.29% |
| `robotics_embedded` | 100.00% | 100.00% | N/A | 288.71 | 0.00% |
| `contradictory` | 100.00% | 100.00% | 100.00% | 292.65 | 0.00% |
| `well_written` | 100.00% | 100.00% | 100.00% | 254.11 | 0.00% |
| `multiple_tasks` | 100.00% | 100.00% | 100.00% | 313.14 | 0.00% |
| `complex_multi_requirement` | 85.71% | 97.61% | 100.00% | 336.30 | 14.29% |
| `explicit_restrictions` | 85.71% | 92.86% | 100.00% | 301.62 | 0.00% |
| `ambiguous` | 85.71% | 85.71% | N/A | 290.75 | 85.71% |
| `extremely_vague` | 71.43% | 71.43% | N/A | 279.44 | 14.29% |

---

## 7. Honest Failure & Weakness Analysis

Across 945 runs, **45 runs failed** (representing 5 distinct cases out of 105):

1. **Paraphrase-Induced Keyword Loss (`vag-01`, `amb-01`)**:
   - `"make it better"` and `"make it faster bro"` were paraphrased into `"Improve the quality, structure, and usability..."` and `"Identify bottlenecks and improve speed/performance..."`, failing exact lexical checks for `"make it better"` / `"faster"`.
2. **Abbreviation & Evaluation Metric Sensitivity (`vag-04`, `cmp-01`, `rst-06`)**:
   - `"devs"` in `"build me something useful for devs"` was kept verbatim as `"devs"` instead of expanding to `"developers"`.
   - In `cmp-01`, the input wrote `"role-based access control"` (preserved verbatim), while the benchmark checked `"rbac"`; in `rst-06`, `"Add export to JSON..."` was preserved verbatim while the check looked for `"json export"`.
3. **Ambiguity Detection Coverage Gaps (`amb-07`, `extremely_vague`)**:
   - `ambiguous` hit `85.71%` ambiguity detection (6/7 cases), missing `"add export and save it"` (`amb-07`). Similarly, `extremely_vague` cases like `"do something cool with the homepage"` did not always trigger multi-option disambiguation.
4. **Contradiction Detection Scope**:
   - Explicit pairs like `"minimal"` + `"lots of animations"` were flagged cleanly, whereas subtle semantic contradictions (`"Delete all legacy routes and keep every existing API endpoint working identically"`, `"Use zero JavaScript... and build a rich real-time drag-and-drop canvas editor"`) were preserved without a contradiction warning.

---

## 8. Limitations & Human Evaluation

- **Automated vs. Human Evaluation:** Automated metrics verify lexical preservation, structural expansion, duplication, and latency, not subjective prompt quality. Human ratings use the separate 5-point rubric in [human-evaluation/EVALUATION_GUIDE.md](./human-evaluation/EVALUATION_GUIDE.md) and [evaluation-template.csv](./human-evaluation/evaluation-template.csv). **No human evaluation scores have been recorded yet.**
- **Zero-Context Verbosity:** Even in `quick` mode, average output expands from `10.42` to `177.23` words because preservation and verification rules are attached.

---

## 9. Reproducibility & Dashboard

- **Re-run the benchmark:**
  ```bash
  npm run benchmark
  ```
  Each run creates a new timestamped directory in `benchmark/results/run-<timestamp>/` without overwriting previous runs, updates `benchmark/results/latest-run.json`, regenerates the 5 SVG charts in `benchmark/assets/`, and updates `benchmark/dashboard/benchmark-data.js`.
- **View Visual Dashboard:** Open `benchmark/dashboard/index.html` in a local browser (or serve the repository root via `npx vite` / static server).
