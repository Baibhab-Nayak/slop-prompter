import { buildSync } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../..');
const outFile = resolve(ROOT, 'benchmark/runner/.dist/runBenchmark.mjs');

mkdirSync(dirname(outFile), { recursive: true });

buildSync({
  entryPoints: [resolve(__dirname, 'runBenchmark.ts')],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

await import(pathToFileURL(outFile).href);
