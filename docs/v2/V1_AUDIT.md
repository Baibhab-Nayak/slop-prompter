# Slop Prompter V2 — V1 Audit & Component Assessment

**Baseline Audited:** V1.0.0 (`main` branch, commit `59b235a`)  
**V2 Development Branch:** `v2-development`  
**Audit Scope:** Full repository (`src/engine/`, `src/storage/`, `src/ui/`, `tests/`, `benchmark/`, `docs/`, config files)

---

## 1. Executive Summary

Slop Prompter V1 is a solid, local-first deterministic prompt-transformation web application built with React 18, TypeScript, Tailwind CSS, and Vite. Its core engine (`src/engine/`) runs in **0.52 ms mean** with zero external LLM calls, zero network requests, **64/64 passing unit tests**, and **900/945 passing benchmark runs** (`96.51%` requirement preservation, `100%` constraint preservation).

However, V1 was engineered strictly as a **manual, standalone browser SPA**:
- It relies on `window.localStorage` rather than a filesystem-backed configuration store.
- It has no CLI, no local background runtime/daemon, no IPC/HTTP/stdio hook bridge, and no project-awareness scanner.
- Its outputs are full standalone prompts (`177–427` words) rather than compact, de-duplicated **incremental context injections** tailored for live hook execution.
- Its `06-instructionArchitect.ts` and adapters always emit imperative sections (*"Act as..."*, *"Do not..."*) which should be calibrated for hook-injected background context (especially Claude Code's `additionalContext` factual-statement best practice).

---

## 2. Classification Legend

| Status | Meaning |
| :--- | :--- |
| **Reusable without changes** | Pure, decoupled, verified V1 module usable directly in V2 |
| **Reusable with modifications** | Strong foundation needing targeted V2 extensions (e.g., compact injection mode, project context input, Node-safe packaging) |
| **Requires replacement** | Cannot satisfy V2 architectural needs (e.g., browser-only storage for CLI/hook use) |
| **Missing and needs development** | Does not exist in V1 and must be built for V2 |

---

## 3. Detailed Component Audit

### 3.1 Core Prompt Engine (`src/engine/`)

| Component / File | Status | Findings & Required V2 Work |
| :--- | :--- | :--- |
| `core/types.ts` | **Reusable with modifications** | Clean, well-typed interfaces (`PromptIR`, `UserConfig`, `TransformationResult`, `ValidationReport`). Needs V2 types: `ProjectContext`, `EnhancementDepth` (`skip` / `minimal` / `focused` / `detailed`), `UserPreferencesV2`, `InjectionPayload`, and `RuntimeEvent`. |
| `core/pipeline.ts` | **Reusable with modifications** | Cleanly runs stages `00` through `09` in pure TypeScript with zero DOM dependencies. Needs an alternate `buildContextInjection()` entry point alongside `runPromptPipeline()` so V1 full-prompt generation stays intact while V2 hooks get compact, non-redundant guidance. |
| `modules/00-inputValidator.ts` | **Reusable without changes** | Validates non-empty strings, strips unsafe control characters, caps length, and throws typed `EngineValidationError`. |
| `modules/01-inputNormalizer.ts` | **Reusable without changes** | Protects code blocks, file paths, and URLs; normalizes whitespace/punctuation and safe typos. |
| `modules/01b-slangRecognizer.ts` | **Reusable without changes** | Context-aware slang resolution (imperative vs. praise vs. broken). |
| `modules/01c-profanityInterpreter.ts` | **Reusable without changes** | Contextual profanity interpretation with V1.0.0 boundary fix (no trailing `"just"` capture). |
| `modules/01d-emotionalContextDetector.ts` | **Reusable without changes** | Separates tone/urgency/frustration from `changeIntensity`. |
| `modules/02-intentExtractor.ts` | **Reusable with modifications** | Includes V1.0.0 fixes (conjunction stripping, `"website"` retention, double-period fix, `"just fix..."` boundary trim). Needs minor enrichment to match extracted targets against **Project Awareness** file indices when available. |
| `modules/03-taskClassifier.ts` | **Reusable without changes** | Multi-label classifier across 14 categories; directly usable to drive **Adaptive Enhancement** depth selection. |
| `modules/04-contextExpander.ts` | **Reusable with modifications** | Task-aware expansions work cleanly (`0.00` off-domain expansions in benchmark). Needs project-aware expansion hooks (skip generic framework/test suggestions when `ProjectContext` already provides concrete commands/conventions) and a **compact delta** mode. |
| `modules/05-assumptionEngine.ts` | **Reusable without changes** | Cleanly separates explicit, inferred, adjustable assumptions, and unresolved questions. |
| `modules/05b-contextualDisambiguator.ts` | **Reusable with modifications** | Good baseline (*"fix login"*, *"make it faster"*). Expand coverage for known benchmark gaps (`"add export and save it"` / overly terse UI requests). |
| `modules/06-instructionArchitect.ts` | **Reusable with modifications** | Strong 5-personality × 3-mode blueprint generator. For V2 automatic hooks, needs an **Injection Mode** emitting compact, high-signal guidance and optional **factual phrasing** (required for Claude Code `additionalContext` best practices). |
| `modules/07-finalPromptComposer.ts` | **Reusable with modifications** | Delegates to `runQualityController` and formats change summaries. Keep for V1 full prompts; add injection-envelope formatting for V2. |
| `modules/08-qualityValidator.ts` | **Reusable with modifications** | Solid priority hierarchy and contradiction checks. Extend contradiction rules to also check **Project-Specific Preferences** and existing `AGENTS.md` / `CLAUDE.md` instructions. |
| `modules/09-qualityController.ts` | **Reusable with modifications** | 2-pass bounded auto-repair + 8-dimension evaluation. Add V2 **injection budget cap**, **cross-turn deduplication check**, and **existing-rule overlap filter** so hooks never bloat context. |
| `core/iterator.ts` | **Reusable without changes** | Adaptive iteration and session revisions remain valuable in the dashboard. |
| `core/repair.ts` | **Reusable without changes** | Prompt Repair diagnostic tool stays intact in the V1/V2 dashboard. |
| `scoring/slopScore.ts` | **Reusable with modifications** | Solid 0–100 heuristic (`isHeuristic: true`). Can serve as one input signal for V2 **Adaptive Enhancement** (e.g., skip or minimize enhancement on low-slop prompts). |
| `dictionaries/*` | **Reusable with modifications** | Extensible dictionaries (`slang`, `profanity`, `tasks`, `techStack`, `presets`). Add minor missing shorthand entries (e.g., `"devs"` → `"developers"` noted in V1 benchmark). |

### 3.2 Platform Adapters (`src/engine/adapters/`)

| Component / File | Status | Findings & Required V2 Work |
| :--- | :--- | :--- |
| `adapters/types.ts` & `registry.ts` | **Reusable with modifications** | Clean `PlatformAdapter` interface and `registerAdapter()` extension point. Add an optional `HookSerializer` contract (separate from prompt-text formatting) to emit strict platform-native hook payloads (Antigravity `injectSteps`, Claude Code `hookSpecificOutput.additionalContext`, Codex hook output). |
| `adapters/shared.ts` | **Reusable without changes** | Config-driven deterministic renderer for full prompts. |
| `adapters/antigravity/*` | **Reusable with modifications** | Keep full-prompt formatter; add V2 hook adapter producing strict camelCase protojson `PreInvocationHookResult`. |
| `adapters/claude-code/*` | **Reusable with modifications** | Keep full-prompt formatter; add V2 hook adapter producing `hookSpecificOutput.additionalContext` with factual framing. |
| `adapters/codex/*` | **Reusable with modifications** | Keep full-prompt formatter; add V2 Codex hook & `AGENTS.md` integration support. |

### 3.3 Storage & Persistence (`src/storage/`)

| Component / File | Status | Findings & Required V2 Work |
| :--- | :--- | :--- |
| `storage/localStore.ts` | **Reusable with modifications** | Versioned `localStorage` (`schemaVersion: 1`) works well for the browser dashboard, **but cannot be read by Node CLI/hooks**. Keep for standalone browser mode; pair with a file-backed JSON config store (`~/.slop-prompter/config.json` + `.slop-prompter.json` per workspace) in V2. |
| `storage/exportUtils.ts` | **Reusable without changes** | Clean TXT, Markdown, and metadata export utilities. |

### 3.4 Frontend Dashboard (`src/ui/`)

| Component / Area | Status | Findings & Required V2 Work |
| :--- | :--- | :--- |
| `SlopInputPanel`, `ControlStrip`, `ResultsSection`, `SlopScoreCard`, `PromptComparison`, `AssumptionDisplay`, `WhatDidYouMeanPanel`, `RepairModal`, `PresetsModal`, `HistoryDrawer`, `ContextInjectorDrawer`, `SettingsDrawer` | **Reusable with modifications** | All V1 components remain intact for standalone use. Extend `SettingsDrawer` / add a dedicated **V2 Integrations & Preferences** view for runtime status, platform hook install status, project-level preferences, exclusions, and enhancement logs. |
| `HeaderBar.tsx` | **Reusable with modifications** | Minor cleanup: point placeholder GitHub link to `https://github.com/Baibhab-Nayak/slop-prompter` when updating UI in V2. |
| `ui/hooks/*` | **Reusable with modifications** | `usePrompterEngine`, `useLocalHistory`, `usePreferences`, `useCustomPresets` work standalone. Add optional runtime sync hook (`useRuntimeStatus`) that gracefully falls back to offline standalone mode if the local runtime is stopped. |

### 3.5 Tests, Benchmark & Build Tooling

| Component / Area | Status | Findings & Required V2 Work |
| :--- | :--- | :--- |
| `tests/` (7 files, 64 tests) | **Reusable without changes** | Keep all 64 V1 tests green as regression guardrails; add V2 suites for runtime, project scanner, adaptive depth, injection dedupe, and hook serialization. |
| `benchmark/` | **Reusable without changes** | Preserve V1 benchmark dataset, charts, dashboard, and timestamped runs (`run-2026-12-19T06-59-18-030Z/`). Add separate V2 evaluation metrics for injection size, latency, and skip rate in later prompts. |
| `package.json` / `tsconfig.json` / `vite.config.ts` | **Reusable with modifications** | Currently single-package SPA. Needs clean Node build target (e.g., `tsup` or `tsc` multi-target) for the CLI / hook shim / local runtime without breaking `npm run dev` or `npm run build` for the dashboard. |

### 3.6 Missing V2 Components (Needs Development)

| Component | Purpose |
| :--- | :--- |
| **Local Runtime (`src/runtime/`)** | Lightweight local Node.js processor / loopback service receiving hook events, coordinating project context + core engine + dedupe cache, and returning structured injection payloads. |
| **Project Awareness Scanner (`src/context/`)** | Fast, cached, read-only scanner extracting language, framework, scripts, conventions, and existing `AGENTS.md` / `GEMINI.md` / `CLAUDE.md` headings without scanning the full repo per prompt. |
| **Adaptive Enhancement Policy (`src/engine/v2/adaptivePolicy.ts`)** | Maps task classification, prompt length, Slop Score, ambiguity, and project preferences to enhancement depth (`skip` / `minimal` / `focused` / `detailed`). |
| **Don't Break My Shit 2.0 Policy (`src/engine/v2/preservationPolicy.ts`)** | Configurable workspace preservation rules (no unrelated edits, no unnecessary refactors, no unjustified file deletions, test verification). |
| **Intelligent Context Injection & Deduper (`src/engine/v2/injectionManager.ts`)** | Token/character budgeting, cross-turn dedupe state keyed by `conversationId`, conflict checks against existing instruction files, and loop prevention. |
| **File-Backed Configuration System (`src/config/`)** | Global (`~/.slop-prompter/config.json`) + project (`.slop-prompter.json`) loader with schema validation, exclusions, and instant enable/disable kill switch. |
| **Platform Hook Shims (`integrations/`)** | Thin, zero-bloat command scripts for Antigravity (`PreInvocation`), Claude Code (`UserPromptSubmit`), and Codex (`UserPromptSubmit` / `AGENTS.md`). |
| **Installer & Uninstaller CLI (`src/cli/`)** | Simple `init`, `install <platform>`, `uninstall <platform>`, `status`, `enable`, `disable`, and `dashboard` commands. |

---

## 4. V1 Gaps & Honest Limitations Carried Into V2

1. **No filesystem awareness:** V1 only knows what the user pastes or manually injects in `ContextInjectorDrawer`.
2. **Verbose output for hooks:** Average V1 output is `299.4` words (even `quick` mode averages `177.2` words), which is ideal for copy-paste briefs but too verbose for repeated per-turn hook injection.
3. **Browser-only persistence:** Hooks execute outside a browser and cannot read `localStorage`.
4. **No hook loop/dedupe protection:** V1 transforms every call statelessly.
5. **Known deterministic parsing gaps:** Documented in `benchmark/README.md` (`"devs"` shorthand, `"add export and save it"` ambiguity, subtle semantic contradictions).
6. **Imperative wording vs. factual context:** Claude Code docs specifically advise framing `additionalContext` as factual context statements rather than imperative system commands.
