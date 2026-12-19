# Slop Prompter V2 — Google Antigravity Integration

**Integration Package:** [`integrations/antigravity/`](../../integrations/antigravity/)  
**Adapter Source:** [`src/integrations/antigravity/`](../../src/integrations/antigravity/)  
**Status:** Implemented & verified in simulated Antigravity `PreInvocation` hook tests (`tests/integrations/antigravity.test.ts`).

---

## 1. Official Antigravity Mechanisms Used

Based directly on Antigravity's customization specification (`hooks.json` and `plugin.json`):

- **Hook Event (`PreInvocation`):** Configured directly in `hooks.json` at the plugin root (`type: "command"`, `timeout: 10`). Fires synchronously before model invocation and supplies camelCase metadata on `stdin` (`conversationId`, `workspacePaths`, `artifactDirectoryPath`, `lastUserInput`, `hookEventName`, `cwd`, `invocationNum`).
- **Context Injection (`injectSteps`):** Antigravity native `hooks.json` does **not** support replacing/rewriting the user's submitted prompt text. Slop Prompter supplements the turn via strict camelCase protojson:
  ```json
  {
    "injectSteps": [
      {
        "systemMessage": {
          "systemMessage": "## Slop Prompter Context Guidance\n- ..."
        }
      }
    ],
    "terminationBehavior": ""
  }
  ```
- **Per-Turn Debounce & Scratch State:** `PreInvocation` fires on *every* model call within a turn (`invocationNum: 0`, then `1, 2, ...`). Slop Prompter immediately short-circuits when `invocationNum > 0` and persists a bounded SHA-256 prompt fingerprint under `<artifactDirectoryPath>/scratch/.slop-prompter-state.json` keyed by `conversationId` to prevent replay duplicates.
- **No Unfounded Capabilities:** Never emits unsupported top-level keys (such as `additionalContext`) that would trigger strict protojson deserialization errors.

---

## 2. Architecture & Runtime Connection

1. Antigravity spawns `node ./scripts/pre-invocation.mjs` with event JSON on `stdin`.
2. `parseAntigravityInput()` validates JSON and rejects non-`PreInvocation` events or non-initial `invocationNum > 0`.
3. `buildAntigravityRequest()` extracts `lastUserInput`, `conversationId`, and `workspacePaths[0] ?? cwd`.
4. **Connection Order:**
   - Checks if `~/.slop-prompter/runtime.json` (or explicit `runtimeUrl`) points to a live loopback `SlopPrompterRuntimeServer` (`127.0.0.1`); if reachable, sends authenticated `POST /v2/enhance`.
   - Otherwise, executes `SlopPrompterRuntime` **in-process** in milliseconds — zero manual server startup required.
5. **Fail-Open Guarantee:** Any JSON error, runtime failure, timeout, disabled toggle, or unsupported event writes `{"injectSteps":[],"terminationBehavior":""}` to `stdout` and exits `0` so Antigravity is never blocked.

---

## 3. Project Awareness & Centralized Configuration

- Uses `ProjectAwarenessScanner` (`src/context/projectScanner.ts`) anchored on Antigravity's `workspacePaths[0]` / `cwd`.
- Detects languages, frameworks, verification commands, relevant files, and existing `AGENTS.md` / `GEMINI.md` headings while skipping `.env*`, keys, symlinks, and `node_modules/`.
- Reads all user controls (`enabled`, `platforms.antigravity.enabled`, intensity, personality, `dontBreakMyShit`, `preferences`, exclusions) from the centralized `~/.slop-prompter/config.json` and optional `<workspace>/.slop-prompter.json` — zero separate Antigravity config files.
