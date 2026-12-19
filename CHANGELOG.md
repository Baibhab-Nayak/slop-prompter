# Changelog

All notable changes to **Slop Prompter** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
