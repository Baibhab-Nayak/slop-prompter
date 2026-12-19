# Slop Prompter V2 — Cross-Platform Compatibility Report

| Operating System | Status | Evidence |
| :--- | :--- | :--- |
| **Windows 11 / `win32`** | **Verified (Primary Target)** | Full `tsc`, `build:all`, `vite build`, and all **17/17 Vitest suites** executed and passed locally on `win32`. |
| **macOS (`darwin`)** | **Not Tested Live** | Path resolution uses Node `homedir()` and `path.join`, and POSIX `which` discovery is implemented, but runtime execution has not been verified on a macOS host. |
| **Linux** | **Not Tested Live** | Standard POSIX paths (`~/.gemini/config`, `~/.claude`, `~/.codex`) and `which` discovery are supported in code, but runtime execution has not been verified on a Linux host. |

## Platform-Specific Limitations
- **Google Antigravity:** Native `PreInvocation` `hooks.json` injects supplementary `systemMessage` steps; does not rewrite original prompts or expose an unattended headless benchmark API.
- **Claude Code:** `UserPromptSubmit` injects nested `hookSpecificOutput.additionalContext`; cannot rewrite raw user prompts.
- **OpenAI Codex:** `UserPromptSubmit` injects `hookSpecificOutput.additionalContext` after one-time `/hooks` user trust approval; cannot rewrite raw user prompts.
