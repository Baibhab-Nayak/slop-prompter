import { createInterface } from 'node:readline';
import {
  checkForUpdates,
  detectEnvironment,
  detectPlatforms,
  getRuntimeLifecycleStatus,
  restartRuntime,
  rollbackUpdate,
  runSafeUpdate,
  runUninstaller,
  runUniversalInstall,
  setRuntimeGlobalEnabled,
  startRuntime,
  stopRuntime,
  verifyInstallation,
  type InstallMode,
  type SupportedPlatformId,
  type UninstallScope,
} from '../installer';
import type { PersonalityMode } from '../engine/core/types';
import type { AdaptiveEnhancementMode } from '../shared/runtimeProtocol';

const VALID_PLATFORMS = new Set<SupportedPlatformId>([
  'antigravity',
  'claude-code',
  'codex',
]);

function getArgValue(argv: string[], flag: string): string | undefined {
  const idx = argv.indexOf(flag);
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : undefined;
}

function parsePlatformsFlag(
  raw: string | undefined
): SupportedPlatformId[] | undefined {
  if (!raw) return undefined;
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean) as SupportedPlatformId[];
}

function askQuestion(promptText: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function printBanner(): void {
  process.stdout.write(
    '\nSlop Prompter V2 — Local Prompt Enhancement Installer & Lifecycle Manager\n' +
      '-------------------------------------------------------------------------\n'
  );
}

function printUsage(): void {
  process.stdout.write(
    [
      'Usage: slop-prompter <command> [options]',
      '',
      'Installation & Maintenance:',
      '  install [--recommended | --custom] [--platforms antigravity,claude-code,codex]',
      '          [--intensity auto|minimal|focused|detailed|extreme] [--no-awareness]',
      '          [--start] [--port 4318] [--yes]',
      '  detect                      Detect OS, Node version, and installed coding agents',
      '  verify | doctor             Verify runtime, config, permissions, and integrations',
      '  update [--check]            Safely update runtime/adapters while preserving user data',
      '  rollback                    Restore previous snapshot if an update fails',
      '  uninstall [--mode integrations_only|preserve_user_data|complete_removal] [--confirm]',
      '',
      'Runtime Lifecycle:',
      '  start [--port <port>]       Start local loopback runtime (127.0.0.1)',
      '  stop                        Stop local runtime gracefully',
      '  restart                     Restart local runtime',
      '  status                      Show runtime & platform integration status',
      '  health                      Check runtime /v2/health status',
      '  enable | disable            Enable or pause global enhancement without uninstalling',
      '',
    ].join('\n')
  );
}

async function handleInstall(argv: string[]): Promise<number> {
  printBanner();
  const isCustom = argv.includes('--custom');
  const mode: InstallMode = isCustom ? 'custom' : 'recommended';
  const yes = argv.includes('--yes') || argv.includes('-y');
  let selectedPlatforms = parsePlatformsFlag(getArgValue(argv, '--platforms'));
  let autoStartRuntime = argv.includes('--start');
  let projectAwareness = argv.includes('--no-awareness') ? false : true;
  let defaultIntensity = getArgValue(
    argv,
    '--intensity'
  ) as AdaptiveEnhancementMode | undefined;
  const defaultPersonality = getArgValue(
    argv,
    '--personality'
  ) as PersonalityMode | undefined;
  const portRaw = getArgValue(argv, '--port');
  const port = portRaw ? Number(portRaw) : undefined;

  process.stdout.write('[1/4] Detecting environment and coding agents...\n');
  const env = await detectEnvironment();
  for (const p of env.platforms) {
    process.stdout.write(
      `  - ${p.displayName}: ${p.detected ? 'Detected' : 'Not detected'} (${p.detectionReason})\n`
    );
  }

  let consentConfirmed = yes;

  if (isCustom && !yes && process.stdin.isTTY) {
    const platInput = await askQuestion(
      'Enter platforms to configure (comma-separated: antigravity,claude-code,codex, or none): '
    );
    if (platInput.toLowerCase() === 'none') {
      selectedPlatforms = [];
    } else if (platInput) {
      selectedPlatforms = parsePlatformsFlag(platInput);
    }

    const startAns = await askQuestion(
      'Start background loopback runtime automatically after install? (y/N): '
    );
    autoStartRuntime = /^y/i.test(startAns);

    const awareAns = await askQuestion(
      'Enable local Project Awareness scanning? (Y/n): '
    );
    projectAwareness = !/^n/i.test(awareAns);

    const modeAns = await askQuestion(
      'Default enhancement intensity [auto/minimal/focused/detailed/extreme] (auto): '
    );
    if (modeAns) defaultIntensity = modeAns as AdaptiveEnhancementMode;
  }

  if (selectedPlatforms?.some((p) => !VALID_PLATFORMS.has(p))) {
    const bad = selectedPlatforms.filter((p) => !VALID_PLATFORMS.has(p));
    process.stderr.write(
      `Error: Unsupported platform(s): ${bad.join(', ')}. Supported: antigravity, claude-code, codex.\n`
    );
    return 1;
  }

  const willModifyPlatforms =
    (selectedPlatforms && selectedPlatforms.length > 0) ||
    (!selectedPlatforms && env.platforms.some((p) => p.detected));

  if (willModifyPlatforms && !consentConfirmed) {
    if (process.stdin.isTTY) {
      const answer = await askQuestion(
        '\n[2/4] Allow Slop Prompter to update configuration files for selected platforms? (Backups will be created) [y/N]: '
      );
      consentConfirmed = /^y/i.test(answer);
    } else {
      process.stderr.write(
        'Consent required to modify platform hook/settings files. Re-run with --yes or interactively.\n'
      );
      return 1;
    }
  }

  process.stdout.write('[3/4] Installing runtime, config, and adapters...\n');
  const result = await runUniversalInstall({
    mode,
    platforms: selectedPlatforms,
    autoStartRuntime,
    projectAwareness,
    defaultIntensity,
    defaultPersonality,
    port,
    consentConfirmed: consentConfirmed || !willModifyPlatforms,
  });

  process.stdout.write('[4/4] Verification summary:\n');
  for (const chk of result.verification.checks) {
    process.stdout.write(
      `  [${chk.passed ? 'OK' : 'FAIL'}] ${chk.label}: ${chk.detail}\n`
    );
    if (!chk.passed && chk.recoveryHint) {
      process.stdout.write(`         Recovery: ${chk.recoveryHint}\n`);
    }
  }

  if (result.manualSteps.length > 0) {
    process.stdout.write('\nRequired Manual Steps:\n');
    for (const step of result.manualSteps) {
      process.stdout.write(`  * ${step}\n`);
    }
  }

  process.stdout.write(`\n${result.message}\n`);
  return result.ok ? 0 : 1;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0] ?? 'help';

  switch (cmd) {
    case 'install': {
      process.exit(await handleInstall(argv));
      break;
    }
    case 'detect': {
      const env = await detectEnvironment();
      process.stdout.write(`${JSON.stringify(env, null, 2)}\n`);
      process.exit(env.nodeSupported ? 0 : 1);
      break;
    }
    case 'verify':
    case 'doctor': {
      const report = await verifyInstallation();
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      process.exit(report.ok ? 0 : 1);
      break;
    }
    case 'update': {
      if (argv.includes('--check')) {
        const chk = checkForUpdates();
        process.stdout.write(`${JSON.stringify(chk, null, 2)}\n`);
        process.exit(chk.compatible ? 0 : 1);
      } else {
        const res = await runSafeUpdate();
        process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
        process.exit(res.ok ? 0 : 1);
      }
      break;
    }
    case 'rollback': {
      const res = await rollbackUpdate();
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'uninstall': {
      const modeArg = (getArgValue(argv, '--mode') ??
        'preserve_user_data') as UninstallScope;
      const confirm = argv.includes('--confirm') || argv.includes('--yes');
      const platforms = parsePlatformsFlag(getArgValue(argv, '--platforms'));
      const res = await runUninstaller({
        scope: modeArg,
        platforms,
        confirmCompleteRemoval: confirm,
      });
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'start': {
      const portRaw = getArgValue(argv, '--port');
      const port = portRaw ? Number(portRaw) : undefined;
      const res = await startRuntime({ port });
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.running ? 0 : 1);
      break;
    }
    case 'stop': {
      const res = await stopRuntime();
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'restart': {
      const portRaw = getArgValue(argv, '--port');
      const port = portRaw ? Number(portRaw) : undefined;
      const res = await restartRuntime({ port });
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.running ? 0 : 1);
      break;
    }
    case 'status': {
      const runtime = await getRuntimeLifecycleStatus();
      const platforms = await detectPlatforms();
      process.stdout.write(
        `${JSON.stringify({ runtime, platforms }, null, 2)}\n`
      );
      process.exit(0);
      break;
    }
    case 'health': {
      const runtime = await getRuntimeLifecycleStatus();
      process.stdout.write(`${JSON.stringify(runtime, null, 2)}\n`);
      process.exit(runtime.healthy ? 0 : 1);
      break;
    }
    case 'enable': {
      const res = setRuntimeGlobalEnabled(true);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'disable': {
      const res = setRuntimeGlobalEnabled(false);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    default: {
      printUsage();
      process.exit(cmd === 'help' || cmd === '--help' ? 0 : 1);
    }
  }
}

void main();
