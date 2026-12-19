# Slop Prompter V2 — Local Activity History Guide

Slop Prompter V2 maintains an in-memory session activity log (`activityRecords`) separate from operational diagnostics (`logs`).

---

## Filtering, Inspecting & Exporting

In **Monitor → Recent Activity** (or via `/v2/activity`):
- **Filter:** Narrow records by platform (`antigravity`, `claude-code`, `codex`), status (`enhanced`, `needs_clarification`, `skipped`, `fallback`, `error`), date range (`from` / `to`), or keyword search (`q` matching prompt text, objective, guidance, or decision explanations).
- **Inspect:** Open any record in **Prompt Analysis** to review its full before/after view, provenance badges, Slop Score factors, and delivery note.
- **Delete & Clear:** Delete individual entries (`DELETE /v2/activity/:requestId`) or clear the entire session history (`DELETE /v2/activity`).
- **Export Selected:** Export checked records (or all visible records) as **JSON** (`PromptProcessingRecord[]`) or **Markdown** via `POST /v2/activity/export`.

---

## Privacy Enforcement

- When **Local Session History** (`logging.localHistoryEnabled`) is `false`, `SessionManager` retains **zero** prompt processing records.
- When **Include Raw Prompt Previews** (`logging.logRawPrompts`) is `false` (default), stored activity records redact `originalPrompt` (`originalPrompt: undefined`, `originalPromptRedacted: true`, `dataProvenance.originalPrompt: 'unavailable'`).
- Retention pruning (`logging.historyRetentionDays`) removes expired records automatically on completion and configuration updates.
