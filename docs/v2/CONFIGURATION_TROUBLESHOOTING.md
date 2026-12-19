# Slop Prompter V2 — Configuration & Control Center Troubleshooting

---

## 1. Control Center shows "Runtime Offline" or "Token Needed"

- Verify the runtime is running:
  ```powershell
  npm run slop -- health
  ```
- If offline, start the local runtime daemon:
  ```powershell
  npm run slop -- start
  ```
- Copy the Bearer token printed at startup or stored inside `~/.slop-prompter/runtime.token` (or `runtime.json`) into the Control Center **Runtime Bearer Token** field and click **Connect**.

---

## 2. Port Change Did Not Take Effect Immediately

Almost all settings take effect immediately via `PUT /v2/config`, **except socket settings**:
- `server.port`
- `server.requireAuth`

When you update either field, the Control Center displays a **Restart runtime to apply** notice. Run:

```powershell
npm run slop -- restart
```

---

## 3. Platform Card Shows "Installed" but "Inactive"

The Control Center intentionally never marks a platform **Active** just because hook/plugin files exist on disk. An integration is **Active** only when all conditions are true:
1. Platform hook/plugin is **Installed**
2. Local runtime is **Connected**
3. Global `enabled` is `true`
4. Global `autoEnhance` is `true`
5. Platform `enabled` and `autoEnhance` are both `true`

Check **Control Center → Platforms** or run `npm run slop -- status` to see which gate is off.

---

## 4. Corrupted Configuration File Warning

If `~/.slop-prompter/config.json` or `<project>/.slop-prompter.json` was hand-edited with invalid JSON:
- Slop Prompter does **not** crash or block your coding agent.
- `ConfigManager` falls back safely to defaults and appends a warning to `sources.warnings`.
- Open **Control Center → Import / Backup** and click **Restore Backup** (if you saved one) or fix/save valid JSON via the UI.

---

## 5. Import Validation Error

`POST /v2/config/import/preview` rejects:
- Non-object payloads or malformed JSON syntax
- Ports outside `1024–65535` (except `0`)
- Unsupported `defaultIntensity`, `defaultPersonality`, or `injectionIntensity` values
- Unsupported `schemaVersion` values outside `1` or `2`

Check the inline error list under **Preview Diff** before applying an import.
