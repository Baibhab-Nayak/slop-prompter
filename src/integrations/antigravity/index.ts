export type {
  AntigravityHookOptions,
  AntigravityInjectStep,
  AntigravityPreInvocationInput,
  AntigravityPreInvocationOutput,
} from './types';
export {
  buildAntigravityRequest,
  emptyAntigravityOutput,
  executeAntigravityHook,
  parseAntigravityInput,
  serializeAntigravityOutput,
  type AntigravityHookResult,
} from './adapter';
export {
  hasAlreadyInjectedPrompt,
  hashPromptInput,
  recordInjectedPrompt,
} from './scratchState';
export {
  buildAntigravityHookEntry,
  inspectAntigravityInstallation,
  installAntigravityIntegration,
  resolveAntigravityRoot,
  setAntigravityHookEnabled,
  uninstallAntigravityIntegration,
  type AntigravityInstallMode,
  type AntigravityInstallResult,
  type AntigravityInstallScope,
  type AntigravityInstallStatus,
  type InstallAntigravityOptions,
} from './installer';
export {
  runAntigravityDiagnostics,
  type AntigravityDiagnosticReport,
  type DiagnosticCheck,
} from './diagnostics';
