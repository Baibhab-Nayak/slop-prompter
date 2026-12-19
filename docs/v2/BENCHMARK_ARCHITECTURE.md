# Slop Prompter Benchmark V2 — Architecture

The **Slop Prompter Benchmark V2** (`src/benchmark/`, `src/shared/benchmarkProtocol.ts`, `src/ui/components/BenchmarkPage.tsx`) lives alongside — and strictly separate from — V1 (`benchmark/`).

---

## Core Components

| Module | Path | Responsibility |
| :--- | :--- | :--- |
| **Contracts** | `src/shared/benchmarkProtocol.ts` | Defines tasks, metric weights, equivalence contracts, trial records, platform capabilities, and aggregate comparisons. |
| **24-Task Suite** | `src/benchmark/suite.ts` | 24 benchmark tasks across 12 engineering categories with explicit requirement checklists and protected file rules. |
| **Scoring Engine** | `src/benchmark/scoring.ts` | Deterministic weighted 0–100 scorer, exact absolute/relative improvement math, trial standard deviation, and equivalence guard. |
| **Evaluator & Prep** | `src/benchmark/evaluator.ts` | Runs prompts through real Antigravity, Claude Code, and Codex adapters (`preparePlatformTaskPairs`) and verifies outputs objectively (`evaluateScenarioObservation`). |
| **Platform Capabilities** | `src/benchmark/platformCapabilities.ts` | Reports CLI detection (`agy`, `claude`, `codex`) and documents each integration's actual hook and benchmark execution capabilities. |
| **Storage & Export** | `src/benchmark/storage.ts`, `src/benchmark/exporter.ts` | Persists runs atomically in `~/.slop-prompter/benchmark-runs.json` and builds redacted **PDF**, **JSON**, and **CSV** shareable reports. |
| **HTTP Routes** | `src/runtime/server.ts` | Exposes `/v2/benchmark/suite`, `/v2/benchmark/prepare`, `/v2/benchmark/runs`, and `/v2/benchmark/export`. |
| **First-Class Dashboard** | `src/ui/components/BenchmarkPage.tsx` | Primary top-level view showcasing Before/After comparisons, platform comparisons, runner workflow, history, and exports. |
