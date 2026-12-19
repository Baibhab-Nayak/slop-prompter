import type {
  IterationRequest,
  PlatformTarget,
  PrompterEngine,
  PromptPreset,
  RepairResult,
  TaggedItem,
  TransformationRequest,
  TransformationResult,
  UserConfig,
} from './core/types';
import { iteratePrompt } from './core/iterator';
import {
  rebuildWithAssumptions,
  runPromptPipeline,
  switchPlatformFromResult,
} from './core/pipeline';
import { repairPrompt } from './core/repair';
import { BUILT_IN_PRESETS } from './dictionaries/presets';

export type * from './core/types';
export type {
  AdaptedPromptOutput,
  PlatformAdapter,
  PlatformConfig,
} from './adapters/types';
export {
  getAdapter,
  listAdapters,
  registerAdapter,
} from './adapters/registry';
export {
  BUILT_IN_PRESETS,
  PRESET_CATEGORY_LABELS,
} from './dictionaries/presets';
export { EngineValidationError } from './modules/00-inputValidator';

export const DEFAULT_USER_CONFIG: UserConfig = {
  platform: 'antigravity',
  mode: 'detailed',
  personality: 'direct',
  dontBreakMyShit: true,
  brutalMode: false,
  zeroContextMode: false,
  injectedContext: {
    techStack: [],
    targetFiles: [],
    constraints: [],
    additionalNotes: '',
  },
};

export const PROMPT_PRESETS: PromptPreset[] = BUILT_IN_PRESETS;

export const slopPrompterEngine: PrompterEngine = {
  isAvailable: true,
  version: '1.0.0',
  transform(request: TransformationRequest): TransformationResult {
    return runPromptPipeline(request);
  },
  iterate(request: IterationRequest): TransformationResult {
    return iteratePrompt(request);
  },
  repair(rawExistingPrompt: string, config: UserConfig): RepairResult {
    return repairPrompt(rawExistingPrompt, config);
  },
  updateAssumptions(
    result: TransformationResult,
    assumptions: TaggedItem[]
  ): TransformationResult {
    return rebuildWithAssumptions(result, assumptions);
  },
  switchPlatform(
    result: TransformationResult,
    platform: PlatformTarget
  ): TransformationResult {
    return switchPlatformFromResult(result, platform);
  },
};
