# Slop Prompter V2 — Privacy, Secret Redaction & Operational Logging

Transparency and privacy are strictly separated inside Slop Prompter V2:

---

## 1. Operational Logs vs Prompt History

- **Operational Logs (`RuntimeLogger`, `GET /v2/logs`):** Record lifecycle events (`config_updated`, `enhance_completed`, `validation_failed`, error codes, platform ID, timing). Raw prompt text is **never** written to operational logs.
- **Prompt Processing History (`SessionManager`, `GET /v2/activity`):** Governed strictly by `logging.localHistoryEnabled`, `logging.logRawPrompts`, `logging.historyRetentionDays`, and `exclusions.excludedPaths`.

---

## 2. Secret Redaction Guarantees

Both `redactTextSecrets()` and `redactObjectSecrets()` (`src/runtime/transparencyBuilder.ts`) scrub sensitive credentials automatically from operational error records, recent error summaries, activity exports, and diagnostic reports:

- Keys matching `/token|secret|password|passwd|apikey|api_key|credential|authorization|auth_header|private_key/i` are replaced with `'[REDACTED]'`.
- Bearer headers (`Bearer <token>`), `sk-...`, `gh[pousr]_...`, Google `AIza...`, and key/value strings (`API_KEY=...`, `TOKEN=...`, `PASSWORD=...`) are masked in-place before storage or export.

---

## 3. Zero External Telemetry

- All endpoints bind exclusively to `127.0.0.1` (`server.host` cannot be overridden).
- CORS permits only `http://127.0.0.1:*` and `http://localhost:*`.
- `logging.telemetryEnabled` is hard-locked to `false`.
