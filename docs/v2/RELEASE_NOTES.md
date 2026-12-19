# Slop Prompter V2 (`2.0.0`) — Release Notes

**Branch:** `v2-development`  
**Status:** Ready with Documented Limitations (verified on Windows `win32`)

---

## What's New in V2

### 1. Automatic Coding-Agent Integrations (Complete on Windows Temp-Root / Simulated Hooks)
- **Google Antigravity (`src/integrations/antigravity/`):** Native `PreInvocation` `hooks.json` + plugin manifest emitting strict camelCase `injectSteps`, `invocationNum == 0` gating, and scratch-dir deduplication.
- **Claude Code (`src/integrations/claude-code/`, `.claude-plugin/`):** `UserPromptSubmit` hook emitting nested `hookSpecificOutput.additionalContext` with factual phrasing.
- **OpenAI Codex (`src/integrations/codex/`):** `UserPromptSubmit` hook (`~/.codex/hooks.json`) + optional `AGENTS.md` guidance with `exit 0` fail-open guarantees and `/hooks` trust guidance.

### 2. Shared Local Runtime & Intelligence Upgrade (`src/runtime/`, `src/engine/v2/`, `src/context/`)
- Loopback-only HTTP daemon (`127.0.0.1:4318`) with Bearer auth, `Host`/`Origin` DNS-rebinding guards, timeout budgets, and idempotent turn deduplication.
- **Adaptive Enhancement** (`minimal`, `focused`, `detailed`, `clarification_required`).
- **Project Awareness Scanner:** Bounded, cached, secret-safe inspection of stack, test/build scripts, lint conventions, instruction headings, and relevant files.
- **Don't Break My Shit 2.0 & Intelligent Context Injection:** Budgeted, deduplicated guidance respecting project overrides.

### 3. Universal Installer & Lifecycle CLI (`src/installer/`, `src/cli/`)
- `npm run slop -- detect | install | start | stop | restart | status | health | enable | disable | verify | update | uninstall`
- Recommended and Custom installation modes, safe backup/rollback updates, and 3-scope uninstaller with root/`homedir()` safety guards.

### 4. Centralized Configuration & Control Center (`src/config/`, `ControlCenterModal.tsx`)
- 4-tier precedence (`Defaults < Global < Platform < Project .slop-prompter.json < Session < Prompt`), automatic V1→V2 migration, live import diff preview, secret-stripped export, backup/restore/reset.

### 5. Transparency & Monitoring (`MonitoringModal.tsx`)
- Per-request `PromptProcessingRecord` with `received` / `inferred` / `unavailable` provenance, deterministic `decisionExplanations`, Slop Score factor breakdown, 6-state Integration Health + live adapter probes, searchable Activity History, and redacted Diagnostic Reports.

### 6. Slop Prompter Benchmark V2 (`src/benchmark/`, `BenchmarkPage.tsx`)
- First-class top-level **Benchmark** view comparing Condition A (raw prompt) vs Condition B (adapter supplementary guidance) across 24 tasks in 12 categories, weighted 0–100 scoring, absolute vs relative improvement math, controlled equivalence checks, failed-run preservation, and **PDF / JSON / CSV** shareable reports.

## Breaking / Upgrade Notes (V1 → V2)
- V1 standalone browser mode remains fully functional with zero breaking changes.
- V1 browser `UserPreferences` (`schemaVersion: 1`) migrate automatically to `RuntimeConfigV2` (`schemaVersion: 2`) when imported or loaded by `ConfigManager`.

## Documented Limitations & Experimental Areas
- Live end-to-end execution inside external `agy`, `claude`, and `codex` CLI binaries has not been tested inside this offline sandbox (verified via compiled `.mjs` child-process & mocked stdin hook tests).
- macOS and Linux runtime execution is unverified on physical hosts (primary tested OS: Windows `win32`).
- Unattended multi-turn benchmark execution against external coding agents uses the `user_assisted_controlled` workflow; no fleet-wide agent improvement percentage is claimed yet.
