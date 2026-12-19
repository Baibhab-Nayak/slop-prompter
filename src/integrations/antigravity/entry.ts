import { readAllStdin } from '../shared/loopbackClient';
import { emptyAntigravityOutput, executeAntigravityHook } from './adapter';

async function main(): Promise<void> {
  try {
    const rawStdin = await readAllStdin();
    const result = await executeAntigravityHook(rawStdin);
    process.stdout.write(`${JSON.stringify(result.output)}\n`);
  } catch (err) {
    try {
      const msg = err instanceof Error ? err.message : 'Unknown hook error';
      process.stderr.write(`[slop-prompter:antigravity] fail-open: ${msg}\n`);
      process.stdout.write(`${JSON.stringify(emptyAntigravityOutput())}\n`);
    } catch {
      // Never throw or fail closed
    }
  }
  process.exit(0);
}

void main();
