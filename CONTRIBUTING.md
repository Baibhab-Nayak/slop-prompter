# Contributing to Slop Prompter

Thank you for helping improve **Slop Prompter**.

Slop Prompter is a 100% local, deterministic prompt engineering utility. Contributions should preserve that core guarantee: **no external LLM calls, no mandatory API keys, no telemetry, and no fabricated benchmark or capability claims**.

## Development Setup

```bash
npm install
npm run build:all
npm run dev
```

## Verification Checks

Before opening a pull request, run all checks:

```bash
npm run typecheck
npm run build:all
npm test
npm run build
```

If you modify any engine module (`src/engine/`), runtime (`src/runtime/`), adapter (`src/integrations/`), or benchmark module (`src/benchmark/`), verify that existing tests pass and add regression tests in `tests/`. Do not tune engine heuristics specifically to overfit `benchmark/dataset/cases.json` or V2 `src/benchmark/suite.ts`.

## Where to Contribute

- **Slang & Profanity Dictionaries:** `src/engine/dictionaries/slang.ts`, `src/engine/dictionaries/profanity.ts`, and contextual rules in `src/engine/modules/01b-slangRecognizer.ts` and `01c-profanityInterpreter.ts`.
- **V2 Intelligence & Context Injection:** `src/engine/v2/` and `src/context/projectScanner.ts`.
- **Local Runtime, Transparency & Diagnostics:** `src/runtime/`.
- **Platform Adapters & Installers:** `src/integrations/` (`antigravity`, `claude-code`, `codex`) and `src/installer/`.
- **Benchmark V2 Suite & Scoring:** `src/benchmark/`.
- **UI & Accessibility:** Components under `src/ui/components/`.

## Pull Request Guidelines

1. Keep modules decoupled and preserve existing TypeScript interfaces.
2. Add or update unit tests in `tests/` for any bug fix or new capability.
3. Keep documentation (`README.md` and `docs/`) accurate to actual implemented behaviour.
4. Explain *why* a rule or UI change is needed in the PR description.

## Code of Conduct

All contributors are expected to follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
