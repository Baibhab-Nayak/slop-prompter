# Slop Prompter V2 — Configuration & Control Center Guide

Slop Prompter V2 centralizes settings for **Google Antigravity**, **Claude Code**, and **OpenAI Codex** in one configuration manager (`src/config/configManager.ts`) accessible through the **V2 Control Center** UI in the dashboard and the loopback HTTP API (`127.0.0.1`).

---

## Opening the Control Center UI

1. Start the local runtime daemon (or launch it via CLI):
   ```powershell
   npm run slop -- start
   ```
2. Start or open the Slop Prompter web dashboard:
   ```powershell
   npm run dev
   ```
3. Click **Control Center** in the top navigation bar (or open **Settings** and click **Open Full V2 Control Center**).
4. Enter your local runtime URL (`http://127.0.0.1:4318`) and Bearer token (from `~/.slop-prompter/runtime.token` or `~/.slop-prompter/runtime.json`), then click **Connect**.

> **Offline V1 Compatibility:** The standalone V1 prompt composer and V1 localStorage Settings Drawer continue working completely offline without connecting to the V2 runtime.

---

## Configuration Precedence Hierarchy

Slop Prompter resolves effective settings in strict order (lowest to highest priority):

```
1. Built-in Defaults          (src/config/defaults.ts)
       ↓ overridden by
2. Global Configuration       (~/.slop-prompter/config.json)
       ↓ overridden by
3. Platform Overrides         (platforms.<platform-id> in config.json)
       ↓ overridden by
4. Project Configuration      (<projectRoot>/.slop-prompter.json)
       ↓ overridden by
5. Session Overrides          (in-memory sessionOverride, ?sessionOnly=true)
       ↓ overridden by
6. Explicit Prompt Request    (current prompt text & per-request overrides)
```

An explicit instruction in the user's current prompt always wins over saved preferences.

---

## Control Center Sections

| Tab | Manages |
| :--- | :--- |
| **General** | Master enable switch, global automatic enhancement, default mode & personality, runtime/dashboard launch flags, port (`requires restart`), request timeout |
| **Platforms** | Independent status, live telemetry, enable/auto-enhance toggles, and mode/personality overrides for Antigravity, Claude Code, and Codex |
| **Enhancement** | `quick` / `detailed` / `extreme` / `auto` defaults, Adaptive Enhancement toggle, Ambiguity Detection, Profanity & Slang interpretation, Injection Intensity (`light` / `balanced` / `thorough`), Prompt Preservation, minimal-change bias |
| **Don't Break My Shit** | All 7 preservation controls + follow conventions, run tests, and protected paths |
| **Project Awareness** | Scanner toggles (instructions, relevant files, conventions, test/build scripts), max files, excluded dirs/files, plus the `.slop-prompter.json` per-project editor |
| **Privacy & Data** | Session history toggle, retention days, raw prompt preview logging, diagnostic log level, excluded project paths, regex exclusions, clear history, and locked-off external telemetry status |
| **Import / Backup** | Secret-stripped JSON export, paste/validate JSON import with **Pre-Import Diff Preview**, global backup creation, restore from backup, and reset to defaults |

---

## Immediate Updates vs Restart Required

Settings changed via the Control Center (`PUT /v2/config`) write atomically to disk, clear the runtime project-scanner cache, and take effect on the **very next prompt**.

Only socket-binding settings require restarting the runtime daemon:
- `server.port`
- `server.requireAuth`

When either changes, the Control Center displays a restart badge (`X-Slop-Requires-Restart`). Run `npm run slop -- restart` to rebind the listener.
