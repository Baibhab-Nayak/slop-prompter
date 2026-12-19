import { runAntigravityDiagnostics } from './diagnostics';
import {
  inspectAntigravityInstallation,
  installAntigravityIntegration,
  setAntigravityHookEnabled,
  uninstallAntigravityIntegration,
  type AntigravityInstallMode,
  type AntigravityInstallScope,
} from './installer';

function hasFlag(argv: string[], flag: string): boolean {
  return argv.includes(flag);
}

function getArgValue(argv: string[], flag: string): string | undefined {
  const idx = argv.indexOf(flag);
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const command = argv[0] ?? 'status';
  const scope: AntigravityInstallScope = hasFlag(argv, '--workspace')
    ? 'workspace'
    : 'global';
  const mode: AntigravityInstallMode = hasFlag(argv, '--hooks')
    ? 'hooks'
    : 'plugin';
  const workspaceRoot = getArgValue(argv, '--cwd');

  const opts = { scope, mode, workspaceRoot };

  switch (command) {
    case 'install': {
      const res = installAntigravityIntegration(opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'uninstall': {
      const res = uninstallAntigravityIntegration(opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'enable': {
      const res = setAntigravityHookEnabled(true, opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'disable': {
      const res = setAntigravityHookEnabled(false, opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'status': {
      const status = inspectAntigravityInstallation(opts);
      process.stdout.write(`${JSON.stringify(status, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'doctor': {
      const report = await runAntigravityDiagnostics(opts);
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      process.exit(report.ok ? 0 : 1);
      break;
    }
    default: {
      process.stderr.write(
        'Usage: antigravity-cli <install|uninstall|enable|disable|status|doctor> [--workspace] [--hooks] [--cwd <dir>]\n'
      );
      process.exit(1);
    }
  }
}

void main();
