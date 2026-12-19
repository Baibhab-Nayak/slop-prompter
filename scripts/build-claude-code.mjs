import { buildSync } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const hookOut = resolve(
  ROOT,
  'integrations/claude-code/scripts/user-prompt-submit.mjs'
);
const cliOut = resolve(ROOT, 'dist-runtime/claude-code-cli.mjs');

mkdirSync(dirname(hookOut), { recursive: true });
mkdirSync(dirname(cliOut), { recursive: true });

buildSync({
  entryPoints: [resolve(ROOT, 'src/integrations/claude-code/entry.ts')],
  outfile: hookOut,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

buildSync({
  entryPoints: [resolve(ROOT, 'src/integrations/claude-code/cli.ts')],
  outfile: cliOut,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

console.log(`Built Claude Code hook bundle -> ${hookOut}`);
console.log(`Built Claude Code CLI bundle  -> ${cliOut}`);
