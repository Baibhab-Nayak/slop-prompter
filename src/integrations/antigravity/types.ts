export interface AntigravityPreInvocationInput {
  conversationId?: string;
  workspacePaths?: string[];
  transcriptPath?: string;
  artifactDirectoryPath?: string;
  modelName?: string;
  lastUserInput?: string;
  hookEventName?: string;
  cwd?: string;
  invocationNum?: number;
  initialNumSteps?: number;
}

export type AntigravityInjectStep =
  | {
      systemMessage: {
        systemMessage: string;
        metadata?: {
          user_markdown?: string;
        };
      };
    }
  | {
      userMessage: string;
    }
  | {
      errorMessage: {
        userMessage: string;
      };
    };

export interface AntigravityPreInvocationOutput {
  injectSteps: AntigravityInjectStep[];
  terminationBehavior: '' | 'terminate';
}

export interface AntigravityHookOptions {
  /** Override config path for tests or custom installs */
  globalConfigPath?: string;
  /** Optional loopback runtime connection if already running */
  runtimeUrl?: string;
  runtimeToken?: string;
  /** Disable filesystem scratch debouncing when desired */
  useScratchState?: boolean;
}
