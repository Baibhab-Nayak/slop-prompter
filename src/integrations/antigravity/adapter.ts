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
  hasAlreadyInjectedPrompt,
  recordInjectedPrompt,
} from './scratchState';
import type {
  AntigravityHookOptions,
  AntigravityPreInvocationInput,
  AntigravityPreInvocationOutput,
} from './types';

export function emptyAntigravityOutput(): AntigravityPreInvocationOutput {
  return {
    injectSteps: [],
    terminationBehavior: '',
  };
}

export function parseAntigravityInput(
  rawStdin: string
): AntigravityPreInvocationInput | null {
  const trimmed = rawStdin.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as AntigravityPreInvocationInput;
  } catch {
    return null;
  }
}

export function buildAntigravityRequest(
  payload: AntigravityPreInvocationInput
): UniversalEnhancementRequest | null {
  // Only PreInvocation events carry user prompt turns; ignore unsupported hook events safely
  if (
    payload.hookEventName &&
    payload.hookEventName !== 'PreInvocation'
  ) {
    return null;
  }

  const rawPrompt =
    typeof payload.lastUserInput === 'string' ? payload.lastUserInput : '';
  if (!rawPrompt.trim()) {
    return null;
  }

  const projectRoot =
    (Array.isArray(payload.workspacePaths) &&
      typeof payload.workspacePaths[0] === 'string' &&
      payload.workspacePaths[0]) ||
    (typeof payload.cwd === 'string' && payload.cwd) ||
    undefined;

  return {
    protocolVersion: '2.0',
    platform: 'antigravity',
    prompt: rawPrompt,
    sessionId: payload.conversationId,
    invocationNum:
      typeof payload.invocationNum === 'number'
        ? payload.invocationNum
        : undefined,
    projectRoot,
    capabilities: {
      canRewritePrompt: false,
      canInjectContext: true,
      phrasingStyle: 'structured_bullets',
      maxContextChars: 1200,
      firesPerModelCall: true,
    },
  };
}

export function serializeAntigravityOutput(
  response: UniversalEnhancementResponse
): AntigravityPreInvocationOutput {
  if (
    (response.status !== 'enhanced' &&
      response.status !== 'needs_clarification') ||
    !response.enhancedGuidance.text.trim()
  ) {
    return emptyAntigravityOutput();
  }

  // Strict camelCase protojson schema: ONLY injectSteps + terminationBehavior
  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: response.enhancedGuidance.text,
        },
      },
    ],
    terminationBehavior: '',
  };
}

export interface AntigravityHookResult {
  output: AntigravityPreInvocationOutput;
  response?: UniversalEnhancementResponse;
  source: 'loopback' | 'in_process' | 'gated_or_skipped' | 'fail_open';
  deliveryStatus?: DeliveryStatus;
}

function resolveAdapterDeliveryStatus(
  output: AntigravityPreInvocationOutput,
  response?: UniversalEnhancementResponse
): DeliveryStatus {
  if (!response) return 'not_attempted';
  if (output.injectSteps.length > 0) return 'delivered';
  if (response.processingRecord?.deliveryStatus) {
    return response.processingRecord.deliveryStatus;
  }
  return response.status === 'skipped' ? 'skipped' : 'not_attempted';
}

/**
 * End-to-end Antigravity PreInvocation handler.
 * Guarantees fail-open behavior (empty injectSteps) on any invalid input,
 * unsupported hookEventName, non-initial invocationNum, or internal error.
 */
export async function executeAntigravityHook(
  rawStdin: string,
  options: AntigravityHookOptions = {},
  runtimeInstance?: SlopPrompterRuntime
): Promise<AntigravityHookResult> {
  try {
    const parsed = parseAntigravityInput(rawStdin);
    if (!parsed) {
      return { output: emptyAntigravityOutput(), source: 'fail_open' };
    }

    // Fast-path turn gating before invoking runtime or reading project context
    if (typeof parsed.invocationNum === 'number' && parsed.invocationNum > 0) {
      return { output: emptyAntigravityOutput(), source: 'gated_or_skipped' };
    }

    const request = buildAntigravityRequest(parsed);
    if (!request) {
      return { output: emptyAntigravityOutput(), source: 'gated_or_skipped' };
    }

    // Prevent injecting Slop Prompter's own injected output if echoed back
    if (request.prompt.trim().startsWith('## Slop Prompter Context Guidance')) {
      return { output: emptyAntigravityOutput(), source: 'gated_or_skipped' };
    }

    // Check Antigravity artifactDirectoryPath/scratch debounce state
    const useScratch = options.useScratchState !== false;
    if (
      useScratch &&
      hasAlreadyInjectedPrompt(
        parsed.artifactDirectoryPath,
        parsed.conversationId,
        request.prompt
      )
    ) {
      return { output: emptyAntigravityOutput(), source: 'gated_or_skipped' };
    }

    // Try running loopback server if explicit or ~/.slop-prompter/runtime.json exists
    const loopback = resolveLoopbackServerInfo(options);
    if (loopback.url && loopback.token && !runtimeInstance) {
      const remoteResp = await callLoopbackRuntimeIfRunning(
        request,
        loopback.url,
        loopback.token
      );
      if (remoteResp) {
        if (
          useScratch &&
          (remoteResp.status === 'enhanced' ||
            remoteResp.status === 'needs_clarification')
        ) {
          recordInjectedPrompt(
            parsed.artifactDirectoryPath,
            parsed.conversationId,
            request.prompt
          );
        }
        const output = serializeAntigravityOutput(remoteResp);
        return {
          output,
          response: remoteResp,
          source: 'loopback',
          deliveryStatus: resolveAdapterDeliveryStatus(output, remoteResp),
        };
      }
    }

    // Default fast path: direct in-process runtime execution (~0.5–15ms)
    const runtime =
      runtimeInstance ??
      new SlopPrompterRuntime({
        globalConfigPath: options.globalConfigPath,
      });
    const { response } = await runtime.enhance(request);

    if (
      useScratch &&
      (response.status === 'enhanced' ||
        response.status === 'needs_clarification')
    ) {
      recordInjectedPrompt(
        parsed.artifactDirectoryPath,
        parsed.conversationId,
        request.prompt
      );
    }

    const output = serializeAntigravityOutput(response);
    return {
      output,
      response,
      source:
        response.status === 'fallback' || response.status === 'error'
          ? 'fail_open'
          : 'in_process',
      deliveryStatus: resolveAdapterDeliveryStatus(output, response),
    };
  } catch {
    return {
      output: emptyAntigravityOutput(),
      source: 'fail_open',
    };
  }
}
