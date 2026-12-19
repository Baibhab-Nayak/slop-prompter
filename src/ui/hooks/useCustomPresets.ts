import { useCallback, useState } from 'react';
import type { PromptPreset } from '../../engine/core/types';
import {
  deleteCustomPreset,
  loadCustomPresets,
  saveCustomPreset,
  updateCustomPreset,
  type PresetMutationResult,
} from '../../storage/localStore';

export function useCustomPresets() {
  const [customPresets, setCustomPresets] = useState<PromptPreset[]>(() =>
    loadCustomPresets()
  );

  const createPreset = useCallback(
    (input: {
      name: string;
      description: string;
      sampleInput: string;
    }): PresetMutationResult => {
      const result = saveCustomPreset(input);
      if (result.ok) {
        setCustomPresets(result.presets);
      }
      return result;
    },
    []
  );

  const editPreset = useCallback(
    (
      id: string,
      patch: { name: string; description: string; sampleInput: string }
    ): PresetMutationResult => {
      const result = updateCustomPreset(id, patch);
      if (result.ok) {
        setCustomPresets(result.presets);
      }
      return result;
    },
    []
  );

  const removePreset = useCallback((id: string) => {
    const next = deleteCustomPreset(id);
    setCustomPresets(next);
  }, []);

  const refreshPresets = useCallback(() => {
    setCustomPresets(loadCustomPresets());
  }, []);

  return {
    customPresets,
    createPreset,
    editPreset,
    removePreset,
    refreshPresets,
  };
}
