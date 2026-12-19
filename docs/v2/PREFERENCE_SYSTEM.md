# Slop Prompter V2 — Preference & Preservation System (`src/config/` & `src/engine/v2/preservationPolicy.ts`)

## 1. Persistent Preference Settings

Stored globally in `~/.slop-prompter/config.json` and optionally overridden per repository via `.slop-prompter.json` under `"preferences"`:

| Key | Default | Effect |
| :--- | :--- | :--- |
| `dontBreakMyShit` | `true` | Enables conflict-aware preservation guardrails on non-minimal tasks |
| `preferMinimalChanges` | `true` | Defaults adaptive personality toward minimal diffs unless overridden |
| `preserveExistingArchitecture` | `true` | Protects existing module layout unless user requests an explicit rewrite |
| `followExistingConventions` | `true` | Surfaces evidenced repo conventions (e.g. ES Modules, TS strict mode) |
| `avoidUnnecessaryDependencies` | `true` | Discourages unrequested packages (yields if prompt explicitly requests installing one) |
| `explainBeforeDeletingFiles` | `true` | Requires clear justification before deleting existing files |
| `runRelevantTests` | `true` | Attaches detected project test command (e.g. `npm test`, `pytest`) for post-edit checks |
| `preserveBackwardCompatibility` | `true` | Protects public interfaces unless explicit breaking rewrite is requested |
| `avoidUnrelatedEdits` | `true` | Keeps edits scoped strictly to task-relevant files |
| `avoidUnrelatedRefactoring` | `true` | Discourages cleanups/rewrites outside scope (yields on explicit rewrite requests) |
| `protectedPaths` | `[]` | Explicit repo-relative paths marked read-only unless overridden |

---

## 2. Don't Break My Shit 2.0 Precedence & Edge Rules

1. **Explicit Prompt Constraints Win:** Direct user instructions (*"fix auth, don't touch the database"*, *"fix navbar, don't change anything else"*) always outrank persistent preferences and defaults.
2. **Scoped Constraint Protection + Feasibility Check:** When a constraint restricts a coupled layer (*"Fix authentication but don't touch the database"*), Slop Prompter protects the database schema/migrations **and** instructs the agent to report any requirement that genuinely cannot be satisfied without schema changes rather than silently violating the boundary.
3. **No False Rewrite Locks:** If the user explicitly asks to rewrite from scratch, preferences like `preserveExistingArchitecture` and `avoidUnrelatedRefactoring` automatically step aside instead of creating impossible instructions (while genuine user contradictions like *"rewrite from scratch without breaking anything"* still flag a warning).
4. **Never Blocks Required Fixes:** Preservation rules constrain *scope* and *side effects*, never instructing the agent to avoid fixing the actual defect requested.
