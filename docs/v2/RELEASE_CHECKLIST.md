# Slop Prompter V2 — Public Release Checklist

Items marked `[x]` were verified directly in this workspace; items marked `[ ]` require manual execution or user approval on an internet-connected host before publishing.

## Automated Build & Test Verification
- [x] `npm run typecheck` (`tsc --noEmit`) passes with 0 errors
- [x] `npm run build:all` builds `dist-runtime/*` and all 3 platform `.mjs` bundles cleanly
- [x] `npm run build` (`tsc -b && vite build`) builds `dist/` cleanly
- [x] Full Vitest suite passes (`17/17` files, `121/121` tests, 0 skipped)
- [x] V1 `benchmark/` and V1 `src/engine/` core pipeline modules preserved untouched

## Security, Privacy & Integrity Verification
- [x] Loopback `127.0.0.1` binding, `Host` / `Origin` checks, and Bearer auth verified
- [x] Uninstaller root / `homedir()` deletion guard verified
- [x] Diagnostic and benchmark export secret redaction verified
- [x] Zero external telemetry or mandatory API keys confirmed
- [x] Zero fabricated benchmark claims or unsupported platform claims in `README.md` or UI
- [x] `LICENSE` (MIT), `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `.github/` templates verified
- [ ] Run `npm audit` on an internet-connected workstation prior to tagging

## Live Host & Cross-OS Verification (Pre-Tag)
- [x] Windows (`win32`) full build, installer lifecycle, and test suite verified
- [ ] Smoke-test live interactive hook injection inside installed Antigravity, Claude Code (`claude`), and Codex (`codex` + `/hooks`)
- [ ] Smoke-test installation & runtime lifecycle on macOS and Linux hosts (if advertising POSIX support beyond experimental)

## GitHub Release Preparation (Requires Explicit User Approval)
- [x] Update `package.json` `"version"` to `"2.0.0"` when ready to tag V2
- [x] Merge `v2-development` into `main` (only after explicit approval)
- [ ] Set GitHub repository description and topics (`prompt-engineering`, `ai-coding`, `developer-tools`, `claude-code`, `codex`, `antigravity`, `open-source`, `local-first`) *(requires GitHub Web UI / `gh` CLI)*
- [ ] Upload `public/social-preview.svg` (or PNG export) in GitHub Repository Settings → Social Preview *(requires GitHub Web UI)*
- [ ] Capture and attach real application screenshots in `README.md` placeholders *(pending manual capture)*
- [x] Push commits & create `v2.0.0` GitHub release tag (only after explicit approval)
