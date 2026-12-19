import type {
  InstructionSection,
  PromptIR,
  UserConfig,
} from '../../core/types';
import { renderWithPlatformConfig } from '../shared';
import type { AdaptedPromptOutput, PlatformAdapter } from '../types';
import { CLAUDE_CODE_CONFIG } from './config';

export const claudeCodeAdapter: PlatformAdapter = {
  id: CLAUDE_CODE_CONFIG.id,
  config: CLAUDE_CODE_CONFIG,
  adapt(
    sections: InstructionSection[],
    ir: PromptIR,
    config: UserConfig
  ): AdaptedPromptOutput {
    return renderWithPlatformConfig(sections, ir, config, CLAUDE_CODE_CONFIG);
  },
};
