# Slop Prompter V2 — Google Antigravity Installation & Usage Guide

## Prerequisites

- **Node.js** 18+
- **Google Antigravity** (App, IDE, or CLI)

---

## 1. Build & Install via Universal Installer (Recommended)

```bash
npm install
npm run build:all
npm run slop -- install --custom --platforms antigravity --yes
```

*(See [INSTALLATION.md](./INSTALLATION.md) for full lifecycle, update, and uninstall commands.)*

## 2. Or Build Only Antigravity Bundles

```bash
npm install
npm run build:antigravity
```

This generates:
- `integrations/antigravity/scripts/pre-invocation.mjs` (self-contained `PreInvocation` command hook)
- `dist-runtime/antigravity-cli.mjs` (installer, toggle, status & diagnostic CLI)

---

## 2. Install & Enable

### Option A — Slop Prompter Installer (Recommended)

```bash
# Install globally as a native Antigravity plugin (~/.gemini/config/plugins/slop-prompter)
npm run antigravity -- install

# Or install scoped to a specific project workspace (.agents/plugins/slop-prompter)
npm run antigravity -- install --workspace --cwd /path/to/your/project
```

*(If you prefer standalone `hooks.json` registration instead of a plugin directory, append `--hooks`; any existing `hooks.json` is backed up before non-destructive merging.)*

### Option B — Antigravity CLI (`agy`)

```bash
agy plugin validate --strict ./integrations/antigravity
agy plugin install ./integrations/antigravity
```

*(Note: If the Antigravity UI was already open before installing a new plugin directory, enable it in **Customizations / Plugins** or restart Antigravity if it hasn't indexed the new directory yet.)*

---

## 3. Verify With Diagnostics

```bash
npm run antigravity -- doctor
npm run antigravity -- status
```

`doctor` checks manifest schema, compiled script presence, install location, a dry-run strict protojson `PreInvocation` response, `invocationNum > 0` turn gating, and malformed-JSON fail-open recovery.

---

## 4. Configure Settings

All preferences live in centralized `~/.slop-prompter/config.json` (and optional per-project `<repo>/.slop-prompter.json`):
- `enabled`: global kill switch
- `platforms.antigravity.enabled`: Antigravity-only enable/disable
- `defaultIntensity`: `'auto' | 'minimal' | 'focused' | 'detailed' | 'extreme'`
- `defaultPersonality`: `'direct' | 'minimal_changes' | 'professional' | 'extremely_detailed' | 'aggressive_execution'`
- `preferences.dontBreakMyShit`: `true` by default

---

## 5. Disable or Uninstall

```bash
# Temporarily pause Antigravity enhancement without removing files
npm run antigravity -- disable

# Re-enable later
npm run antigravity -- enable

# Completely remove Slop Prompter plugin / hook entry (preserves other user hooks)
npm run antigravity -- uninstall
```
