# Slop Prompter — Intent Intelligence Engine (Prompt 04)

The Intent Intelligence layer sits between Input Normalization and Task Classification/Prompt Construction to interpret informal, slang-heavy, emotional, and profanity-containing user inputs deterministically without external LLMs.

## Processing Flow

```text
USER INPUT
   ▼ 01-inputNormalizer         Preserves code/paths; fixes safe typos
   ▼ 01b-slangRecognizer        Context-aware slang resolution (imperative vs praise vs failure)
   ▼ 01c-profanityInterpreter   Contextual profanity role (bug target, praise, preservation, creation)
   ▼ 01d-emotionalContextDetector  Tone (Neutral/Excited/Frustrated/Urgent/Highly Emphatic) & ChangeIntensity
   ▼ 02-intentExtractor         Extracts primary/secondary objectives, targets, constraints, outcomes
   ▼ 03-taskClassifier          Multi-label classification across 14 task categories
   ▼ 05b-contextualDisambiguator  Surfaces non-trivial "What Did You Mean?" interpretations
   ▼ Prompt Construction        Instruction Architect -> Quality Validator -> Final Prompt Composer
```

## Key Design Principles

1. **Contextual Slang (`src/engine/dictionaries/slang.ts`, `src/engine/modules/01b-slangRecognizer.ts`)**:
   - New slang expressions can be added directly to `CONTEXTUAL_SLANG_DICTIONARY`.
   - Meaning adapts to syntax: `"make this UI fire"` maps to a high-craft UI improvement request, whereas `"this UI is fire"` is recognized as positive praise rather than a redesign trigger.
2. **Contextual Profanity (`src/engine/dictionaries/profanity.ts`, `src/engine/modules/01c-profanityInterpreter.ts`)**:
   - Not a profanity censor: distinguishes negative dysfunction (`"THIS FUCKING BUTTON DOESN'T WORK"`), positive emphasis (`"cool as fuck"`), preservation constraints (`"don't touch the fucking backend"`), and sarcasm (`"oh great, this shit crashed again"`).
   - Profanity never automatically expands change scope into destructive rewrites.
3. **Separated Emotion & Change Intensity (`src/engine/modules/01d-emotionalContextDetector.ts`)**:
   - Separates `emotionalTone`, `frustrationLevel`, `urgencyLevel`, and `emphasisLevel` from `changeIntensity` (`conservative`, `moderate`, `broad`, `ambitious`).
   - Urgent bug complaints (`"FIX THIS SHIT NOW"`) stay localized (`conservative`) rather than expanding into unrequested refactoring.
4. **Structured `IntentAnalysis` & Non-Blocking Disambiguation**:
   - Every `TransformationResult` includes an `IntentAnalysis` summary with a rule-based reliability `confidence` score (not an AI confidence score).
   - Non-trivial ambiguities surface via `WhatDidYouMeanPanel` with an explanation and an option to continue with reasonable default assumptions.
