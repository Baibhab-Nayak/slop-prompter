# Slop Prompter V2 — Monitoring & Health Architecture

All transparency and monitoring components execute strictly inside the local loopback runtime (`127.0.0.1`) with zero external network calls.

---

## Component Overview

| Module | File | Responsibility |
| :--- | :--- | :--- |
| **Protocol Contracts** | `src/shared/runtimeProtocol.ts` | Defines `PromptProcessingRecord`, `IntegrationHealthRecord`, `RuntimeStatsSnapshot`, and `RedactedDiagnosticReport`. |
| **Transparency Builder** | `src/runtime/transparencyBuilder.ts` | Builds factual decision explanations, Slop Score breakdowns, delivery status metadata, and secret redaction helpers. |
| **Session & Activity Store** | `src/runtime/sessionManager.ts` | Tracks live `activeRequests`, durations, errors, platform telemetry, and privacy-gated `activityRecords`. |
| **Health & Diagnostics Monitor** | `src/runtime/healthMonitor.ts` | Evaluates integration health definitions and executes live adapter↔runtime verification probes & diagnostic suites. |
| **Loopback API** | `src/runtime/server.ts` | Exposes `/v2/metrics`, `/v2/health/integrations`, `/v2/activity*`, `/v2/delivery`, and `/v2/diagnostics/run`. |
| **Monitoring UI** | `src/ui/components/MonitoringModal.tsx` | 6-tab dashboard (`Overview`, `Recent Activity`, `Prompt Analysis`, `Integration Health`, `Runtime Stats`, `Diagnostics`). |

---

## Integration Health Status Definitions

An integration is **never** marked healthy solely because its process or config files exist. `collectIntegrationHealth()` evaluates:

1. **`disabled`**: Master `enabled`, global `autoEnhance`, or platform `enabled`/`autoEnhance` is `false`.
2. **`unsupported`**: Compiled adapter `.mjs` hook bundle is missing or platform capabilities prohibit context injection.
3. **`disconnected`**: Hook files are not installed or the loopback runtime is unreachable.
4. **`degraded`**: Installed and connected, but `consecutiveFailures > 0`, configuration warnings exist, or the communication probe failed.
5. **`healthy`**: Installed, enabled, connected, valid configuration, zero consecutive failures, **and** verified adapter↔runtime communication (via recorded success or `probe=true` verification).
6. **`unknown`**: Installed, enabled, and connected, awaiting first real enhancement or manual communication verification.
