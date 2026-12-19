import { readAllStdin } from '../shared/loopbackClient';
import { emptyCodexOutput, executeCodexHook } from './adapter';

async function main(): Promise<void> {
  try {
    const rawStdin = await readAllStdin();
    const result = await executeCodexHook(rawStdin);
    process.stdout.write(`${JSON.stringify(result.output)}\n`);
  } catch (err) {
    try {
      const msg = err instanceof Error ? err.message : 'Unknown hook error';
      process.stderr.write(`[slop-prompter:codex] fail-open: ${msg}\n`);
      process.stdout.write(`${JSON.stringify(emptyCodexOutput())}\n`);
    } catch {
      // Never exit 2 or block Codex
    }
  }
  process.exit(0);
}

void main();
