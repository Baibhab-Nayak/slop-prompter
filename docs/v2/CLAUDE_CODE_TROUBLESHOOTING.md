# Slop Prompter V2 — Claude Code Troubleshooting

## 1. Context Not Appearing in Claude Code Turns

1. Run diagnostics:
   ```bash
   npm run claude-code -- doctor
   npm run claude-code -- status
   ```
2. Verify `build:claude-code` was run so `integrations/claude-code/scripts/user-prompt-submit.mjs` exists.
3. Verify `hooks.UserPromptSubmit` uses the official nested `hookSpecificOutput.additionalContext` response (top-level `additionalContext` is silently ignored by Claude Code).
4. Remember short confirmations (`"yes"`, `"ok"`), slash commands (`/help`, `/compact`), and exact duplicate submissions within 60 seconds are skipped intentionally.

---

## 2. Claude Surfaces Context to User Instead of Background

- Claude Code's official docs warn that imperative command phrasing in `additionalContext` can trigger prompt-injection defenses.
- Ensure `platforms['claude-code'].capabilities.phrasingStyle` remains `'factual_context'` (default).

---

## 3. Windows `${CLAUDE_PLUGIN_ROOT}` / `node` Path Issues

- Ensure `node` (18+) is available on Windows `PATH`.
- `hooks/hooks.json` quotes `"${CLAUDE_PLUGIN_ROOT}/scripts/user-prompt-submit.mjs"` to handle spaces in user profile or workspace paths cleanly.
- If using `settings.json` hook registration (`npm run claude-code -- install`) and you move the repository, re-run `npm run claude-code -- install`.

---

## 4. Fast Emergency Disable

```bash
npm run claude-code -- disable
```
Slop Prompter fails open with `{}` and exit code `0`, so Claude Code continues working normally.
