# Slop Prompter V2 — OpenAI Codex Installation & Lifecycle Guide

## Prerequisites

- **Node.js** 18+
- **OpenAI Codex CLI** (v0.116+ recommended for `UserPromptSubmit` `additionalContext` hook support)

---

## 1. Build & Register Hook

```bash
npm install
npm run build:all

# Universal installer (recommended)
npm run slop -- install --custom --platforms codex --yes

# Or register directly via Codex CLI helper ($CODEX_HOME/hooks.json / --project / --agents-md)
npm run codex -- install
```

*(See [INSTALLATION.md](./INSTALLATION.md) for runtime start/stop, update, and uninstall commands.)*

Existing `hooks.json` files are backed up before merging; unrelated hooks and existing `AGENTS.md` instructions are preserved.

---

## 2. Required Manual Codex Approval Step

Because Codex enforces cryptographic hook trust review:

1. Start a Codex session.
2. Run **`/hooks`** and inspect/trust the newly added Slop Prompter `UserPromptSubmit` hook entry.
3. If your Codex build still gates hooks behind an experimental config flag, ensure hooks are enabled in `~/.codex/config.toml` (and not blocked by `allow_managed_hooks_only = true` in `requirements.toml`).

---

## 3. Verify & Configure

```bash
npm run codex -- doctor
npm run codex -- status
```

All settings (`enabled`, `platforms.codex.enabled`, `defaultIntensity`, `defaultPersonality`, `preferences.dontBreakMyShit`, `exclusions`) live in `~/.slop-prompter/config.json` and optional `<repo>/.slop-prompter.json`.

---

## 4. Disable, Update & Uninstall

```bash
# Pause without deleting hooks.json entry
npm run codex -- disable

# Re-enable
npm run codex -- enable

# Rebuild after pulling updates
npm run build:codex && npm run codex -- install

# Remove Slop Prompter hook entry (and optional AGENTS.md snippet with --cwd)
npm run codex -- uninstall --cwd /path/to/repo
```
