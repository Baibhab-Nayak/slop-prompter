# Slop Prompter Benchmark V2 — Evaluation Methodology & Platform Capabilities

## Two-Condition Comparison

Every benchmark compares two scenarios executed under equivalent conditions:

- **Condition A — Without Slop Prompter:** The raw user prompt (`task.rawPrompt`) is submitted untouched with no Slop Prompter hook or guidance.
- **Condition B — With Slop Prompter:** The exact same original prompt is processed by the target platform's real Slop Prompter adapter, which delivers supplementary guidance through the platform's supported hook mechanism.

---

## Platform Capabilities & Limitations

| Platform | Integration Mechanism | Prompt Replacement | Unattended Headless A/B | Benchmark Mode |
| :--- | :--- | :--- | :--- | :--- |
| **Google Antigravity** | Native `PreInvocation` `injectSteps` | Not supported (supplements only) | Not exposed by host IDE | `user_assisted_controlled` |
| **Claude Code** | `UserPromptSubmit` `hookSpecificOutput.additionalContext` | Not supported (supplements only) | Requires live authenticated host CLI | `user_assisted_controlled` |
| **OpenAI Codex** | `UserPromptSubmit` `hookSpecificOutput.additionalContext` | Not supported (supplements only) | Requires live authenticated host CLI + `/hooks` trust | `user_assisted_controlled` |

Slop Prompter **never** simulates coding-agent completions or disguises manually entered / user-assisted runs as unattended automated results. Each run records its exact `evaluationSource` (`automated_objective`, `human_rubric`, or `hybrid`).

---

## Objective Verification Signals

Where workspace diffs, test outputs, or build status are supplied, `evaluateScenarioObservation()` automatically checks:
- Pass rate (`testsPassed / testsTotal`)
- Build and lint outcomes (`buildPassed`, `lintPassed`)
- Protected path violations (`task.protectedPaths`)
- Unrelated file modifications outside `task.expectedChangedPaths`
- Forbidden package additions (`task.forbiddenDependencies`)
- Required or forbidden code patterns (`requiredCodePatterns`, `forbiddenCodePatterns`)
