import type { PersonalityMode } from '../engine/core/types';
import type { AdaptiveEnhancementMode } from '../shared/runtimeProtocol';

export type SupportedPlatformId = 'antigravity' | 'claude-code' | 'codex';
export type InstallMode = 'recommended' | 'custom';
export type UninstallScope =
  | 'integrations_only'
  | 'preserve_user_data'
  | 'complete_removal';

export interface PlatformDetectionInfo {
  id: SupportedPlatformId;
  displayName: string;
  detected: boolean;
  detectionReason: string;
  supportedMethod: string;
  installed: boolean;
  enabled: boolean;
  configStatus: 'configured' | 'unconfigured' | 'not_installed';
  runtimeConnected: boolean;
  manualNotes: string[];
}

export interface EnvironmentCheckResult {
  os: string;
  osSupported: 'verified_windows' | 'experimental_posix';
  nodeVersion: string;
  nodeSupported: boolean;
  repoRoot: string;
  slopHomeDir: string;
  slopHomeWritable: boolean;
  runtimeBundleBuilt: boolean;
  defaultPortAvailable: boolean;
  portChecked: number;
  platforms: PlatformDetectionInfo[];
}

export interface InstallManifestV2 {
  schemaVersion: 1;
  installedVersion: string;
  installedAt: string;
  updatedAt: string;
  installMode: InstallMode;
  repoRoot: string;
  slopHomeDir: string;
  runtimeStagedPath: string;
  platforms: Partial<
    Record<
      SupportedPlatformId,
      {
        installed: boolean;
        installedAt: string;
        targetPath: string;
        backupPath?: string;
      }
    >
  >;
}

export interface InstallerPathOverrides {
  repoRoot?: string;
  slopHomeDir?: string;
  antigravityConfigRoot?: string;
  claudeUserDir?: string;
  codexHomeDir?: string;
  workspaceRoot?: string;
}

export interface UniversalInstallOptions extends InstallerPathOverrides {
  mode: InstallMode;
  platforms?: SupportedPlatformId[];
  autoStartRuntime?: boolean;
  autoEnhance?: boolean;
  projectAwareness?: boolean;
  defaultIntensity?: AdaptiveEnhancementMode;
  defaultPersonality?: PersonalityMode;
  dontBreakMyShit?: boolean;
  port?: number;
  /** Must be true before modifying any external platform config */
  consentConfirmed?: boolean;
}

export interface VerificationCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  recoveryHint?: string;
}

export interface InstallationVerificationReport {
  ok: boolean;
  checks: VerificationCheckItem[];
}

export interface UniversalInstallResult {
  ok: boolean;
  mode: InstallMode;
  installedVersion: string;
  installedPlatforms: SupportedPlatformId[];
  skippedPlatforms: Array<{ id: SupportedPlatformId; reason: string }>;
  conflicts: string[];
  manualSteps: string[];
  runtimeStarted: boolean;
  verification: InstallationVerificationReport;
  message: string;
}

export interface RuntimeLifecycleState {
  running: boolean;
  pid?: number;
  url?: string;
  port?: number;
  healthy: boolean;
  enabled: boolean;
  staleCleaned?: boolean;
  message: string;
}
