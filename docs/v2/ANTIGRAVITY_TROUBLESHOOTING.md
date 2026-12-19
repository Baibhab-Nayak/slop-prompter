# Slop Prompter V2 — Google Antigravity Troubleshooting

## 1. No Guidance Appears on Prompts

1. Run diagnostics:
   ```bash
   npm run antigravity -- doctor
   npm run antigravity -- status
   ```
2. Verify `pluginInstalled: true` (or `hooksEntryPresent: true`), `hooksEnabled: true`, `centralEnabled: true`, and `platformEnabled: true`.
3. Ensure the bundle script was built:
   ```bash
   npm run build:antigravity
   ```
4. Check if the prompt was intentionally skipped:
   - Short confirmations (`"yes"`, `"ok"`, `"proceed"`) and slash commands (`/plan`, `/compact`) are skipped by default (`exclusions`).
   - Follow-up model calls inside the same turn (`invocationNum > 0`) or identical replays within the same conversation are skipped to prevent duplicate context loops.

---

## 2. Antigravity Logs a Hook Deserialization Error

- Antigravity parses `PreInvocation` `stdout` strictly as camelCase protojson (`injectSteps` + `terminationBehavior`) and fails open if extra keys appear or non-JSON text leaks onto `stdout`.
- Ensure nothing prints console debug messages to `stdout` (`entry.ts` writes only JSON to `stdout`; warnings go to `stderr`).
- Confirm `hooks.json` sits directly at `<plugin_dir>/hooks.json` (native Antigravity plugins do **not** auto-stage `hooks/hooks.json`).

---

## 3. Windows Path / Command Issues

- Inside the installed plugin directory, `hooks.json` uses `"command": "node ./scripts/pre-invocation.mjs"` because Antigravity sets the hook process working directory to the plugin directory. Ensure `node` (18+) is available on Windows `PATH`.
- In `--hooks` mode, `installAntigravityIntegration` writes an absolute quoted path (`node "C:\...\pre-invocation.mjs"`). If you move the repo folder, re-run `npm run antigravity -- install --hooks`.

---

## 4. Disabling Immediately if Needed

```bash
npm run antigravity -- disable
```
Or set `"enabled": false` inside `~/.gemini/config/plugins/slop-prompter/hooks.json` or `~/.slop-prompter/config.json`. Antigravity hooks fail open so your session continues uninterrupted either way.
