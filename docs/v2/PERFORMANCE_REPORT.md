# Slop Prompter V2 — Performance Report

**Measurement Date:** 2026-12-19  
**Environment:** Windows (`win32`), Vitest v5.1.2, local loopback `127.0.0.1`  
**Source:** Measured directly in `tests/security/hardeningAndReliability.test.ts` (zero fabricated values).

---

## Measured Metrics

| Metric | Measured Value | Target / Budget | Result |
| :--- | ---: | ---: | :--- |
| Loopback HTTP server startup | **1.26 ms** | < 1500 ms | Pass |
| 20 concurrent HTTP `/v2/enhance` requests (total batch) | **77.13 ms** (~3.86 ms/req) | — | Pass |
| 50 sequential in-process enhancements (average) | **0.80 ms / prompt** | < 100 ms | Pass |
| Process RSS (test harness + active runtime) | **90.0 MB** | — | Pass |
| Process heap used | **25.1 MB** | — | Pass |

## Optimizations Verified
- **Bounded Project Awareness Cache:** `ProjectAwarenessScanner` caches scan results keyed by `${resolvedRoot}::${optsKey}` and clears immediately on config updates.
- **Session Map Bounds:** `SessionManager.touchSession()` prunes stale sessions automatically when `sessions.size > 512`.
- **ReDoS Guard:** `runtimeCore.ts` skips `ignoredPatterns` entries exceeding 200 characters.
- **Low-Overhead Monitoring:** In-process counters (`activeRequests`, `completedRequests`, `failedRequests`, `averageDurationMs`) add no I/O to the hot path.
- **Note on Vite Bundle Size:** `vite build` reports a chunk-size advisory for `dist/assets/index-*.js` (~554 KB raw / ~144 KB gzipped) because V1 composer, Control Center, Monitoring, and Benchmark live in one bundle. Optional future code-splitting via `React.lazy()` can reduce initial download size further.
