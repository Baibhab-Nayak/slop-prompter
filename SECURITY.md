# Security & Privacy Policy

## Local-First Architecture

Slop Prompter runs **100% locally in your browser**:

- **Zero external AI API calls:** Prompts never leave your device.
- **Zero telemetry or analytics:** No tracking scripts, cookies, or usage beacons are included.
- **Zero API keys or accounts:** No credentials are stored or transmitted.
- **Browser `localStorage` only:** Prompt history, user preferences, and custom presets are stored locally under versioned keys (`slop_prompter.*`). Note that browser `localStorage` is readable by scripts running in the same origin and by browser extensions with site access; you can clear all stored data anytime from **Settings → Privacy & Storage**.

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `1.0.x` | Yes |

## Reporting a Vulnerability

If you discover a security issue (for example, DOM injection / XSS in prompt rendering, markdown/text export escaping issues, or unsafe dependency behaviour):

1. **Do not** open a public GitHub issue with exploit details.
2. Report the issue privately using **GitHub Security Advisories** ("Report a vulnerability" under the repository's **Security** tab), or contact the repository maintainers directly.
3. Include clear reproduction steps, affected component/file paths, and potential impact.

We will acknowledge reports promptly and work on a fix before public disclosure.
