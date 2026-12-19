# Slop Prompter V2 — Frequently Asked Questions (FAQ)

### 1. Does Slop Prompter call an LLM or require an API key?
**No.** Everything—normalization, slang/profanity interpretation, intent extraction, adaptive enhancement, project scanning, quality validation, transparency, and benchmark scoring—runs 100% locally using deterministic TypeScript logic.

### 2. Does Slop Prompter overwrite my original prompt?
**No.** None of Antigravity, Claude Code, or OpenAI Codex allow third-party hooks to rewrite the user's raw prompt text. Slop Prompter injects **supplementary context** separately (`injectSteps` or `hookSpecificOutput.additionalContext`) while keeping your original prompt intact.

### 3. What happens if Slop Prompter crashes or times out?
All adapters are strictly **fail-open** (`empty {}` / `exit 0`). If the runtime is stopped, overloaded, or times out, your coding agent continues executing your original prompt uninterrupted.

### 4. What if I run a single coding agent without the background daemon?
All three platform hooks work both **with** the loopback runtime daemon (`127.0.0.1:4318`) and **in-process** (~0.8 ms average). Running the background daemon enables live dashboard monitoring, session activity history, and cross-turn deduplication.

### 5. Is any prompt or project code sent off my machine?
**Never.** All `fetch()` calls target `127.0.0.1` / `localhost`, `logging.telemetryEnabled` is hard-locked `false`, `.env`/key files are excluded by the scanner, and diagnostic/benchmark exports scrub secrets automatically.

### 6. Why does the Benchmark show "No Controlled Runs Recorded Yet"?
Slop Prompter refuses to display fabricated marketing percentages. Because live multi-turn agent execution requires your authenticated coding agent session, the Benchmark page starts honestly empty until you run and record controlled A/B comparisons.

### 7. Can I still use the standalone V1 web prompt composer?
**Yes.** The V1 Composer, Output, Repair, Context, Presets, and browser History remain 100% functional offline on the main workspace view.
