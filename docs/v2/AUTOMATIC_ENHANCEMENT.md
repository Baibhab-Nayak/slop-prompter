# Slop Prompter V2 — Automatic Enhancement Engine

**Implementation:** `src/runtime/enhancementCoordinator.ts`, `src/engine/v2/`  
**Shared Foundation:** Reuses V1's deterministic 12-module pipeline (`src/engine/`) with zero external LLM calls.

---

## 1. End-to-End Automatic Flow

For every prompt arriving via `SlopPrompterRuntime.enhance()`:

1. **Pre-Checks & Gating (`runtimeCore.ts`)**: Kill switch, Antigravity `invocationNum === 0` gating, slash commands, short confirmations, exclusion patterns, and duplicate-request idempotency checks.
2. **Project Context Resolution (`contextProvider.ts` → `ProjectAwarenessScanner`)**: Loads cached stack, scripts, top-level dirs, existing instruction headings (`AGENTS.md` / `GEMINI.md` / `CLAUDE.md`), and shallow relevant file matches without touching secrets.
3. **V1 Deterministic Analysis (`slopPrompterEngine.transform()`)**: Runs normalizer, contextual slang & profanity recognition, emotional context detector, intent extractor, multi-label task classifier (including `security` and `testing` added in Prompt 04), ambiguity disambiguator, quality validator (with Prompt 04's genuine contradiction vs. optimization trade-off rules), and heuristic Slop Score.
4. **Adaptive Enhancement (`adaptivePolicy.ts`)**: Selects **Level 1 Minimal**, **Level 2 Focused**, **Level 3 Detailed**, or **Level 4 Clarification Required** (unless overridden by user/runtime configuration).
5. **Don't Break My Shit 2.0 (`preservationPolicy.ts`)**: Elevates explicit prompt restrictions (`"don't change anything else"`, `"don't touch the database"`), enforces protected paths, and merges persistent project preferences when compatible with explicit user intent.
6. **Intelligent Context Injection (`injectionManager.ts`)**: Organizes guidance into 5 clean buckets, deduplicates against existing repo instruction files, enforces platform-specific phrasing (`factual_context` vs `structured_bullets` vs `compact_spec`), and caps output to budget.
7. **Transparent Response (`responseFormatter.ts`)**: Emits `UniversalEnhancementResponse` containing `adaptiveLevel`, `adaptiveReason`, `ambiguityClassification`, `detectedIntent`, `preservedConstraints`, `enhancedGuidance.buckets`, `assumptions`, `ambiguities`, and `warnings`.

---

## 2. Backward Compatibility

- V1 dashboard features (`Quick`, `Detailed`, `Extreme` modes, 5 Personalities, Prompt Repair, Slop Score, Prompt Comparison, History, Presets, Exports, Benchmark) remain intact via `slopPrompterEngine.transform()`.
- Only additive task categories (`security`, `testing`), noun-safe `"this design is fire"` slang parsing, and genuine contradiction rules were added to V1 modules.
