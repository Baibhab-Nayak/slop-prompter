import type {
  InstructionSection,
  PromptIR,
  UserConfig,
} from '../../core/types';
import { renderWithPlatformConfig } from '../shared';
import type { AdaptedPromptOutput, PlatformAdapter } from '../types';
import { ANTIGRAVITY_CONFIG } from './config';

export const antigravityAdapter: PlatformAdapter = {
  id: ANTIGRAVITY_CONFIG.id,
  config: ANTIGRAVITY_CONFIG,
  adapt(
    sections: InstructionSection[],
    ir: PromptIR,
    config: UserConfig
  ): AdaptedPromptOutput {
    return renderWithPlatformConfig(sections, ir, config, ANTIGRAVITY_CONFIG);
  },
};
