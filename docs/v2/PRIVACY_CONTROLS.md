# Slop Prompter V2 — Privacy & Data Controls

Slop Prompter is built strictly for local execution.

---

## Architectural Guarantees

1. **Loopback-Only Transport:** `SlopPrompterRuntimeServer` binds exclusively to `127.0.0.1` and enforces `isLoopbackAddress()` and localhost-only CORS origin checks. Attempting to set `server.host` to any other value is ignored with a validation warning.
2. **No External Telemetry or Cloud Endpoints:** `logging.telemetryEnabled` is type-locked and normalized to `false`. Slop Prompter makes zero outbound HTTP requests.
3. **Secret-Safe Exports:** `exportCleanRuntimeConfig()` and `stripSensitiveFields()` strip any keys matching `/token|secret|password|apikey|api_key|credential/i` before exporting or previewing JSON.
4. **Secret-Safe Project Scanning:** `ProjectAwarenessScanner` skips `.env*`, private keys (`*.pem`, `*.key`), credential files, and `excludedFiles` configured in `projectAwareness`.

---

## User Controls in Control Center → Privacy & Data

- **Local Session History (`logging.localHistoryEnabled`):** Turn off to stop recording runtime prompt history while keeping automatic prompt enhancement active.
- **Raw Prompt Previews (`logging.logRawPrompts`):** Default `false`. When disabled, runtime history records only timestamps, platform, task category, intensity, duration, and character count—never raw prompt text.
- **History Retention (`logging.historyRetentionDays`):** Set `0` for current-session unlimited, or a positive day count (`1–365`) to automatically prune older entries.
- **Excluded Project Paths (`exclusions.excludedPaths`):** Add folder prefixes or repo paths where Slop Prompter must skip all automatic prompt processing (`skipReason: 'excluded_pattern'`).
- **Ignored Regex Patterns (`exclusions.ignoredPatterns`):** Skip enhancement when a prompt matches custom regex patterns.
- **Clear Runtime History:** Immediately clears in-memory runtime history and the idempotency/deduplication cache.
