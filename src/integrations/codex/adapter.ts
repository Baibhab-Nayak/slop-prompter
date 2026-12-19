import { SlopPrompterRuntime } from '../../runtime/runtimeCore';
import type {
  DeliveryStatus,
  UniversalEnhancementRequest,
  UniversalEnhancementResponse,
} from '../../shared/runtimeProtocol';
import {
  callLoopbackRuntimeIfRunning,
  resolveLoopbackServerInfo,
} from '../shared/loopbackClient';
import {
  isDuplicateSessionTurn,
  recordSessionTurn,
} from '../shared/turnDedupeState';
import type {
  CodexHookOptions,
  CodexUserPromptSubmitInput,
  CodexUserPromptSubmitOutput,
} from './types';

export function emptyCodexOutput(): CodexUserPromptSubmitOutput {
  return {};
}

export function parseCodexInput(
  rawStdin: string
): CodexUserPromptSubmitInput | null {
  const trimmed = rawStdin.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as CodexUserPromptSubmitInput;
  } catch {
    return null;
  }
}

export function buildCodexRequest(
  payload: CodexUserPromptSubmitInput
): UniversalEnhancementRequest | null {
  if (
    payload.hook_event_name &&
    payload.hook_event_name !== 'UserPromptSubmit'
  ) {
    return null;
  }

  const rawPrompt = typeof payload.prompt === 'string' ? payload.prompt : '';
  if (!rawPrompt.trim()) {
    return null;
  }

  const projectRoot =
    typeof payload.cwd === 'string' && payload.cwd.trim()
      ? payload.cwd
      : undefined;

  return {
    protocolVersion: '2.0',
    platform: 'codex',
    prompt: rawPrompt,
    sessionId: payload.session_id,
    projectRoot,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: 'compact_spec',
      maxContextChars: 950,
      firesPerModelCall: false,
    },
  };
}

export function serializeCodexOutput(
  response: UniversalEnhancementResponse
): CodexUserPromptSubmitOutput {
  if (
    (response.status !== 'enhanced' &&
      response.status !== 'needs_clarification') ||
    !response.enhancedGuidance.text.trim()
  ) {
    return emptyCodexOutput();
  }

  return {
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: response.enhancedGuidance.text,
    },
  };
}

export interface CodexHookResult {
  output: CodexUserPromptSubmitOutput;
  response?: UniversalEnhancementResponse;
  source: 'loopback' | 'in_process' | 'gated_or_skipped' | 'fail_open';
  deliveryStatus?: DeliveryStatus;
}

function resolveCodexDeliveryStatus(
  output: CodexUserPromptSubmitOutput,
  response?: UniversalEnhancementResponse
): DeliveryStatus {
  if (!response) return 'not_attempted';
  if (output.hookSpecificOutput?.additionalContext) return 'delivered';
  if (response.processingRecord?.deliveryStatus) {
    return response.processingRecord.deliveryStatus;
  }
  return response.status === 'skipped' ? 'skipped' : 'not_attempted';
}

/**
 * OpenAI Codex UserPromptSubmit hook processor.
 * Guarantees fail-open behavior (empty {} + exit 0; never exit 2).
 */
export async function executeCodexHook(
  rawStdin: string,
  options: CodexHookOptions = {},
  runtimeInstance?: SlopPrompterRuntime
): Promise<CodexHookResult> {
  try {
    const parsed = parseCodexInput(rawStdin);
    if (!parsed) {
      return { output: emptyCodexOutput(), source: 'fail_open' };
    }

    const request = buildCodexRequest(parsed);
    if (!request) {
      return { output: emptyCodexOutput(), source: 'gated_or_skipped' };
    }

    if (request.prompt.trim().startsWith('Slop Prompter Guidance:')) {
      return { output: emptyCodexOutput(), source: 'gated_or_skipped' };
    }

    const useSessionState = options.useSessionState !== false;
    if (
      useSessionState &&
      isDuplicateSessionTurn('codex', parsed.session_id, request.prompt, {
        stateDir: options.stateDir,
      })
    ) {
      return { output: emptyCodexOutput(), source: 'gated_or_skipped' };
    }

    const loopback = resolveLoopbackServerInfo(options);
    if (loopback.url && loopback.token && !runtimeInstance) {
      const remoteResp = await callLoopbackRuntimeIfRunning(
        request,
        loopback.url,
        loopback.token
      );
      if (remoteResp) {
        if (
          useSessionState &&
          (remoteResp.status === 'enhanced' ||
            remoteResp.status === 'needs_clarification')
        ) {
          recordSessionTurn('codex', parsed.session_id, request.prompt, {
            stateDir: options.stateDir,
          });
        }
        const output = serializeCodexOutput(remoteResp);
        return {
          output,
          response: remoteResp,
          source: 'loopback',
          deliveryStatus: resolveCodexDeliveryStatus(output, remoteResp),
        };
      }
    }

    const runtime =
      runtimeInstance ??
      new SlopPrompterRuntime({
        globalConfigPath: options.globalConfigPath,
      });

    const { response } = await runtime.enhance(request);

    if (
      useSessionState &&
      (response.status === 'enhanced' ||
        response.status === 'needs_clarification')
    ) {
      recordSessionTurn('codex', parsed.session_id, request.prompt, {
        stateDir: options.stateDir,
      });
    }

    const output = serializeCodexOutput(response);
    return {
      output,
      response,
      source:
        response.status === 'fallback' || response.status === 'error'
          ? 'fail_open'
          : 'in_process',
      deliveryStatus: resolveCodexDeliveryStatus(output, response),
    };
  } catch {
    return {
      output: emptyCodexOutput(),
      source: 'fail_open',
    };
  }
}
