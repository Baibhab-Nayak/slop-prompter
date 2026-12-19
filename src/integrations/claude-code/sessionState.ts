import {
  hashTurnPrompt,
  isDuplicateSessionTurn,
  recordSessionTurn,
} from '../shared/turnDedupeState';

export const hashClaudePrompt = hashTurnPrompt;

export function isDuplicateClaudeSessionPrompt(
  sessionId: string | undefined,
  prompt: string,
  options: { stateDir?: string; windowMs?: number } = {}
): boolean {
  return isDuplicateSessionTurn('claude-code', sessionId, prompt, options);
}

export function recordClaudeSessionPrompt(
  sessionId: string | undefined,
  prompt: string,
  options: { stateDir?: string } = {}
): void {
  recordSessionTurn('claude-code', sessionId, prompt, options);
}
