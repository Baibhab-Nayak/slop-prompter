import { buildSync } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const hookOut = resolve(
  ROOT,
  'integrations/antigravity/scripts/pre-invocation.mjs'
);
const cliOut = resolve(ROOT, 'dist-runtime/antigravity-cli.mjs');

mkdirSync(dirname(hookOut), { recursive: true });
mkdirSync(dirname(cliOut), { recursive: true });

buildSync({
  entryPoints: [resolve(ROOT, 'src/integrations/antigravity/entry.ts')],
  outfile: hookOut,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

buildSync({
  entryPoints: [resolve(ROOT, 'src/integrations/antigravity/cli.ts')],
  outfile: cliOut,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

console.log(`Built Antigravity hook bundle -> ${hookOut}`);
console.log(`Built Antigravity CLI bundle  -> ${cliOut}`);
