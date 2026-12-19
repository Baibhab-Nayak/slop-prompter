import type { PlatformConfig } from '../types';

export const ANTIGRAVITY_CONFIG: PlatformConfig = {
  id: 'antigravity',
  displayName: 'Google Antigravity',
  environmentSummary:
    'Agentic development environment suited to inspect-plan-implement-verify workflows.',
  defaultVerbosity: 'structured',
  bulletStyle: 'numbered_steps_for_impl',
  contextFormatStyle: 'bullets',
  sectionOrder: [
    'objective',
    'context',
    'requirements',
    'non-functional',
    'design',
    'expected-behaviour',
    'implementation',
    'constraints',
    'restrictions',
    'error-handling',
    'assumptions',
    'ambiguities',
    'verification',
    'completion',
  ],
  sectionHeadingOverrides: {
    objective: 'Task Understanding & Objective',
    context: 'Project Inspection & Context',
    requirements: 'Requirements',
    implementation: 'Planning & Implementation Workflow',
    verification: 'Verification & Reporting',
  },
  planningGuidance: {
    includeWhenQuickSimple: false,
    sectionId: 'implementation',
    items: [
      'Inspect relevant project files and dependencies before making edits; outline a brief implementation plan for multi-file changes.',
      'Use available workspace file, search, and terminal tools directly to verify assumptions against the codebase.',
    ],
  },
  verificationGuidance: [
    'Run relevant type checks, tests, or build commands after final edits and verify the observed outcome.',
  ],
  reportingGuidance: [
    'Report modified file paths, implemented behaviour, exact checks run, and any unresolved items.',
  ],
};
