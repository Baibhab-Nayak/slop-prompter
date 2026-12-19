# Slop Prompter V2 — Diagnostics & Troubleshooting Guide

The Diagnostics system (`POST /v2/diagnostics/run` and **Monitor → Diagnostics**) verifies that your local Slop Prompter setup, runtime, and platform adapters actually work together.

---

## Checks Performed

1. **Loopback Runtime Connectivity (`connectivity`)**: Calls local `GET /v2/health` to confirm HTTP responsiveness.
2. **Configuration Validity (`configuration`)**: Loads `~/.slop-prompter/config.json` and checks for schema/migration warnings.
3. **Dependencies & Permissions (`dependencies`)**: Verifies Node.js `>= 18` and read/write permissions on `SLOP_PROMPTER_HOME`.
4. **Loopback Port Status (`port`)**: Verifies `127.0.0.1:<port>` is bound by the runtime or available.
5. **Adapter Bundle & Live Communication (`adapter` / `communication`)**: Checks compiled `.mjs` bundles and runs isolated adapter→runtime→serializer verification probes (`build*Request` → `SlopPrompterRuntime` with history disabled → native `serialize*Output`).
6. **Recent Runtime Errors (`errors`)**: Summarizes recent runtime errors after secret redaction.

---

## Inspecting & Exporting Reports Safely

- Diagnostic reports **never** include repository source code or raw prompts.
- Every report runs through `redactObjectSecrets()` before leaving `runDiagnosticSuite()`.
- Users can click **Inspect Before Export** in the UI to review the exact JSON payload before clicking **Export JSON**.
- Reports are exported only to your local downloads folder and are **never** uploaded automatically.
