# Slop Prompter V2 — Local Runtime Startup, Shutdown & Developer Guide

## Overview

The V2 shared local runtime (`src/runtime/`) wraps the deterministic V1 Slop Prompter engine (`src/engine/`) with centralized configuration, validation, session/duplicate protection, context resolution, timeout protection, optional local logging, and a loopback-only HTTP interface (`127.0.0.1`).

---

## Building & Starting the Runtime

```bash
# Bundle the Node.js local runtime (writes dist-runtime/slop-prompter-runtime.mjs)
npm run build:runtime

# Start the local runtime on 127.0.0.1:4318
npm run runtime:start
```

On startup:
- Binds **strictly to `127.0.0.1`** (default port `4318`, override via `--port <port>` or `SLOP_PROMPTER_PORT`).
- Generates a random 256-bit Bearer authentication token and writes connection metadata to `~/.slop-prompter/runtime.json` (owner-only permissions where supported by OS).
- Prints the local URL and state file path to stdout.

## Stopping Gracefully

Press `Ctrl+C` (`SIGINT`) or send `SIGTERM`. The server closes active connections (`closeAllConnections()` + `server.close()`), deletes `~/.slop-prompter/runtime.json`, and exits `0`.

---

## Programmatic Usage (In-Process or Embedded HTTP)

Platform adapters and tests can use either:

1. **In-process runtime (`SlopPrompterRuntime`):**
   ```ts
   import { SlopPrompterRuntime } from './src/runtime';

   const runtime = new SlopPrompterRuntime();
   const { httpStatus, response } = await runtime.enhance({
     platform: 'claude-code',
     prompt: 'fix auth bug without changing db schema',
     sessionId: 'sess-123',
   });
   ```

2. **Loopback HTTP Server (`SlopPrompterRuntimeServer`):**
   ```ts
   import { SlopPrompterRuntimeServer } from './src/runtime';

   const server = new SlopPrompterRuntimeServer({ port: 0 });
   const { url } = await server.start();
   const token = server.getAuthToken();
   // POST ${url}/v2/enhance with Authorization: Bearer ${token}
   await server.stop();
   ```

---

## Configuration Files

- **Global:** `~/.slop-prompter/config.json`
- **Project-specific override:** `<projectRoot>/.slop-prompter.json`
- **Precedence:** Built-in safe defaults → Global config → Project config → Per-request runtime options (note: `server.host` is always forced to `'127.0.0.1'`).

---

## Error Handling & Fail-Safe Guarantees

- **Validation (`400`):** Empty prompts, unsupported `protocolVersion`, invalid platform characters, oversized prompts, or malformed JSON return a structured `RuntimeErrorInfo` response (`VALIDATION_ERROR` / `MALFORMED_JSON`).
- **Unauthorized (`401`):** Missing or invalid Bearer tokens are rejected on `/v2/status`, `/v2/config`, `/v2/toggle`, `/v2/history`, `/v2/logs`, and `/v2/enhance`. `/v2/health` exposes non-sensitive liveness metadata only.
- **Timeout (`504`):** Exceeding `requestTimeoutMs` (default `1500 ms`) aborts enhancement waiting and returns `status: "fallback"` with `error.code = "TIMEOUT"` so callers can let the coding agent continue uninterrupted.
- **Duplicate Protection:** Repeated identical `(platform, sessionId, enhancementMode, normalizedPrompt)` or `idempotencyKey` requests within `dedupeWindowMs` return `status: "skipped"`, `skipReason: "duplicate_request"`, and `metadata.duplicateDetected: true`.
