import { existsSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { resolveSlopHomeDir } from './environment';
import { uninstallSinglePlatform } from './platformDrivers';
import { stopRuntime } from './runtimeLifecycle';
import type {
  InstallerPathOverrides,
  SupportedPlatformId,
  UninstallScope,
} from './types';

export interface UninstallOptions extends InstallerPathOverrides {
  scope: UninstallScope;
  platforms?: SupportedPlatformId[];
  /** Required to be true when scope === 'complete_removal' */
  confirmCompleteRemoval?: boolean;
}

export interface UninstallResult {
  ok: boolean;
  scope: UninstallScope;
  removedPlatforms: SupportedPlatformId[];
  removedPaths: string[];
  preservedItems: string[];
  message: string;
}

const ALL_PLATFORMS: SupportedPlatformId[] = [
  'antigravity',
  'claude-code',
  'codex',
];

export async function runUninstaller(
  options: UninstallOptions
): Promise<UninstallResult> {
  const slopHomeDir = resolveSlopHomeDir(options.slopHomeDir);

  if (
    options.scope === 'complete_removal' &&
    !options.confirmCompleteRemoval
  ) {
    return {
      ok: false,
      scope: options.scope,
      removedPlatforms: [],
      removedPaths: [],
      preservedItems: [slopHomeDir],
      message:
        'Complete removal requires explicit confirmation (--confirm or confirmCompleteRemoval: true). No files were deleted.',
    };
  }

  const removedPlatforms: SupportedPlatformId[] = [];
  const removedPaths: string[] = [];
  const preservedItems: string[] = [];

  // 1. Stop runtime when removing app or wiping completely
  if (options.scope !== 'integrations_only') {
    await stopRuntime({ slopHomeDir });
  }

  // 2. Remove requested or all platform integrations safely (never deletes unrelated platform files)
  const targetPlatforms =
    options.platforms && options.platforms.length > 0
      ? options.platforms
      : ALL_PLATFORMS;

  for (const id of targetPlatforms) {
    const res = uninstallSinglePlatform(id, { ...options, slopHomeDir });
    if (res.removed.length > 0) {
      removedPlatforms.push(id);
      removedPaths.push(...res.removed);
    }
  }

  if (options.scope === 'integrations_only') {
    preservedItems.push(
      `Shared runtime & user configuration under ${slopHomeDir}`,
      'Any project-level .slop-prompter.json files'
    );
    return {
      ok: true,
      scope: options.scope,
      removedPlatforms,
      removedPaths,
      preservedItems,
      message:
        removedPlatforms.length > 0
          ? `Removed integrations (${removedPlatforms.join(', ')}) while keeping runtime and user data intact.`
          : 'No platform integrations were found to remove.',
    };
  }

  if (options.scope === 'preserve_user_data') {
    for (const rel of ['runtime', 'install-manifest.json', 'runtime.json']) {
      const target = join(slopHomeDir, rel);
      if (existsSync(target)) {
        rmSync(target, { recursive: true, force: true });
        removedPaths.push(target);
      }
    }

    preservedItems.push(
      `User preferences (${join(slopHomeDir, 'config.json')})`,
      `Session state, backups & logs (${join(slopHomeDir, 'state')}, ${join(slopHomeDir, 'backups')})`,
      'Project-level .slop-prompter.json files & unrelated platform settings'
    );

    return {
      ok: true,
      scope: options.scope,
      removedPlatforms,
      removedPaths,
      preservedItems,
      message:
        'Uninstalled Slop Prompter runtime and platform integrations while preserving your configuration and history.',
    };
  }

  // scope === 'complete_removal' with explicit confirmation & root/home safety guard
  const resolvedHome = resolve(slopHomeDir);
  const userHome = resolve(homedir());
  const isRootOrUserHome =
    dirname(resolvedHome) === resolvedHome ||
    resolvedHome.toLowerCase() === userHome.toLowerCase();
  if (isRootOrUserHome) {
    return {
      ok: false,
      scope: options.scope,
      removedPlatforms,
      removedPaths,
      preservedItems: [resolvedHome],
      message: `Refused complete removal of unsafe directory "${resolvedHome}". Set SLOP_PROMPTER_HOME to a dedicated directory.`,
    };
  }

  if (existsSync(resolvedHome)) {
    rmSync(resolvedHome, { recursive: true, force: true });
    removedPaths.push(resolvedHome);
  }

  preservedItems.push(
    'Your project repositories, source code, and unrelated platform hooks/configs'
  );

  return {
    ok: true,
    scope: options.scope,
    removedPlatforms,
    removedPaths,
    preservedItems,
    message: `Completed full Slop Prompter removal (${removedPaths.length} item(s) deleted; user projects untouched).`,
  };
}
