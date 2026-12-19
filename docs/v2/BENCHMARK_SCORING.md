# Slop Prompter Benchmark V2 — Scoring & Improvement Mathematics

## Default Metric Weights (`SCORING_METHODOLOGY_VERSION = '2.0.0'`)

| Metric | Default Weight | What It Measures |
| :--- | ---: | :--- |
| **Task Completion** | 25% | Whether the requested work was completed |
| **Requirement Adherence** | 20% | Coverage of the task's explicit requirement checklist |
| **Correctness** | 20% | Automated test pass rate, build health, and expected behavior |
| **Code Quality** | 15% | Lint cleanliness, structure, and maintainability |
| **Constraint Preservation** | 10% | Respect for negative rules (`do not touch...`, no unauthorized deps) |
| **Unnecessary Changes** | 10% | Absence of unrelated file modifications (`100` = focused diff only) |

Weights are configurable per run and strictly validated to sum to `100%`. Each persisted `BenchmarkRunRecord` stores a frozen copy of its `scoringWeights` and `scoringMethodologyVersion` so future default changes never alter past runs.

Efficiency indicators (`durationMs`, `toolCalls`, `correctionAttempts`, `reworkRequired`) are recorded separately so fast-but-broken outputs are never rewarded over correct solutions.

---

## Absolute Improvement vs Relative Improvement

Slop Prompter always reports **both** figures and never confuses them:

1. **Absolute Improvement (Percentage Points / Score Points):**
   $$\text{Absolute Improvement} = \text{Enhanced Score} - \text{Baseline Score}$$
   Example: Baseline `62/100` → Enhanced `81/100` = **`+19 points`**.

2. **Relative Improvement Percentage:**
   $$\text{Relative Improvement (\%)} = \left(\frac{\text{Enhanced Score} - \text{Baseline Score}}{\text{Baseline Score}}\right) \times 100$$
   Example: $(81 - 62) / 62 \times 100 =$ **`+30.6%`**.

3. **Zero-Baseline Rule:** If `Baseline Score <= 0`, relative improvement is undefined (`null`, displayed as `N/A (baseline is 0)`) — Slop Prompter never divides by zero.
