# Slop Prompter V2 — Feature Specifications

**Status:** Implemented (Prompt 04 — Core Engine V2, Project Awareness Scanner, Adaptive Enhancement, DBMShit 2.0, Intelligent Context Injection & Preference System implemented under `src/context/`, `src/engine/v2/`, `src/config/`, and `src/runtime/`)  
**Scope:** Detailed specification for the six approved V2 features. Every feature operates locally and deterministically without external LLMs.

---

## Feature 1: Project Awareness (`src/context/`)

### Goal
Give Slop Prompter lightweight, accurate awareness of the active repository so guidance references real tools, frameworks, test commands, and conventions instead of generic guesses.

### Signals Collected (Read-Only, Fast)
1. **Language & Runtime:** Detected via manifest presence (`package.json`, `tsconfig.json`, `pyproject.toml`, `requirements.txt`, `Cargo.toml`, `go.mod`, `platformio.ini`, `CMakeLists.txt`).
2. **Framework & Libraries:** Key dependency names from manifests (e.g., `react`, `next`, `vite`, `tailwind`, `vitest`, `jest`, `pytest`, `express`, `fastapi`).
3. **Available Commands:** Test, typecheck, lint, and build script names (`npm test`, `npm run typecheck`, `npm run build`, `pytest`, `cargo test`).
4. **Top-Level Structure:** Immediate root folder names (`src/`, `app/`, `tests/`, `docs/`, `packages/`, `firmware/`) — capped, never recursive across the whole tree.
5. **Existing Project Instructions:** Checks presence and **headings/key lines only** of `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `.cursorrules`, `.agents/rules/*.md` to avoid duplicating rules the coding agent already loads!
6. **Target File Matching:** When the prompt mentions filenames or keywords (e.g. `auth`, `HeaderBar`), performs a shallow, capped path lookup (respecting `.gitignore`).

### Performance & Safety Constraints
- **No full-repo scans per prompt.** Cache `ProjectContext` by `{ workspaceRoot, manifestMtimeHash }` with a short TTL (e.g., 60s on disk/memory).
- **Hard exclusions:** Always ignore `node_modules/`, `.git/`, `dist/`, `build/`, `target/`, `.venv/`, `.env*`, `*.pem`, `*.key`, binary assets.
- **Latency budget:** `< 20 ms` cache miss, `< 2 ms` cache hit.

---

## Feature 2: Adaptive Enhancement (`src/engine/v2/adaptivePolicy.ts`)

### Goal
Match enhancement depth to the actual prompt so simple requests aren't bloated and messy/high-risk requests get clear structure.

### Enhancement Depth Levels

| Level | When Triggered | Behavior | Typical Injection Size |
| :--- | :--- | :--- | :--- |
| **`skip`** | Pure conversational follow-up (`"yes"`, `"go ahead"`, `"thanks"`), slash commands, or already clean & detailed prompts with low Slop Score (`< 20`) and no conflicts. | Emits empty/no-op response so zero tokens are wasted. | `0` chars |
| **`minimal`** | Short, unambiguous edits with clear target file/action (e.g., *"Rename `foo` to `bar` in `src/a.ts`"*). | Injects only active preservation constraints & exact test command if configured. | `~30–80` words |
| **`focused`** | Bug reports, performance complaints, slang/profanity-heavy tasks, or single-domain requests missing constraints/verification. | Injects task-specific guidance (e.g. root-cause check, scope boundary, project test command). | `~60–140` words |
| **`detailed`** | Very vague requests (`"make it better"`), complex multi-requirement features, or conflicting instructions. | Injects structured scope, key project conventions, explicit preservation rules, and ambiguity flags / clarifying questions. | `~120–220` words |

### Override Controls
- Users can set global or per-project ceiling (`maxDepth`: `minimal` / `focused` / `detailed`) or force `skip` on matched paths/patterns.
- Explicit user instructions always take precedence over automatic depth choices.

---

## Feature 3: Don't Break My Shit 2.0 (`src/engine/v2/preservationPolicy.ts`)

### Goal
Upgrade V1's single boolean toggle into granular, configurable, conflict-aware preservation safeguards.

### Configurable Preservation Rules
- `avoidUnrelatedEdits`: Restrict edits to files relevant to the requested task.
- `preserveExistingArchitecture`: Follow current module layout and abstractions.
- `avoidUnnecessaryRefactoring`: Do not reorganize or rename working code outside scope.
- `confirmBeforeFileDeletion`: Flag or avoid deleting files unless explicitly justified and confirmed.
- `preserveExistingFunctionality`: Protect public contracts, routes, and working behaviors.
- `preserveBackwardCompatibility`: Keep existing APIs/configs compatible when applicable.
- `runRelevantTests`: Remind agent to run the detected project verification command (`npm test`, `pytest`, etc.) after edits.
- `avoidUnnecessaryDependencies`: Do not install new packages unless required.

### Conflict Awareness
- If the user explicitly requests a full rewrite (*"rewrite from scratch"*), automatically relax `avoidUnnecessaryRefactoring` and instead emit a clear warning if it conflicts with `preserveExistingFunctionality`.
- If the user writes *"don't touch the backend"*, elevate that explicit restriction above all defaults.

---

## Feature 4: Intelligent Context Injection (`src/engine/v2/injectionManager.ts`)

### Goal
Ensure every injected message is **compact, relevant, non-duplicate, conflict-free, and safe against infinite loops**.

### Core Safeguards
1. **Per-Platform Context Budget:** Configurable hard character cap (default e.g. `1200` chars / `~220` words for `detailed`, `~600` chars for `focused`). Truncates lowest-priority hints first—**never** explicit user constraints.
2. **Existing-Instruction Deduplication:** Compares candidate guidance bullets against already-loaded `AGENTS.md` / `GEMINI.md` / `CLAUDE.md` headings/lines using normalized token overlap; drops redundant advice.
3. **Cross-Turn Loop & Deduplication Guard:**
   - Gates Antigravity `PreInvocation` strictly on `invocationNum === 0`.
   - Tracks recent injected hashes per `conversationId` so identical static preferences aren't re-injected unnecessarily on consecutive turns (or only deltas are injected).
   - Never re-processes messages emitted by Slop Prompter itself.
4. **Conflict Detection:** Uses V1's `08-qualityValidator.ts` priority hierarchy to drop lower-priority template suggestions that contradict explicit user requests or project instructions.
5. **Platform-Aware Phrasing:**
   - **Claude Code:** Factual context statements (per official `additionalContext` best practice).
   - **Antigravity:** Concise, structured `systemMessage` bullet context.
   - **Codex:** Compact specification-oriented `key: value` context lines.

---

## Feature 5: Project-Specific Preferences (`src/config/`)

### Goal
Let users persist engineering habits once globally and override them per repository.

### Configuration Files
- **Global:** `~/.slop-prompter/config.json`
- **Project Override:** `<repo-root>/.slop-prompter.json` (optional; safe to commit to Git)

### Example Schema (Conceptual)
```json
{
  "schemaVersion": 2,
  "enabled": true,
  "adaptive": {
    "enabled": true,
    "maxDepth": "focused"
  },
  "preferences": {
    "preferMinimalChanges": true,
    "followExistingConventions": true,
    "explainBeforeDeletingFiles": true,
    "runRelevantTests": true,
    "avoidUnnecessaryDependencies": true,
    "preserveBackwardCompatibility": true
  },
  "preservation": {
    "protectedPaths": ["src/server/", "migrations/"],
    "avoidUnrelatedEdits": true
  },
  "exclusions": {
    "skipSlashCommands": true,
    "skipShortConfirmations": true,
    "ignoredPatterns": []
  },
  "privacy": {
    "logEnhancements": false,
    "maxLogEntries": 50
  }
}
```

### Merge Precedence
`Explicit Prompt Instructions` > `Project .slop-prompter.json` > `Global ~/.slop-prompter/config.json` > `Built-in Defaults`.

---

## Feature 6: Zero-Friction Operation

### Requirements
- **Zero-Config Start After Install:** One command (`slop-prompter install <platform>`) configures the hook with sensible defaults—no daemon required to stay alive on the hot path.
- **No External API / No Account:** Pure local deterministic Node.js execution (`~0.5 ms` engine + `<2 ms` cached context).
- **Simple Disable / Pause Mechanism:**
  - `slop-prompter disable` (global) or `"enabled": false` in `.slop-prompter.json` (per-project).
  - Dashboard toggle synced with local config.
  - Platform-native `"enabled": false` support in Antigravity `hooks.json`.
- **Fail-Safe Behavior:** Any missing binary, invalid config, parse error, or timeout returns an empty valid response and exits `0`, guaranteeing the user's coding agent is **never blocked or broken**.
- **Clean Uninstall:** `slop-prompter uninstall <platform>` removes only Slop Prompter's entries and preserves all other user hooks.
