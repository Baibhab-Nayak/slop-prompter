# Slop Prompter V2 — Platform Integration Specifications

**Status:** Implemented (`integrations/antigravity/`, `integrations/claude-code/`, `integrations/codex/` + `src/integrations/` adapters, installers & diagnostics)  
**Evidence Policy:** Capabilities reflect verified official/local docs. Simulated hook-payload tests pass for all three platforms; live interactive platform turns remain unverified inside the sandboxed workspace.

---

## 1. Platform Capabilities Matrix (Summary)

| Feature | Google Antigravity | Claude Code | OpenAI Codex |
| :--- | :--- | :--- | :--- |
| **Package Location** | `integrations/antigravity/` | `integrations/claude-code/` | `integrations/codex/` |
| **Plugin Manifest** | `plugin.json` (`agy plugin validate` / `install`) | `.claude-plugin/plugin.json` (`claude plugin validate .`) | `hooks.json` (+ optional `AGENTS.md`) |
| **Hook Config File** | `.agents/hooks.json` or `~/.gemini/config/hooks.json` | `settings.json` (user/project) or `hooks/hooks.json` (plugin) | `~/.codex/hooks.json`, `<repo>/.codex/hooks.json`, or `[hooks]` in `config.toml` |
| **Prompt Event** | `PreInvocation` (native) / `UserPromptSubmit` (portable v2.39.0+) | `UserPromptSubmit` | `UserPromptSubmit` |
| **Rewrite Original Prompt?** | **No** (supplements via `injectSteps`) | **No** (supplements via `additionalContext`) | **No / Unverified** (design for supplementation only) |
| **Inject Context?** | **Yes** (`injectSteps[].systemMessage`) | **Yes** (`hookSpecificOutput.additionalContext`) | **Yes on Codex v0.116+** (`hookSpecificOutput.additionalContext`; static `AGENTS.md` + `SKILL.md` fallback) |
| **Required Phrasing** | Concise structured bullets | **Factual context statements** (avoid imperative commands) | Compact `key: value` spec context |
| **Extra User Trust Step?** | No (workspace/user hooks run directly) | Plugin enable / settings merge | **Yes** — user must approve hook hash via `/hooks` |

---

## 2. Package A: Google Antigravity (`integrations/antigravity/`)

### Verified Mechanisms
- **Plugin layout:** `plugin.json` bundling hooks (and optional skill/rule docs). Validated locally via `agy plugin validate --strict <dir>` and installed via `agy plugin install <dir>`.
- **Plugin env vars:** Command hooks receive `PLUGIN_ROOT` and `PLUGIN_DATA` as environment variables (cwd is the plugin directory).
- **Primary hook event:** Native `PreInvocation` in `hooks.json`.
  - Input fields (`stdin`, camelCase protojson): `conversationId`, `workspacePaths`, `transcriptPath`, `artifactDirectoryPath`, `modelName`, `lastUserInput`, `hookEventName`, `cwd`, `invocationNum`, `initialNumSteps`.
  - **Mandatory gate:** Only run prompt enhancement when `invocationNum === 0`. For `invocationNum > 0`, immediately emit `{"injectSteps":[],"terminationBehavior":""}` and exit `0`.
- **Output format (`stdout`, strict protojson):**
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
  - **Never** emit unknown keys (e.g., `additionalContext`), or Antigravity rejects the whole payload and logs an error.
- **No-op / fail-open output:** `{"injectSteps":[],"terminationBehavior":""}`
- **Runtime access:** Direct in-process call from the `type: "command"` Node.js shim (Antigravity native `hooks.json` does not support HTTP hooks yet).
- **Installation & disable:**
  - Option 1 (recommended): Install as local plugin via `agy plugin install`.
  - Option 2: Merge `"slop-prompter"` entry into `~/.gemini/config/hooks.json` or `.agents/hooks.json`.
  - Disable cleanly via `"enabled": false` in `hooks.json` or global Slop Prompter config.
- **Key limitations:** Synchronous on model-call critical path; `systemMessage` persists in conversation trajectory (must stay concise and deduplicated); cannot rewrite raw user prompt.

---

## 3. Package B: Claude Code (`integrations/claude-code/`)

### Verified Mechanisms
- **Plugin layout:**
  ```text
  integrations/claude-code/
  ├── .claude-plugin/plugin.json
  ├── hooks/hooks.json          # Uses ${CLAUDE_PLUGIN_ROOT}
  ├── scripts/hook-entry.mjs    # Thin command shim
  └── README.md
  ```
  Validated via `claude plugin validate .`.
- **Hook nesting (`hooks/hooks.json`):** Three levels — Event (`UserPromptSubmit`) → Matcher Group (`matcher: ""`) → Hook Handlers (`type: "command"`, `command: "node \"${CLAUDE_PLUGIN_ROOT}/scripts/hook-entry.mjs\""`).
- **Prompt event:** `UserPromptSubmit` fires once per submitted user prompt before Claude processes it (default timeout `30s`).
- **Output format (`stdout`):**
  ```json
  {
    "hookSpecificOutput": {
      "hookEventName": "UserPromptSubmit",
      "additionalContext": "<factual contextual guidance>"
    }
  }
  ```
  - `additionalContext` **must** be nested under `hookSpecificOutput`. Top-level placement is silently ignored.
- **Phrasing constraint:** Official docs require framing `additionalContext` as **factual background statements** (e.g., *"Active stack: TypeScript + Vitest (`npm test`). Backend files under `src/server/` are marked protected for this request."*) instead of imperative commands (*"Do not edit files"*), reducing prompt-injection defense false positives.
- **No-op / fail-open output:** `{}` with exit code `0`.
- **Runtime access:** Direct in-process call from `scripts/hook-entry.mjs`.
- **Installation & disable:** Plugin install or non-destructive merge into user/project `settings.json`; disable via plugin toggle or Slop Prompter config kill switch.
- **Key limitations:** Cannot rewrite raw user prompt text; must maintain factual phrasing; 30 s default timeout.

---

## 4. Package C: OpenAI Codex (`integrations/codex/`)

### Verified Mechanisms
- **Hook config locations:**
  - User-global: `$CODEX_HOME/hooks.json` (defaults to `~/.codex/hooks.json`)
  - Project-scoped: `<repo>/.codex/hooks.json`
  - System-wide: `/etc/codex/hooks.json` (macOS/Linux), `%ProgramData%\OpenAI\Codex\hooks.json` (Windows)
  - Inline alternative: `[hooks]` section in `config.toml`
- **Prompt event:** `UserPromptSubmit` fires on prompt submission before sending to the Codex model API; receives JSON payload on `stdin` (`hook_event_name`, `session_id`, `cwd`, prompt payload).
- **Security / trust requirement (Verified):** Non-managed local or project hooks **do not execute** until the user explicitly reviews and trusts the hook definition hash via **`/hooks`** inside Codex. Enterprise environments may also enforce `allow_managed_hooks_only = true` in `requirements.toml`.
- **Complementary mechanism:** Hierarchical **`AGENTS.md`** discovery (from `~/.codex` / repo root to CWD) for static project preferences and Don't Break My Shit 2.0 rules.
- **Runtime access & stdout contract:** Direct in-process or loopback client from command shim registered in `hooks.json` (`hooks.UserPromptSubmit`). Emits `{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","additionalContext":"..."}}` with `exit 0` on v0.116+ CLI builds, or `{}` on skip/fail-open (never `exit 2`).
- **Installation & disable:** Register `hooks.UserPromptSubmit` in `$CODEX_HOME/hooks.json` (or `.codex/hooks.json`) via `npm run codex -- install` (with backup), then instruct the user to run `/hooks` once to trust it. Pass `--agents-md` to install/manage a marker-delimited static `AGENTS.md` preferences block alongside `integrations/codex/skills/slop-prompter/SKILL.md`.
