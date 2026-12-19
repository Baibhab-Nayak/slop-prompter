# Slop Prompter V2 — Native Claude Code Integration

**Plugin Package:** [`integrations/claude-code/`](../../integrations/claude-code/)  
**Marketplace Catalog:** [`.claude-plugin/marketplace.json`](../../.claude-plugin/marketplace.json)  
**Adapter Source:** [`src/integrations/claude-code/`](../../src/integrations/claude-code/)  
**Status:** Implemented & verified via unit tests and simulated `UserPromptSubmit` hook-payload tests (`tests/integrations/claudeCode.test.ts`).

---

## 1. Official Claude Code Mechanisms Used

Based on official Claude Code plugin & hooks documentation:

- **Plugin Architecture:** Standard `.claude-plugin/plugin.json` manifest + three-level nested `hooks/hooks.json` referencing `"node \"${CLAUDE_PLUGIN_ROOT}/scripts/user-prompt-submit.mjs\""` (`timeout: 10`).
- **Marketplace Distribution:** `.claude-plugin/marketplace.json` points directly to the `integrations/claude-code` directory in the GitHub repository for `/plugin marketplace add` & `/plugin install`.
- **Prompt Submission Hook (`UserPromptSubmit`):** Receives `session_id`, `transcript_path`, `cwd`, `hook_event_name`, and `prompt` on `stdin`.
- **Context Injection Format:** Claude Code `UserPromptSubmit` hooks **cannot rewrite or replace** the user's original prompt text. Slop Prompter supplements the turn using the required nested schema:
  ```json
  {
    "hookSpecificOutput": {
      "hookEventName": "UserPromptSubmit",
      "additionalContext": "[Slop Prompter Context]\n- ..."
    }
  }
  ```
- **Factual Context Phrasing:** Guidance is formatted via `phrasingStyle: 'factual_context'` (*"Constraint active: ..."*, *"Project preference: ..."*) in alignment with official Claude Code guidance to avoid imperative out-of-band commands that can trigger prompt-injection defenses.

---

## 2. Runtime Communication, Dedupe & Fail-Open Safety

- **Connection:** Connects to a running loopback `SlopPrompterRuntimeServer` (`~/.slop-prompter/runtime.json`) if available, or runs `SlopPrompterRuntime` directly **in-process** within milliseconds.
- **Session Dedupe:** Bounded turn-state stored in `~/.slop-prompter/state/claude-code/turns.json` prevents repeated identical prompt injections within `60s`, and loop checks ignore inputs starting with `[Slop Prompter Context]`.
- **Fail-Open:** Invalid inputs, non-`UserPromptSubmit` events, timeouts, disabled config flags, or errors return `{}` with exit code `0` so Claude Code continues unaffected.

---

## 3. Project Awareness & Centralized Configuration

- Uses `ProjectAwarenessScanner` anchored on Claude Code's `cwd` to detect languages, frameworks, verification commands, matched files, and existing `CLAUDE.md` / `AGENTS.md` headings (deduplicated before injection) while strictly ignoring `.env*`, keys, symlinks, and `node_modules/`.
- Controlled centrally via `~/.slop-prompter/config.json` (`platforms['claude-code']`, `defaultIntensity`, `defaultPersonality`, `preferences.dontBreakMyShit`, `exclusions`, `logging`).
