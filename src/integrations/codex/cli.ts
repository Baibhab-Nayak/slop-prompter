import { runCodexDiagnostics } from './diagnostics';
import {
  inspectCodexInstallation,
  installCodexIntegration,
  setCodexHookEnabled,
  uninstallCodexIntegration,
  type CodexInstallScope,
} from './installer';

function getArgValue(argv: string[], flag: string): string | undefined {
  const idx = argv.indexOf(flag);
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const command = argv[0] ?? 'status';
  const scope: CodexInstallScope = argv.includes('--project')
    ? 'project'
    : 'user';
  const workspaceRoot = getArgValue(argv, '--cwd');
  const withAgentsMd = argv.includes('--agents-md');
  const opts = { scope, workspaceRoot, withAgentsMd };

  switch (command) {
    case 'install': {
      const res = installCodexIntegration(opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'uninstall': {
      const res = uninstallCodexIntegration(opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'enable': {
      const res = setCodexHookEnabled(true, opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'disable': {
      const res = setCodexHookEnabled(false, opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'status': {
      const status = inspectCodexInstallation(opts);
      process.stdout.write(`${JSON.stringify(status, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'doctor': {
      const report = await runCodexDiagnostics(opts);
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      process.exit(report.ok ? 0 : 1);
      break;
    }
    default: {
      process.stderr.write(
        'Usage: codex-cli <install|uninstall|enable|disable|status|doctor> [--user|--project] [--agents-md] [--cwd <dir>]\n'
      );
      process.exit(1);
    }
  }
}

void main();
