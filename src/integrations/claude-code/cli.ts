import { runClaudeCodeDiagnostics } from './diagnostics';
import {
  inspectClaudeCodeInstallation,
  installClaudeCodeIntegration,
  setClaudeCodeHookEnabled,
  uninstallClaudeCodeIntegration,
  type ClaudeCodeInstallMode,
  type ClaudeCodeInstallScope,
} from './installer';

function getScope(argv: string[]): ClaudeCodeInstallScope {
  if (argv.includes('--project')) return 'project';
  if (argv.includes('--local')) return 'local';
  return 'user';
}

function getArgValue(argv: string[], flag: string): string | undefined {
  const idx = argv.indexOf(flag);
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const command = argv[0] ?? 'status';
  const scope = getScope(argv);
  const mode: ClaudeCodeInstallMode = argv.includes('--plugin')
    ? 'plugin'
    : 'settings';
  const workspaceRoot = getArgValue(argv, '--cwd');
  const opts = { scope, mode, workspaceRoot };

  switch (command) {
    case 'install': {
      const res = installClaudeCodeIntegration(opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'uninstall': {
      const res = uninstallClaudeCodeIntegration(opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'enable': {
      const res = setClaudeCodeHookEnabled(true, opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'disable': {
      const res = setClaudeCodeHookEnabled(false, opts);
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'status': {
      const status = inspectClaudeCodeInstallation(opts);
      process.stdout.write(`${JSON.stringify(status, null, 2)}\n`);
      process.exit(0);
      break;
    }
    case 'doctor': {
      const report = await runClaudeCodeDiagnostics(opts);
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      process.exit(report.ok ? 0 : 1);
      break;
    }
    default: {
      process.stderr.write(
        'Usage: claude-code-cli <install|uninstall|enable|disable|status|doctor> [--user|--project|--local] [--plugin] [--cwd <dir>]\n'
      );
      process.exit(1);
    }
  }
}

void main();
