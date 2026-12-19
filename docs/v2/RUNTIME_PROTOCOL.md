# Slop Prompter V2 — Universal Runtime Protocol

**Protocol Version:** `2.0` *(Implemented in [`src/shared/runtimeProtocol.ts`](../../src/shared/runtimeProtocol.ts) and [`src/runtime/`](../../src/runtime/))*  
**Transport:** In-process JS function call (`SlopPrompterRuntime`) · Loopback HTTP JSON on `127.0.0.1` (`SlopPrompterRuntimeServer`)

---

## 1. Platform-Neutral Request (`UniversalEnhancementRequest`)

```ts
export type IntegrationPlatform = 'antigravity' | 'claude-code' | 'codex' | (string & {});

export interface PlatformCapabilities {
  canRewritePrompt: boolean;          // false for all 3 platforms today
  canInjectContext: boolean;          // true for Antigravity & Claude Code; verified per version for Codex
  phrasingStyle: 'structured_bullets' | 'factual_context' | 'compact_spec';
  maxContextChars: number;            // e.g. 1200 for detailed, 600 for focused
  firesPerModelCall: boolean;         // true for Antigravity PreInvocation
}

export interface UniversalEnhancementRequest {
  protocolVersion: '2.0';
  requestId: string;                  // deterministic or UUID per hook call
  idempotencyKey: string;             // sha256(platform + sessionId + turnIndex + normalizedPrompt)
  timestamp: string;                  // ISO-8601

  platform: IntegrationPlatform;
  capabilities: PlatformCapabilities;

  session?: {
    sessionId?: string;
    conversationId?: string;
    invocationNum?: number;           // Antigravity PreInvocation gating (0 = turn start)
    turnIndex?: number;
    scratchDir?: string;              // e.g. Antigravity artifactDirectoryPath/scratch
  };

  prompt: {
    rawText: string;
    workspaceCwd?: string;
    workspacePaths?: string[];
  };

  projectContext?: ProjectContextSnapshot; // populated by src/context/
  preferences: UserPreferencesV2;          // merged global + project JSON config
  settings: EnhancementSettingsV2;         // adaptive maxDepth, exclusions, privacy
}
```

---

## 2. Platform-Neutral Response (`UniversalEnhancementResponse`)

```ts
export type ProcessingStatus =
  | 'enhanced'          // context generated and ready to inject
  | 'skipped'           // intentionally skipped (clean prompt, slash cmd, duplicate, disabled)
  | 'needs_clarification' // ambiguity/conflict detected; includes concise clarifying note
  | 'fallback';         // error or timeout occurred; coding agent must continue unmodified

export interface UniversalEnhancementResponse {
  protocolVersion: '2.0';
  requestId: string;
  engineVersion: string;              // e.g. "2.0.0"
  status: ProcessingStatus;
  skipReason?:
    | 'disabled'
    | 'non_initial_invocation'
    | 'duplicate_turn'
    | 'slash_command'
    | 'short_confirmation'
    | 'excluded_pattern'
    | 'already_clear'
    | 'budget_zero';

  detectedIntent?: {
    primaryObjective: string;
    secondaryObjectives: string[];
    taskCategory: string;
    changeIntensity: 'conservative' | 'moderate' | 'broad' | 'ambitious';
    slopScore: number;                // 0–100 heuristic
  };

  enhancedGuidance?: {
    depth: 'minimal' | 'focused' | 'detailed';
    phrasingStyle: 'structured_bullets' | 'factual_context' | 'compact_spec';
    text: string;                     // ready for serializer wrapping
    charCount: number;
    items: string[];                  // atomic bullets for conflict/dedupe checks
  };

  preservedRequirements: string[];
  preservedConstraints: string[];
  ambiguities: string[];
  warnings: string[];

  metadata: {
    durationMs: number;
    cacheHit: boolean;
    dedupedItemsCount: number;
    existingRulesMatchedCount: number;
    truncatedToBudget: boolean;
    errorCode?: string;
  };
}
```

---

## 3. Platform Serializer Contract (`HookSerializer`)

Every platform integration implements:

```ts
export interface HookSerializer<TNativeInput, TNativeOutput> {
  readonly platform: IntegrationPlatform;
  readonly capabilities: PlatformCapabilities;
  parseInput(rawStdin: string): UniversalEnhancementRequest | null;
  serializeOutput(response: UniversalEnhancementResponse): TNativeOutput;
  emptyOutput(): TNativeOutput; // guaranteed valid fail-open no-op JSON
}
```

### Concrete Mapping

| Field | Antigravity (`PreInvocation`) | Claude Code (`UserPromptSubmit`) | Codex (`UserPromptSubmit`) |
| :--- | :--- | :--- | :--- |
| `status: "enhanced"` | `{"injectSteps":[{"systemMessage":{"systemMessage": text}}],"terminationBehavior":""}` | `{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","additionalContext": text}}` | Serialized per verified Prompt 07 Codex schema |
| `status: "skipped"` / `"fallback"` | `{"injectSteps":[],"terminationBehavior":""}` | `{}` | `{}` (exit `0`) |
| Raw `prompt.rawText` | `stdin.lastUserInput` | `stdin.prompt` | `stdin.prompt` (verify exact key in Prompt 07) |

---

## 4. Optional Dashboard Loopback Endpoints (`127.0.0.1` Only)

All control and enhancement endpoints require `Authorization: Bearer <token>` (256-bit random hex token, verified with `crypto.timingSafeEqual`) and strictly enforce loopback remote addresses + localhost CORS origins:

- `GET /v2/health` — Public local health check returning `{ ok, status, protocolVersion, engineVersion, uptimeMs }`.
- `GET /v2/status` — Authenticated runtime status (`enabled`, `host`, `port`, `activeSessions`, `processedCount`, `defaultIntensity`, `defaultPersonality`).
- `GET /v2/config` — Returns merged global + session configuration.
- `PUT /v2/config` — Validates and updates runtime configuration (`server.host` locked to `'127.0.0.1'`).
- `POST /v2/toggle` — Enables or pauses runtime prompt enhancement (`{ enabled?: boolean }`).
- `GET /v2/history` / `DELETE /v2/history` — Returns or clears local runtime enhancement history entries (`{ entries }`).
- `GET /v2/logs` — Returns recent capped local diagnostic log records (`{ records }`).
- `POST /v2/enhance` — Accepts `UniversalEnhancementRequest` and returns `UniversalEnhancementResponse` (`200` on enhanced/skipped, `400` on validation/JSON error, `504` on timeout fallback, `500` on internal error fallback).
