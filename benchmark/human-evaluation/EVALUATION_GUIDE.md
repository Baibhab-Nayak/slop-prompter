# Human Evaluation Guide — Slop Prompter

Automated metrics measure structural consistency, word counts, and lexical preservation, but they cannot judge whether a generated prompt feels natural, practical, and genuinely helpful to a human developer.

**Important:** Human evaluation scores are strictly separate from automated benchmark metrics. Never interpolate, estimate, or fabricate human ratings.

## 1. Rating Criteria (1–5 Scale)

Rate each generated prompt independently on the following six dimensions:

1. **Intent Preservation (1–5)**
   - `1`: Misunderstands or alters the user's actual objective.
   - `3`: Captures the main goal but drops nuance or secondary details.
   - `5`: Preserves primary intent, secondary goals, and boundaries accurately.
2. **Clarity (1–5)**
   - `1`: Confusing, disorganized, or ambiguous prose.
   - `3`: Understandable with minor re-reading.
   - `5`: Immediately scannable, unambiguous, and clean.
3. **Actionability (1–5)**
   - `1`: Too vague for a coding agent to act upon.
   - `3`: Actionable after making extra guesses.
   - `5`: Ready for an AI coding agent to execute and verify directly.
4. **Relevance (1–5)**
   - `1`: Includes off-topic rules or domain boilerplate.
   - `3`: Mostly relevant with minor generic filler.
   - `5`: Every section and bullet clearly belongs to the task.
5. **Completeness (1–5)**
   - `1`: Missing critical requirements, constraints, or verification.
   - `3`: Covers core task with minor omissions.
   - `5`: Covers requirements, constraints, assumptions, and verification cleanly.
6. **Unnecessary Verbosity (1–5, where 5 = ideal conciseness / minimal bloat)**
   - `1`: Heavily padded or repetitive without adding useful guidance.
   - `3`: Acceptable length with some avoidable boilerplate.
   - `5`: Appropriately concise for the selected mode (`quick`, `detailed`, or `extreme`).

## 2. How to Record Ratings

1. Run `npm run benchmark` to generate outputs in `benchmark/results/latest-run.json`.
2. Open `benchmark/human-evaluation/evaluation-template.csv`.
3. Inspect the actual `generatedPrompt` for each listed `case_id`, `platform`, and `mode`.
4. Fill in integer scores (`1` to `5`), evaluator identifier, and short notes. Leave unrated rows blank (`""`).
