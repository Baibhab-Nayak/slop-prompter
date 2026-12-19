import type { PresetCategory, PromptPreset } from '../core/types';

export const PRESET_CATEGORY_LABELS: Record<PresetCategory, string> = {
  software_development: 'Software Development',
  web_development: 'Web Development',
  engineering_technical: 'Engineering & Technical',
  custom: 'Custom Presets',
};

/**
 * Built-in reusable starter presets organized by domain.
 * Selecting a preset populates the input template while preserving the user's
 * chosen platform and generation preferences, and passes through the normal pipeline.
 */
export const BUILT_IN_PRESETS: PromptPreset[] = [
  // Software Development
  {
    id: 'sw-new-feature',
    name: 'Build a new feature',
    description: 'Add a new capability to an existing codebase with clear scope and checks.',
    category: 'software_development',
    sampleInput:
      'add [feature name] to [module or page] so users can [expected outcome], keep existing behaviour working',
  },
  {
    id: 'sw-fix-bug',
    name: 'Fix a bug',
    description: 'Investigate a failing flow, find the root cause, and apply a targeted fix.',
    category: 'software_development',
    sampleInput:
      '[component or endpoint] is broken when [trigger or condition], expected [expected behaviour], fix without breaking unrelated code',
  },
  {
    id: 'sw-refactor',
    name: 'Refactor existing code',
    description: 'Clean up structure and reduce duplication without changing external contracts.',
    category: 'software_development',
    sampleInput:
      'refactor [file or module] to make it cleaner and easier to maintain without changing public behaviour or existing tests',
  },
  {
    id: 'sw-optimize-perf',
    name: 'Optimize performance',
    description: 'Identify bottlenecks and improve speed/resource efficiency safely.',
    category: 'software_development',
    sampleInput:
      '[page, query, or function] is slow when handling [workload], optimize performance while keeping outputs identical',
  },
  {
    id: 'sw-improve-ui-ux',
    name: 'Improve UI/UX',
    description: 'Upgrade visual hierarchy, spacing, interaction feedback, and clarity.',
    category: 'software_development',
    sampleInput:
      'improve the UI and UX of [view or component] so layout, spacing, and interactions feel clean and intuitive',
  },
  {
    id: 'sw-code-review',
    name: 'Review a codebase',
    description: 'Audit an area of code for bugs, edge cases, maintainability, and risks.',
    category: 'software_development',
    sampleInput:
      'review [directory or feature] for bugs, edge cases, duplicated logic, and missing error handling, and report concrete findings',
  },

  // Web Development
  {
    id: 'web-landing-page',
    name: 'Build a landing page',
    description: 'Create a responsive, structured marketing or product landing page.',
    category: 'web_development',
    sampleInput:
      'build a clean, modern landing page for [product or topic] with hero section, key features, and clear call to action',
  },
  {
    id: 'web-portfolio',
    name: 'Build a portfolio',
    description: 'Create a responsive portfolio site with project showcase placeholders.',
    category: 'web_development',
    sampleInput:
      'build me a portfolio website with clean typography, navigation, and a project showcase section',
  },
  {
    id: 'web-responsive',
    name: 'Make a website responsive',
    description: 'Fix layout clipping, overflow, and breakpoints across mobile and desktop.',
    category: 'web_development',
    sampleInput:
      'make [page or website] responsive so cards, navigation, and tables look clean on mobile, tablet, and desktop without horizontal overflow',
  },
  {
    id: 'web-accessibility',
    name: 'Improve website accessibility',
    description: 'Strengthen semantic HTML, keyboard navigation, focus states, and ARIA.',
    category: 'web_development',
    sampleInput:
      'improve website accessibility across [page or components]: semantic HTML, keyboard navigation, visible focus states, contrast, and screen reader labels',
  },

  // Engineering & Technical
  {
    id: 'eng-robotics',
    name: 'Design a robotics system',
    description: 'Structure mechanical, electronics, control loop, power, and safety needs.',
    category: 'engineering_technical',
    sampleInput:
      'design a robotics system for [robot task] including sensors, actuators, control loop, power budget, and safety bounds',
  },
  {
    id: 'eng-embedded',
    name: 'Develop an embedded system',
    description: 'Specify MCU firmware, peripheral buses, timing, and interrupt safety.',
    category: 'engineering_technical',
    sampleInput:
      'develop firmware for [microcontroller] reading [sensor] over [i2c/spi/uart] with non-blocking timing and fault recovery',
  },
  {
    id: 'eng-electronics-debug',
    name: 'Debug an electronics project',
    description: 'Diagnose hardware, wiring, voltage, signal integrity, or firmware issues.',
    category: 'engineering_technical',
    sampleInput:
      'debug electronics issue where [board or circuit] shows [symptom], check power rails, pinout, pull-ups, and signal timing',
  },
  {
    id: 'eng-simulation',
    name: 'Design a technical simulation',
    description: 'Model physical or system dynamics with clear parameters and validation.',
    category: 'engineering_technical',
    sampleInput:
      'design a technical simulation for [system or model] with configurable parameters, reproducible step outputs, and validation checks',
  },
];
