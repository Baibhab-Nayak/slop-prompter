# Slop Prompter V2 — Uninstallation Guide

Slop Prompter provides three explicit uninstallation levels so you never accidentally delete settings or history you want to keep.

---

## 1. Remove Platform Integrations Only

Removes Slop Prompter hooks/plugins from Antigravity, Claude Code, and/or Codex while leaving the shared runtime, `~/.slop-prompter/config.json`, and session data intact:

```powershell
# Remove all platform integrations
npm run slop -- uninstall --mode integrations_only

# Or remove one specific platform only
npm run slop -- uninstall --mode integrations_only --platforms codex
```

---

## 2. Uninstall App & Integrations While Preserving User Data (Default)

Stops any running runtime, removes all Slop Prompter hooks/plugins, and deletes `~/.slop-prompter/runtime/`, `install-manifest.json`, and `runtime.json` — while **preserving** your `config.json`, `state/`, `backups/`, and repository `.slop-prompter.json` files:

```powershell
npm run slop -- uninstall --mode preserve_user_data
```

---

## 3. Complete Removal (Requires Explicit Confirmation)

Stops the runtime, removes all platform hooks/plugins, and deletes the entire `~/.slop-prompter/` directory. User source repositories, V1 files, and unrelated hooks inside `.claude/settings.json` or `.codex/hooks.json` are **never** deleted:

```powershell
npm run slop -- uninstall --mode complete_removal --confirm
```
