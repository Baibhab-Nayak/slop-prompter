import { buildSync } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const hookOut = resolve(
  ROOT,
  'integrations/codex/scripts/user-prompt-submit.mjs'
);
const cliOut = resolve(ROOT, 'dist-runtime/codex-cli.mjs');

mkdirSync(dirname(hookOut), { recursive: true });
mkdirSync(dirname(cliOut), { recursive: true });

buildSync({
  entryPoints: [resolve(ROOT, 'src/integrations/codex/entry.ts')],
  outfile: hookOut,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

buildSync({
  entryPoints: [resolve(ROOT, 'src/integrations/codex/cli.ts')],
  outfile: cliOut,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

console.log(`Built Codex hook bundle -> ${hookOut}`);
console.log(`Built Codex CLI bundle  -> ${cliOut}`);
