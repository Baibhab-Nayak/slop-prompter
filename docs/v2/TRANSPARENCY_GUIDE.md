# Slop Prompter V2 — Transparency Guide

Slop Prompter V2 exposes every analysis decision, constraint, project-context signal, Slop Score breakdown, and delivery result so you never have to blindly trust what gets injected into your coding agent.

---

## Opening the Monitoring Dashboard

1. Start the local runtime (`npm run slop -- start`) and open the dashboard (`npm run dev`).
2. Click **Monitor** in the top navigation bar.
3. Connect to `http://127.0.0.1:4318` using your local Bearer token (`~/.slop-prompter/runtime.token`).

---

## What Each Processing Record Captures (`PromptProcessingRecord`)

- **Data Provenance (`Received` / `Inferred` / `Unavailable`):** Distinguishes what came directly from the caller (`originalPrompt`, `sessionId`, `projectContext`, `delivery`) versus what the engine inferred (`detectedIntent`, `detectedConstraints`, `detectedAmbiguities`). Missing data is never fabricated.
- **Before-and-After Comparison:** Shows the exact **Original Prompt** (when permitted by privacy settings) separately from **Enhanced Guidance**. Because Antigravity, Claude Code, and Codex inject supplementary context rather than replacing user messages, the UI explicitly labels injected output as `Supplementary context injection — original prompt NOT replaced`.
- **Decision Explanations (`decisionExplanations`):** Real deterministic explanations emitted directly from `EnhancementCoordinator`, `AdaptiveDecision`, `PreservationPolicy`, and `ProjectAwarenessScanner` (for example, why unrelated refactoring was suppressed or why enhancement stayed minimal).
- **Slop Score Transparency (`slopScoreTransparency`):** Breaks the heuristic 0–100 indicator into its 5 additive factors (`vaguenessPenalty`, `slangDensity`, `profanityIntensity`, `missingContextPenalty`, `structuralDeficit`), problems detected, improvements added, and a clear explanation noting it is a heuristic indicator—not an objective intelligence score.
- **Delivery Status:** Reports actual delivery outcome (`delivered`, `rejected`, `skipped`, `timed_out`, `unsupported`, or `not_attempted`).
