# Slop Prompter V2 — Claude Code Installation & Setup Guide

## Option 0 — Universal Slop Prompter Installer (Recommended)

```bash
npm install
npm run build:all
npm run slop -- install --custom --platforms claude-code --yes
```

*(See [INSTALLATION.md](./INSTALLATION.md) for lifecycle management, safe updates, and full removal options.)*

## Option 1 — Install via Claude Code Plugin Marketplace (GitHub)

Once V2 is merged to your target branch (or when pointing to the local clone):

```bash
# Inside a Claude Code interactive session
/plugin marketplace add Baibhab-Nayak/slop-prompter
/plugin install slop-prompter@slop-prompter-marketplace
```

Or validate & test locally with the Claude CLI:

```bash
npm install
npm run build:claude-code
claude plugin validate ./integrations/claude-code
```

---

## Option 2 — Automatic Settings Hook Installer (User / Project / Local Scope)

Build and register the `UserPromptSubmit` hook non-destructively:

```bash
npm install
npm run build:claude-code

# User-global (~/.claude/settings.json)
npm run claude-code -- install

# Or shared project config (.claude/settings.json)
npm run claude-code -- install --project --cwd /path/to/repo

# Or local non-committed project config (.claude/settings.local.json)
npm run claude-code -- install --local --cwd /path/to/repo
```

Any existing `settings.json` is backed up before modifying `hooks.UserPromptSubmit`. Pass `--plugin` to copy the standalone plugin directory under `~/.claude/plugins/slop-prompter` or `.claude/plugins/slop-prompter`.

---

## Verify Installation

```bash
npm run claude-code -- doctor
npm run claude-code -- status
```

---

## Configure, Disable & Uninstall

Settings live in `~/.slop-prompter/config.json` (and optional `<repo>/.slop-prompter.json`):

```bash
# Pause Claude Code prompt enhancement without uninstalling
npm run claude-code -- disable

# Re-enable
npm run claude-code -- enable

# Remove Slop Prompter hook & plugin directory cleanly (preserves all other hooks)
npm run claude-code -- uninstall
```
