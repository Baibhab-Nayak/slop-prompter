# Slop Prompter V2 — Safe Update & Rollback Guide

## 1. Check Available Version & Compatibility

```powershell
git pull origin v2-development
npm install
npm run build:all
npm run slop -- update --check
```

`update --check` verifies:
- Currently installed version in `~/.slop-prompter/install-manifest.json` vs. repository `package.json`.
- Node.js `>= 18` compatibility.
- Presence of the freshly built runtime bundle (`dist-runtime/slop-prompter-runtime.mjs`).

---

## 2. Run Safe Update

```powershell
npm run slop -- update
```

### What `update` Does
1. Stops any running loopback runtime daemon cleanly.
2. Snapshots `~/.slop-prompter/config.json`, `install-manifest.json`, and the previous runtime binary into `~/.slop-prompter/backups/latest-update/`.
3. Updates `~/.slop-prompter/runtime/slop-prompter-runtime.mjs`.
4. Refreshes only the platform integrations already registered in `install-manifest.json`.
5. Runs `verifyInstallation()` and restarts the runtime if it was previously running.

### What `update` Never Overwrites
- `~/.slop-prompter/config.json` (your preferences, protected paths, intensity defaults)
- `~/.slop-prompter/state/` and `~/.slop-prompter/logs/`
- Any project `.slop-prompter.json` or custom user files

---

## 3. Rollback & Recovery

If any step or post-update verification fails, `runSafeUpdate` rolls back automatically from `~/.slop-prompter/backups/latest-update/`. You can also trigger rollback manually:

```powershell
npm run slop -- rollback
```
