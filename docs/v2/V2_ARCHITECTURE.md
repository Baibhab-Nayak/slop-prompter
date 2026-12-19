# Slop Prompter V2 — System Architecture & Processing Pipeline

**Status:** Core Runtime + Intelligence Layer + Antigravity, Claude Code & OpenAI Codex Integrations Implemented (Prompt 07 complete)  
**Design Goal:** Transform Slop Prompter into a lightweight, 100% local, zero-API automatic prompt-enhancement layer for **Google Antigravity**, **Claude Code**, and **OpenAI Codex** while preserving the V1 standalone web dashboard intact.

---

## 1. High-Level Modular Architecture

V2 keeps everything inside a single lightweight TypeScript repository with **zero microservices, zero databases, zero cloud infrastructure, and zero external LLM calls**.

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        AI CODING AGENT ENVIRONMENTS                        │
│   Google Antigravity              Claude Code               OpenAI Codex   │
│  (.agents/hooks.json)      (settings.json / hooks)     (~/.codex/hooks.json)│
│  [PreInvocation hook]      [UserPromptSubmit hook]    [UserPromptSubmit /  │
│                                                         AGENTS.md]         │
└───────────┬──────────────────────────┬──────────────────────────┬──────────┘
            │ stdin JSON               │ stdin JSON               │ stdin JSON
            ▼                          ▼                          ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                     PLATFORM INTEGRATION SHIMS (integrations/)             │
│  Thin Node.js command adapters (fail-open, strict output schema, fast)     │
│  - Antigravity shim -> strict camelCase PreInvocationHookResult            │
│  - Claude Code shim -> hookSpecificOutput.additionalContext (factual tone) │
│  - Codex shim       -> platform-native hook response / fallback            │
└───────────────────────────────────────┬────────────────────────────────────┘
                                        │ Direct in-process call (fast path)
                                        │ OR loopback HTTP/IPC (optional daemon)
                                        ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                         LOCAL RUNTIME (src/runtime/)                       │
│  - Request router & safety timeout guard (fail-open on error)              │
│  - Kill switch / exclusion list check (global & per-project)               │
│  - Turn/session deduplication cache (prevents repeated injection loops)    │
│  - Lightweight local event log (opt-in, capped ring buffer on disk)        │
└───────────┬───────────────────────────┬─────────────────────────┬──────────┘
            │                           │                         │
            ▼                           ▼                         ▼
┌─────────────────────┐   ┌───────────────────────────┐   ┌──────────────────┐
│  PROJECT AWARENESS  │   │    SHARED CORE ENGINE     │   │  CONFIG SYSTEM   │
│   (src/context/)    │   │   (src/engine/ + v2/)     │   │  (src/config/)   │
│  - Cached manifest  │   │  - V1 12-module pipeline  │   │  - Global JSON   │
│    & stack detector │   │  - Adaptive Enhancement   │   │    ~/.slop-      │
│  - Existing rules   │   │  - DBMShit 2.0 Policy     │   │    prompter/     │
│    (AGENTS/CLAUDE/  │   │  - Injection Composer &   │   │  - Project JSON  │
│    GEMINI.md)       │   │    Budget Controller      │   │    .slop-        │
│  - Test/build cmds  │   │  - Quality & Conflict QC  │   │    prompter.json │
└─────────────────────┘   └───────────────────────────┘   └──────────────────┘
                                        ▲
                                        │ Optional loopback API (read-only /
                                        │ config sync); falls back cleanly
                                        │ to standalone V1 localStorage mode
                          ┌─────────────┴──────────────┐
                          │   DASHBOARD & CLI          │
                          │  - V1 React/Vite Dashboard │
                          │    (preserved + V2 views)  │
                          │  - CLI Installer/Manager   │
                          │    (src/cli/)              │
                          └────────────────────────────┘
```

---

## 2. Core Subsystems

### A. Shared Core Engine (`src/engine/`)
- Reuses V1's pure, zero-DOM TypeScript pipeline (`00` through `09`).
- Adds a **Dual Output Mode**:
  1. **`full_prompt`** (V1 mode): Produces complete copy-paste development briefs for the standalone dashboard.
  2. **`context_injection`** (V2 mode): Produces concise, structured, de-duplicated guidance sized specifically for hook injection (`50–200` tokens typical, capped per platform).

### B. Local Runtime (`src/runtime/`)
Implemented with clean single-responsibility modules:
- **Runtime Core (`runtimeCore.ts`):** Unified request router (`SlopPrompterRuntime`) handling kill-switch checks, `invocationNum === 0` gating, exclusions, duplicate protection, deadline timeout enforcement, and fail-open recovery.
- **Runtime Server (`server.ts` + `bin.ts`):** Loopback-only HTTP server (`127.0.0.1`, ephemeral or configurable port `4318`, 256-bit Bearer token auth, `64 KB` payload guard, graceful `closeAllConnections` shutdown).
- **Supporting Modules:** `requestValidator.ts`, `sessionManager.ts`, `contextProvider.ts`, `enhancementCoordinator.ts`, `responseFormatter.ts`, `errorHandler.ts`, `logger.ts`.
- **Dashboard Bridge:** `src/ui/hooks/useRuntimeBridge.ts` connects `SettingsDrawer` to `127.0.0.1` when running and falls back cleanly to V1 standalone mode offline.
- See [RUNTIME_GUIDE.md](./RUNTIME_GUIDE.md) for startup, shutdown, and programmatic API usage.

### C. Platform Integrations (`integrations/`)
Each platform has an isolated adapter module owning only:
1. Parsing platform-specific `stdin` JSON into a normalized `HookPromptEvent`.
2. Calling the local runtime/engine with the target platform ID.
3. Filtering/truncating output to respect platform limits and phrasing conventions.
4. Serializing output into the exact schema required by that platform.

### D. Configuration System (`src/config/`)
Hierarchical, versioned JSON config with clear precedence (highest to lowest):
1. **Explicit user prompt instructions & restrictions** (always win!)
2. **Project config:** `<repo-root>/.slop-prompter.json` (optional, VCS-friendly)
3. **Global user config:** `~/.slop-prompter/config.json` (machine-local)
4. **Safe defaults** (local-only, minimal/adaptive intensity, Don't Break My Shit enabled)

### E. Dashboard (`src/ui/`)
- Retains 100% of V1 functionality (`Composer`, `Output`, `Repair`, `Context`, `History`, `Settings`, `Slop Score`, `Presets`).
- Adds V2-only panels (only active/synced when connected to local config/runtime):
  - Installed platform hook status (`Antigravity`, `Claude Code`, `Codex`).
  - Project preferences & exclusion patterns editor.
  - Recent automatic enhancements log (opt-in, local-only, clearable).
  - Global **Pause / Disable** toggle.

### F. Installation System (`src/cli/`)
Simple command-line manager (`slop-prompter`):
- `init` — Creates `~/.slop-prompter/config.json` with safe defaults.
- `install <antigravity|claude-code|codex|all>` — Backs up existing hook config, merges Slop Prompter's hook entry non-destructively (never overwrites unrelated user hooks), and verifies validity.
- `uninstall <antigravity|claude-code|codex|all>` — Cleanly removes only Slop Prompter's hook entry and restores backup if requested.
- `status` — Reports installed hooks, config paths, kill-switch state, and recent run health.
- `disable` / `enable` — Flips `enabled` in global or project config without uninstalling hooks.
- `dashboard` — Launches the local V1/V2 dashboard.

---

## 3. Automatic V2 Processing Pipeline

| Stage | Where It Executes | Input Required | Output Produced |
| :--- | :--- | :--- | :--- |
| 1. User submits prompt | Coding agent UI/CLI | Raw prompt text | Native lifecycle event |
| 2. Platform integration detects event | `integrations/<platform>/` | `stdin` JSON payload | Normalized `HookPromptEvent` (`platform`, `prompt`, `cwd`, `conversationId`, `invocationNum`) |
| 3. Local runtime receives input | `src/runtime/` | `HookPromptEvent` + Config | Kill-switch check, debounce check (e.g. `invocationNum === 0`), exclusion check |
| 4. Project context is retrieved | `src/context/` | `cwd` / workspace root | Cached `ProjectContext` (stack, framework, scripts, existing rule headings) |
| 5. Intent & task are analysed | `src/engine/` (`00`–`03`) | Prompt + `ProjectContext` | `NormalizedResult`, `IntentAnalysis`, `TaskClassification[]`, `SlopScoreReport` |
| 6. Adaptive enhancement selects intensity | `src/engine/v2/adaptivePolicy.ts` | Intent, task, Slop Score, config | `EnhancementDepth`: `skip` / `minimal` / `focused` / `detailed` |
| 7. Restrictions & preferences are applied | `src/engine/v2/preservationPolicy.ts` | Explicit constraints + project prefs | Merged preservation rules (Don't Break My Shit 2.0) |
| 8. Relevant additional guidance is generated | `src/engine/` (`04`–`06`) + `injectionManager.ts` | IR + depth + platform phrasing | Compact guidance candidate items |
| 9. Quality validation | `src/engine/` (`08`–`09`) + conflict checker | Candidate items + existing `AGENTS.md`/`CLAUDE.md` | Deduplicated, conflict-free, budget-capped `InjectionPayload` |
| 10. Platform-specific context injection | `integrations/<platform>/` | `InjectionPayload` | Strict platform-native `stdout` JSON |
| 11. Coding agent continues normally | Coding agent UI/CLI | Original prompt + injected context | Agent executes task without manual copy-paste |

---

## 4. Backward Compatibility Strategy

- **Git isolation:** All V2 work happens on branch `v2-development`; `main` remains untouched at V1.0.0 (`59b235a`).
- **API preservation:** `slopPrompterEngine.transform()`, `iterate()`, `repair()`, `switchPlatform()`, and `rebuildWithAssumptions()` stay signature-compatible.
- **Standalone dashboard preserved:** Running `npm run dev` or serving `dist/` continues to work in pure browser mode with zero runtime dependency.
- **Benchmark preservation:** Existing V1 datasets and timestamped results under `benchmark/results/` remain untouched.

---

## 5. Security & Privacy Architecture

1. **100% Local Processing:** Prompts and project metadata never leave the workstation; zero outbound network calls.
2. **Loopback-Only Optional Server:** If the dashboard bridge runs, bind strictly to `127.0.0.1` (never `0.0.0.0`) with a per-session random bearer token stored with owner-only permissions.
3. **No Secret Scanning Exposure:** The Project Awareness scanner reads **only** manifest/config structure and instruction headers (`package.json` keys/scripts, `tsconfig.json`, `AGENTS.md` headings) and explicitly ignores `.env*`, `*.pem`, `*.key`, credentials, and `node_modules/`.
4. **Safe Config Merging:** Installers back up existing hook config files before modifying them and never execute untrusted shell strings from prompts.
5. **Opt-In Logging & Instant Wipe:** Automatic enhancement logging is capped and local-only (disabled or redacted mode available), with one-command purge.
6. **Zero Telemetry:** No analytics, accounts, crash reporting, or remote update checks.

---

## Centralized Configuration & Control Center (`src/config/` + `src/ui/components/ControlCenterModal.tsx`)

All three integrations (`antigravity`, `claude-code`, `codex`) resolve configuration through one shared `ConfigManager` implementing strict 4-tier precedence (`Defaults < Global ~/.slop-prompter/config.json < Platform Override < Project .slop-prompter.json < Session Override < Explicit Prompt Request`), schema V1→V2 migration (`src/config/migrations.ts`), secret-safe portability (`src/config/portability.ts`), atomic backup/restore, and immediate runtime cache invalidation via `/v2/config*` and `/v2/platforms` loopback HTTP endpoints. See [CONFIGURATION_GUIDE.md](./CONFIGURATION_GUIDE.md) and [CONFIGURATION_SCHEMA.md](./CONFIGURATION_SCHEMA.md).

---

## Transparency, Health Monitoring & Diagnostics (`src/runtime/transparencyBuilder.ts`, `src/runtime/healthMonitor.ts`, `src/ui/components/MonitoringModal.tsx`)

Every enhancement emits an inspected `PromptProcessingRecord` capturing field provenance (`received` vs `inferred` vs `unavailable`), deterministic `decisionExplanations`, `slopScoreTransparency`, and verified `deliveryStatus`. Operational logs remain separate from privacy-gated `activityRecords`, integration health distinguishes `healthy` / `degraded` / `disconnected` / `disabled` / `unsupported` / `unknown` with live adapter communication probes, and diagnostic reports scrub credentials via `redactObjectSecrets()`. See [TRANSPARENCY_GUIDE.md](./TRANSPARENCY_GUIDE.md) and [MONITORING_ARCHITECTURE.md](./MONITORING_ARCHITECTURE.md).

---

## Slop Prompter Benchmark V2 (`src/benchmark/`, `src/ui/components/BenchmarkPage.tsx`)

First-class top-level **Benchmark** view comparing Condition A (raw user prompt without Slop Prompter) against Condition B (identical prompt + real platform adapter supplementary guidance) across 24 tasks in 12 categories (`src/benchmark/suite.ts`), evaluated via weighted 0–100 metrics (`src/benchmark/scoring.ts`), objective diff/test checks (`src/benchmark/evaluator.ts`), controlled equivalence locks, persistent local history (`~/.slop-prompter/benchmark-runs.json`), and secret-safe **PDF**, **JSON**, and **CSV** shareable exports. See [BENCHMARK_ARCHITECTURE.md](./BENCHMARK_ARCHITECTURE.md) and [BENCHMARK_SCORING.md](./BENCHMARK_SCORING.md).
