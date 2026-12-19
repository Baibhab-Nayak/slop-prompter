import { buildSync } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const bundles = [
  ['src/runtime/bin.ts', 'dist-runtime/slop-prompter-runtime.mjs'],
  ['src/cli/index.ts', 'dist-runtime/slop-prompter-cli.mjs'],
  [
    'src/integrations/antigravity/entry.ts',
    'integrations/antigravity/scripts/pre-invocation.mjs',
  ],
  ['src/integrations/antigravity/cli.ts', 'dist-runtime/antigravity-cli.mjs'],
  [
    'src/integrations/claude-code/entry.ts',
    'integrations/claude-code/scripts/user-prompt-submit.mjs',
  ],
  ['src/integrations/claude-code/cli.ts', 'dist-runtime/claude-code-cli.mjs'],
  [
    'src/integrations/codex/entry.ts',
    'integrations/codex/scripts/user-prompt-submit.mjs',
  ],
  ['src/integrations/codex/cli.ts', 'dist-runtime/codex-cli.mjs'],
];

for (const [entry, out] of bundles) {
  const outPath = resolve(ROOT, out);
  mkdirSync(dirname(outPath), { recursive: true });
  buildSync({
    entryPoints: [resolve(ROOT, entry)],
    outfile: outPath,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
  });
  console.log(`Built ${out}`);
}
