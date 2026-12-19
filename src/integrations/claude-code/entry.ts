import { readAllStdin } from '../shared/loopbackClient';
import { emptyClaudeCodeOutput, executeClaudeCodeHook } from './adapter';

async function main(): Promise<void> {
  try {
    const rawStdin = await readAllStdin();
    const result = await executeClaudeCodeHook(rawStdin);
    process.stdout.write(`${JSON.stringify(result.output)}\n`);
  } catch (err) {
    try {
      const msg = err instanceof Error ? err.message : 'Unknown hook error';
      process.stderr.write(`[slop-prompter:claude-code] fail-open: ${msg}\n`);
      process.stdout.write(`${JSON.stringify(emptyClaudeCodeOutput())}\n`);
    } catch {
      // Never block Claude Code
    }
  }
  process.exit(0);
}

void main();
