# Slop Prompter V2 — Known Limitations

1. **No Live Multi-Turn External CLI Verification in Sandbox:** Integration tests exercise real compiled `.mjs` hook bundles, serializers, and loopback HTTP communication using mocked stdin payloads and temporary directories, not live authenticated `agy`, `claude`, or `codex` CLI sessions.
2. **Supplementary Context Only:** None of the three target platforms currently allow third-party hooks to rewrite the user's original prompt verbatim; Slop Prompter injects supplementary guidance separately.
3. **In-Process Hook Visibility:** When hooks execute in-process without a running loopback daemon (`runtime.json`), their processing records remain scoped to that single hook process rather than appearing in the dashboard's session activity list.
4. **User-Assisted Benchmark Execution:** Because no external LLM API wrapper is required or bundled, Condition A vs Condition B coding-agent execution runs via the user-assisted controlled workflow (`user_assisted_controlled`) and objective verifier. No live fleet-wide improvement percentage is published until real controlled runs are recorded.
5. **macOS & Linux Host Testing Pending:** Verified on Windows (`win32`) only; POSIX hosts should be verified prior to advertising full cross-OS guarantees.
6. **Offline `npm audit` Pending:** Dependency vulnerability scanning against the live npm registry was not performed inside this offline sandbox.
7. **Bundle Size Notice:** Vite warns that the single production JS chunk is ~554 KB raw (~144 KB gzipped); lazy-loading Benchmark/Control Center/Monitoring modals is an optional future optimization.
8. **OS Login Auto-Start:** Slop Prompter intentionally does not write Windows Registry / LaunchAgent / systemd entries automatically; users start the daemon explicitly via `npm run slop -- start`.
