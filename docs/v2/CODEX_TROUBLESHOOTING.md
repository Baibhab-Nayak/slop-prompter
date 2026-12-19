# Slop Prompter V2 — OpenAI Codex Troubleshooting

## 1. Hook Does Not Run After `install`

- **Forgot `/hooks` trust approval:** Codex intentionally blocks non-managed local/project hooks until you open Codex, run `/hooks`, and approve the hook hash.
- **Managed policy lock:** If `requirements.toml` sets `allow_managed_hooks_only = true`, user/project hooks are blocked by admin policy. Use `--agents-md` static fallback or system-managed hooks.
- **Diagnostics:** Run `npm run codex -- doctor` and `npm run codex -- status`.

---

## 2. Older Codex Version Doesn't Inject `additionalContext`

- `UserPromptSubmit` dynamic `hookSpecificOutput.additionalContext` behavior depends on newer Codex CLI builds (v0.116+ / v0.144+).
- If your Codex version ignores `hookSpecificOutput`, use `--agents-md` (`npm run codex -- install --project --agents-md --cwd .`) and the bundled `integrations/codex/skills/slop-prompter/SKILL.md` for static preservation/quality rules.

---

## 3. Windows Path & Node Binary Issues

- Codex on Windows spawns hooks as child processes without POSIX shebang support. Slop Prompter registers `node "<scriptPath>"` explicitly—ensure `node` (18+) is on your system `PATH`.
- If you move the Slop Prompter checkout directory, re-run `npm run codex -- install` to refresh the absolute script path.

---

## 4. Emergency Disable

```bash
npm run codex -- disable
```
Slop Prompter fails open (`{}` and exit `0`, never exit `2`), so Codex prompts are never blocked.
