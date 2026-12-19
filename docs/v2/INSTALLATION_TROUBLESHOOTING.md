# Slop Prompter V2 — Installation Troubleshooting

## 1. "Missing built runtime bundle" on `install` or `update`
Build all V2 Node bundles before running installer commands:
```powershell
npm run build:all
```

## 2. "Consent required to modify platform hook/settings files"
Non-interactive runs refuse to edit Antigravity, Claude Code, or Codex configuration files unless you pass `--yes` (or confirm interactively at the prompt):
```powershell
npm run slop -- install --recommended --yes
```

## 3. "Port 4318 on 127.0.0.1 is already in use"
Either run hooks purely in-process (recommended default — no background daemon needed) or choose another loopback port:
```powershell
npm run slop -- start --port 4399
```

## 4. Corrupt `config.json` or Platform Hook File Refuses Install
The installer checks JSON validity before editing so it never wipes broken user configs. Inspect or restore the `.bak.*` backup inside `~/.slop-prompter/` (or `~/.claude/` / `~/.codex/` / `~/.gemini/config/`), then re-run `npm run slop -- verify`.

## 5. Runtime Crashed or Left a Stale `runtime.json`
Running any lifecycle command cleans stale PID state automatically:
```powershell
npm run slop -- status
npm run slop -- start
```
