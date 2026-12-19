import {
  ProjectAwarenessScanner,
  type ScannedProjectContext,
} from '../context/projectScanner';
import type {
  ProjectAwarenessConfig,
  ProjectPreferencesConfig,
} from '../config/types';
import type { InjectedContext } from '../engine/core/types';
import type {
  ProjectContextInput,
  UniversalEnhancementRequest,
} from '../shared/runtimeProtocol';

export interface ResolvedProjectContext {
  snapshot: ProjectContextInput;
  scanned: ScannedProjectContext | null;
  injectedContext: InjectedContext;
  contextWarnings: string[];
}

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

export class ContextProvider {
  private readonly scanner = new ProjectAwarenessScanner();

  public clearCache(): void {
    this.scanner.clearCache();
  }

  public resolve(
    request: UniversalEnhancementRequest,
    preferences: ProjectPreferencesConfig,
    options: { projectAwareness?: ProjectAwarenessConfig } = {}
  ): ResolvedProjectContext {
    const contextWarnings: string[] = [];
    const supplied = request.projectContext ?? {};
    const allowScan = options.projectAwareness?.enabled !== false;

    let scanned: ScannedProjectContext | null = null;
    if (allowScan && request.projectRoot && request.projectRoot.trim()) {
      try {
        scanned = this.scanner.scan(
          request.projectRoot,
          request.prompt,
          options.projectAwareness
        );
      } catch {
        contextWarnings.push(
          'Could not inspect projectRoot safely; continuing with supplied context.'
        );
      }
    }

    const languages = uniqueStrings([
      ...(supplied.languages ?? []),
      ...(scanned?.languages ?? []),
      ...(preferences.preferredLanguages ?? []),
    ]);
    const frameworks = uniqueStrings([
      ...(supplied.frameworks ?? []),
      ...(scanned?.frameworks ?? []),
    ]);
    const relevantFiles = uniqueStrings([
      ...(supplied.relevantFiles ?? []),
      ...(scanned?.relevantFiles ?? []),
    ]);
    const existingRuleHeadings = uniqueStrings([
      ...(supplied.existingRuleHeadings ?? []),
      ...(scanned?.existingRuleHeadings ?? []),
    ]);

    const projectName = supplied.projectName ?? scanned?.projectName;
    const testCommand = supplied.testCommand ?? scanned?.testCommand;
    const buildCommand = supplied.buildCommand ?? scanned?.buildCommand;
    const typecheckCommand =
      supplied.typecheckCommand ?? scanned?.typecheckCommand;

    const mergedScanned: ScannedProjectContext | null = scanned
      ? {
          ...scanned,
          projectName,
          languages,
          frameworks,
          relevantFiles,
          existingRuleHeadings,
          testCommand,
          buildCommand,
          typecheckCommand,
        }
      : languages.length > 0 ||
          frameworks.length > 0 ||
          relevantFiles.length > 0 ||
          testCommand ||
          existingRuleHeadings.length > 0
        ? {
            resolvedRoot: request.projectRoot ?? '',
            projectName,
            languages,
            frameworks,
            topLevelDirs: [],
            conventions: [],
            documentationFiles: [],
            instructionFiles: [],
            relevantFiles,
            existingRuleHeadings,
            testCommand,
            buildCommand,
            typecheckCommand,
            cacheHit: false,
            scanDurationMs: 0,
          }
        : null;

    const techStack = uniqueStrings([...languages, ...frameworks]);

    const constraints: string[] = [];
    for (const protectedPath of preferences.protectedPaths) {
      constraints.push(`Do not modify protected path: ${protectedPath}`);
    }

    const noteParts: string[] = [];
    if (supplied.notes?.trim()) noteParts.push(supplied.notes.trim());
    if (testCommand && preferences.runRelevantTests) {
      noteParts.push(`Verification command: ${testCommand}`);
    }
    if (typecheckCommand) {
      noteParts.push(`Typecheck command: ${typecheckCommand}`);
    }

    const snapshot: ProjectContextInput = {
      projectName,
      languages,
      frameworks,
      testCommand,
      buildCommand,
      typecheckCommand,
      relevantFiles,
      existingRuleHeadings,
      notes: noteParts.join(' · ') || undefined,
    };

    const injectedContext: InjectedContext = {
      techStack,
      targetFiles: relevantFiles,
      constraints: uniqueStrings(constraints),
      additionalNotes: noteParts.join('. '),
    };

    return { snapshot, scanned: mergedScanned, injectedContext, contextWarnings };
  }
}
