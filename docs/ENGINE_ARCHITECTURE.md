# Slop Prompter — Core Engine Architecture

The Slop Prompter core engine (`src/engine/`) is a 100% local, deterministic, rule-based prompt engineering pipeline. It runs entirely in memory without LLMs, external AI APIs, or network calls.

## 1. Processing Pipeline

Every call to `slopPrompterEngine.transform(request)` executes the following deterministic stages in `src/engine/core/pipeline.ts`:

```text
USER INPUT
   │
   ▼ 00-inputValidator           Validates non-empty string, strips unsafe control chars, caps length
   ▼ 01-inputNormalizer          Preserves code/paths/URLs; fixes safe typos; normalizes punctuation
   ▼ 01b-slangRecognizer         Context-aware slang resolution (imperative vs praise vs failure)
   ▼ 01c-profanityInterpreter    Contextual profanity role (bug target, praise, preservation, creation)
   ▼ 01d-emotionalContextDetector Tone (Neutral/Excited/Frustrated/Urgent/Highly Emphatic) & Intensity
   ▼ 02-intentExtractor          Extracts primary/secondary objectives, constraints, outcomes, targets
   ▼ 03-taskClassifier           Multi-label classification across 14 task categories with confidence
   ▼ 04-contextExpander          Adds task-relevant functional, NFR, error-handling, and preservation rules
   ▼ 05-assumptionEngine         Separates explicit requirements, inferred items, assumptions, and questions
   ▼ 05b-contextualDisambiguator Surfaces non-trivial "What Did You Mean?" interpretations
   ▼ 06-instructionArchitect     Builds mode- and personality-calibrated InstructionSection[] blueprint
   ▼ 08-qualityValidator         8-point rule-based self-critique, deduplication, and conflict resolution
   ▼ 07-finalPromptComposer      Delegates rendering to selected PlatformAdapter (Antigravity / Claude Code / Codex)
   ▼ scoring/slopScore           Computes 0–100 heuristic Slop Score breakdown
```

## 2. Advanced Enhancement Capabilities (Prompt 05)

- **Task-Aware Context Expansion (`04-contextExpander.ts`)**: Separates functional requirements, non-functional requirements (responsiveness, accessibility, performance), error handling, and completion conditions, expanding only what is relevant to the detected task (e.g., portfolio/dashboard UI vs debugging vs robotics).
- **Flagship Extreme Mode & 5 Personalities (`06-instructionArchitect.ts`)**: `professional`, `direct`, `extremely_detailed`, `aggressive_execution`, and `minimal_changes` structurally reorder and calibrate sections across `quick`, `detailed`, and `extreme` modes.
- **Conflict-Aware Don't Break My Shit Mode**: Enforces inspect-first, minimal-diff, and scope-isolated preservation rules (e.g., protecting backend APIs during frontend-only edits) while avoiding contradictory restrictions when an explicit complete rewrite is requested.
- **Adaptive Iteration & Session Revision History (`src/engine/core/iterator.ts`)**: Refines generated prompts (`more_detailed`, `shorter`, `focus_design`, `focus_performance`, `lock_architecture`, `add_error_handling`, `simpler_implementation`, `specific_testing`, `custom`) while preserving original intent and maintaining session revision snapshots.
- **Prompt Repair (`src/engine/core/repair.ts`)**: Diagnoses weak existing prompts across 8 axes (ambiguity, missing requirements, contradictions, duplication, missing constraints, poor hierarchy, unrealistic expectations, missing completion criteria) and reconstructs an actionable prompt.
- **Editable Assumptions & 4-Bucket Provenance (`rebuildWithAssumptions`, `AssumptionDisplay.tsx`)**: Distinguishes explicit requirements, inferred requirements, adjustable assumptions, and unresolved questions, letting users edit or remove assumptions live before copying.
- **Rule-Based Self-Critique (`08-qualityValidator.ts`)**: Deterministic 8-point validation and auto-remediation pass (not AI-powered evaluation).

## 3. Known Deterministic Limitations

- Novel domain jargon, idioms, or implicit multi-sentence references outside the rule dictionaries fall back to clause extraction, Zero-Context discovery instructions, and *What Did You Mean?* disambiguation.
- The Slop Score is a lexical/structural heuristic and not an objective or scientific quality metric.
- See [PLATFORM_ADAPTERS.md](./PLATFORM_ADAPTERS.md) for platform adapter design decisions and extension instructions.
