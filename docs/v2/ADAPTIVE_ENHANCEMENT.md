# Slop Prompter V2 — Adaptive Enhancement Engine (`src/engine/v2/adaptivePolicy.ts`)

**Core Principle:** Longer prompts are not better prompts. Match enhancement depth to task complexity, clarity, and risk.

---

## 1. The Four Adaptive Levels (`decideAdaptiveLevel`)

| Level | Engine Mode | Trigger Conditions | Intended Behavior |
| :--- | :--- | :--- | :--- |
| **Level 1 — `minimal`** | `quick` | Short (`<= 12` words), single-objective, clear action (`"Change the button colour to blue."`), no profanity, not debugging/security, low Slop Score or explicit target. | Preserves the exact request cleanly with zero generic expansion. |
| **Level 2 — `focused`** | `detailed` | Ordinary bug fixes (`"Fix the login bug."`), optimization trade-offs (`"Make it faster without changing its behaviour."`), informal/profanity-heavy tasks, single-domain work. | Provides focused task guidance, preservation rules, scope boundaries, and project test command. |
| **Level 3 — `detailed`** | `detailed` | Multi-requirement prompts (`>= 2` secondary objectives), complex systems (`>= 18` words, dashboards, auth, export, pipelines), or `>= 2` explicit constraints. | Organizes primary/secondary objectives, architecture/preservation constraints, and verification expectations. |
| **Level 4 — `clarification_required`** | `detailed` | `genuine_contradiction` (e.g., *"minimal"* + *"as many animations as possible"*, *"don't modify existing files, but implement in current app"*) OR critical `missing_information` (`zeroContextActive` / vague fragment with no clear target like `"make it better"`). | Flags the exact conflict or missing target without guessing or inventing requirements. |

---

## 2. Ambiguity vs. Trade-Off Distinction

`classifyAmbiguityAndContradictions()` separates four states:

1. **`genuine_contradiction`**: Triggers Level 4 (`needs_clarification`). Examples: rewrite-from-scratch + preserve-everything; minimal design + maximum animations; forbid modifying existing files + implement in current application.
2. **`reasonable_tradeoff`**: Proceeds at Level 2 `focused` with a trade-off note instead of falsely blocking workflow. Example: *"Make it faster without changing its behaviour."*
3. **`missing_information`**: Triggers Level 4 only when critical target details are absent (`"make it better"`). Clear targets like `"Fix the login bug."` remain Level 2 `focused`.
4. **`harmless_ambiguity`**: Notes optional ambiguity candidates in response metadata without halting execution.

---

## 3. Manual Overrides

Users and integrations can override automatic depth via `enhancementMode` or `config.defaultIntensity`:
- `'minimal'` / `'quick'` → forces Level 1 (unless `genuine_contradiction` exists)
- `'focused'` → forces Level 2
- `'detailed'` / `'extreme'` → maps cleanly to V1 Detailed/Extreme guidance
- `'auto'` (default) → lets `decideAdaptiveLevel()` choose per prompt.
