import { useCallback, useMemo, useState } from 'react';
import { BUILT_IN_PRESETS } from './engine';
import type {
  AmbiguityCandidate,
  HistoryEntry,
  InjectedContext,
  PlatformTarget,
  PromptPreset,
  TransformationResult,
  UserConfig,
} from './engine/core/types';
import {
  EMPTY_CONTEXT,
  loadSavedContext,
  saveContext,
} from './storage/localStore';
import { ContextInjectorDrawer } from './ui/components/ContextInjectorDrawer';
import { ControlStrip } from './ui/components/ControlStrip';
import { HeaderBar } from './ui/components/HeaderBar';
import { HeroSection } from './ui/components/HeroSection';
import { HistoryDrawer } from './ui/components/HistoryDrawer';
import { PresetBar } from './ui/components/PresetBar';
import { PresetsModal } from './ui/components/PresetsModal';
import { RepairModal } from './ui/components/RepairModal';
import { ResultsSection } from './ui/components/ResultsSection';
import { SettingsDrawer } from './ui/components/SettingsDrawer';
import { SlopInputPanel } from './ui/components/SlopInputPanel';
import { useCustomPresets } from './ui/hooks/useCustomPresets';
import { useLocalHistory } from './ui/hooks/useLocalHistory';
import { usePreferences } from './ui/hooks/usePreferences';
import { usePrompterEngine } from './ui/hooks/usePrompterEngine';

export function App() {
  const { preferences, updatePreferences, resetSettings, resetAllData } =
    usePreferences();
  const { history, addHistoryEntry, removeHistoryEntry, clearAllHistory } =
    useLocalHistory();
  const {
    customPresets,
    createPreset,
    editPreset,
    removePreset,
    refreshPresets,
  } = useCustomPresets();

  const [rawInput, setRawInput] = useState('');
  const [config, setConfig] = useState<UserConfig>(() => ({
    platform: preferences.defaultPlatform,
    mode: preferences.defaultMode,
    personality: preferences.defaultPersonality,
    dontBreakMyShit: preferences.defaultDontBreakMyShit,
    brutalMode: preferences.defaultBrutalMode,
    zeroContextMode: preferences.defaultZeroContextMode,
    injectedContext: loadSavedContext(),
  }));

  const [activeDrawer, setActiveDrawer] = useState<
    'context' | 'history' | 'settings' | 'repair' | 'presets' | null
  >(null);

  const handleEngineComplete = useCallback(
    (completed: TransformationResult) => {
      if (!preferences.autoSaveHistory) return;
      if (completed.status !== 'completed' || !completed.enhancedPrompt.trim()) {
        return;
      }
      addHistoryEntry({
        id: completed.id,
        createdAt: completed.createdAt,
        rawInput: completed.rawInput,
        enhancedPrompt: completed.enhancedPrompt,
        config: completed.config,
        slopScore: completed.slopScore,
        taskCategory: completed.ir?.taskClassification.primary ?? 'unknown',
        assumptions: completed.assumptions,
        validationWarnings: completed.validationReport?.warnings,
        validationStatus: completed.validationReport?.status,
      });
    },
    [addHistoryEntry, preferences.autoSaveHistory]
  );

  const {
    engineAvailable,
    pendingReason,
    isGenerating,
    result,
    validationError,
    clearValidationError,
    generate,
    iterate,
    switchPlatform,
    updateManualPrompt,
    updateAssumptions,
    selectRevision,
    repairExisting,
    restoreResult,
  } = usePrompterEngine({
    onComplete: handleEngineComplete,
  });

  const contextItemCount = useMemo(() => {
    const ctx = config.injectedContext;
    return (
      ctx.techStack.length +
      ctx.targetFiles.length +
      ctx.constraints.length +
      (ctx.additionalNotes.trim() ? 1 : 0)
    );
  }, [config.injectedContext]);

  const handleChangeConfig = useCallback(
    (patch: Partial<UserConfig>) => {
      setConfig((prev) => ({
        ...prev,
        ...patch,
      }));
      if (patch.platform && result && patch.platform !== result.config.platform) {
        switchPlatform(patch.platform);
      }
    },
    [result, switchPlatform]
  );

  const handleChangeContext = useCallback((nextContext: InjectedContext) => {
    saveContext(nextContext);
    setConfig((prev) => ({
      ...prev,
      injectedContext: nextContext,
    }));
  }, []);

  const handleResetContext = useCallback(() => {
    saveContext(EMPTY_CONTEXT);
    setConfig((prev) => ({
      ...prev,
      injectedContext: EMPTY_CONTEXT,
    }));
  }, []);

  const handleSelectPreset = useCallback(
    (preset: PromptPreset) => {
      // Populate editable input while preserving user's selected platform & preferences
      setRawInput(preset.sampleInput);
      clearValidationError();
      setConfig((prev) => ({
        ...prev,
        selectedPresetId: preset.id,
      }));
    },
    [clearValidationError]
  );

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleGenerate = useCallback(() => {
    const output = generate(rawInput, config);
    if (output) {
      window.requestAnimationFrame(() => {
        scrollToSection('results-section');
      });
    }
  }, [config, generate, rawInput]);

  const handleSwitchResultPlatform = useCallback(
    (platform: PlatformTarget) => {
      setConfig((prev) => ({ ...prev, platform }));
      switchPlatform(platform);
    },
    [switchPlatform]
  );

  const handleSelectAmbiguity = useCallback(
    (candidate: AmbiguityCandidate) => {
      const nextConfig: UserConfig = {
        ...config,
        selectedAmbiguityId: candidate.id,
      };
      setConfig(nextConfig);
      generate(rawInput, nextConfig);
    },
    [config, generate, rawInput]
  );

  const handleOpenHistoryInEditor = useCallback(
    (entry: HistoryEntry) => {
      setRawInput(entry.rawInput);
      setConfig(structuredClone(entry.config));
      restoreResult({
        id: entry.id,
        createdAt: entry.createdAt,
        status: 'completed',
        rawInput: entry.rawInput,
        enhancedPrompt: entry.enhancedPrompt,
        config: structuredClone(entry.config),
        ir: null,
        slopScore: entry.slopScore,
        changes: [],
        assumptions: entry.assumptions ?? [],
        ambiguities: [],
        critique: [],
      });
      window.requestAnimationFrame(() => {
        scrollToSection('results-section');
      });
    },
    [restoreResult]
  );

  const handleResetSettingsOnly = useCallback(() => {
    const defaults = resetSettings();
    setConfig((prev) => ({
      ...prev,
      platform: defaults.defaultPlatform,
      mode: defaults.defaultMode,
      personality: defaults.defaultPersonality,
      dontBreakMyShit: defaults.defaultDontBreakMyShit,
      brutalMode: defaults.defaultBrutalMode,
      zeroContextMode: defaults.defaultZeroContextMode,
    }));
  }, [resetSettings]);

  const handleResetAllData = useCallback(() => {
    resetAllData();
    clearAllHistory();
    refreshPresets();
    setConfig({
      platform: 'antigravity',
      mode: 'detailed',
      personality: 'direct',
      dontBreakMyShit: true,
      brutalMode: false,
      zeroContextMode: false,
      injectedContext: EMPTY_CONTEXT,
    });
  }, [clearAllHistory, refreshPresets, resetAllData]);

  const allPresetsForBar = useMemo(
    () => [...customPresets, ...BUILT_IN_PRESETS],
    [customPresets]
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <HeaderBar
        historyCount={history.length}
        contextCount={contextItemCount}
        activeSection={result ? 'results' : 'workspace'}
        hasResult={Boolean(result)}
        onNavigateWorkspace={() => scrollToSection('top')}
        onNavigateResults={() => scrollToSection('results-section')}
        onOpenRepair={() => setActiveDrawer('repair')}
        onOpenContext={() => setActiveDrawer('context')}
        onOpenHistory={() => setActiveDrawer('history')}
        onOpenSettings={() => setActiveDrawer('settings')}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <HeroSection engineAvailable={engineAvailable} />

        {/* Primary Composer */}
        <section aria-label="Prompt composer" className="space-y-4">
          <PresetBar
            presets={allPresetsForBar}
            customCount={customPresets.length}
            activePresetId={config.selectedPresetId}
            onSelectPreset={handleSelectPreset}
            onOpenPresetsModal={() => setActiveDrawer('presets')}
          />

          <SlopInputPanel
            value={rawInput}
            error={validationError}
            onChange={(next) => {
              setRawInput(next);
              if (validationError) clearValidationError();
            }}
            onClear={() => {
              setRawInput('');
              clearValidationError();
              setConfig((prev) => ({ ...prev, selectedPresetId: undefined }));
            }}
            onSubmit={handleGenerate}
          />

          <ControlStrip
            config={config}
            showHints={preferences.showContextualHints}
            isGenerating={isGenerating}
            contextItemCount={contextItemCount}
            onChangeConfig={handleChangeConfig}
            onOpenContextDrawer={() => setActiveDrawer('context')}
            onGenerate={handleGenerate}
          />
        </section>

        {/* Dedicated Results Experience */}
        {result && (
          <div className="mt-8 border-t border-border pt-6">
            <ResultsSection
              result={result}
              engineAvailable={engineAvailable}
              pendingReason={pendingReason}
              onRegenerate={handleGenerate}
              onSwitchPlatform={handleSwitchResultPlatform}
              onIterate={iterate}
              onUpdateManualPrompt={updateManualPrompt}
              onUpdateAssumptions={updateAssumptions}
              onSelectRevision={selectRevision}
              onSelectAmbiguity={handleSelectAmbiguity}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-surface-subtle">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 font-mono text-[11px] text-ink-dim sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>SLOP PROMPTER · Garbage in. Great prompts out.</span>
          <span>
            100% local frontend · No API keys · Open-source MIT utility
          </span>
        </div>
      </footer>

      {/* Drawers & Modals */}
      <ContextInjectorDrawer
        open={activeDrawer === 'context'}
        context={config.injectedContext}
        onClose={() => setActiveDrawer(null)}
        onChangeContext={handleChangeContext}
        onResetContext={handleResetContext}
      />

      <HistoryDrawer
        open={activeDrawer === 'history'}
        entries={history}
        onClose={() => setActiveDrawer(null)}
        onOpenInEditor={handleOpenHistoryInEditor}
        onDeleteEntry={removeHistoryEntry}
        onClearHistory={clearAllHistory}
      />

      <SettingsDrawer
        open={activeDrawer === 'settings'}
        preferences={preferences}
        historyCount={history.length}
        onClose={() => setActiveDrawer(null)}
        onUpdatePreferences={updatePreferences}
        onClearHistory={clearAllHistory}
        onResetSettings={handleResetSettingsOnly}
        onResetAll={handleResetAllData}
      />

      <PresetsModal
        open={activeDrawer === 'presets'}
        builtInPresets={BUILT_IN_PRESETS}
        customPresets={customPresets}
        currentInput={rawInput}
        activePresetId={config.selectedPresetId}
        onClose={() => setActiveDrawer(null)}
        onSelectPreset={handleSelectPreset}
        onCreatePreset={createPreset}
        onUpdatePreset={editPreset}
        onDeletePreset={removePreset}
      />

      <RepairModal
        open={activeDrawer === 'repair'}
        config={config}
        onClose={() => setActiveDrawer(null)}
        onRepair={repairExisting}
        onUseInWorkbench={(repairedRes) => {
          setRawInput(repairedRes.rawInput);
          restoreResult(repairedRes);
          window.requestAnimationFrame(() => {
            scrollToSection('results-section');
          });
        }}
      />
    </div>
  );
}

export default App;
