export interface ClaudeCodeUserPromptSubmitInput {
  session_id?: string;
  transcript_path?: string;
  cwd?: string;
  hook_event_name?: string;
  prompt?: string;
}

export interface ClaudeCodeUserPromptSubmitOutput {
  hookSpecificOutput?: {
    hookEventName: 'UserPromptSubmit';
    additionalContext: string;
  };
}

export interface ClaudeCodeHookOptions {
  /** Override config path for tests or custom installs */
  globalConfigPath?: string;
  /** Optional loopback runtime connection if already running */
  runtimeUrl?: string;
  runtimeToken?: string;
  /** Override session dedupe directory (defaults to ~/.slop-prompter/state/claude-code) */
  stateDir?: string;
  /** Disable filesystem turn dedupe state when desired */
  useSessionState?: boolean;
}
