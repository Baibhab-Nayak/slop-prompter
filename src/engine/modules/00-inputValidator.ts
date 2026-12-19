export class EngineValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineValidationError';
  }
}

export interface ValidationResult {
  sanitizedInput: string;
  wasTruncated: boolean;
  originalLength: number;
}

const MAX_ENGINE_INPUT_CHARS = 24000;

/**
 * Strips non-printable control chars (preserving tabs and newlines)
 * and enforces input non-emptiness and safe upper bounds.
 */
export function validateInput(rawInput: string): ValidationResult {
  if (typeof rawInput !== 'string') {
    throw new EngineValidationError('Input must be a text string.');
  }

  // eslint-disable-next-line no-control-regex
  const cleanedControl = rawInput.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  if (cleanedControl.trim().length === 0) {
    throw new EngineValidationError(
      'Input cannot be empty. Provide at least a brief instruction or fragment.'
    );
  }

  const originalLength = cleanedControl.length;
  const wasTruncated = originalLength > MAX_ENGINE_INPUT_CHARS;
  const sanitizedInput = wasTruncated
    ? cleanedControl.slice(0, MAX_ENGINE_INPUT_CHARS)
    : cleanedControl;

  return {
    sanitizedInput,
    wasTruncated,
    originalLength,
  };
}
