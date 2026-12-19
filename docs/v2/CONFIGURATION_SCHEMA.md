# Slop Prompter V2 — Configuration Schema Reference (`schemaVersion: 2`)

All runtime and Control Center settings conform to `RuntimeConfigV2` (`src/config/types.ts`).

---

## Top-Level Fields

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `schemaVersion` | `2` | `2` | Schema version (V1 configs auto-migrate on read) |
| `enabled` | `boolean` | `true` | Master kill switch across all integrations |
| `autoEnhance` | `boolean` | `true` | Global automatic prompt enhancement switch |
| `defaultIntensity` | `'auto' \| 'minimal' \| 'focused' \| 'quick' \| 'detailed' \| 'extreme'` | `'auto'` | Default enhancement depth |
| `defaultPersonality` | `'direct' \| 'professional' \| 'minimal_changes' \| 'extremely_detailed' \| 'aggressive_execution'` | `'direct'` | Default guidance phrasing personality |
| `requestTimeoutMs` | `number` (`>= 50`) | `1500` | Maximum local enhancement budget in milliseconds |
| `dedupeWindowMs` | `number` | `3000` | Duplicate prompt suppression window in ms |
| `maxGuidanceChars` | `number` | `2200` | Default maximum guidance character budget |

---

## `lifecycle`

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `autoStartRuntime` | `boolean` | `true` | Preference checked by lifecycle/installer scripts |
| `autoStartDashboard` | `boolean` | `false` | Preference for opening the web dashboard |

*(Note: Slop Prompter does not register OS login/Registry startup entries automatically.)*

---

## `enhancement`

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `adaptiveEnabled` | `boolean` | `true` | Enables automatic adaptive depth selection |
| `ambiguityDetection` | `boolean` | `true` | Enables `needs_clarification` ambiguity checks |
| `interpretSlangAndProfanity` | `boolean` | `true` | Interprets slang/profanity contextually instead of literal pass-through |
| `injectionIntensity` | `'light' \| 'balanced' \| 'thorough'` | `'balanced'` | Controls how many assumption/recommendation bullets are injected |
| `preserveOriginalPrompt` | `boolean` | `true` | Includes explicit instruction preserving original prompt authority |

---

## `projectAwareness`

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | Enables bounded repository inspection |
| `detectInstructions` | `boolean` | `true` | Reads instruction headings (`AGENTS.md`, `CLAUDE.md`) for deduplication |
| `analyzeRelevantFiles` | `boolean` | `true` | Matches prompt keywords against non-secret repo file paths |
| `detectConventions` | `boolean` | `true` | Detects lint/formatter files (`eslint`, `prettier`, etc.) |
| `detectTestAndBuild` | `boolean` | `true` | Reads test/build/typecheck scripts from project manifests |
| `maxRelevantFiles` | `number` (`1–25`) | `8` | Upper bound on matched relevant files |
| `excludedDirs` | `string[]` | `['node_modules', '.git', 'dist', ...]` | Directories skipped by the scanner |
| `excludedFiles` | `string[]` | `['.env', '*.pem', '*.key', ...]` | Files never read by the scanner |

---

## `platforms.<platformId>`

Keys: `antigravity`, `claude-code`, `codex`.

| Key | Type | Description |
| :--- | :--- | :--- |
| `enabled` | `boolean` | Enables/disables the integration independently |
| `autoEnhance` | `boolean` | Per-platform automatic hook enhancement toggle |
| `defaultIntensity` | `AdaptiveEnhancementMode` (optional) | Overrides global `defaultIntensity` for this platform only |
| `defaultPersonality` | `PersonalityMode` (optional) | Overrides global `defaultPersonality` for this platform only |
| `maxGuidanceChars` | `number` | Platform character cap |
| `capabilities` | `PlatformCapabilitiesDescriptor` | Read-only capability profile used by adapters |

---

## `preferences` (Don't Break My Shit 2.0 + Project Guidance)

- `dontBreakMyShit`: `boolean` (default `true`)
- `brutalMode`: `boolean` (default `false`)
- `zeroContextMode`: `boolean` (default `false`)
- `preferMinimalChanges`: `boolean` (default `false`)
- `avoidUnrelatedEdits`: `boolean` (default `true`)
- `avoidUnrelatedRefactoring`: `boolean` (default `true`)
- `preserveExistingFunctionality`: `boolean` (default `true`)
- `preserveExistingArchitecture`: `boolean` (default `true`)
- `explainBeforeDeletingFiles`: `boolean` (default `true`)
- `avoidUnnecessaryDependencies`: `boolean` (default `true`)
- `preserveBackwardCompatibility`: `boolean` (default `true`)
- `followExistingConventions`: `boolean` (default `true`)
- `runRelevantTests`: `boolean` (default `true`)
- `protectedPaths`: `string[]`
- `preferredLanguages`: `string[]`
- `customGuidelines`: `string[]`

---

## `server`, `exclusions`, and `logging`

- `server.host`: Locked to `'127.0.0.1'` (non-loopback values are rejected/ignored)
- `server.port`: `1024–65535` (default `4318`)
- `server.requireAuth`: `boolean` (default `true`)
- `exclusions.skipSlashCommands`: `boolean` (default `true`)
- `exclusions.skipShortConfirmations`: `boolean` (default `true`)
- `exclusions.maxPromptLength`: `number` (default `16000`)
- `exclusions.ignoredPatterns`: `string[]`
- `exclusions.excludedPaths`: `string[]`
- `logging.enabled`: `boolean` (default `true`)
- `logging.level`: `'silent' | 'error' | 'warn' | 'info' | 'debug'` (default `'info'`)
- `logging.localHistoryEnabled`: `boolean` (default `true`)
- `logging.logRawPrompts`: `boolean` (default `false`)
- `logging.historyRetentionDays`: `number` (`0` = session unlimited)
- `logging.maxEntries`: `number` (default `50`)
- `logging.telemetryEnabled`: Locked `false`

---

## Schema V1 → V2 Automatic Migration

When `ConfigManager` loads a V1 preferences object (`schemaVersion: 1` or keys such as `defaultMode`, `defaultDontBreakMyShit`, `autoSaveHistory`), `migrateRuntimeConfig()` maps them automatically into `RuntimeConfigV2` without losing user settings.
