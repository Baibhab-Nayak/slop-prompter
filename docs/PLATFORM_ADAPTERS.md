# Slop Prompter — Platform-Specific Prompt Adapters (Prompt 06)

Slop Prompter separates **platform-neutral intent representation (`PromptIR`)** from **environment-specific prompt formatting (`PlatformAdapter`)**. Switching platforms regenerates the output directly from `PromptIR` so original intent, constraints, injected context, and edited assumptions are never lost.

## 1. Architecture

```text
src/engine/adapters/
├── types.ts                  # PlatformAdapter, PlatformConfig, AdaptedPromptOutput
├── shared.ts                 # Shared config-driven deterministic formatter
├── registry.ts               # registerAdapter(), getAdapter(), listAdapters()
├── antigravity/
│   ├── config.ts             # Declarative Antigravity configuration
│   └── index.ts
├── claude-code/
│   ├── config.ts             # Declarative Claude Code configuration
│   └── index.ts
└── codex/
    ├── config.ts             # Declarative OpenAI Codex configuration
    └── index.ts
```

## 2. Adapter Design Decisions

### Google Antigravity (`antigravity`)
- **Environment nature**: Agentic IDE/development environment with workspace tools, planning, and verification loops.
- **Slop Prompter formatting choices**:
  - Uses `## Task Understanding & Objective`, `## Project Inspection & Context`, `## Planning & Implementation Workflow` (numbered workflow steps), and `## Verification & Reporting`.
  - Adds brief file-inspection and planning guidance for `detailed` / `extreme` or multi-goal tasks, while omitting planning overhead on simple `quick` tasks.
  - Does not assume volatile Antigravity-specific UI features or undocumented commands.

### Claude Code (`claude-code`)
- **Environment nature**: Terminal-based coding agent executing repository exploration, scoped edits, and command-line tests.
- **Slop Prompter formatting choices**:
  - Orders `## Repository Exploration & Existing Architecture` and `## Constraints & Preservation Rules` near the top ahead of `## Implementation Requirements` and `## Controlled Implementation`.
  - Encourages exploring existing repository patterns before editing, while skipping exploration boilerplate on `quick` tasks where target files are already specified.
  - Does not invent Claude Code CLI flags or slash commands.

### OpenAI Codex (`codex`)
- **Environment nature**: Repository-oriented autonomous coding environment suited to task decomposition and patch verification.
- **Slop Prompter formatting choices**:
  - Uses specification-first headings (`## Task Objective`, `## Repository Context & Relevant Files`, `## Implementation Constraints`, `## Expected Code Changes`, `## Task Decomposition & Patch Plan`, `## Testing & Verification`, `## Completion Criteria`).
  - Formats repository context as compact key-value lines (`Stack:`, `Relevant Files:`, `Target Areas:`) to keep token overhead low.
  - Does not invent Codex-specific flags or capabilities.

## 3. Conventions vs. Best Practices vs. Formatting Choices

- **General Coding-Agent Best Practices** (shared across all adapters): inspect before editing, preserve working functionality, keep diffs scoped, run relevant verification checks, and distinguish assumptions from explicit requirements.
- **Verified Environment Conventions**: agentic inspect-plan-verify workflow (Antigravity), terminal repo-exploration + controlled edits (Claude Code), and repository patch specification (Codex).
- **Slop Prompter Formatting Choices**: exact section headings, section ordering, bullet vs. numbered lists, and key-value context formatting. None of these formatting choices claim or guarantee superior model performance.

## 4. Extensibility

Additional platforms (such as Cursor, GitHub Copilot, Windsurf, or Gemini CLI) can be added by creating a `PlatformConfig` + `PlatformAdapter` and calling `registerAdapter(adapter)` from `src/engine/adapters/registry.ts`, without modifying the core 12-stage pipeline.
