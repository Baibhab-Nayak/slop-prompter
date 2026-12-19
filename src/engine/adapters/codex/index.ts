import type {
  InstructionSection,
  PromptIR,
  UserConfig,
} from '../../core/types';
import { renderWithPlatformConfig } from '../shared';
import type { AdaptedPromptOutput, PlatformAdapter } from '../types';
import { CODEX_CONFIG } from './config';

export const codexAdapter: PlatformAdapter = {
  id: CODEX_CONFIG.id,
  config: CODEX_CONFIG,
  adapt(
    sections: InstructionSection[],
    ir: PromptIR,
    config: UserConfig
  ): AdaptedPromptOutput {
    return renderWithPlatformConfig(sections, ir, config, CODEX_CONFIG);
  },
};
