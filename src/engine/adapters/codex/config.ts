import type { PlatformConfig } from '../types';

export const CODEX_CONFIG: PlatformConfig = {
  id: 'codex',
  displayName: 'OpenAI Codex',
  environmentSummary:
    'Repository-oriented coding agent suited to task decomposition, scoped code patches, and test verification.',
  defaultVerbosity: 'compact',
  bulletStyle: 'dash',
  contextFormatStyle: 'key_value',
  sectionOrder: [
    'objective',
    'context',
    'constraints',
    'restrictions',
    'requirements',
    'non-functional',
    'design',
    'expected-behaviour',
    'implementation',
    'error-handling',
    'assumptions',
    'ambiguities',
    'verification',
    'completion',
  ],
  sectionHeadingOverrides: {
    objective: 'Task Objective',
    context: 'Repository Context & Relevant Files',
    requirements: 'Expected Code Changes',
    constraints: 'Implementation Constraints',
    restrictions: 'Scope Restrictions & Preservation',
    design: 'UI / Design Specification',
    implementation: 'Task Decomposition & Patch Plan',
    verification: 'Testing & Verification',
    completion: 'Completion Criteria',
  },
  planningGuidance: {
    includeWhenQuickSimple: false,
    sectionId: 'implementation',
    items: [
      'Decompose the task into scoped, reviewable file edits aligned with existing repository interfaces.',
    ],
  },
  verificationGuidance: [
    'Verify the applied patch with automated tests/checks and confirm all acceptance criteria are met.',
  ],
};
