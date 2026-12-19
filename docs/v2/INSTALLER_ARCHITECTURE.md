# Slop Prompter V2 — Installer & Lifecycle Architecture

**Location:** [`src/installer/`](../../src/installer/) and [`src/cli/index.ts`](../../src/cli/index.ts)

---

## 1. Module Responsibilities

| Module | Responsibility |
| :--- | :--- |
| `environment.ts` | Checks OS, Node.js `>= 18`, home write permissions, built bundle presence, port `4318` loopback availability, and non-invasive platform presence (`detectPlatforms()`). |
| `platformDrivers.ts` | Unified adapter registry dispatching `install`, `uninstall`, and `diagnose` calls to Antigravity, Claude Code, and Codex drivers without duplicating merge/backup logic. |
| `installerCore.ts` | Enforces user consent, detects corrupt configs & port conflicts, stages runtime binary under `~/.slop-prompter/runtime/`, writes `install-manifest.json`, and runs post-install verification. |
| `runtimeLifecycle.ts` | Manages background loopback process startup/shutdown via `~/.slop-prompter/runtime.json` (`pid`, `url`, `port`, `token`), prevents duplicate processes via `process.kill(pid, 0)` + `/v2/health` probes, and cleans stale PID files after unexpected exits. |
| `updater.ts` | Checks semver against `install-manifest.json`, verifies Node + bundle compatibility, snapshots `config.json`, manifest, and runtime binary under `~/.slop-prompter/backups/latest-update/`, upgrades safely, and rolls back automatically on error. |
| `uninstaller.ts` | Supports `integrations_only`, `preserve_user_data`, and confirmed `complete_removal` (`confirmCompleteRemoval: true`), deleting only Slop Prompter entries while keeping user projects and unrelated platform hooks intact. |
| `verifier.ts` | Executes real checks (permissions, bundle, config parse, port/health probe, real `SlopPrompterRuntime.enhance()` test, and installed platform diagnostics). |

---

## 2. Isolation Between V1 & V2

- V1 web application files (`src/App.tsx`, `src/engine/`, `src/storage/`, `dist/`) stay completely separate from V2 runtime files (`~/.slop-prompter/runtime/`).
- No platform config files are touched until consent is confirmed.
- Backups are created before modifying existing `hooks.json` or `settings.json`.
