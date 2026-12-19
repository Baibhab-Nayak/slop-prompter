# Slop Prompter V2 — Security Audit

**Audit Date:** 2026-12-19  
**Scope:** Static source scan, HTTP loopback server hardening, installer file-safety audit, and automated security tests.

---

## 1. Static Scan Findings (`src/`)
- `eval(` / `new Function(`: **0 occurrences**
- `execSync` / `shell: true`: **0 occurrences**
- `innerHTML` / `dangerouslySetInnerHTML`: **0 occurrences**
- `0.0.0.0` listeners: **0 occurrences**
- Outbound `fetch(` targets: **100% loopback (`127.0.0.1` / `localhost`)** — zero external API, analytics, or telemetry calls.

## 2. Hardening Implemented
1. **Anti-DNS-Rebinding (`Host` header):** `isAllowedHostHeader()` enforces `127.0.0.1`, `localhost`, or `[::1]` on every request (`403` otherwise).
2. **Loopback & Auth Enforcement:** Socket address checked via `isLoopbackAddress()`, CORS checked via `isAllowedOrigin()`, protected routes enforce timing-safe Bearer token matching (`401` on missing/invalid token).
3. **Malformed Input Resilience:** `safeDecodePathSegment()` blocks malformed percent-encoding and null bytes; `validateEnhancementRequest()` enforces length, type, and protocol bounds; `MAX_BODY_BYTES = 64KB` caps payload memory.
4. **Installer Delete Protection:** `runUninstaller()` refuses `complete_removal` unless explicitly confirmed AND blocks filesystem roots or `homedir()`.
5. **Secret Redaction:** `redactTextSecrets()` and `redactObjectSecrets()` scrub `token`, `secret`, `password`, `apikey`, `api_key`, `credential`, `authorization`, `private_key`, `Bearer ...`, `sk-...`, `gh[pousr]_...`, and `AIza...` across operational errors, activity exports, diagnostic reports, and benchmark exports.
6. **Project-Scanner Privacy:** `ProjectAwarenessScanner` skips `.env*`, `*.pem`, `*.key`, credentials, and configured `excludedDirs`/`excludedFiles`.

## 3. Unresolved / External Audit Notes
- `npm audit` against the live npm registry was not executed inside this offline sandbox; run `npm audit` on an internet-connected workstation prior to public release tagging.
- Local browser `localStorage` and `~/.slop-prompter/runtime.token` rely on OS user-account filesystem permissions and cannot protect against compromised local processes or malicious browser extensions.
