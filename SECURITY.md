# Security & Privacy Policy

## Local-First Architecture

Slop Prompter V1 and V2 run **100% locally**:

- **Zero external AI API calls:** Prompts never leave your device.
- **Zero telemetry or analytics:** No tracking scripts, cookies, or usage beacons are included (`logging.telemetryEnabled` is locked `false`).
- **Loopback-Only Runtime (V2):** The local runtime binds exclusively to `127.0.0.1`, validates `Host` and `Origin` headers against loopback addresses (blocking DNS rebinding), and requires a Bearer token on control/enhancement endpoints.
- **Secret Redaction:** Error logs, diagnostic reports, activity exports, and benchmark exports scrub keys/tokens (`token`, `secret`, `password`, `apiKey`, `Bearer ...`, `sk-...`, etc.).
- **Local Storage:** V1 uses browser `localStorage` (`slop_prompter.*`); V2 stores config, manifest, and benchmark runs under `~/.slop-prompter/` (`0600`/`0700` file permissions where supported). You can clear stored data anytime from **Settings** or **Control Center → Privacy & Data**.

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.0.x` (`v2-development`) | Yes |
| `1.0.x` (`main`) | Yes |

## Reporting a Vulnerability

If you discover a security issue (for example, DOM injection / XSS in prompt rendering, markdown/text export escaping issues, or unsafe dependency behaviour):

1. **Do not** open a public GitHub issue with exploit details.
2. Report the issue privately using **GitHub Security Advisories** ("Report a vulnerability" under the repository's **Security** tab), or contact the repository maintainers directly.
3. Include clear reproduction steps, affected component/file paths, and potential impact.

We will acknowledge reports promptly and work on a fix before public disclosure.
