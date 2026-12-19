import { useCallback, useState } from 'react';
import type {
  IterationAction,
  PlatformTarget,
  PrompterEngine,
  RepairResult,
  TaggedItem,
  TransformationResult,
  UserConfig,
} from '../../engine/core/types';
import {
  EngineValidationError,
  slopPrompterEngine,
} from '../../engine';

export interface UsePrompterEngineOptions {
  engine?: PrompterEngine;
  onComplete?: (result: TransformationResult) => void;
}

export function usePrompterEngine(options: UsePrompterEngineOptions = {}) {
  const engine = options.engine ?? slopPrompterEngine;
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<TransformationResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const clearValidationError = useCallback(() => {
    setValidationError(null);
  }, []);

  const generate = useCallback(
    (rawInput: string, config: UserConfig) => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        setValidationError(
          'Drop something into the input box first — even a two-word mess works.'
        );
        return null;
      }

      setValidationError(null);
      setIsGenerating(true);

      try {
        const nextResult = engine.transform({
          rawInput,
          config,
        });

        setResult(nextResult);
        setIsGenerating(false);

        if (nextResult.status === 'completed' && options.onComplete) {
          options.onComplete(nextResult);
        }

        return nextResult;
      } catch (err) {
        setIsGenerating(false);
        const message =
          err instanceof EngineValidationError
            ? err.message
            : 'Unable to process this prompt input.';
        setValidationError(message);
        return null;
      }
    },
    [engine, options]
  );

  const iterate = useCallback(
    (action: IterationAction, customInstruction?: string) => {
      if (!result) return null;
      setIsGenerating(true);
      const nextResult = engine.iterate({
        previousResult: result,
        action,
        customInstruction,
      });
      setResult(nextResult);
      setIsGenerating(false);
      return nextResult;
    },
    [engine, result]
  );

  const switchPlatform = useCallback(
    (platform: PlatformTarget) => {
      if (!result) return null;
      const nextResult = engine.switchPlatform(result, platform);
      setResult(nextResult);
      return nextResult;
    },
    [engine, result]
  );

  const updateManualPrompt = useCallback((editedPrompt: string) => {
    setResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        enhancedPrompt: editedPrompt,
      };
    });
  }, []);

  const updateAssumptions = useCallback(
    (assumptions: TaggedItem[]) => {
      if (!result || !engine.updateAssumptions) return null;
      const next = engine.updateAssumptions(result, assumptions);
      setResult(next);
      return next;
    },
    [engine, result]
  );

  const selectRevision = useCallback((revisionId: string) => {
    setResult((prev) => {
      if (!prev || !prev.revisions) return prev;
      const found = prev.revisions.find((r) => r.id === revisionId);
      if (!found) return prev;
      return {
        ...prev,
        enhancedPrompt: found.enhancedPrompt,
        config: structuredClone(found.config),
      };
    });
  }, []);

  const repairExisting = useCallback(
    (rawExistingPrompt: string, config: UserConfig): RepairResult | null => {
      if (!engine.repair) return null;
      return engine.repair(rawExistingPrompt, config);
    },
    [engine]
  );

  const restoreResult = useCallback((restored: TransformationResult) => {
    setValidationError(null);
    setResult(restored);
  }, []);

  const clearResult = useCallback(() => {
    setResult(null);
  }, []);

  return {
    engineAvailable: engine.isAvailable,
    engineVersion: engine.version,
    pendingReason: engine.pendingReason,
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
    clearResult,
  };
}
