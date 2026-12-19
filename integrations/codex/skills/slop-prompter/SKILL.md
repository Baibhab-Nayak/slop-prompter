---
name: slop-prompter
description: Apply Slop Prompter's local preservation, scope, and verification conventions when interpreting terse or chaotic user prompts in Codex.
---

# Slop Prompter Skill for OpenAI Codex

When interpreting vague, rushed, or informal instructions from the user (especially when the `UserPromptSubmit` hook is disabled or unavailable):

1. Separate explicit constraints (e.g., `"don't touch the database"`, `"don't change anything else"`) from emotional emphasis or profanity.
2. Inspect relevant repository manifests, existing architecture, and tests before modifying code.
3. Preserve working functionality and avoid unrelated refactoring or unrequested dependencies.
4. Surface critical ambiguity cleanly instead of inventing unstated requirements.
5. Run relevant verification commands after final edits and report observed outcomes accurately.
