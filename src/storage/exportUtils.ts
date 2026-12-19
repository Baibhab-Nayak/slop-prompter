import type {
  GenerationMode,
  PersonalityMode,
  PlatformTarget,
} from '../engine/core/types';

export interface ExportPayload {
  originalInput: string;
  enhancedPrompt: string;
  platform: PlatformTarget;
  mode: GenerationMode;
  personality?: PersonalityMode;
  createdAt?: string;
}

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n').trim();
}

/**
 * Strips Markdown heading hashes for clean plain-text export while keeping
 * readable uppercase section titles and preserving lists/code blocks cleanly.
 */
export function formatAsTxt(payload: ExportPayload): string {
  const clean = normalizeLineEndings(payload.enhancedPrompt);
  const lines = clean.split('\n');
  let insideFence = false;

  const formatted = lines.map((line) => {
    if (line.trim().startsWith('```')) {
      insideFence = !insideFence;
      return line;
    }
    if (!insideFence) {
      const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
      if (headingMatch) {
        return headingMatch[1].trim().toUpperCase();
      }
    }
    return line;
  });

  return `${formatted.join('\n')}\n`;
}

/**
 * Clean Markdown export of the generated prompt preserving headings,
 * lists, and fenced code blocks without internal debugging clutter.
 */
export function formatAsMarkdown(payload: ExportPayload): string {
  const clean = normalizeLineEndings(payload.enhancedPrompt);
  const hasTopHeading = /^#\s+/m.test(clean);
  if (hasTopHeading) {
    return `${clean}\n`;
  }
  return `# Prompt\n\n${clean}\n`;
}

/**
 * Separate export for original input + generation metadata.
 */
export function formatMetadataAndInput(
  payload: ExportPayload,
  format: 'txt' | 'md'
): string {
  const timestamp = payload.createdAt ?? new Date().toISOString();
  const original = normalizeLineEndings(payload.originalInput);

  if (format === 'txt') {
    return [
      'ORIGINAL INPUT & METADATA',
      `Platform: ${payload.platform}`,
      `Mode: ${payload.mode}`,
      ...(payload.personality ? [`Personality: ${payload.personality}`] : []),
      `Generated: ${timestamp}`,
      '',
      'ORIGINAL INPUT',
      original,
      '',
    ].join('\n');
  }

  return [
    '# Original Input & Generation Metadata',
    '',
    `- **Target Platform:** \`${payload.platform}\``,
    `- **Generation Mode:** \`${payload.mode}\``,
    ...(payload.personality
      ? [`- **Personality:** \`${payload.personality}\``]
      : []),
    `- **Generated At:** ${timestamp}`,
    '',
    '## Original User Input',
    '',
    '```text',
    original,
    '```',
    '',
  ].join('\n');
}

export function sanitizeFilenameSegment(raw: string): string {
  const slug = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return slug || 'prompt';
}

export function buildExportFilename(
  payload: ExportPayload,
  extension: 'txt' | 'md',
  kind: 'prompt' | 'metadata' = 'prompt'
): string {
  const slug = sanitizeFilenameSegment(payload.originalInput);
  const suffix = kind === 'metadata' ? '-metadata' : '';
  return `slop-prompter-${payload.platform}-${slug}${suffix}.${extension}`;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
