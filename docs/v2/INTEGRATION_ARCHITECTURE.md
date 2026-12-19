# Slop Prompter V2 — Universal Integration Architecture

**Status:** Implemented Across All 3 Platforms (Antigravity, Claude Code & OpenAI Codex shims complete under `src/integrations/` & `integrations/`; Dashboard UI Polish & CLI Manager follow)  
**Builds On:** [V1_AUDIT.md](./V1_AUDIT.md), [V2_ARCHITECTURE.md](./V2_ARCHITECTURE.md), [PLATFORM_COMPATIBILITY.md](./PLATFORM_COMPATIBILITY.md)

---

## 1. Design Goals

One shared, local, deterministic Slop Prompter engine automatically enhances prompts across **Google Antigravity**, **Claude Code**, and **OpenAI Codex** without:
- Manual copy-pasting or opening the dashboard on every turn.
- Cloud backends, external LLM APIs, API keys, or mandatory accounts.
- Coupling the shared engine to any single platform's JSON schema.
- Blocking or breaking the coding agent if Slop Prompter fails.

---

## 2. Component Communication Topology

Slop Prompter V2 uses a **two-tier local communication model**:

1. **Hot Path (Default — In-Process Direct Call via Command Shim):**
   - Coding agent invokes the platform hook command (`type: "command"`) passing JSON on `stdin`.
   - The thin platform shim (`integrations/<platform>/`) parses `stdin` into a `UniversalEnhancementRequest`, invokes `LocalRuntime.handleRequest()` **directly in-process** (same Node.js process — no TCP port, no daemon required), serializes the `UniversalEnhancementResponse` into the platform's exact `stdout` JSON schema, and exits `0`.
   - **Latency profile:** V1 engine executes in **0.52 ms mean**; cached project scan `< 2 ms`; total in-process call targets `< 15 ms` (well below all 30 s hook timeouts).

2. **Control / Dashboard Path (Optional — Loopback HTTP on `127.0.0.1`):**
   - Started only when the user opens the V2 Dashboard (`slop-prompter dashboard` or `slop-prompter serve`).
   - Binds strictly to `127.0.0.1` on an ephemeral/configured port with a per-session random bearer token (`Authorization: Bearer <token>`).
   - Reads/writes `~/.slop-prompter/config.json`, optional `.slop-prompter.json`, and opt-in local enhancement logs.
   - If the dashboard server is stopped, the V1 React UI gracefully falls back to standalone browser `localStorage` mode, and hook shims are completely unaffected.

---

## 3. Component Responsibilities & Interfaces

| Component | Location | Communicates With | Method |
| :--- | :--- | :--- | :--- |
| **Platform Integration Package** | `integrations/<platform>/` | Coding Agent, Local Runtime | `stdin`/`stdout` JSON with agent; direct TypeScript call to Local Runtime |
| **Local Runtime** | `src/runtime/` | Shims, Engine, Context Provider, Config Manager | In-process JS calls (hot path); optional `127.0.0.1` HTTP (dashboard path) |
| **Shared Enhancement Engine** | `src/engine/` + `src/engine/v2/` | Local Runtime | Pure synchronous function calls (`PromptIR` → `UniversalEnhancementResponse`) |
| **Project Context Provider** | `src/context/` | Local Runtime, Local Filesystem | Read-only manifest/rule-heading reads + in-memory/temp mtime cache |
| **Configuration Manager** | `src/config/` | Local Runtime, CLI, Dashboard Bridge | Versioned JSON files (`~/.slop-prompter/config.json`, `.slop-prompter.json`) |
| **Dashboard (V1 + V2 UI)** | `src/ui/` | Loopback Bridge (optional), `localStorage` (offline) | HTTP JSON to `127.0.0.1` when running; browser-local fallback |

---

## 4. Protocol Summary & Cross-Cutting Rules

- **Version Compatibility:** Every request/response carries `protocolVersion: "2.0"` and `engineVersion`. Incompatible major versions trigger fail-open (`skip` / empty platform payload) with a local warning instead of crashing the agent.
- **Timeouts:**
  - Internal engine + context hard budget: **1,500 ms** (soft target `< 50 ms`).
  - Platform hook config timeout: **10 s** recommended override (platforms default to `30 s`).
- **Local Authentication:**
  - Hot path (in-process command shim): inherits OS user boundary — no network socket exposed.
  - Optional loopback bridge: `127.0.0.1` bind + random 256-bit hex session token stored in `~/.slop-prompter/runtime.token` (`0600` on POSIX / user-profile ACL on Windows).
- **Logging Behavior:**
  - Default: **off** or metadata-only (status, platform, depth, latency, truncated reason — never raw prompt text unless user explicitly opts in).
  - Capped local ring buffer (`maxLogEntries`, default `50`), stored in `~/.slop-prompter/logs/`.
  - `stderr` reserved solely for fatal diagnostics; `stdout` is strictly reserved for valid platform hook JSON.

---

## 5. Future Extensibility

Adding a future coding environment (e.g., Cursor, Windsurf, GitHub Copilot CLI, Gemini CLI) requires **zero changes** to the shared engine, project context provider, or config manager. A new package under `integrations/<new-platform>/` only needs to:

1. Declare its `PlatformCapabilities` descriptor (supports injection? supports prompt rewrite? phrasing style? max context chars? turn-gating rule?).
2. Parse that platform's native `stdin` event into `UniversalEnhancementRequest`.
3. Call `runtime.process(request)`.
4. Serialize `UniversalEnhancementResponse` into that platform's native `stdout` contract.
5. Register install/uninstall config merge rules in `src/cli/`.
