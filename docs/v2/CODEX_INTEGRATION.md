# Slop Prompter V2 — OpenAI Codex Integration

**Integration Package:** [`integrations/codex/`](../../integrations/codex/)  
**Adapter Source:** [`src/integrations/codex/`](../../src/integrations/codex/)  
**Status:** Implemented & verified via unit tests and mocked/simulated `UserPromptSubmit` hook tests (`tests/integrations/codex.test.ts`). Live end-to-end execution inside OpenAI Codex CLI was **not** run inside the workspace sandbox.

---

## 1. Officially Verified Codex Capabilities & Honest Boundaries

Based on official OpenAI Codex documentation and `openai/codex` hook specifications:

| Capability | Status in Codex | How Slop Prompter Uses It |
| :--- | :--- | :--- |
| **UserPromptSubmit Hook Interception** | **Supported** via `hooks.json` (`~/.codex/hooks.json`, `.codex/hooks.json`, system `hooks.json`) or `[hooks]` in `config.toml`. | `entry.ts` reads `hook_event_name`, `session_id`, `cwd`, and `prompt` via `stdin`. |
| **Additional Context Injection** | **Supported on recent Codex CLI builds (v0.116+ / experimental)** via `hookSpecificOutput.additionalContext` on `stdout` (`exit 0`). | Emits compact specification guidance under `Slop Prompter Guidance:` (`maxContextChars: 950`). |
| **Original Prompt Replacement / Rewriting** | **Not supported.** | Never claimed; original user prompt remains untouched. |
| **Hook Trust Gate** | **Mandatory security control:** Codex ignores untrusted user/project hooks until reviewed via **`/hooks`**. | `install` explicitly informs users to approve the hook via `/hooks` once. |
| **Enterprise / Managed Lockdowns** | Organizations may enforce `allow_managed_hooks_only = true` in `requirements.toml`, blocking non-system hooks. | Provides optional static `AGENTS.md` snippet helper & `skills/slop-prompter/SKILL.md`. |
| **`AGENTS.md` & Skills (`SKILL.md`)** | **Supported** across Codex CLI and Desktop app. | Shipped cleanly in `integrations/codex/` as static preference fallback & guide. |

---

## 2. Runtime & Context Injection Design

- Uses shared `loopbackClient.ts` to reach running `SlopPrompterRuntimeServer` (`~/.slop-prompter/runtime.json`) and falls back automatically in-process (`SlopPrompterRuntime`) if no background runtime is open.
- Uses `ProjectAwarenessScanner` anchored on Codex's `cwd`, keeping `.env*`, keys, symlinks, and `node_modules/` excluded and deduplicating rules already defined in `AGENTS.md`.
- Uses shared `turnDedupeState.ts` (`~/.slop-prompter/state/codex/turns.json`) to avoid repeating identical injections within a session.
- **Fail-open guarantee:** Never exits with code `2` (which blocks Codex prompts). Any invalid JSON, timeout, missing config, disabled flag, or runtime fault returns `{}` and exits `0`.
