# Slop Prompter V2 — Integration Security & Privacy Requirements

**Status:** Security Blueprint (Prompt 02 — Planning Only)

---

## 1. Local-First Guarantees

1. **Zero external transmission:** Prompts, project context, preferences, and enhancement logs never leave the user's machine. Zero outbound HTTP/WebSocket requests in `src/engine/`, `src/runtime/`, `src/context/`, or `integrations/`.
2. **No accounts, telemetry, or API keys:** No sign-in flows, analytics beacons, crash reporters, or third-party AI SDKs.
3. **Minimal OS footprint:** Hot-path execution uses direct in-process Node.js calls without opening listening network sockets.

---

## 2. Local Component Authentication

- **Hot path (command shim → runtime):** Protected by the OS user boundary; no TCP/UDP port is opened.
- **Optional Dashboard loopback bridge:**
  - Must bind strictly to `127.0.0.1` (never `0.0.0.0` or LAN interfaces).
  - Must generate a cryptographically random 256-bit session token (`crypto.randomBytes(32).toString('hex')`).
  - Must reject missing/invalid `Authorization: Bearer <token>` headers with `401 Unauthorized`.
  - Must restrict CORS to the local dashboard origin only (`http://127.0.0.1:<port>` / `http://localhost:<port>`).
  - Must not expose arbitrary shell execution endpoints or unrestricted filesystem read/write routes.

---

## 3. Safe Project File Handling

The Project Awareness scanner (`src/context/`) operates strictly **read-only** with a hard allowlist/denylist:

- **Allowed reads:** `package.json` (`name`, `scripts`, dependency key names only — not private registry tokens), `tsconfig.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, top-level directory names, and headings/key lines of `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `.agents/rules/*.md`.
- **Hard denylist (never read or cache):** `.env`, `.env.*`, `*.pem`, `*.key`, `*.pfx`, `.npmrc`, `.pypirc`, `credentials*`, `secrets*`, `id_rsa*`, `.git/config`, `node_modules/`, build outputs, and binary files.
- **No symlink escape:** Resolve paths and refuse to read outside the detected repository root.

---

## 4. Prompt & Config Injection Safety

- **Never execute prompt text:** Raw user prompts are treated strictly as untrusted data strings. Never pass prompt text to `eval`, `Function`, or shell command strings.
- **Safe installer merges:** CLI installers parse JSON configs, create timestamped backups before editing, merge only Slop Prompter's own entry, and respect platform trust models (e.g., Codex `/hooks` cryptographic hash approval).
- **Respect platform defenses:** Claude Code output uses factual phrasing per official docs to avoid triggering prompt-injection defenses.

---

## 5. Privacy & Logging Controls

- **Default logging:** `logEnhancements: false` (opt-in only).
- **When enabled:** Store metadata only by default (timestamp, platform, depth, status, duration, Slop Score, truncated reason). Raw prompt text is stored **only** if `logRawPrompts: true` is explicitly enabled by the user.
- **Retention & purge:** Capped ring buffer (`maxLogEntries: 50`), instant wipe via `slop-prompter logs clear` or Dashboard **Privacy & Storage**.
