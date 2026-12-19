# Slop Prompter V2 — Technical Decisions (ADRs)

**Status:** Blueprint (Prompt 01 — Planning Only)

---

## ADR-001: Direct Command-Shim Fast Path + Optional Loopback Server
- **Decision:** Platform hooks invoke a tiny pre-bundled Node.js command shim that runs the shared deterministic engine **in-process** by default. A loopback HTTP server (`127.0.0.1` only, random session token) is optional and used only for the V2 Dashboard bridge.
- **Why:** V1's engine executes in **0.52 ms mean**. Forcing users to manage a permanently running background daemon adds OS startup complexity, port conflicts, stale-process crashes, and extra failure modes. Direct execution gives true zero-friction operation and instant fail-open reliability.
- **Alternatives Rejected:** Always-on background daemon (high operational friction); cloud microservice (violates local-first privacy guarantee).

## ADR-002: Context Supplementation Over Prompt Rewriting
- **Decision:** V2 supplements submitted prompts via platform-native context-injection hooks (`PreInvocation` / `UserPromptSubmit`) rather than claiming to rewrite the user's raw prompt text.
- **Why:** Official documentation for Claude Code confirms prompt text cannot be rewritten, and Antigravity native `hooks.json` supplements via `injectSteps`. Codex behavior can vary by version. Building around context supplementation works reliably and honestly across platforms.

## ADR-003: Strict Per-Platform Hook Serializers Separate From Prompt Adapters
- **Decision:** Keep V1's `PlatformAdapter` (`src/engine/adapters/`) for full copy-paste prompts and add dedicated V2 `HookSerializer` modules in `integrations/` for live hook JSON output.
- **Why:** Live hooks enforce rigid schemas (e.g., Antigravity rejects unknown camelCase protojson keys and fails open; Claude Code ignores top-level `additionalContext` and recommends factual phrasing over imperative commands). Separating serializers prevents accidental breakage of V1 prompt output.

## ADR-004: Dual-Mode Output (`full_prompt` vs. `context_injection`)
- **Decision:** Retain V1's `full_prompt` mode (`177–427` words) for the standalone dashboard and add a compact `context_injection` mode (`0–220` words depending on Adaptive Depth) for automatic hooks.
- **Why:** Injecting 300+ words on every turn wastes context window, duplicates static repo rules, and annoys users. Compact, high-signal deltas preserve intent and constraints with minimal overhead.

## ADR-005: Fail-Open Guarantee on Every Hook Path
- **Decision:** Any runtime error, corrupt config, timeout, or unexpected input causes every Slop Prompter hook shim to log locally (when enabled), emit a valid empty platform JSON payload (`{}` or `{"injectSteps": []}`), and exit `0`.
- **Why:** A prompt-enhancement utility must **never** prevent a developer from submitting a prompt or using their coding agent.

## ADR-006: File-Backed JSON Config (`~/.slop-prompter/config.json` + `.slop-prompter.json`)
- **Decision:** Use versioned, human-readable JSON config files for V2 runtime/CLI/hooks while keeping `localStorage` for standalone browser V1 use.
- **Why:** Node.js hooks cannot access browser `localStorage`, and JSON files require zero database dependencies, are inspectable, easy to back up, and `.slop-prompter.json` can be committed to a team repo.

## ADR-007: Shallow, Cached Project Awareness With Strict Exclusions
- **Decision:** Read only manifests, scripts, immediate top-level folders, and headings of existing instruction files (`AGENTS.md`, `GEMINI.md`, `CLAUDE.md`), cached by manifest mtime hash, while strictly ignoring `.env*`, keys, `node_modules/`, and build outputs.
- **Why:** Fast (`< 20 ms` cold, `< 2 ms` cached), prevents leaking secrets into context or logs, and avoids wasting time re-scanning entire repositories on every prompt.

## ADR-008: Strict Git Isolation (`v2-development` vs. `main`)
- **Decision:** Keep V1.0.0 frozen on `main` (`59b235a`) and build all V2 work on `v2-development`.
- **Why:** Guarantees users pulling V1 from GitHub always get the verified, working release while V2 evolves safely.
