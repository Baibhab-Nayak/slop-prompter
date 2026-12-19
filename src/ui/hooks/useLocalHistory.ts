import { useCallback, useState } from 'react';
import type { HistoryEntry } from '../../engine/core/types';
import {
  appendHistory,
  clearHistory,
  deleteHistoryEntry,
  loadHistory,
} from '../../storage/localStore';

export function useLocalHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  const addHistoryEntry = useCallback((entry: HistoryEntry) => {
    const updated = appendHistory(entry);
    setHistory(updated);
  }, []);

  const removeHistoryEntry = useCallback((id: string) => {
    const updated = deleteHistoryEntry(id);
    setHistory(updated);
  }, []);

  const clearAllHistory = useCallback(() => {
    clearHistory();
    setHistory([]);
  }, []);

  return {
    history,
    addHistoryEntry,
    removeHistoryEntry,
    clearAllHistory,
  };
}
