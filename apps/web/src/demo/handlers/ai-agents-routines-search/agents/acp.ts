/**
 * The raw ACP protocol frames an agent session's log holds, exactly as the
 * in-process Macro runtime (`macro-inmem`) writes them. The app folds them
 * with the real agent-fold WASM into messages, tool rows and turn state, so
 * the demo writes frames, never folded messages.
 *
 * Request ids: the machine's own handshake requests are
 * `agent_session:<sessionId>:<n>`; a person's action (a prompt, a model
 * change) carries the action id the client minted, a bare UUID, so the
 * client's speculated bubble is promoted in place instead of shown twice.
 */
import type { AgentSessionLogEntryDto } from '@service-agent-harness/generated/schemas';

export type LogDirection = 'to_server' | 'to_runtime' | 'notification';

/** A log row before it gets its id and time. */
export type FrameDraft = {
  direction: LogDirection;
  content: Record<string, unknown>;
  userId?: string;
};

export type LogRow = AgentSessionLogEntryDto & { id: string; createdAt: string };

export const MACRO_RUNTIME = { name: 'macro-inmem', version: '0.1.0' } as const;

export type ConfigSelectOption = {
  value: string;
  name: string;
  description?: string;
  group?: string;
};

export type ConfigOption = {
  id: string;
  name: string;
  category: string;
  type: 'select';
  currentValue: string;
  options: ConfigSelectOption[];
  description?: string;
};

function acp(body: Record<string, unknown>): Record<string, unknown> {
  return { type: 'acp', jsonrpc: '2.0', ...body };
}

export function handshakeId(sessionId: string, n: number): string {
  return `agent_session:${sessionId}:${n}`;
}

/** `acp_ready`, `initialize`, `session/new` and the available commands. */
export function handshakeFrames(
  sessionId: string,
  acpSessionId: string,
  configOptions: ConfigOption[],
  locale: 'de' | 'en'
): FrameDraft[] {
  return [
    {
      direction: 'to_server',
      content: { type: 'event', event: 'acp_ready' },
    },
    {
      direction: 'to_runtime',
      content: acp({
        id: handshakeId(sessionId, 0),
        method: 'initialize',
        params: {
          protocolVersion: 1,
          clientCapabilities: {
            fs: { readTextFile: false, writeTextFile: false },
            terminal: false,
          },
        },
      }),
    },
    {
      direction: 'to_server',
      content: acp({
        id: handshakeId(sessionId, 0),
        result: {
          protocolVersion: 1,
          agentInfo: MACRO_RUNTIME,
          authMethods: [],
          agentCapabilities: {
            loadSession: false,
            promptCapabilities: {
              image: true,
              audio: false,
              embeddedContext: false,
            },
            mcpCapabilities: { http: false, sse: false },
            sessionCapabilities: { resume: {} },
          },
        },
      }),
    },
    {
      direction: 'to_runtime',
      content: acp({
        id: handshakeId(sessionId, 1),
        method: 'session/new',
        params: { cwd: '/workspace', mcpServers: [] },
      }),
    },
    {
      direction: 'to_server',
      content: acp({
        id: handshakeId(sessionId, 1),
        result: { sessionId: acpSessionId, configOptions },
      }),
    },
    update(acpSessionId, {
      sessionUpdate: 'available_commands_update',
      availableCommands: [
        {
          name: 'compact',
          description:
            locale === 'de'
              ? 'Kontext der Unterhaltung verdichten'
              : 'Compact the conversation context',
          input: null,
        },
      ],
    }),
  ];
}

export function update(
  acpSessionId: string,
  value: Record<string, unknown>
): FrameDraft {
  return {
    direction: 'to_server',
    content: acp({
      method: 'session/update',
      params: { sessionId: acpSessionId, update: value },
    }),
  };
}

export type PromptBlock =
  | { type: 'text'; text: string }
  | {
      type: 'resource_link';
      name: string;
      uri: string;
      mimeType?: string;
      size?: number;
    };

export function promptFrame(
  acpSessionId: string,
  actionId: string,
  prompt: PromptBlock[],
  userId: string | undefined,
  meta?: Record<string, unknown>
): FrameDraft {
  return {
    direction: 'to_runtime',
    ...(userId ? { userId } : {}),
    content: acp({
      id: actionId,
      method: 'session/prompt',
      params: {
        sessionId: acpSessionId,
        prompt,
        ...(meta ? { _meta: meta } : {}),
      },
    }),
  };
}

export function textChunk(acpSessionId: string, text: string): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text },
  });
}

export function thoughtChunk(acpSessionId: string, text: string): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'agent_thought_chunk',
    content: { type: 'text', text },
  });
}

const TOOL_KINDS: Record<string, string> = {
  ContentSearch: 'search',
  NameSearch: 'search',
  WebSearch: 'search',
  ReadContent: 'read',
  ReadThread: 'read',
  ReadMemory: 'read',
  ReadCalendarEvent: 'read',
  ReadChannelMessages: 'read',
  GetCompany: 'read',
  ListCalendarEvents: 'read',
  ListEntities: 'read',
  ListCompanies: 'read',
  UpdateMemory: 'edit',
  CreateDocument: 'edit',
  SendEmail: 'other',
};

function toolMeta(tool: string): Record<string, unknown> {
  return { macro: { toolName: tool } };
}

export function toolStart(
  acpSessionId: string,
  toolCallId: string,
  tool: string
): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'tool_call',
    toolCallId,
    title: tool,
    kind: TOOL_KINDS[tool] ?? 'other',
    status: 'pending',
    rawInput: {},
    _meta: toolMeta(tool),
  });
}

export function toolInput(
  acpSessionId: string,
  toolCallId: string,
  tool: string,
  input: unknown
): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'in_progress',
    rawInput: input,
    _meta: toolMeta(tool),
  });
}

export function toolDone(
  acpSessionId: string,
  toolCallId: string,
  tool: string,
  output: unknown
): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'completed',
    rawOutput: output,
    _meta: toolMeta(tool),
  });
}

export function toolFailed(
  acpSessionId: string,
  toolCallId: string,
  tool: string,
  message: string
): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'failed',
    rawOutput: { error: message },
    _meta: toolMeta(tool),
  });
}

/** A later outcome of a user-executed tool (an email draft saved or sent). */
export function toolOutcome(
  acpSessionId: string,
  toolCallId: string,
  output: unknown
): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    rawOutput: output,
  });
}

export function usageFrame(
  acpSessionId: string,
  used: number,
  size = 200_000
): FrameDraft {
  return update(acpSessionId, { sessionUpdate: 'usage_update', used, size });
}

export function titleFrame(acpSessionId: string, title: string): FrameDraft {
  return update(acpSessionId, {
    sessionUpdate: 'session_info_update',
    title,
  });
}

export function resultFrame(
  actionId: string,
  stopReason: 'end_turn' | 'cancelled' | 'refusal' | 'max_tokens',
  usage?: { inputTokens: number; outputTokens: number }
): FrameDraft {
  return {
    direction: 'to_server',
    content: acp({
      id: actionId,
      result: { stopReason, ...(usage ? { usage } : {}) },
    }),
  };
}

export function cancelFrame(acpSessionId: string): FrameDraft {
  return {
    direction: 'to_runtime',
    content: acp({
      method: 'session/cancel',
      params: { sessionId: acpSessionId },
    }),
  };
}

export function setConfigFrames(
  acpSessionId: string,
  actionId: string,
  configId: string,
  value: string,
  configOptions: ConfigOption[],
  userId: string | undefined
): FrameDraft[] {
  return [
    {
      direction: 'to_runtime',
      ...(userId ? { userId } : {}),
      content: acp({
        id: actionId,
        method: 'session/set_config_option',
        params: { sessionId: acpSessionId, configId, value },
      }),
    },
    {
      direction: 'to_server',
      content: acp({ id: actionId, result: { configOptions } }),
    },
  ];
}

/** A prompt row's action id, when the row is a person's prompt. */
export function promptIdOf(row: { content: unknown }): string | undefined {
  const content = row.content as { method?: unknown; id?: unknown } | null;
  if (!content || typeof content !== 'object') return undefined;
  return content.method === 'session/prompt' && typeof content.id === 'string'
    ? content.id
    : undefined;
}
