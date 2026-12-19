import type { PlatformConfig } from '../types';

export const CLAUDE_CODE_CONFIG: PlatformConfig = {
  id: 'claude-code',
  displayName: 'Claude Code',
  environmentSummary:
    'Terminal-based coding agent suited to codebase exploration, controlled edits, and test verification.',
  defaultVerbosity: 'balanced',
  bulletStyle: 'dash',
  contextFormatStyle: 'bullets',
  sectionOrder: [
    'objective',
    'context',
    'restrictions',
    'constraints',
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
    objective: 'Task',
    context: 'Repository Exploration & Existing Architecture',
    requirements: 'Implementation Requirements',
    constraints: 'Technical Constraints',
    restrictions: 'Constraints & Preservation Rules',
    implementation: 'Controlled Implementation',
    verification: 'Testing & Verification',
    completion: 'Final Reporting',
  },
  explorationGuidance: {
    skipWhenQuickWithTargets: true,
    sectionId: 'context',
    items: [
      'Explore the relevant repository directories and inspect existing architecture before editing files.',
      'Follow existing codebase patterns and conventions rather than introducing parallel abstractions.',
    ],
  },
  verificationGuidance: [
    'Execute the project test suite and type checks for affected modules and summarize modified files and outcomes.',
  ],
  reportingGuidance: [
    'Provide a concise summary of changes, commands run, and any remaining edge cases.',
  ],
};
