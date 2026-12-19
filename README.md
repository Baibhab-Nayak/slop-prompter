<p align="center">
  <img src="public/logo.svg" alt="Slop Prompter — Garbage in. Great prompts out." width="560" />
</p>

<h3 align="center">Garbage in. Great prompts out.</h3>

<p align="center">
  An open-source, local-first prompt enhancement layer for AI coding agents.<br/>
  <strong>No LLMs. No external APIs. No API keys. No telemetry.</strong>
</p>

<p align="center">
  <a href="#quick-installation">Installation</a> ·
  <a href="docs/v2/QUICK_START.md">Quick Start</a> ·
  <a href="#supported-platforms">Supported Platforms</a> ·
  <a href="#benchmark-preview">Benchmark</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="LICENSE">MIT License</a>
</p>

---

## What Is Slop Prompter?

**Slop Prompter** turns rushed, vague, slang-heavy, or frustrated developer instructions into structured, constraint-preserving engineering guidance for AI coding agents—automatically and 100% locally.

Instead of calling another paid LLM, Slop Prompter uses a deterministic language-processing engine, bounded repository awareness, and native platform hooks to inject clear requirements, scope boundaries, and verification steps right before your coding agent acts.

---

## The Problem

Developers rarely write formal specifications when debugging or shipping fast. They type things like:
- `"fix login"`
- `"don't touch the fucking backend just fix the frontend"`
- `"make it faster bro"`
- `"add dark mode without ruining the layout"`

When AI coding agents receive underspecified or emotional prompts, they frequently guess missing requirements, refactor unrelated working files, add unwanted dependencies, or skip verification.

## The Solution

Slop Prompter intercepts supported prompt-submission hooks locally (`127.0.0.1` or in-process in ~0.8–4 ms) and supplies structured **supplementary context guidance**:

1. **Understands Messy Language:** Normalizes typos, slang, and profanity contextually without mistaking frustration for permission to rewrite everything.
2. **Protects Working Code:** Automatically enforces explicit negative constraints (*"don't touch X"*) and **Don't Break My Shit 2.0** safeguards.
3. **Grounds in Your Repo:** Reads bounded stack, test/build scripts, lint conventions, and relevant file paths without ever scanning `.env` files or secrets.
4. **Scales Effort Automatically:** Keeps simple requests minimal, focuses bug fixes, expands multi-requirement briefs, and flags genuine ambiguity instead of guessing.
5. **Fails Open Always:** If Slop Prompter is stopped, disabled, or times out, your coding agent continues running your original prompt uninterrupted.

---

## Supported Platforms

> **Important Technical Honesty:** None of the three supported coding agents currently permit third-party hooks to rewrite your raw prompt text verbatim. Slop Prompter preserves your original prompt and injects **supplementary guidance** using each platform's officially documented hook schema.

| Platform | Hook & Injection Mechanism | Prompt Replacement | Status on Windows (`win32`) |
| :--- | :--- | :--- | :--- |
| **Google Antigravity** | Native `PreInvocation` (`hooks.json` → `injectSteps`) + plugin manifest | No (supplements) | **Compiled `.mjs` hook & temp-root install tested** *(live desktop IDE host not tested in sandbox)* |
| **Claude Code** | `UserPromptSubmit` (`settings.json` / `.claude-plugin` → nested `additionalContext`) | No (supplements) | **Compiled `.mjs` hook & temp-root install tested** *(live `claude` CLI binary not tested in sandbox)* |
| **OpenAI Codex** | `UserPromptSubmit` (`~/.codex/hooks.json` → `additionalContext` + optional `AGENTS.md`) | No (supplements) | **Compiled `.mjs` hook & temp-root install tested** *(live `codex` CLI + `/hooks` trust not tested in sandbox)* |

---

## Key Features

- **Automatic Prompt Enhancement:** Native hooks connect to the shared local runtime (`127.0.0.1:4318`) with fast in-process fallback.
- **Adaptive Enhancement:** Dynamically selects `Minimal`, `Focused`, `Detailed`, or `Clarification Required` based on prompt clarity and ambiguity.
- **Project Awareness:** Bounded, cached repository scanner detecting languages, frameworks, test/build commands, lint conventions, instruction headings (`AGENTS.md`, `CLAUDE.md`), and relevant files.
- **Don't Break My Shit 2.0:** Dedicated preservation rules protecting architecture, existing behavior, backward compatibility, dependencies, and protected paths.
- **Intelligent Context Injection:** Budgeted, deduplicated guidance formatted specifically for Antigravity, Claude Code, or Codex.
- **Centralized Control Center:** Unified UI managing 4-tier precedence (`Defaults < Global < Platform < Project .slop-prompter.json < Session < Prompt`), V1→V2 schema migration, backup/restore, and pre-import diff previews.
- **Transparency & Monitoring:** Per-request `PromptProcessingRecord` with `Received` / `Inferred` / `Unavailable` provenance, deterministic decision explanations, Slop Score factor breakdown, 6-state integration health, searchable activity history, and secret-redacted diagnostic reports.
- **Slop Prompter Benchmark V2:** First-class dashboard comparing Condition A (Without Slop Prompter) vs Condition B (With Slop Prompter) across 24 tasks and 12 engineering categories with **PDF**, **JSON**, and **CSV** shareable exports.
- **Standalone V1 Composer Preserved:** Full offline browser prompt workbench, repair tool, presets, and history remain available without running the V2 daemon.

---

## Benchmark Preview

Slop Prompter V2 includes a controlled A/B benchmark framework (`src/benchmark/`, **Benchmark** tab in the dashboard) designed to measure real coding-agent output differences without fabricated statistics:

- **24-Task Suite across 12 Categories:** Bug Fixing, Debugging, Feature Implementation, UI/UX, Refactoring, Performance, Documentation, Test Generation, Security, Ambiguous/Poorly Written, Complex Multi-Step, and Minimal-Change tasks.
- **0–100 Weighted Scoring:** Task Completion (`25%`), Requirement Adherence (`20%`), Correctness (`20%`), Code Quality (`15%`), Constraint Preservation (`10%`), and Unnecessary Changes (`10%`).
- **Both Improvement Metrics Reported:**
  - **Absolute Improvement:** `Enhanced Score - Baseline Score` (points)
  - **Relative Improvement:** `((Enhanced Score - Baseline Score) / Baseline Score) * 100` (`N/A` if baseline is `0`)
- **Equivalence & Integrity:** Enforces identical model, model config, and starting snapshot between A and B, preserves failed runs, and tags automated vs human rubric evaluations separately.

> **Current V2 Live Fleet Status:** Because live multi-turn agent evaluation requires user-authenticated host coding-agent sessions (and Slop Prompter uses no external LLM API wrapper), **no fleet-wide V2 agent improvement percentage is claimed yet**. The deterministic V1 transformation engine (`benchmark/`) was separately verified across `105` test inputs (`945` mode/platform executions). See [docs/v2/BENCHMARK_METHODOLOGY.md](docs/v2/BENCHMARK_METHODOLOGY.md) and [docs/v2/BENCHMARK_FAIRNESS.md](docs/v2/BENCHMARK_FAIRNESS.md).

---

## Quick Installation

**Verified OS:** Windows (`win32`, Node.js 18+). Standard POSIX paths are supported in code, but macOS and Linux runtime execution have not yet been verified on physical hosts.

```powershell
# 1. Clone the repository and check out V2
git clone https://github.com/Baibhab-Nayak/slop-prompter.git
cd slop-prompter
git checkout v2-development

# 2. Install dependencies and build runtime + platform bundles
npm install
npm run build:all

# 3. Inspect detected coding environments (read-only)
npm run slop -- detect

# 4. Install integrations & initialize ~/.slop-prompter/config.json
npm run slop -- install --recommended --yes

# 5. Start the loopback runtime and verify health
npm run slop -- start
npm run slop -- verify

# 6. Open the local dashboard (Composer, Benchmark, Control Center, Monitor)
npm run dev
```

For full CLI options, custom installation, updates, and safe uninstallation, see [docs/v2/QUICK_START.md](docs/v2/QUICK_START.md) and [docs/v2/INSTALLATION.md](docs/v2/INSTALLATION.md).

---

## Screenshots

### Prompt Composer & Safeguard Controls
![Slop Prompter Main Composer](public/screenshots/01-composer.png)

![Slop Prompter Platform, Mode & Safeguard Controls](public/screenshots/02-controls.png)

### Before / After Prompt Comparison
![Slop Prompter Before and After Prompt Comparison](public/screenshots/03-prompt-comparison.png)

### Heuristic Slop Score & Provenance Breakdown
<p align="center">
  <img src="public/screenshots/04-slop-score.png" alt="Slop Score Breakdown" width="48%" />
  <img src="public/screenshots/05-requirements-assumptions.png" alt="Requirements, Assumptions and Questions" width="48%" />
</p>

---

## Architecture

```text
Coding Agent (Antigravity / Claude Code / Codex)
        │  stdin hook event (PreInvocation / UserPromptSubmit)
        ▼
Platform Adapter Shim (integrations/*/scripts/*.mjs)
        │  loopback HTTP (127.0.0.1:4318 + Bearer token) or in-process fallback
        ▼
Shared Local Runtime (src/runtime/)
  ├── ConfigManager (4-tier precedence + V1->V2 migration)
  ├── ProjectAwarenessScanner (bounded, cached, secret-safe)
  ├── EnhancementCoordinator -> V1 Deterministic Engine + V2 Policies
  ├── TransparencyBuilder & SessionManager (provenance + privacy-gated history)
  └── HealthMonitor & Benchmark V2 (/v2/diagnostics/run, /v2/benchmark/*)
        │  injectSteps / hookSpecificOutput.additionalContext
        ▼
Dashboard UI (src/ui/ — Composer, Benchmark, Control Center, Monitor)
```

---

## Privacy & Security

- **100% Local Processing:** Zero external LLM calls, zero accounts, zero analytics or telemetry (`logging.telemetryEnabled` is hard-locked `false`).
- **Loopback & DNS-Rebinding Protection:** Runtime binds only to `127.0.0.1`, validates `Host` and `Origin` headers, and requires timing-safe Bearer authentication.
- **Secret Redaction:** Error summaries, diagnostic reports, activity exports, and benchmark exports scrub keys, tokens, and `Bearer` headers automatically.
- **Privacy Controls:** Disable history retention (`localHistoryEnabled: false`), omit raw prompts (`logRawPrompts: false`), or exclude sensitive project directories (`excludedPaths`).

See [SECURITY.md](SECURITY.md) and [docs/v2/SECURITY_AUDIT.md](docs/v2/SECURITY_AUDIT.md).

---

## Known Limitations

- Hooks inject **supplementary context**; none of the three platforms permit replacing the user's raw prompt text.
- Live interactive execution inside external `agy`, `claude`, and `codex` binaries has not yet been tested in this offline sandbox (verified via compiled `.mjs` child-process & mocked stdin tests).
- Verified end-to-end on Windows (`win32`); macOS and Linux physical-host testing is pending.
- OpenAI Codex requires running `/hooks` inside Codex once to trust registered hooks.
- Full list: [docs/v2/KNOWN_LIMITATIONS.md](docs/v2/KNOWN_LIMITATIONS.md).

---

## Documentation

| Topic | Guide |
| :--- | :--- |
| **Getting Started** | [Quick-Start Guide](docs/v2/QUICK_START.md) · [Installation](docs/v2/INSTALLATION.md) · [FAQ](docs/v2/FAQ.md) |
| **Platforms** | [Antigravity](docs/v2/ANTIGRAVITY_INTEGRATION.md) · [Claude Code](docs/v2/CLAUDE_CODE_INTEGRATION.md) · [OpenAI Codex](docs/v2/CODEX_INTEGRATION.md) |
| **Configuration** | [Control Center Guide](docs/v2/CONFIGURATION_GUIDE.md) · [Schema Reference](docs/v2/CONFIGURATION_SCHEMA.md) · [Project Preferences](docs/v2/PROJECT_PREFERENCES.md) |
| **Transparency & Monitoring** | [Transparency Guide](docs/v2/TRANSPARENCY_GUIDE.md) · [Activity History](docs/v2/ACTIVITY_HISTORY.md) · [Diagnostics](docs/v2/DIAGNOSTICS_GUIDE.md) |
| **Benchmark V2** | [Methodology](docs/v2/BENCHMARK_METHODOLOGY.md) · [Scoring](docs/v2/BENCHMARK_SCORING.md) · [Fairness](docs/v2/BENCHMARK_FAIRNESS.md) · [User Guide](docs/v2/BENCHMARK_USER_GUIDE.md) |
| **Architecture & Audits** | [V2 Architecture](docs/v2/V2_ARCHITECTURE.md) · [QA Report](docs/v2/QA_REPORT.md) · [Security Audit](docs/v2/SECURITY_AUDIT.md) · [Performance](docs/v2/PERFORMANCE_REPORT.md) |
| **Release & Maintenance** | [Release Notes](docs/v2/RELEASE_NOTES.md) · [Release Checklist](docs/v2/RELEASE_CHECKLIST.md) · [Changelog](CHANGELOG.md) |

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening a pull request.

## License

Licensed under the [MIT License](LICENSE).
