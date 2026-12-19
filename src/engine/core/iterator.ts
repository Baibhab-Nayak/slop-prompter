import type {
  IterationAction,
  IterationRequest,
  TransformationResult,
  UserConfig,
} from './types';
import { runPromptPipeline } from './pipeline';

const ACTION_LABELS: Record<IterationAction, string> = {
  more_detailed: 'More detailed',
  shorter: 'Shorter',
  focus_design: 'Focus on design',
  focus_performance: 'Prioritize performance',
  lock_architecture: 'Lock architecture',
  add_error_handling: 'Add error handling',
  simpler_implementation: 'Simpler implementation',
  specific_testing: 'Specific testing',
  more_specific: 'More specific',
  custom: 'Custom refinement',
};

export function iteratePrompt(request: IterationRequest): TransformationResult {
  const { previousResult, action, customInstruction } = request;
  const nextConfig: UserConfig = structuredClone(previousResult.config);

  const addConstraint = (constraint: string) => {
    if (!nextConfig.injectedContext.constraints.includes(constraint)) {
      nextConfig.injectedContext.constraints.push(constraint);
    }
  };

  switch (action) {
    case 'more_detailed':
      if (nextConfig.mode === 'quick') {
        nextConfig.mode = 'detailed';
      } else if (nextConfig.mode === 'detailed') {
        nextConfig.mode = 'extreme';
      } else {
        nextConfig.personality = 'extremely_detailed';
      }
      break;
    case 'shorter':
      nextConfig.mode =
        nextConfig.mode === 'extreme' ? 'detailed' : 'quick';
      if (nextConfig.personality === 'extremely_detailed') {
        nextConfig.personality = 'direct';
      }
      break;
    case 'focus_design':
      addConstraint(
        'Prioritize visual hierarchy, typography, spacing, responsive layout, and subtle accessible interactions.'
      );
      break;
    case 'focus_performance':
      addConstraint(
        'Prioritize runtime performance, minimize unnecessary allocations/re-renders, and verify bottleneck impact.'
      );
      break;
    case 'lock_architecture':
      nextConfig.dontBreakMyShit = true;
      nextConfig.personality = 'minimal_changes';
      addConstraint(
        'Do not change the existing architecture, module boundaries, or public interfaces.'
      );
      break;
    case 'add_error_handling':
      addConstraint(
        'Add explicit input validation, null/boundary checks, and clear recoverable error handling for failure paths.'
      );
      break;
    case 'simpler_implementation':
      addConstraint(
        'Prefer the simplest modular implementation using existing project utilities; avoid unnecessary abstractions or dependencies.'
      );
      break;
    case 'specific_testing':
      addConstraint(
        'Include specific unit and edge-case verification steps covering happy paths, invalid inputs, and regression checks.'
      );
      break;
    case 'more_specific':
      addConstraint(
        'Specify exact file paths, interfaces, and concrete acceptance criteria before modifying code.'
      );
      break;
    case 'custom':
      if (customInstruction?.trim()) {
        addConstraint(customInstruction.trim());
      }
      break;
  }

  const nextResult = runPromptPipeline({
    rawInput: previousResult.rawInput,
    config: nextConfig,
  });

  const label =
    action === 'custom' && customInstruction?.trim()
      ? `Custom: ${customInstruction.trim().slice(0, 32)}`
      : ACTION_LABELS[action];

  const previousRevisions = previousResult.revisions ?? [
    {
      id: `rev-0-${Date.now()}`,
      label: 'Previous version',
      createdAt: previousResult.createdAt,
      enhancedPrompt: previousResult.enhancedPrompt,
      config: structuredClone(previousResult.config),
    },
  ];

  return {
    ...nextResult,
    revisions: [
      ...previousRevisions,
      {
        id: `rev-${previousRevisions.length + 1}-${Date.now()}`,
        label,
        createdAt: nextResult.createdAt,
        enhancedPrompt: nextResult.enhancedPrompt,
        config: structuredClone(nextResult.config),
      },
    ],
  };
}
