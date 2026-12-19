# Slop Prompter — Claude Code Plugin

100% local, deterministic prompt analysis and contextual guidance injection for **Claude Code** via the official `UserPromptSubmit` hook (`hookSpecificOutput.additionalContext`).

## GitHub Marketplace Install

Inside a Claude Code session (or via CLI after building the plugin script):

```bash
# Add this repository as a marketplace
/plugin marketplace add Baibhab-Nayak/slop-prompter

# Install the plugin
/plugin install slop-prompter@slop-prompter-marketplace
```

## Local CLI / Settings Install

```bash
npm run build:claude-code
npm run claude-code -- install          # Registers UserPromptSubmit in ~/.claude/settings.json
npm run claude-code -- doctor           # Verifies bundle, schema, and fail-open recovery
```

## Disable / Uninstall

```bash
npm run claude-code -- disable
npm run claude-code -- enable
npm run claude-code -- uninstall
```
