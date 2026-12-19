# Slop Prompter V2 — Intelligent Context Injection (`src/engine/v2/injectionManager.ts`)

## 1. Five-Bucket Guidance Model

Every enhancement payload separates guidance into five inspectable buckets (`StructuredGuidanceBuckets`):

1. **Essential Instructions** — Primary/secondary objectives, clarification questions (Level 4), or trade-off notes.
2. **Explicit Constraints** — Explicit prompt restrictions (*"Limit edits strictly to navbar"*, *"Preserve the database schema"*), `protectedPaths`, and (on non-minimal levels) Don't Break My Shit 2.0 preferences.
3. **Relevant Project Context** — Matched project files, detected stack, and detected test command (skipped on Level 1 `minimal` except matched target files).
4. **Important Assumptions** — Concise adjustable assumptions when context was inferred (skipped on Level 1 `minimal`).
5. **Optional Recommendations** — Selected domain additions and verification checks (skipped on Level 1 `minimal` and Level 4 `clarification_required`).

---

## 2. Bloat, Loop & Repetition Controls

- **Priority Budget Packing:** Serializes buckets in priority order (**Essential Instructions** → **Explicit Constraints** → **Relevant Project Context** → **Important Assumptions** → **Optional Recommendations**), truncating lower-priority tips if `maxCharsBudget` is reached without ever dropping user objectives or restrictions.
- **Instruction Deduplication:** Normalizes and checks every candidate bullet against `existingRuleHeadings` loaded from `AGENTS.md`, `GEMINI.md`, and `CLAUDE.md` plus already-accepted bullets—zero duplicate instructions.
- **Level 1 Restraint:** For simple requests (`"Change the button colour to blue."`), avoids dumping full repo stack, generic checklists, or bloated templates.
- **Platform-Appropriate Phrasing:**
  - `factual_context` (**Claude Code**): Frames boundaries and preferences as factual statements (`"Constraint active: ..."`, `"Project preference: ..."`).
  - `structured_bullets` (**Antigravity**): Concise markdown heading + bullets.
  - `compact_spec` (**Codex**): Compact plain bullet specification.
