import { buildSync } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');
const outFile = resolve(ROOT, 'dist-runtime/slop-prompter-runtime.mjs');

mkdirSync(dirname(outFile), { recursive: true });

buildSync({
  entryPoints: [resolve(ROOT, 'src/runtime/bin.ts')],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

console.log(`Built local runtime bundle -> ${outFile}`);
