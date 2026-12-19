# Slop Prompter

> **Garbage in. Great prompts out.**

**Slop Prompter** is a 100% local, deterministic prompt engineering utility that turns messy, rushed, slang-heavy, or profanity-laden instructions into structured, actionable prompts for AI coding agents.

**No LLMs. No external APIs. No API keys. No accounts.** Everything runs offline in your browser in under a millisecond.

---

## The Problem It Solves

Most developers don't write neat specifications when they're stuck or moving fast—they type things like:
- `"fix login"`
- `"don't touch the fucking backend just fix the frontend"`
- `"bro make this website look absolutely insane"`
- `"users keep getting logged out randomly every 5 minutes and i've tried everything, nothing works"`

Coding agents often misinterpret terse or emotional prompts: guessing unrequested frameworks, refactoring working code you never wanted touched, or skipping verification. **Slop Prompter** translates raw human language into clear engineering briefs while separating explicit requirements, reasonable defaults, and unresolved questions.

---

## How It Works

Instead of calling another AI model, Slop Prompter processes your text through a deterministic **12-stage local pipeline** (`src/engine/`):

1. **Normalize & Clean** — Fixes safe spacing/punctuation issues while protecting file paths, code blocks, and technical terms.
2. **Understand Slop & Context** — Interprets slang, contextual profanity, urgency, and negative boundaries (*"don't touch X"* ≠ *"burn everything down"*).
3. **Classify & Expand** — Identifies the domain across 14 categories (Web UI, Debugging, Refactoring, Performance, Robotics/Embedded, etc.) and adds relevant implementation & verification guidance.
4. **Separate Assumptions & Validate** — Flags genuine ambiguities (*"What Did You Mean?"*), surfaces editable assumptions, adapts layout for your target coding agent, and checks for contradictions before rendering.

For module-level technical details, see [docs/ENGINE_ARCHITECTURE.md](docs/ENGINE_ARCHITECTURE.md), [docs/INTENT_INTELLIGENCE.md](docs/INTENT_INTELLIGENCE.md), and [docs/PLATFORM_ADAPTERS.md](docs/PLATFORM_ADAPTERS.md).

---

## See the Difference

Real outputs generated directly by Slop Prompter's local engine (`Antigravity · Detailed` mode, unmodified from `benchmark/results/run-2026-12-19T06-59-18-030Z/`):

| Before: Raw Input | After: Enhanced Prompt (Preview) |
| :--- | :--- |
| `"don't touch the fucking backend just fix the frontend"` | **Objective:** Fix the frontend (conservative scope) · **Constraints:** Do not touch the backend · **Workflow:** Inspect failing path, apply minimal fix, verify without regressions |
| `"make my website look more professional and add animations"` | **Primary:** Improve website visual design & layout · **Secondary:** Add smooth, purposeful UI animations · **Design:** Typography, spacing, responsive layout, `prefers-reduced-motion` · **Verification:** Cross-viewport & accessibility checks |
| `"Help me build a robot."` | **Role:** Senior robotics & control systems engineer · **Requirements:** Separate mechanical, electrical, control, software layers, power budget, SI units & feedback stabilization · **Verification:** Control stability & bench/simulation checks |
| `"users keep getting logged out randomly every 5 minutes and i've tried everything, nothing works"` | **Objective:** Users keep getting logged out randomly every 5 minutes · **Ambiguity Options:** Session/Token Expiration vs. Login Validation/Middleware · **Verification:** Reproduce failing flow & run regression checks |
| `"make it better"` | **Status:** Needs clarification · **Scope:** Workspace inspection before edits · **Questions:** Target component/symptom unspecified · **What Did You Mean?:** Fix broken behaviour vs. Improve structure & usability |

<details>
<summary><strong>Expand full verbatim Before-and-After outputs (10 representative examples)</strong></summary>

#### 1. Vague Instruction (`"make it better"`)
- **What changed:** Triggered Zero-Context inspection, explicitly flagged the missing target as an unresolved question, and surfaced two selectable interpretations (*Fix Broken Behaviour* vs. *Improve Structure & Usability*).
```markdown
## Task Understanding & Objective
- Act as a senior engineering assistant. Focus on direct, actionable execution.
- Primary objective: Improve the quality, structure, and usability of the target code or interface.

## Project Inspection & Context
- Minimal technical context was provided; inspect the existing repository structure, package manifests, and conventions before implementing changes.

## Requirements
- [Explicit] Improve the quality, structure, and usability of the target code or interface
- Inspect available context and clarify missing details before executing irreversible actions.
- Break work into clear, verifiable steps.

## Constraints & Restrictions
- Preserve existing working functionality, public contracts, and project conventions.
- Avoid unnecessary rewrites, unrelated changes, or unrequested dependencies.

## Unresolved Questions
- The target component, file, or specific failure symptom is unspecified.
```

#### 2. Profanity-Heavy Restriction (`"don't touch the fucking backend just fix the frontend"`)
- **What changed:** Separated the frustration from the real requirement (`Fix the frontend`), preserved the backend restriction (`Do not modify or break backend`), and kept the scope conservative.
```markdown
## Task Understanding & Objective
- Act as a senior debugging and reliability engineer. Focus on direct, actionable execution.
- Primary objective: Fix the frontend.
- Change scope: Apply a targeted, conservative modification without expanding into unrelated refactoring.

## Constraints & Restrictions
- Do not touch the backend
- Do not modify or break backend
- Preserve existing working functionality, public contracts, and project conventions.
- Avoid unnecessary rewrites, unrelated changes, or unrequested dependencies.
```

#### 3. Frustrated Bug Report (`"users keep getting logged out randomly every 5 minutes and i've tried everything, nothing works"`)
- **What changed:** Recognized urgency without profanity, preserved the 5-minute symptom, and offered two authentication debugging paths.
```markdown
## Task Understanding & Objective
- Act as a senior debugging and reliability engineer. Focus on direct, actionable execution.
- Primary objective: Users keep getting logged out randomly every 5 minutes.

## Expected Behaviour
- Stable, predictable runtime behaviour without unexpected failures

## Unresolved Questions
- Multiple plausible interpretations exist; clarify which scope takes priority or proceed with the default assumption.
```

#### 4. Website Design Request (`"make my website look more professional and add animations"`)
- **What changed:** Split into primary visual polish + secondary animation goals, added responsive & reduced-motion criteria, and separated adjustable stack assumptions.
```markdown
## Task Understanding & Objective
- Act as a senior UI/UX engineer focused on clarity and usability. Focus on direct, actionable execution.
- Primary objective: Improve the website visual design and layout for a more professional appearance.
- Secondary objective: Add smooth, purposeful UI animations.

## Requirements
- [Explicit] Improve the website visual design and layout for a more professional appearance
- [Explicit] Add smooth, purposeful UI animations
- Establish strong visual hierarchy, consistent spacing, and readable typography.
- Keep animations subtle and hardware-accelerated, respecting reduced-motion preferences.
```

#### 5. Technical Programming Request (`"Refactor src/auth/jwt.ts to rotate refresh tokens using Redis without breaking existing Express middleware."`)
- **What changed:** Kept `src/auth/jwt.ts`, `Redis`, and `Express middleware` intact, avoided adding assumptions, and added refactor contract verification.
```markdown
## Task Understanding & Objective
- Act as a principal software engineer focused on clean architecture. Focus on direct, actionable execution.
- Primary objective: Refactor src/auth/jwt.ts to rotate refresh tokens using Redis.

## Project Inspection & Context
- Detected technical terms: redis, express.
- Identified target areas: src/auth/jwt.ts, authentication.

## Constraints & Restrictions
- Avoid breaking existing Express middleware
- Preserve existing Express middleware and avoid breaking unrelated functionality
- Explicitly protect referenced existing behaviour: existing Express middleware.
```

#### 6. Robotics Request (`"Help me build a robot."`)
- **What changed:** Expanded mechanical, electronics, power, control-loop, and safety requirements without injecting irrelevant web UI instructions.
```markdown
## Task Understanding & Objective
- Act as a senior robotics and control systems engineer. Focus on direct, actionable execution.
- Primary objective: Build a robot.

## Requirements
- [Explicit] Build a robot
- Define the overall system architecture separating mechanical, electrical, control, and software layers.
- Specify mechanical constraints (kinematics, payload, mounting, and actuator tolerances).
- Specify electronics, sensor interfaces, and power distribution/budget requirements.
- Define control system behaviour (loop frequency, coordinate frames, SI units, feedback stabilization).
```

#### 7. Multiple Explicit Restrictions (`"Update src/form.tsx without modifying the database schema, without breaking keyboard navigation, and without changing existing error styles."`)
- **What changed:** Preserved the target file and all three negative constraints inside `Constraints & Restrictions`.
```markdown
## Constraints & Restrictions
- Avoid modifying the database schema
- Avoid breaking keyboard navigation
- Avoid changing existing error styles
- Explicitly protect referenced existing behaviour: existing error styles.
```

#### 8. Already Well-Written Prompt (`"Add a reset button to src/ui/components/SlopInputPanel.tsx that clears input and restores focus to the textarea."`)
- **What changed:** Passed with `Ready` status and zero unnecessary assumptions, preserving the exact file path and focus behaviour.

#### 9. Contradictory Request (`"Make the website minimal, but add lots of animations and visual effects."`)
- **What changed:** Preserved both requests and flagged a plain-English `Needs clarification` design conflict warning instead of silently guessing.
- **Validation Warning:** `Possible design conflict: "minimal" appearance vs. "lots of animations and visual effects" may pull in opposite directions—clarify which takes priority.`

#### 10. Very Short Instruction (`"fix login"`)
- **What changed:** Expanded into root-cause debugging steps, flagged login/session ambiguity options, and added regression verification.

</details>

---

### What Slop Prompter Changes

- **Understands messy instructions:** Cleans whitespace, fixes safe typos, and structures multi-part thoughts.
- **Recognizes context behind slang and profanity:** Separates frustration or casual praise from destructive scope.
- **Identifies the actual task:** Classifies work across 14 domains (from web UI to embedded/robotics).
- **Adds relevant missing details:** Supplies edge-case, accessibility, or verification steps suited to the task.
- **Preserves important restrictions:** Enforces explicit negative boundaries (*"don't touch the backend"*) over default templates.
- **Organizes instructions into a clearer format:** Adapts section layout for Antigravity, Claude Code, or Codex.

---

### Benchmark Results

Evaluated across **105 fixed test inputs × 3 modes × 3 platforms = 945 real transformations** (`engine 1.0.0`, run `run-2026-12-19T06-59-18-030Z`):

| Metric | Result | What It Means |
| :--- | :--- | :--- |
| **Requirement Preservation** | **96.51%** | Explicit requirements survive transformation across modes and platforms |
| **Constraint Preservation** | **100.00%** | Explicit restrictions (`don't touch`, `without`, `never`) were retained in every constrained run |
| **Unnecessary Assumptions** | **0.00** on well-written inputs | Clear, specific prompts do not receive needless guesswork |
| **Duplicate Instructions** | **0.00** | Zero duplicate bullets across all 945 generated prompts |
| **Average Prompt Expansion** | **10.42 → 299.40 words** | Quick `177.23w` · Detailed `294.03w` · Extreme `426.93w` |
| **Generation Speed** | **0.52 ms** mean (`0.96 ms` p95) | Runs instantaneously in-browser with zero network calls |
| **Overall Strict Pass Rate** | **900 / 945 (95.24%)** | 45 runs failed strict lexical checks (documented transparently in the full report) |
| **Human Evaluation** | *Pending manual rating* | Rubric & template ready in `benchmark/human-evaluation/`; no scores fabricated |

---

### Visual Results

All charts below are generated directly from `benchmark/results/latest-run.json`:

![Original vs Enhanced Prompt Length by Mode](benchmark/assets/chart-prompt-length.svg)

![Requirement Preservation Rate by Category](benchmark/assets/chart-requirement-preservation.svg)

![Constraint and Requirement Preservation Across Platforms](benchmark/assets/chart-constraint-preservation.svg)

![Generation Mode Comparison](benchmark/assets/chart-mode-comparison.svg)

![Platform Adapter Comparison](benchmark/assets/chart-platform-comparison.svg)

For raw data, per-category tables, and honest failure analysis, read the **[Full Technical Benchmark Report](benchmark/README.md)** or open the local **[Benchmark Dashboard](benchmark/dashboard/index.html)**.

---

## Supported AI Coding Platforms

Slop Prompter stores your intent in a platform-neutral intermediate representation (`PromptIR`), letting you switch target platforms after generation without losing constraints or context:

- **Google Antigravity** — Structured around agentic project inspection, planning, workspace verification, and completion reporting.
- **Claude Code** — Structured around repository exploration, relevant file inspection, codebase conventions, controlled implementation, and tests.
- **OpenAI Codex** — Compact repository-oriented layout emphasizing clear task objectives, target files, tight code-change boundaries, and verification checks.

---

## Available Modes & Features

- **Generation Modes:**
  - **Quick** — Concise, direct, ready-to-paste instructions.
  - **Detailed** — Expanded functional/design requirements, workflow steps, and verification criteria.
  - **Extreme** — Comprehensive engineering brief with architecture, non-functional requirements, error handling, and strict acceptance checks.
- **5 Instruction Personalities:** `Professional`, `Direct`, `Extremely Detailed`, `Aggressive Execution`, and `Minimal Changes`.
- **Safeguard Toggles:**
  - **Don't Break My Shit** — Forces codebase inspection, convention adherence, regression checks, and non-destructive changes.
  - **Brutal Mode** — Interprets intense/emphatic language into higher engineering standards without discarding preservation rules.
  - **Zero-Context Mode** — Produces a structured starting prompt with explicit inspect-first defaults when minimal context is given.
- **Workflow & Utility Features:**
  - **Slop Score (0–100):** Heuristic measure of vagueness and missing structure (*not* a scientific claim).
  - **What Did You Mean?:** Detects ambiguous inputs (e.g. `"fix login"`, `"make it faster"`) and lets you pick an interpretation cleanly.
  - **Adaptive Iteration & Prompt Repair:** Refine generated prompts (*more detailed*, *shorter*, *focus on performance*, *keep existing architecture*) or repair broken prompts pasted from elsewhere.
  - **Context Injection, Presets, History & Export:** Inject stack/files/constraints manually, save custom presets alongside built-in templates, search/filter local history, and export clean **TXT** or **Markdown** files.

---

## Installation & Running Locally

### Prerequisites
- **Node.js** 18+ (verified on Node `24.19.0`)
- **npm** 9+ (verified on npm `11.17.0`)

### Install & Start

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/slop-prompter.git
cd slop-prompter

# 2. Install dependencies
npm install

# 3. Start the local development server
npm run dev
```

### Other Commands

```bash
# Run all unit & integration tests (Vitest)
npm test

# Type-check with TypeScript
npm run typecheck

# Build for production & preview locally
npm run build
npm run preview

# Re-run the 945-case benchmark and regenerate SVG charts
npm run benchmark
```

---

## Limitations

Slop Prompter is intentionally transparent about what deterministic rules can and cannot do:

- **Not full semantic understanding:** Novel phrasings, domain-specific abbreviations not yet in dictionaries, or complex multi-sentence prose may still require manual editing or review.
- **Heuristic scoring:** The Slop Score (`0–100`) and quality status (`Ready`, `Ready with warnings`, `Needs clarification`) are transparent rule-based indicators, not AI evaluations.
- **Lexical boundary edge cases:** Some subtle contradictions or uncaptured abbreviations (like `"devs"` → `"developers"`) remain documented in [benchmark/README.md](benchmark/README.md).
- **Local browser storage:** History, preferences, and custom presets are saved in `localStorage` on your device (`Settings → Privacy & Storage` lets you inspect usage or wipe all stored data anytime).

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md) before opening a pull request.

See [CHANGELOG.md](CHANGELOG.md) for release notes.

## License

Released under the [MIT License](LICENSE).
