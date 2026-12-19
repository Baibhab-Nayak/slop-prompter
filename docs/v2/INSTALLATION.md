# Slop Prompter V2 — Installation Guide

**Verified Operating System:** Windows (`win32`, Node.js 18+)  
*(Standard POSIX paths `~/.gemini/config`, `~/.claude`, `~/.codex` are also supported in path resolution, though macOS and Linux runtime execution have not yet been verified on physical hosts in this test cycle.)*

---

## Quick Start (Recommended Installation on Windows)

```powershell
# 1. Clone and check out the V2 branch
git clone https://github.com/Baibhab-Nayak/slop-prompter.git
cd slop-prompter
git checkout v2-development

# 2. Install dependencies & build the runtime + platform bundles
npm install
npm run build:all

# 3. Run environment detection (read-only)
npm run slop -- detect

# 4. Run Recommended Installation (prompts for consent or pass --yes)
npm run slop -- install --recommended --yes
```

No Docker, cloud account, external LLM API key, or administrator privileges are required.

---

## Installation Modes

### 1. Recommended Installation (`--recommended`)
- Detects installed coding environments (Google Antigravity, Claude Code, OpenAI Codex).
- Requests user consent before modifying any platform hook/settings file.
- Stages the shared local runtime to `~/.slop-prompter/runtime/`.
- Creates default config (`~/.slop-prompter/config.json`) & install manifest (`~/.slop-prompter/install-manifest.json`).
- Runs real post-install verification checks (Node compatibility, write permissions, config schema, port probe, enhancement execution probe, and platform diagnostics).

### 2. Custom Installation (`--custom`)
Configure specific platforms, runtime startup, Project Awareness, and default intensity:

```powershell
# Example: Install only Claude Code with minimal enhancement & disabled background daemon
npm run slop -- install --custom --platforms claude-code --intensity minimal --no-awareness --yes

# Example: Install Antigravity + Codex and auto-start the loopback runtime
npm run slop -- install --custom --platforms antigravity,codex --start --port 4318 --yes
```

---

## Runtime Lifecycle Commands

```powershell
npm run slop -- start [--port 4318]   # Start loopback runtime daemon (127.0.0.1)
npm run slop -- stop                  # Stop running runtime cleanly
npm run slop -- restart               # Restart runtime
npm run slop -- status                # View runtime & platform integration status
npm run slop -- health                # Check /v2/health endpoint
npm run slop -- enable                # Enable enhancement globally
npm run slop -- disable               # Pause enhancement globally
npm run slop -- verify                # Re-run all installation & probe checks
```

## Centralized Configuration & Control Center

After installation, launch the local dashboard (`npm run dev`) and open **Control Center** in the top navigation bar to configure global settings, per-platform overrides, `.slop-prompter.json` project preferences, privacy exclusions, and JSON import/export/backup without hand-editing config files. See [CONFIGURATION_GUIDE.md](./CONFIGURATION_GUIDE.md).

> **Note for OpenAI Codex:** After `install`, open Codex and run **`/hooks`** once to review and trust the Slop Prompter hook entry.
