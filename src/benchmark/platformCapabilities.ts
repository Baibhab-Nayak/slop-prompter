import { checkCommandOnPath } from '../installer/environment';
import type { PlatformCapabilitySummary } from '../shared/benchmarkProtocol';

export function detectBenchmarkPlatformCapabilities(): PlatformCapabilitySummary[] {
  const agyDetected = checkCommandOnPath('agy');
  const claudeDetected = checkCommandOnPath('claude');
  const codexDetected = checkCommandOnPath('codex');

  return [
    {
      platform: 'antigravity',
      displayName: 'Google Antigravity',
      cliDetected: agyDetected,
      hookMechanism: 'Native PreInvocation command hook (injectSteps)',
      supportsAutomaticPromptRewrite: false,
      supportsSupplementaryInjection: true,
      supportsUnattendedBenchmarkExecution: false,
      recommendedExecutionMode: 'user_assisted_controlled',
      limitationNote:
        'Antigravity operates as an interactive IDE agent and injects context via PreInvocation injectSteps; unattended headless A/B scoring requires user-assisted execution on matching git snapshots.',
    },
    {
      platform: 'claude-code',
      displayName: 'Claude Code',
      cliDetected: claudeDetected,
      hookMechanism: 'UserPromptSubmit hook (hookSpecificOutput.additionalContext)',
      supportsAutomaticPromptRewrite: false,
      supportsSupplementaryInjection: true,
      supportsUnattendedBenchmarkExecution: false,
      recommendedExecutionMode: 'user_assisted_controlled',
      limitationNote:
        'Claude Code injects factual additionalContext without modifying the raw user prompt. Live CLI execution requires an authenticated Claude Code session; Slop Prompter prepares A/B tasks and verifies outputs deterministically without paid API wrappers.',
    },
    {
      platform: 'codex',
      displayName: 'OpenAI Codex',
      cliDetected: codexDetected,
      hookMechanism: 'UserPromptSubmit hook (hookSpecificOutput.additionalContext) + AGENTS.md',
      supportsAutomaticPromptRewrite: false,
      supportsSupplementaryInjection: true,
      supportsUnattendedBenchmarkExecution: false,
      recommendedExecutionMode: 'user_assisted_controlled',
      limitationNote:
        'OpenAI Codex supplements turns via UserPromptSubmit additionalContext after one-time /hooks approval and does not replace original prompts. Controlled A/B runs use identical repo snapshots and model settings.',
    },
  ];
}
