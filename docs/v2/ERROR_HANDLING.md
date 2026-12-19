# Slop Prompter V2 — Error Handling, Reliability & Loop Prevention

**Status:** Reliability Specification (Prompt 02 — Planning Only)  
**Core Rule:** **Never block, crash, or delay a user's coding agent because of a Slop Prompter failure.**

---

## 1. Failure Modes & Mitigations

| Failure Mode | Detection | Handling Strategy | Agent Impact |
| :--- | :--- | :--- | :--- |
| **Duplicate prompt processing** | `idempotencyKey` (`sha256(platform + sessionId + turnIndex + normalizedPrompt)`) lookup in short-lived state file/cache | Return `status: "skipped"`, `skipReason: "duplicate_turn"` | Zero duplicate context |
| **Per-model-call re-firing (Antigravity)** | `invocationNum > 0` in `PreInvocation` payload | Immediate fast-exit before reading project context or running engine | Runs once per user turn only |
| **Infinite processing loops** | Marker check (`SLOP_PROMPTER_CONTEXT` signature) + never triggering hooks on Slop Prompter's own messages | Skip immediately if input begins with or matches injected marker; keep dedupe map bounded | Zero loops possible |
| **Repeated static context injection** | Per-session hash set of previously injected rule/preference bullets | Omit already-injected static items on later turns; inject only **delta** guidance or skip | Lean context window |
| **Excessive runtime delay** | Internal deadline timer (`1,500 ms` hard budget) + `10 s` hook timeout in platform config | Abort context scan / return `status: "fallback"` with `emptyOutput()` | Agent proceeds immediately |
| **Conflicting injected instructions** | V1 `08-qualityValidator.ts` priority hierarchy + overlap check against `AGENTS.md` / `CLAUDE.md` / `GEMINI.md` | Drop lower-priority template items that contradict explicit user constraints or existing repo rules | No contradictory guidance |
| **Corrupted config / state JSON** | Schema validation with try/catch on read | Fall back to safe defaults (config) or fresh empty cache (dedupe state); emit warning to `stderr` | Agent continues normally |
| **Malformed `stdin` payload** | Strict JSON parse + required field checks | Emit `emptyOutput()` and exit `0` | Fail-open no-op |
| **Uncaught runtime exception** | Top-level `try / catch` wrapper around every command shim entry point | Write concise error summary to `stderr` (never `stdout`), emit `emptyOutput()`, exit `0` | Agent never blocked |
| **Missing Node binary / deleted install** | Platform fail-open behavior (`hooks.json`) + `slop-prompter status` diagnostic | Platforms log error and continue; `slop-prompter uninstall` cleans stale entries | Agent continues normally |

---

## 2. Timeout & Retry Policy

- **Internal processing budget:** `1,500 ms` max (typical: `< 15 ms` warm, `< 35 ms` cold).
- **Platform hook timeout:** Configure `timeout: 10` seconds (below the 30 s default on Antigravity/Claude Code so a hung OS process can't stall a session).
- **Retries on hot path:** **Zero retries.** Hook execution is synchronous on the user's turn; retrying adds latency for no deterministic gain. On failure, fail open immediately.
- **Dashboard loopback bridge retries:** At most 1 quick retry on transient `ECONNREFUSED` when checking health; otherwise fall back silently to standalone V1 browser mode.

---

## 3. Idempotency & State File Lifecycle

- Store lightweight per-session dedupe state under:
  - Antigravity: `artifactDirectoryPath/scratch/.slop-prompter-state.json` (recommended by official Antigravity `hooks.md`!).
  - Claude Code / Codex: `~/.slop-prompter/state/<platform>-<sessionHash>.json`.
- **Bounds & Pruning:** Cap stored turn hashes to the last `32` turns per session and auto-prune state files older than `7` days.
- **Atomic Writes:** Write to `<file>.tmp` and rename atomically to avoid torn JSON when concurrent calls occur.
- **Corrupt State Recovery:** If state JSON fails to parse, reset it cleanly rather than throwing.
