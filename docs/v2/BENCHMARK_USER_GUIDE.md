# Slop Prompter Benchmark V2 — User Guide

## 1. Opening the Benchmark Dashboard
1. Start the local runtime (`npm run slop -- start`) and web dashboard (`npm run dev`).
2. Click **Benchmark** in the top navigation bar (or **Open Benchmark →** from the Composer callout).
3. Connect to `http://127.0.0.1:4318` using your Bearer token from `~/.slop-prompter/runtime.token`.

## 2. Running a Controlled Comparison
1. Choose your target platform (**Google Antigravity**, **Claude Code**, or **OpenAI Codex**).
2. Choose a single category (e.g., *Bug Fixing*, *Security Tasks*, *Minimal-Change Tasks*) or **Complete Suite (24 tasks · 12 categories)**.
3. Click **Prepare A/B Tasks & Record Run** — Slop Prompter invokes the platform's real adapter to produce exact Condition A (raw prompt) and Condition B (raw prompt + supplementary guidance) pairs.
4. Enter identical **Model**, **Model Configuration**, and **Starting Project Snapshot** values for A and B.
5. Run both conditions cleanly against identical starting repository states, enter observed test counts, changed files, and output notes (or mark `failed`/`incomplete` if an agent fails), and click **Evaluate & Persist Run**.

## 3. Exporting Shareable Reports
1. Select any saved run in **Benchmark History**.
2. Leave **Include prompts/diffs** **unchecked** (default) when sharing publicly on GitHub or social media — prompts, code diffs, and credentials are scrubbed automatically via `sanitizeBenchmarkRunForExport()`.
3. Click **PDF**, **CSV**, or **JSON** to download your shareable benchmark report.
