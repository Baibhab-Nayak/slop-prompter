import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { ProjectAwarenessConfig } from '../config/types';
import type { ProjectContextInput } from '../shared/runtimeProtocol';

export interface ScannedProjectContext extends ProjectContextInput {
  resolvedRoot: string;
  topLevelDirs: string[];
  conventions: string[];
  documentationFiles: string[];
  instructionFiles: string[];
  lintCommand?: string;
  cacheHit: boolean;
  scanDurationMs: number;
}

interface CacheEntry {
  resolvedRoot: string;
  manifestMtimeMs: number;
  cachedAt: number;
  value: ScannedProjectContext;
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-runtime',
  'dist-ssr',
  'build',
  'target',
  '.venv',
  'venv',
  'coverage',
  '.next',
  '.turbo',
]);

const SECRET_FILE_REGEX =
  /^(?:\.env(?:\..+)?|\.npmrc|\.pypirc|id_rsa.*|credentials.*|secrets.*)$|\.(?:pem|key|pfx|p12)$/i;

const KNOWN_FRAMEWORKS = [
  'react',
  'next',
  'vue',
  'svelte',
  'astro',
  'vite',
  'tailwindcss',
  'express',
  'fastify',
  'nestjs',
  'prisma',
  'drizzle-orm',
  'vitest',
  'jest',
  'playwright',
  'zod',
  'typescript',
];

const STOP_WORDS = new Set([
  'the',
  'this',
  'that',
  'with',
  'from',
  'into',
  'make',
  'build',
  'fix',
  'add',
  'update',
  'change',
  'existing',
  'file',
  'files',
  'app',
  'code',
  'please',
  'help',
  'without',
  'touch',
]);

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const clean = val.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

function isSafePathInsideRoot(resolvedRoot: string, candidatePath: string): boolean {
  try {
    const realTarget = realpathSync(candidatePath);
    const rel = relative(resolvedRoot, realTarget);
    return !rel.startsWith('..') && !relative(resolvedRoot, resolvedRoot).startsWith('..');
  } catch {
    return false;
  }
}

export function findProjectRoot(startPath: string): string | null {
  let current = resolve(startPath);
  for (let depth = 0; depth < 5; depth++) {
    try {
      if (!existsSync(current) || !statSync(current).isDirectory()) {
        const parent = dirname(current);
        if (parent === current) return null;
        current = parent;
        continue;
      }
      if (
        existsSync(join(current, 'package.json')) ||
        existsSync(join(current, '.git')) ||
        existsSync(join(current, 'pyproject.toml')) ||
        existsSync(join(current, 'Cargo.toml')) ||
        existsSync(join(current, 'go.mod'))
      ) {
        return realpathSync(current);
      }
    } catch {
      return null;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  try {
    const resolved = realpathSync(resolve(startPath));
    return statSync(resolved).isDirectory() ? resolved : null;
  } catch {
    return null;
  }
}

function extractInstructionHeadings(filePath: string, maxItems = 15): string[] {
  if (SECRET_FILE_REGEX.test(basename(filePath))) return [];
  try {
    const content = readFileSync(filePath, 'utf8').slice(0, 12_000);
    const lines = content.split(/\r?\n/);
    const extracted: string[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^#{1,3}\s+/.test(trimmed)) {
        extracted.push(trimmed.replace(/^#{1,3}\s+/, '').trim());
      } else if (/^[-*]\s+/.test(trimmed) && trimmed.length <= 140) {
        extracted.push(trimmed.replace(/^[-*]\s+/, '').trim());
      }
      if (extracted.length >= maxItems) break;
    }
    return uniqueStrings(extracted);
  } catch {
    return [];
  }
}

function matchRelevantFiles(
  resolvedRoot: string,
  prompt: string,
  maxMatches = 6,
  extraExcludedDirs: string[] = [],
  extraExcludedFiles: string[] = []
): string[] {
  if (!prompt.trim() || maxMatches <= 0) return [];
  const rawTokens = prompt
    .toLowerCase()
    .split(/[^a-z0-9._/-]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  if (rawTokens.length === 0) return [];

  const userExcludedDirs = new Set(extraExcludedDirs.map((d) => d.toLowerCase()));
  const userExcludedFiles = new Set(
    extraExcludedFiles.map((f) => f.toLowerCase())
  );

  const matches: string[] = [];
  const queue: Array<{ dir: string; depth: number }> = [
    { dir: resolvedRoot, depth: 0 },
  ];

  while (queue.length > 0 && matches.length < maxMatches) {
    const item = queue.shift()!;
    let entries;
    try {
      entries = readdirSync(item.dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (matches.length >= maxMatches) break;
      if (entry.isSymbolicLink()) continue;
      if (
        IGNORED_DIRS.has(entry.name) ||
        SECRET_FILE_REGEX.test(entry.name) ||
        userExcludedDirs.has(entry.name.toLowerCase()) ||
        userExcludedFiles.has(entry.name.toLowerCase())
      ) {
        continue;
      }
      const fullPath = join(item.dir, entry.name);
      const relPath = relative(resolvedRoot, fullPath).replace(/\\/g, '/');
      if (
        userExcludedFiles.has(relPath.toLowerCase()) ||
        userExcludedDirs.has(relPath.toLowerCase())
      ) {
        continue;
      }

      if (entry.isDirectory()) {
        if (item.depth < 2) {
          queue.push({ dir: fullPath, depth: item.depth + 1 });
        }
      } else if (entry.isFile()) {
        const lowerRel = relPath.toLowerCase();
        if (
          rawTokens.some(
            (tok) => lowerRel.includes(tok) || entry.name.toLowerCase() === tok
          )
        ) {
          matches.push(relPath);
        }
      }
    }
  }

  return uniqueStrings(matches);
}

export class ProjectAwarenessScanner {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly cacheTtlMs: number;

  constructor(options: { cacheTtlMs?: number } = {}) {
    this.cacheTtlMs = options.cacheTtlMs ?? 60_000;
  }

  public clearCache(): void {
    this.cache.clear();
  }

  public scan(
    projectRootInput: string,
    prompt = '',
    awarenessCfg?: Partial<ProjectAwarenessConfig>
  ): ScannedProjectContext | null {
    const started = performance.now();
    if (awarenessCfg?.enabled === false) return null;

    const resolvedRoot = findProjectRoot(projectRootInput);
    if (!resolvedRoot) return null;

    const detectInstructions = awarenessCfg?.detectInstructions !== false;
    const analyzeFiles = awarenessCfg?.analyzeRelevantFiles !== false;
    const detectConventions = awarenessCfg?.detectConventions !== false;
    const detectTestAndBuild = awarenessCfg?.detectTestAndBuild !== false;
    const maxRelevantFiles = awarenessCfg?.maxRelevantFiles ?? 6;
    const excludedDirs = awarenessCfg?.excludedDirs ?? [];
    const excludedFiles = awarenessCfg?.excludedFiles ?? [];
    const optsKey = `${detectInstructions}:${detectConventions}:${detectTestAndBuild}:${excludedDirs.join(',')}`;

    const pkgPath = join(resolvedRoot, 'package.json');
    let manifestMtimeMs = 0;
    try {
      if (existsSync(pkgPath)) {
        manifestMtimeMs = statSync(pkgPath).mtimeMs;
      }
    } catch {
      manifestMtimeMs = 0;
    }

    const now = Date.now();
    const cached = this.cache.get(`${resolvedRoot}::${optsKey}`);
    if (
      cached &&
      cached.manifestMtimeMs === manifestMtimeMs &&
      now - cached.cachedAt <= this.cacheTtlMs
    ) {
      const relevantFiles = analyzeFiles
        ? matchRelevantFiles(
            resolvedRoot,
            prompt,
            maxRelevantFiles,
            excludedDirs,
            excludedFiles
          )
        : [];
      return {
        ...cached.value,
        relevantFiles,
        cacheHit: true,
        scanDurationMs: Number((performance.now() - started).toFixed(2)),
      };
    }

    const languages: string[] = [];
    const frameworks: string[] = [];
    const conventions: string[] = [];
    const topLevelDirs: string[] = [];
    const documentationFiles: string[] = [];
    const instructionFiles: string[] = [];
    const existingRuleHeadings: string[] = [];

    let projectName = basename(resolvedRoot);
    let testCommand: string | undefined;
    let buildCommand: string | undefined;
    let typecheckCommand: string | undefined;
    let lintCommand: string | undefined;

    // 1. Inspect package.json safely (keys & scripts only, never secret fields)
    if (existsSync(pkgPath) && isSafePathInsideRoot(resolvedRoot, pkgPath)) {
      try {
        const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
          name?: string;
          type?: string;
          scripts?: Record<string, string>;
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        if (typeof parsed.name === 'string' && parsed.name.trim()) {
          projectName = parsed.name.trim();
        }
        if (parsed.type === 'module') conventions.push('ES Modules');

        const depNames = new Set([
          ...Object.keys(parsed.dependencies ?? {}),
          ...Object.keys(parsed.devDependencies ?? {}),
        ]);
        for (const fw of KNOWN_FRAMEWORKS) {
          if (depNames.has(fw)) frameworks.push(fw);
        }
        if (
          depNames.has('typescript') ||
          existsSync(join(resolvedRoot, 'tsconfig.json'))
        ) {
          languages.push('TypeScript');
        } else {
          languages.push('JavaScript');
        }

        const scripts = parsed.scripts ?? {};
        if (scripts.test) testCommand = 'npm test';
        if (scripts.build) buildCommand = 'npm run build';
        if (scripts.typecheck) typecheckCommand = 'npm run typecheck';
        if (scripts.lint) lintCommand = 'npm run lint';
      } catch {
        // Ignore invalid package.json
      }
    }

    // 2. Inspect tsconfig.json for strict mode convention
    const tsconfigPath = join(resolvedRoot, 'tsconfig.json');
    if (
      existsSync(tsconfigPath) &&
      isSafePathInsideRoot(resolvedRoot, tsconfigPath)
    ) {
      try {
        const tsconfig = JSON.parse(readFileSync(tsconfigPath, 'utf8')) as {
          compilerOptions?: { strict?: boolean };
        };
        if (tsconfig.compilerOptions?.strict) {
          conventions.push('TypeScript strict mode');
        }
      } catch {
        // Ignore JSONC comments or parse issues
      }
    }

    // 3. Non-JS ecosystem detection (only when manifest is genuinely present)
    if (existsSync(join(resolvedRoot, 'pyproject.toml'))) {
      languages.push('Python');
      if (!testCommand) testCommand = 'pytest';
    }
    if (existsSync(join(resolvedRoot, 'requirements.txt'))) {
      languages.push('Python');
    }
    if (existsSync(join(resolvedRoot, 'Cargo.toml'))) {
      languages.push('Rust');
      if (!testCommand) testCommand = 'cargo test';
    }
    if (existsSync(join(resolvedRoot, 'go.mod'))) {
      languages.push('Go');
      if (!testCommand) testCommand = 'go test ./...';
    }
    if (
      existsSync(join(resolvedRoot, 'platformio.ini')) ||
      existsSync(join(resolvedRoot, 'CMakeLists.txt'))
    ) {
      languages.push('C/C++');
    }

    // 4. Shallow top-level directory & doc discovery
    try {
      const rootEntries = readdirSync(resolvedRoot, { withFileTypes: true });
      for (const entry of rootEntries) {
        if (entry.isSymbolicLink()) continue;
        if (IGNORED_DIRS.has(entry.name) || SECRET_FILE_REGEX.test(entry.name)) {
          continue;
        }
        if (entry.isDirectory()) {
          if (!entry.name.startsWith('.')) {
            topLevelDirs.push(entry.name);
          }
          if (entry.name.toLowerCase() === 'docs') {
            documentationFiles.push('docs/');
          }
        } else if (entry.isFile()) {
          if (/^(?:README|CONTRIBUTING|ARCHITECTURE)\.md$/i.test(entry.name)) {
            documentationFiles.push(entry.name);
          }
        }
      }
    } catch {
      // Ignore top-level readdir failure
    }

    // 5. Existing agent instruction files (headings & concise bullets only)
    if (detectInstructions) {
      for (const candidate of ['AGENTS.md', 'GEMINI.md', 'CLAUDE.md']) {
        const p = join(resolvedRoot, candidate);
        if (existsSync(p) && isSafePathInsideRoot(resolvedRoot, p)) {
          instructionFiles.push(candidate);
          existingRuleHeadings.push(...extractInstructionHeadings(p, 12));
        }
      }
    }

    const baseContext: ScannedProjectContext = {
      resolvedRoot,
      projectName,
      languages: uniqueStrings(languages),
      frameworks: uniqueStrings(frameworks),
      topLevelDirs: topLevelDirs.slice(0, 12),
      conventions: detectConventions ? uniqueStrings(conventions) : [],
      documentationFiles: uniqueStrings(documentationFiles),
      instructionFiles: uniqueStrings(instructionFiles),
      existingRuleHeadings: uniqueStrings(existingRuleHeadings).slice(0, 24),
      testCommand: detectTestAndBuild ? testCommand : undefined,
      buildCommand: detectTestAndBuild ? buildCommand : undefined,
      typecheckCommand: detectTestAndBuild ? typecheckCommand : undefined,
      lintCommand: detectTestAndBuild ? lintCommand : undefined,
      relevantFiles: [],
      cacheHit: false,
      scanDurationMs: Number((performance.now() - started).toFixed(2)),
    };

    this.cache.set(`${resolvedRoot}::${optsKey}`, {
      resolvedRoot,
      manifestMtimeMs,
      cachedAt: now,
      value: baseContext,
    });

    const relevantFiles = analyzeFiles
      ? matchRelevantFiles(
          resolvedRoot,
          prompt,
          maxRelevantFiles,
          excludedDirs,
          excludedFiles
        )
      : [];
    return {
      ...baseContext,
      relevantFiles,
      scanDurationMs: Number((performance.now() - started).toFixed(2)),
    };
  }
}
