export interface CodexUserPromptSubmitInput {
  hook_event_name?: string;
  session_id?: string;
  cwd?: string;
  transcript_path?: string;
  prompt?: string;
}

export interface CodexUserPromptSubmitOutput {
  hookSpecificOutput?: {
    hookEventName: 'UserPromptSubmit';
    additionalContext: string;
  };
}

export interface CodexHookOptions {
  /** Override centralized ~/.slop-prompter/config.json path */
  globalConfigPath?: string;
  /** Optional loopback runtime URL/token overrides */
  runtimeUrl?: string;
  runtimeToken?: string;
  /** Override session dedupe directory */
  stateDir?: string;
  /** Disable filesystem session turn dedupe when desired */
  useSessionState?: boolean;
}
