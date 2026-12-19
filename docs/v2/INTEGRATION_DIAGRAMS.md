# Slop Prompter V2 — Integration & Workflow Diagrams

**Status:** Architecture Diagrams (Prompt 02 — Planning Only)

---

## 1. Universal Two-Tier Local Architecture

```mermaid
flowchart TD
    subgraph Agents["AI Coding Agents"]
        AG["Google Antigravity (PreInvocation)"]
        CC["Claude Code (UserPromptSubmit)"]
        CX["OpenAI Codex (UserPromptSubmit)"]
    end

    subgraph Shims["Platform Integration Shims (integrations/)"]
        AGS["antigravity/hook-entry"]
        CCS["claude-code/hook-entry"]
        CXS["codex/hook-entry"]
    end

    subgraph Core["Local In-Process Runtime (No Daemon Required)"]
        RT["Local Runtime Router + Fail-Open Guard"]
        CFG["Config Manager (~/.slop-prompter/ + .slop-prompter.json)"]
        CTX["Project Awareness Scanner (Cached, Read-Only)"]
        ENG["Shared Engine (V1 12-Module Pipeline + V2 Policies)"]
        DED["Session Dedupe & Budget Controller"]
    end

    subgraph OptionalUI["Optional Dashboard Control Path"]
        SRV["Loopback Bridge (127.0.0.1 + Bearer Token)"]
        UI["V1/V2 React Dashboard (Fallback: localStorage)"]
    end

    AG -- "stdin JSON" --> AGS
    CC -- "stdin JSON" --> CCS
    CX -- "stdin JSON" --> CXS

    AGS -- "UniversalEnhancementRequest" --> RT
    CCS -- "UniversalEnhancementRequest" --> RT
    CXS -- "UniversalEnhancementRequest" --> RT

    RT --> CFG
    RT --> CTX
    RT --> DED
    RT --> ENG

    ENG -- "UniversalEnhancementResponse" --> AGS
    ENG -- "UniversalEnhancementResponse" --> CCS
    ENG -- "UniversalEnhancementResponse" --> CXS

    AGS -- "strict injectSteps JSON" --> AG
    CCS -- "hookSpecificOutput.additionalContext" --> CC
    CXS -- "verified Codex hook JSON" --> CX

    UI -. "HTTP + Token" .-> SRV
    SRV -. "Read/Write" .-> CFG
```

---

## 2. Automatic Prompt Enhancement Sequence (Turn Lifecycle)

```mermaid
sequenceDiagram
    participant User
    participant Agent as Coding Agent (AG / CC / Codex)
    participant Shim as Platform Hook Shim
    participant RT as Local Runtime
    participant Ctx as Project Context Cache
    participant Eng as Shared Core Engine

    User->>Agent: Submit messy instruction
    Agent->>Shim: Trigger hook (stdin JSON)
    Shim->>Shim: Parse & check invocationNum == 0 (AG)
    alt Non-initial invocation or parse error
        Shim-->>Agent: Empty valid JSON (fail-open, exit 0)
    else Initial turn prompt
        Shim->>RT: UniversalEnhancementRequest
        RT->>RT: Check kill switch, exclusions, idempotencyKey
        alt Skipped (disabled / duplicate / slash cmd)
            RT-->>Shim: status="skipped"
            Shim-->>Agent: Empty valid JSON (exit 0)
        else Needs analysis
            RT->>Ctx: Load cached ProjectContext (manifest + rule headings)
            Ctx-->>RT: ProjectContextSnapshot
            RT->>Eng: Transform + Adaptive Depth + DBMShit 2.0 + Dedupe
            Eng-->>RT: UniversalEnhancementResponse (budget-capped)
            RT-->>Shim: status="enhanced" / "needs_clarification"
            Shim-->>Agent: Platform-native context JSON (exit 0)
        end
    end
    Agent->>Agent: Execute task with original prompt + injected guidance
```

---

## 3. Fail-Open & Loop-Prevention Flow

```mermaid
flowchart LR
    A["Hook Invoked"] --> B{"Valid stdin JSON?"}
    B -- "No" --> F["Emit empty valid JSON & exit 0"]
    B -- "Yes" --> C{"Enabled & not excluded?"}
    C -- "No" --> F
    C -- "Yes" --> D{"Turn start & unseen idempotencyKey?"}
    D -- "No" --> F
    D -- "Yes" --> E{"Within 1500ms budget & no exception?"}
    E -- "No" --> F
    E -- "Yes" --> G["Emit platform-native guidance & exit 0"]
```
