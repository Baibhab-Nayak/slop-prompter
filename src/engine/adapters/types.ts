import type {
  InstructionSection,
  PlatformTarget,
  PromptIR,
  UserConfig,
} from '../core/types';

export type ContextFormatStyle = 'bullets' | 'key_value';
export type BulletStyle = 'dash' | 'numbered_steps_for_impl';

export interface PlatformConfig {
  id: PlatformTarget | (string & {});
  displayName: string;
  environmentSummary: string;
  defaultVerbosity: 'compact' | 'balanced' | 'structured';
  bulletStyle: BulletStyle;
  contextFormatStyle: ContextFormatStyle;
  /** Ordered list of canonical section IDs determining platform layout */
  sectionOrder: string[];
  /** Platform-idiomatic section heading overrides */
  sectionHeadingOverrides: Record<string, string>;
  /** Optional workflow guidance added for non-trivial tasks */
  planningGuidance?: {
    includeWhenQuickSimple: boolean;
    sectionId: string;
    items: string[];
  };
  /** Optional context/exploration prefix guidance */
  explorationGuidance?: {
    skipWhenQuickWithTargets: boolean;
    sectionId: string;
    items: string[];
  };
  /** Closing verification / reporting guidance appended to verification or reporting section */
  verificationGuidance: string[];
  /** Optional final reporting item when detailed/extreme */
  reportingGuidance?: string[];
}

export interface AdaptedPromptOutput {
  platform: PlatformTarget | (string & {});
  displayName: string;
  formattedPrompt: string;
  sections: InstructionSection[];
  adaptationNotes: string[];
}

export interface PlatformAdapter {
  readonly id: PlatformTarget | (string & {});
  readonly config: PlatformConfig;
  adapt(
    sections: InstructionSection[],
    ir: PromptIR,
    config: UserConfig
  ): AdaptedPromptOutput;
}
