# Slop Prompter V2 — Quick-Start Guide

Get Slop Prompter V2 running locally with **Google Antigravity**, **Claude Code**, or **OpenAI Codex** in under 3 minutes.

---

## 1. What Slop Prompter Is & Does
Slop Prompter is an open-source, deterministic prompt enhancement layer (**no external AI APIs, no API keys**). When you type a rushed or messy prompt into your coding agent, Slop Prompter analyses intent, preserves your negative constraints (*"don't touch the backend"*), adds bounded repository context, and injects clean supplementary guidance automatically.

## 2. Supported Platforms
- **Google Antigravity** (`PreInvocation` `hooks.json` `injectSteps`)
- **Claude Code** (`UserPromptSubmit` `settings.json` / `.claude-plugin` `additionalContext`)
- **OpenAI Codex** (`UserPromptSubmit` `~/.codex/hooks.json` `additionalContext` + optional `AGENTS.md`)

## 3. Install & Build
*(Verified on Windows `win32` with Node.js 18+; POSIX paths supported, live macOS/Linux verification pending.)*

```powershell
git clone https://github.com/Baibhab-Nayak/slop-prompter.git
cd slop-prompter
git checkout v2-development

npm install
npm run build:all
```

## 4. Enable Your Integration
Preview detected coding agents (read-only):
```powershell
npm run slop -- detect
```

Run recommended installation (asks consent before modifying any hook file, or pass `--yes`):
```powershell
npm run slop -- install --recommended --yes
```
> **OpenAI Codex users:** Open Codex once and run **`/hooks`** to trust the registered Slop Prompter hook.

## 5. Start Runtime & Verify It Works
```powershell
npm run slop -- start
npm run slop -- health
npm run slop -- verify
```

## 6. View Enhancement Results & Controls
Launch the local dashboard:
```powershell
npm run dev
```
- **Control Center** (top bar): Configure global defaults, per-platform toggles, Don't Break My Shit 2.0 safeguards, `.slop-prompter.json` project overrides, and privacy settings.
- **Monitor** (top bar): Inspect **Before/After** comparisons, **Why Slop Prompter Made These Decisions**, **Slop Score** breakdowns, **Integration Health**, and redacted **Diagnostics**.

## 7. Run a Controlled Benchmark
1. Click **Benchmark** in the dashboard top bar.
2. Select **Google Antigravity**, **Claude Code**, or **OpenAI Codex**.
3. Click **Prepare A/B Tasks & Record Run** to generate identical Baseline (A) and Adapter-Enhanced (B) prompt packages, evaluate outcomes objectively, and export **PDF**, **JSON**, or **CSV** reports.
