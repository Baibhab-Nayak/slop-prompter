# Slop Prompter V2 — Platform Capability Investigation

**Investigation Date:** 2026-12-19  
**Evidence Standard:** Capabilities are strictly labeled as **Confirmed** (backed by official or local installed documentation) vs. **Version-Dependent / Unverified** (requires runtime testing during implementation). No capabilities have been fabricated.

---

## 1. Executive Summary Matrix

| Capability | Google Antigravity | Claude Code | OpenAI Codex |
| :--- | :--- | :--- | :--- |
| **Native Prompt-Event Hook** | **Confirmed:** Native `hooks.json` uses `PreInvocation` (`invocationNum == 0`); portable `agent-plugins.org` format (v2.39.0+) & Python SDK use `UserPromptSubmit`. | **Confirmed:** `UserPromptSubmit` hook. | **Confirmed (Interception):** `UserPromptSubmit` hook in `~/.codex/hooks.json` / `config.toml`. |
| **Replace / Rewrite Original Prompt?** | **No** (Confirmed for native `hooks.json` — supplements via `injectSteps`). | **No** (Confirmed — cannot rewrite core user prompt text). | **No** (Confirmed — supplements via context or `AGENTS.md`, cannot rewrite raw prompt). |
| **Dynamic Context Injection?** | **Confirmed:** `injectSteps: [{ systemMessage: { systemMessage: "..." } }]`. | **Confirmed:** `hookSpecificOutput.additionalContext` (must be nested). | **Confirmed on v0.116+ CLI (Version-Dependent):** `UserPromptSubmit` `hookSpecificOutput.additionalContext` (`exit 0`; `exit 2` blocks). |
| **Static Project Rules File** | **Confirmed:** `AGENTS.md`, `GEMINI.md`, `.agents/rules/*.md`. | **Confirmed:** `CLAUDE.md`. | **Confirmed:** `AGENTS.md` (hierarchical discovery). |
| **MCP Support** | **Confirmed:** `mcp_config.json`. | **Confirmed:** MCP servers supported. | **Confirmed:** `codex mcp add`. |
| **Default Hook Timeout** | **Confirmed:** `30` seconds (configurable). | **Confirmed:** `30` seconds (`UserPromptSubmit`). | **Version-Dependent:** Verify in Prompt 07. |
| **Error Behavior** | **Confirmed:** User/workspace hooks **fail open** on error/bad JSON. | **Confirmed:** Non-blocking fail-open unless exit code / decision blocks. | **Confirmed:** `exit 2` blocks with stderr reason; non-zero other codes continue non-blocking; `exit 0` + `{}` is fail-open. |
| **Direct Local HTTP Hooks?** | **No** (Confirmed: native `hooks.json` currently supports `type: "command"` only). | Use `type: "command"` shim for consistency. | Use `type: "command"` shim for consistency. |

---

## 2. Google Antigravity

**Sources Checked:** Local installed Antigravity customization docs (`agy-customizations/SKILL.md` and `docs/hooks.md`), plus `antigravity.google` docs via web search.

1. **Supported Extension Mechanisms (Confirmed):**
   - Lifecycle hooks (`.agents/hooks.json` workspace or `~/.gemini/config/hooks.json` global)
   - Rules (`GEMINI.md`, `AGENTS.md`, `.agents/rules/*.md`)
   - Skills (`.agents/skills/*/SKILL.md`, progressive disclosure)
   - Plugins (`plugin.json` validated/installed via `agy plugin validate` / `agy plugin install`)
   - MCP servers (`mcp_config.json`)
2. **Prompt-Submission Event Availability (Confirmed):**
   - Native `hooks.json` events are: `SessionStart`, `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, `Stop`.
   - **`PreInvocation`** fires before *every* model call (not just once per user message) with `invocationNum` (`0` at turn start, `1+` after tool results) and `lastUserInput` in common metadata fields.
   - **Critical Debounce Rule:** V2 **must** gate prompt enhancement on `invocationNum === 0` and track state under `artifactDirectoryPath/scratch/` so reminders are never injected repeatedly during tool loops.
   - *Note:* Antigravity App v2.39.0+ also supports portable cross-client `hooks.json` (`agent-plugins.org`) which includes `UserPromptSubmit`; the Python SDK also offers `@hooks.user_prompt_submit`.
3. **Modify vs. Supplement (Confirmed):**
   - Native `PreInvocation` **supplements** the conversation via `injectSteps`; it does **not** rewrite the user's raw prompt text.
   - Can optionally gate/block with `terminationBehavior: "terminate"` + `errorMessage`.
4. **Local Runtime Communication (Confirmed):**
   - Only `type: "command"` is currently supported in native `hooks.json` (no direct HTTP hooks yet).
   - Hooks execute synchronously on the agent's critical path (default timeout `30s`) and communicate via JSON on `stdin` / `stdout`.
5. **Output Schema Requirement (Confirmed — Strict Protojson):**
   ```json
   {
     "injectSteps": [
       {
         "systemMessage": {
           "systemMessage": "<compact guidance>"
         }
       }
     ],
     "terminationBehavior": ""
   }
   ```
   - All keys must be **camelCase** protojson. Unknown keys (such as `additionalContext`) cause deserialization failure, log an error, and **fail open** with nothing injected.
   - Supports optional `metadata.user_markdown` to display inline info to the user without sending it to the model.
6. **Installation & Configuration:**
   - Merge a named hook entry (e.g., `"slop-prompter"`) into `~/.gemini/config/hooks.json` (global) or `.agents/hooks.json` (workspace). Can also be packaged as a local Antigravity plugin via `plugin.json`.
   - Toggleable via `"enabled": false` right in `hooks.json`.
7. **Limitations:**
   - Synchronous execution blocks model invocation until command exits.
   - Must keep injection fast and concise because `systemMessage` persists in the conversation trajectory across turns.
8. **Recommended V2 Integration Architecture:**
   - Native `PreInvocation` command shim gated strictly on `invocationNum === 0`, executing the shared Slop Prompter engine in-process (~0.5–15 ms including cached project context) and emitting strict `PreInvocationHookResult` JSON.

---

## 3. Claude Code

**Sources Checked:** Official Claude Code hooks documentation (`docs.anthropic.com` / `claude.com` via web search).

1. **Supported Extension Mechanisms (Confirmed):**
   - Lifecycle hooks in Claude Code settings (`settings.json`), including `UserPromptSubmit`.
   - Persistent project instructions via `CLAUDE.md`.
   - MCP servers for tool integration.
2. **Prompt-Submission Event Availability (Confirmed):**
   - **`UserPromptSubmit`** fires on every turn when a user submits a prompt, before Claude processes it.
3. **Modify vs. Supplement (Confirmed):**
   - Cannot replace or rewrite the core user prompt text directly.
   - Supplements the turn via **`additionalContext`**.
4. **Local Runtime Communication (Confirmed):**
   - Command hook receives event JSON on `stdin` and returns structured JSON on `stdout` (default timeout for `UserPromptSubmit`: **30 seconds**).
5. **Output Schema Requirement (Confirmed):**
   ```json
   {
     "hookSpecificOutput": {
       "hookEventName": "UserPromptSubmit",
       "additionalContext": "<factual contextual guidance>"
     }
   }
   ```
   - `additionalContext` **must** be nested inside `hookSpecificOutput`; placing it at the top level causes Claude Code to silently ignore it.
6. **Critical Phrasing Requirement (Confirmed):**
   - Official documentation explicitly recommends phrasing `additionalContext` as **factual context statements** (e.g., *"Active project uses TypeScript with Vitest (`npm test`). Backend files under `src/server/` are protected from modification in this request."*) rather than imperative system commands (*"Do not write files"*), which can trigger prompt-injection defenses.
7. **Installation & Configuration:**
   - Merge a `UserPromptSubmit` command hook into Claude Code's user/project `settings.json` with backup and non-destructive merge.
8. **Limitations:**
   - Cannot rewrite the user prompt text itself.
   - Imperative phrasing risks being flagged or surfaced as untrusted text.
   - 30-second timeout budget (Slop Prompter runs in milliseconds, leaving wide safety margin).
9. **Recommended V2 Integration Architecture:**
   - `UserPromptSubmit` command shim calling the shared engine in **factual injection mode** (`phrasingStyle: 'factual_context'`), returning properly nested `hookSpecificOutput.additionalContext`, with clean fail-open (`{}`) on any error.

---

## 4. OpenAI Codex

**Sources Checked:** OpenAI Codex documentation (`openai.com`), `agents.md`, and Codex hooks references via web search.

1. **Supported Extension Mechanisms (Confirmed):**
   - **`AGENTS.md`** hierarchical instruction files (discovered from `~/.codex` / repository root down to CWD).
   - **MCP servers** (`codex mcp add`, `codex mcp list`).
   - **Hooks framework:** `UserPromptSubmit` configured globally in `~/.codex/hooks.json` or inline under `[hooks]` in `config.toml`.
2. **Prompt-Submission Event Availability (Confirmed):**
   - `UserPromptSubmit` fires when a user submits a prompt before it is sent to the Codex model API, passing the prompt payload via `stdin`.
3. **Modify vs. Supplement (Version-Dependent — Conservative Assumption):**
   - Do **not** assume prompt rewriting is supported across all Codex CLI / Desktop / IDE surfaces. Treat Codex integration as **context supplementation + guardrails** (and optional `AGENTS.md` snippet helper for static preferences).
4. **Local Runtime Communication (Confirmed for command hooks):**
   - Command hook configured under `hooks.UserPromptSubmit` executes a local script receiving `stdin` JSON (`hook_event_name`, `session_id`, `cwd`, `prompt`).
   - Recent Codex CLI builds (v0.116+) support `hookSpecificOutput.additionalContext` on `stdout` (`exit 0`) to append developer context; `exit 2` blocks submissions (unused by Slop Prompter). Older builds or experimental-disabled environments require the static `AGENTS.md` + `SKILL.md` fallback.
5. **Installation & Configuration:**
   - Merge Slop Prompter's `UserPromptSubmit` hook entry into `~/.codex/hooks.json` (with backup).
   - Optionally provide a non-destructive `slop-prompter init-agents-md` helper for users running older Codex versions without dynamic hook context injection.
6. **Limitations:**
   - Hook contract maturity and Desktop vs. CLI parity can vary by Codex release.
   - Avoid hardcoding unverified Codex-specific flags or private schema fields.
7. **Recommended V2 Integration Architecture:**
   - Dual-layer integration:
     1. Primary: `UserPromptSubmit` command shim (compact, specification-style context output) with verified fail-open fallback.
     2. Fallback / Complementary: Static, user-approved `AGENTS.md` preferences block for persistent **Don't Break My Shit 2.0** and project-convention guidance.

---

## 5. Confirmed vs. To-Be-Verified Checklist (Before Prompt 07)

- **Confirmed:**
  - None of the three platforms should be treated as supporting unconditional raw-prompt replacement.
  - Antigravity requires strict camelCase `injectSteps` protojson on `PreInvocation` and `invocationNum === 0` gating.
  - Claude Code requires nested `hookSpecificOutput.additionalContext` and factual-context phrasing.
  - All three support `type: "command"` local scripts communicating over `stdin`/`stdout` JSON.
- **Must Verify Against Live Installed CLI Versions During Implementation:**
  - Exact installed Codex CLI version's `UserPromptSubmit` `stdout` schema for dynamic context injection.
  - Antigravity App v2.39.0+ portable `UserPromptSubmit` compatibility vs. native `PreInvocation` (keep native `PreInvocation` as primary for broad compatibility).
  - Windows `cmd /c` quoting and Node binary path resolution across all three platforms.
