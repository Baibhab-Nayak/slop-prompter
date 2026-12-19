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
  isDuplicateClaudeSessionPrompt,
  recordClaudeSessionPrompt,
} from './sessionState';
import type {
  ClaudeCodeHookOptions,
  ClaudeCodeUserPromptSubmitInput,
  ClaudeCodeUserPromptSubmitOutput,
} from './types';

export function emptyClaudeCodeOutput(): ClaudeCodeUserPromptSubmitOutput {
  return {};
}

export function parseClaudeCodeInput(
  rawStdin: string
): ClaudeCodeUserPromptSubmitInput | null {
  const trimmed = rawStdin.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as ClaudeCodeUserPromptSubmitInput;
  } catch {
    return null;
  }
}

export function buildClaudeCodeRequest(
  payload: ClaudeCodeUserPromptSubmitInput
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
    platform: 'claude-code',
    prompt: rawPrompt,
    sessionId: payload.session_id,
    projectRoot,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: 'factual_context',
      maxContextChars: 1100,
      firesPerModelCall: false,
    },
  };
}

export function serializeClaudeCodeOutput(
  response: UniversalEnhancementResponse
): ClaudeCodeUserPromptSubmitOutput {
  if (
    (response.status !== 'enhanced' &&
      response.status !== 'needs_clarification') ||
    !response.enhancedGuidance.text.trim()
  ) {
    return emptyClaudeCodeOutput();
  }

  // Must nest additionalContext inside hookSpecificOutput per official Claude Code docs
  return {
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: response.enhancedGuidance.text,
    },
  };
}

export interface ClaudeCodeHookResult {
  output: ClaudeCodeUserPromptSubmitOutput;
  response?: UniversalEnhancementResponse;
  source: 'loopback' | 'in_process' | 'gated_or_skipped' | 'fail_open';
  deliveryStatus?: DeliveryStatus;
}

function resolveClaudeDeliveryStatus(
  output: ClaudeCodeUserPromptSubmitOutput,
  response?: UniversalEnhancementResponse
): DeliveryStatus {
  if (!response) return 'not_attempted';
  if (output.hookSpecificOutput?.additionalContext) return 'delivered';
  if (response.processingRecord?.deliveryStatus) {
    return response.processingRecord.deliveryStatus;
  }
  return response.status === 'skipped' ? 'skipped' : 'not_attempted';
}

export async function executeClaudeCodeHook(
  rawStdin: string,
  options: ClaudeCodeHookOptions = {},
  runtimeInstance?: SlopPrompterRuntime
): Promise<ClaudeCodeHookResult> {
  try {
    const parsed = parseClaudeCodeInput(rawStdin);
    if (!parsed) {
      return { output: emptyClaudeCodeOutput(), source: 'fail_open' };
    }

    const request = buildClaudeCodeRequest(parsed);
    if (!request) {
      return { output: emptyClaudeCodeOutput(), source: 'gated_or_skipped' };
    }

    // Prevent processing our own injected marker if somehow re-submitted
    if (request.prompt.trim().startsWith('[Slop Prompter Context]')) {
      return { output: emptyClaudeCodeOutput(), source: 'gated_or_skipped' };
    }

    const useSessionState = options.useSessionState !== false;
    if (
      useSessionState &&
      isDuplicateClaudeSessionPrompt(parsed.session_id, request.prompt, {
        stateDir: options.stateDir,
      })
    ) {
      return { output: emptyClaudeCodeOutput(), source: 'gated_or_skipped' };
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
          recordClaudeSessionPrompt(parsed.session_id, request.prompt, {
            stateDir: options.stateDir,
          });
        }
        const output = serializeClaudeCodeOutput(remoteResp);
        return {
          output,
          response: remoteResp,
          source: 'loopback',
          deliveryStatus: resolveClaudeDeliveryStatus(output, remoteResp),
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
      recordClaudeSessionPrompt(parsed.session_id, request.prompt, {
        stateDir: options.stateDir,
      });
    }

    const output = serializeClaudeCodeOutput(response);
    return {
      output,
      response,
      source:
        response.status === 'fallback' || response.status === 'error'
          ? 'fail_open'
          : 'in_process',
      deliveryStatus: resolveClaudeDeliveryStatus(output, response),
    };
  } catch {
    return {
      output: emptyClaudeCodeOutput(),
      source: 'fail_open',
    };
  }
}
