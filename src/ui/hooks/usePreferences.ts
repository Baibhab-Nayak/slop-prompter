import { useCallback, useState } from 'react';
import type { UserPreferences } from '../../engine/core/types';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  resetAllLocalData,
  resetPreferencesOnly,
  savePreferences,
} from '../../storage/localStore';

export function usePreferences() {
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadPreferences()
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        savePreferences(next);
        return next;
      });
    },
    []
  );

  const resetSettings = useCallback(() => {
    const defaults = resetPreferencesOnly();
    setPreferences(defaults);
    return defaults;
  }, []);

  const resetAllData = useCallback(() => {
    resetAllLocalData();
    setPreferences({ ...DEFAULT_PREFERENCES });
  }, []);

  return {
    preferences,
    updatePreferences,
    resetSettings,
    resetAllData,
  };
}
