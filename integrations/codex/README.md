# Slop Prompter — OpenAI Codex Integration

100% local, deterministic prompt analysis and contextual guidance injection for **OpenAI Codex** via `UserPromptSubmit` (`hooks.json`), with optional static `AGENTS.md` preferences and `SKILL.md` fallback.

## Install & Trust Setup

```bash
npm install
npm run build:codex

# Register UserPromptSubmit hook in ~/.codex/hooks.json (or --project for .codex/hooks.json)
npm run codex -- install
```

**Important Codex Step:** Open Codex and run `/hooks` once to review and trust the Slop Prompter hook definition hash (Codex blocks untrusted local/project hooks until explicitly approved).

## Optional `AGENTS.md` Preferences Snippet

```bash
npm run codex -- install --project --agents-md --cwd /path/to/repo
```

## Disable, Diagnostics & Uninstall

```bash
npm run codex -- doctor
npm run codex -- disable
npm run codex -- enable
npm run codex -- uninstall
```
