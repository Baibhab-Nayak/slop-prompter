# Slop Prompter — Google Antigravity Plugin

100% local, deterministic prompt analysis and contextual guidance injection for Google Antigravity via its native `PreInvocation` lifecycle hook (`hooks.json`).

## Install

```bash
# Option A: Build & install via Slop Prompter CLI
npm run build:antigravity
npm run antigravity -- install

# Option B: Install directly via Antigravity CLI
npm run build:antigravity
agy plugin validate --strict ./integrations/antigravity
agy plugin install ./integrations/antigravity
```

## Disable / Uninstall

```bash
npm run antigravity -- disable
npm run antigravity -- enable
npm run antigravity -- uninstall
npm run antigravity -- doctor
```
