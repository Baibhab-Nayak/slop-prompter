# Slop Prompter V2 — Project-Specific Preferences (`.slop-prompter.json`)

Each repository can carry an optional `.slop-prompter.json` file at its root directory to override Slop Prompter behavior solely within that project.

---

## Example `.slop-prompter.json`

```json
{
  "defaultIntensity": "detailed",
  "defaultPersonality": "minimal_changes",
  "preferences": {
    "preferMinimalChanges": true,
    "avoidUnnecessaryDependencies": true,
    "followExistingConventions": true,
    "runRelevantTests": true,
    "explainBeforeDeletingFiles": true,
    "preserveExistingArchitecture": true,
    "preserveExistingFunctionality": true,
    "preferredLanguages": ["C++"],
    "customGuidelines": [
      "Prefer C++20 RAII smart pointers over raw new/delete",
      "Do not modify public C ABI headers without updating tests"
    ],
    "protectedPaths": ["third_party", "cmake"]
  }
}
```

---

## Isolation & Precedence Rules

1. **Strict Project Isolation:** Settings in `<projectA>/.slop-prompter.json` are loaded only when requests include `projectRoot` inside `projectA`. Unrelated repositories fall back cleanly to global defaults.
2. **Global Defaults Remain Intact:** Editing project preferences never writes back to `~/.slop-prompter/config.json`.
3. **Explicit Prompt Override:** If the user explicitly asks `"Rewrite the parser from scratch"`, the current prompt instruction takes priority over stored `preferMinimalChanges` or `preserveExistingArchitecture` preferences.
4. **Validated Input:** Project files are validated via `validateRuntimeConfigInput()`. Malformed JSON files emit a non-fatal warning and fall back to safe defaults so the coding agent is never blocked.
5. **Control Center UI Editor:** Open **Control Center → Project Awareness → Project-Specific Overrides (.slop-prompter.json)** to load and edit any local repository's overrides without hand-editing JSON.
