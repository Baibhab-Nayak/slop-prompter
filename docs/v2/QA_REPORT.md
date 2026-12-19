# Slop Prompter V2 — Quality Assurance Report

**Branch:** `v2-development`  
**Audit Date:** 2026-12-19  
**Primary Tested OS:** Windows (`win32`, Node.js runtime)

---

## 1. Audited Components
- Shared enhancement engine (`src/engine/`) and V2 adaptive/preservation/injection policies (`src/engine/v2/`)
- Local loopback runtime (`src/runtime/`), session manager, activity history, and health/diagnostics monitor
- Platform integrations: Google Antigravity (`src/integrations/antigravity/`), Claude Code (`src/integrations/claude-code/`), OpenAI Codex (`src/integrations/codex/`)
- Centralized configuration, migrations, portability, and Control Center (`src/config/`, `src/ui/components/ControlCenterModal.tsx`)
- Transparency & Monitoring UI (`src/ui/components/MonitoringModal.tsx`)
- Benchmark V2 suite, scoring, objective verifier, storage, exporter, and UI (`src/benchmark/`, `src/ui/components/BenchmarkPage.tsx`)
- Universal installer, updater, verifier, and uninstaller (`src/installer/`, `src/cli/`)

---

## 2. Issues Found & Fixed During This Audit

| Severity | Component | Issue | Fix Applied |
| :--- | :--- | :--- | :--- |
| **HIGH** | `src/runtime/server.ts` | Missing `Host` header validation left loopback server exposed to DNS rebinding attacks. | Added `isAllowedHostHeader()` rejecting non-loopback `Host` headers with `403`. |
| **HIGH** | `src/installer/uninstaller.ts` | `complete_removal` called `rmSync(slopHomeDir)` without guarding against filesystem roots or user home directory. | Added explicit guard refusing deletion of filesystem roots or `homedir()`. |
| **HIGH** | `src/runtime/server.ts` | `GET/PUT /v2/config/project` did not reject null bytes (`\0`) in `projectRoot`. | Added explicit null-byte validation returning `400 VALIDATION_ERROR`. |
| **MEDIUM** | `src/runtime/server.ts` | Unprotected `decodeURIComponent()` on `/v2/activity/:id` and `/v2/benchmark/runs/:id` threw unhandled `URIError` on malformed percent-encoding. | Added `safeDecodePathSegment()` returning `400 VALIDATION_ERROR`. |
| **MEDIUM** | `src/config/configManager.ts` | `atomicWriteJson()` used `${filePath}.${Date.now()}.tmp`, risking same-ms filename collisions during rapid Windows writes. | Added `${process.pid}` and random suffix to temporary filenames. |
| **MEDIUM** | `src/runtime/requestValidator.ts` | `VALID_MODES` omitted `'minimal'` and `'focused'`, conflicting with V2 `AdaptiveEnhancementMode`. | Added `'minimal'` and `'focused'` to `VALID_MODES`. |
| **LOW-MEDIUM** | `src/runtime/sessionManager.ts` | `this.sessions` map was only pruned inside `getActiveSessionCount()`. | Added automatic stale-session pruning when `this.sessions.size > 512`. |
| **LOW** | `src/runtime/runtimeCore.ts` | `ignoredPatterns` compiled arbitrary-length regexes. | Added `pattern.length > 200` guard against pathological patterns. |

*(Prior fixes from Prompt 10 verified intact: `ConfigManager.update()` prunes overlapping `sessionOverride` keys on `persistGlobal: true` and keeps partial `sessionOverride` patches intact.)*

---

## 3. Platform Integration Test Classification

| Platform | Verification Status | What Was Verified | What Was Not Verified Live |
| :--- | :--- | :--- | :--- |
| **Google Antigravity** | **Mocked / Compiled Hook Tested** | Real `pre-invocation.mjs` child process, strict camelCase `injectSteps`, `invocationNum == 0` gating, scratch debounce, install/uninstall on temp dirs | Interactive desktop IDE host execution |
| **Claude Code** | **Mocked / Compiled Hook Tested** | Real `user-prompt-submit.mjs` child process, nested `hookSpecificOutput.additionalContext`, factual tone, settings merge/uninstall on temp dirs | Authenticated live `claude` CLI binary session |
| **OpenAI Codex** | **Mocked / Compiled Hook Tested** | Real `user-prompt-submit.mjs` child process, `exit 0` fail-open, `AGENTS.md` helper, `hooks.json` merge/uninstall on temp dirs | Authenticated live `codex` CLI binary + `/hooks` trust prompt |
