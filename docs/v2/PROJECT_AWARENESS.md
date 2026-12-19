# Slop Prompter V2 — Project Awareness (`src/context/projectScanner.ts`)

## 1. How It Works

`ProjectAwarenessScanner` gathers fast, read-only repository context anchored at `findProjectRoot(projectRoot)`:

1. **Root Detection:** Walks upward up to 5 parent directories looking for `.git`, `package.json`, `pyproject.toml`, `Cargo.toml`, or `go.mod` and normalizes paths via `realpathSync`.
2. **Manifest & Stack Evidence (No Guessing):**
   - Inspects `package.json` (`name`, `type`, `scripts`, dependency key names) and `tsconfig.json` (`strict` flag) to detect TypeScript/JavaScript, frameworks (`react`, `vite`, `vitest`, `tailwindcss`, `express`, etc.), and concrete verification commands (`npm test`, `npm run build`, `npm run typecheck`, `npm run lint`).
   - Detects `pyproject.toml` / `requirements.txt` (`Python`, `pytest`), `Cargo.toml` (`Rust`, `cargo test`), `go.mod` (`Go`, `go test ./...`), and `platformio.ini` / `CMakeLists.txt` (`C/C++`) only when those manifests genuinely exist.
3. **Structure & Existing Documentation:** Reads immediate root directories (`topLevelDirs`) and docs (`README.md`, `CONTRIBUTING.md`, `ARCHITECTURE.md`, `docs/`).
4. **Instruction Headings (`AGENTS.md`, `GEMINI.md`, `CLAUDE.md`):** Extracts markdown headings and concise bullets (`existingRuleHeadings`, capped at 24 items) so injected guidance does not repeat instructions the agent already loads.
5. **Targeted File Matching:** Performs a shallow breadth-first match (max depth 2, capped at 6 files) against prompt tokens.

---

## 2. Caching, Performance & Security

- **Cache Key:** `{ resolvedRoot, manifestMtimeMs }` with a `60,000 ms` TTL. Repeated turns hit memory (`cacheHit: true`) without re-reading manifests or scanning directories.
- **Hard Secret & Noise Exclusions:** Always skips `.env`, `.env.*`, `*.pem`, `*.key`, `*.pfx`, `*.p12`, `credentials*`, `secrets*`, `.npmrc`, `.pypirc`, `id_rsa*`, `node_modules/`, `.git/`, `dist/`, `dist-runtime/`, `build/`, `target/`, `.venv/`, and `coverage/`.
- **Symlink Safety:** Skips symlinks during traversal and verifies manifest/instruction paths stay inside `resolvedRoot` via `realpathSync` + `relative()`.
- **No Unfounded Assumptions:** Never claims a language, framework, or test runner without file evidence.
