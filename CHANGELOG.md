# Changelog

All notable changes to **Slop Prompter** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-19 *(In Preparation on `v2-development`)*

Major V2 expansion transforming Slop Prompter into an automatic, local-first prompt enhancement layer with centralized configuration, transparency monitoring, and controlled A/B benchmarking across **Google Antigravity**, **Claude Code**, and **OpenAI Codex**.

### Added
- **Shared Local Runtime (`src/runtime/`):** Loopback-only HTTP daemon (`127.0.0.1:4318`) with Bearer auth, `Host`/`Origin` anti-DNS-rebinding guards, timeout budgets, and idempotent turn deduplication.
- **Native Platform Integrations (`src/integrations/`, `.claude-plugin/`, `integrations/`):**
  - **Google Antigravity:** Native `PreInvocation` `hooks.json` + plugin manifest emitting strict camelCase `injectSteps`.
  - **Claude Code:** `UserPromptSubmit` hook emitting nested `hookSpecificOutput.additionalContext` with factual tone.
  - **OpenAI Codex:** `UserPromptSubmit` hook (`~/.codex/hooks.json`) + optional `AGENTS.md` snippet with `exit 0` fail-open handling.
- **V2 Intelligence & Context (`src/engine/v2/`, `src/context/`):** Adaptive Enhancement (`minimal`, `focused`, `detailed`, `clarification_required`), bounded secret-safe `ProjectAwarenessScanner`, Don't Break My Shit 2.0 preferences, and budgeted `injectionManager`.
- **Universal Installer & CLI (`src/installer/`, `src/cli/`):** `detect`, `install`, `start`, `stop`, `restart`, `status`, `health`, `enable`, `disable`, `verify`, `update` (with rollback), and 3-scope `uninstall` (with root/`homedir()` deletion guards).
- **Centralized Control Center (`src/config/`, `ControlCenterModal.tsx`):** 4-tier precedence (`Defaults < Global < Platform < Project .slop-prompter.json < Session < Prompt`), automatic V1→V2 migration, backup/restore/reset, and live import diff preview.
- **Transparency & Monitoring (`MonitoringModal.tsx`, `transparencyBuilder.ts`, `healthMonitor.ts`):** `PromptProcessingRecord` with field provenance, deterministic decision explanations, Slop Score factor explainability, 6-state integration health + adapter probes, searchable privacy-gated activity history, and secret-redacted diagnostic reports.
- **Slop Prompter Benchmark V2 (`src/benchmark/`, `BenchmarkPage.tsx`):** Top-level Benchmark dashboard comparing Baseline (A) vs Adapter-Enhanced (B) across 24 tasks in 12 categories with weighted 0–100 scoring, equivalence verification, failed-run preservation, and **PDF / JSON / CSV** shareable reports.
- **Branding & Release Docs:** `public/logo.svg`, `public/social-preview.svg`, and comprehensive V2 guides under `docs/v2/`.

### Changed
- Extended `HeaderBar.tsx`, `SettingsDrawer.tsx`, `useRuntimeBridge.ts`, and `App.tsx` while keeping standalone V1 Composer mode intact offline.

## [1.0.0] - 2026-12-19

First public release of **Slop Prompter** — a 100% local, deterministic prompt engineering utility for AI coding agents (**Google Antigravity**, **Claude Code**, **OpenAI Codex**).

### Added
- **Deterministic 12-Module Pipeline (`src/engine/`):**
  - Input validation (`00-inputValidator`) and safe whitespace/typo normalization (`01-inputNormalizer`) preserving technical tokens, file paths, and code blocks.
  - Contextual slang recognition (`01b-slangRecognizer`), contextual profanity interpretation (`01c-profanityInterpreter`), and frustration/urgency/emphasis detection (`01d-emotionalContextDetector`).
  - Rule-based intent extraction (`02-intentExtractor`) and multi-label 14-domain task classification (`03-taskClassifier`).
  - Task-aware context expansion (`04-contextExpander`), structured assumption separation & "What Did You Mean?" ambiguity resolution (`05-assumptionEngine`, `05b-contextualDisambiguator`), and 5-personality × 3-mode instruction architecture (`06-instructionArchitect`).
  - Priority-driven contradiction detection, 2-pass bounded auto-repair, and 8-dimension deterministic validation (`08-qualityValidator`, `09-qualityController`, `07-finalPromptComposer`).
- **Platform Adapters (`src/engine/adapters/`):**
  - Independent, modular adapters for **Google Antigravity**, **Claude Code**, and **OpenAI Codex** with lossless IR-based platform switching.
- **Advanced Workflows:**
  - **Quick / Detailed / Extreme** generation modes and **5 Prompt Personalities** (`Professional`, `Direct`, `Extremely Detailed`, `Aggressive Execution`, `Minimal Changes`).
  - **Don't Break My Shit**, **Brutal Mode**, and **Zero-Context Mode** safeguards.
  - **Adaptive Iteration** with in-session revision history and **Prompt Repair** for broken prompts.
  - Heuristic **Slop Score** (`0–100`) and plain-English **What Changed / Comparison** view.
- **Local Persistence, Presets & Export (`src/storage/`, `src/ui/`):**
  - Versioned `localStorage` prompt history with search and filtering, built-in presets across Software, Web, and Engineering/Technical domains, custom preset CRUD, settings drawer with storage inspection & wipe controls, and clean TXT / Markdown / Metadata exports.
- **Reproducible Benchmark (`benchmark/`):**
  - 105-case dataset across 15 categories evaluated across 945 runs (3 modes × 3 platforms), SVG charts, failure analysis, interactive local dashboard, and blank human-evaluation rubric.
- **Open-Source Documentation:**
  - Comprehensive `README.md`, `docs/` architecture & adapter guides, MIT `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, and GitHub issue/PR templates.

### Fixed
- Prevented trailing clause-transition tokens (e.g. `"just"`) from leaking into `Don't touch / break` profanity preservation constraints.
- Preserved explicit `"website"` target wording in visual elevation rules, stripped leading transition conjunctions (`"But"`, `"Yet"`, `"However"`) after clause splitting, and stripped trailing periods so primary objectives do not render double periods.
