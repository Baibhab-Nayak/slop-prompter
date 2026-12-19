# Contributing to Slop Prompter

Thank you for helping improve **Slop Prompter**.

Slop Prompter is a 100% local, deterministic prompt engineering utility. Contributions should preserve that core guarantee: **no external LLM calls, no mandatory API keys, no telemetry, and no fabricated benchmark or capability claims**.

## Development Setup

```bash
npm install
npm run dev
```

## Verification Checks

Before opening a pull request, run all checks:

```bash
npm run typecheck
npm test
npm run build
```

If you modify any engine module (`src/engine/`), also verify that existing tests still pass and check whether new unit tests are needed in `tests/`. Do not tune engine heuristics specifically to overfit `benchmark/dataset/cases.json`.

## Where to Contribute

- **Slang & Profanity Dictionaries:** `src/engine/dictionaries/slang.ts`, `src/engine/dictionaries/profanity.ts`, and contextual rules in `src/engine/modules/01b-slangRecognizer.ts` and `01c-profanityInterpreter.ts`.
- **Task Classification & Context Expansion:** `src/engine/modules/03-taskClassifier.ts` and `04-contextExpander.ts`.
- **Platform Adapters:** Modular adapters under `src/engine/adapters/` (e.g., future adapters following `PlatformAdapter` in `src/engine/adapters/types.ts`).
- **UI & Accessibility:** Components under `src/ui/components/`.
- **Human Evaluation:** See `benchmark/human-evaluation/EVALUATION_GUIDE.md` if you want to submit real manual prompt ratings.

## Pull Request Guidelines

1. Keep modules decoupled and preserve existing TypeScript interfaces.
2. Add or update unit tests in `tests/` for any bug fix or new capability.
3. Keep documentation (`README.md` and `docs/`) accurate to actual implemented behaviour.
4. Explain *why* a rule or UI change is needed in the PR description.

## Code of Conduct

All contributors are expected to follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
