/**
 * The demo's WebMCP tools as this module holds them: one list, registered
 * with the browser (`document.modelContext`) and run by the built-in tool
 * inspector alike. Pure types.
 */

/** A property of a tool's input: the JSON Schema subset the tools use. */
export type ToolProperty = {
  type: 'string' | 'integer' | 'boolean';
  /** At most 150 characters (Chrome's budget for parameter descriptions). */
  description: string;
  enum?: readonly string[];
  format?: 'date';
  minimum?: number;
  maximum?: number;
  maxLength?: number;
};

/** A tool's `inputSchema`. */
export type ToolInputSchema = {
  type: 'object';
  properties: Record<string, ToolProperty>;
  required: string[];
  additionalProperties: false;
};

/** The arguments an agent sent, not yet checked. */
export type ToolInput = Readonly<Record<string, unknown>>;

/**
 * How a call went. `text` is what the agent reads: a first line that says
 * what happened, then one line per item. `data` is the same as values, for
 * the inspector and tests; it is not sent to the agent.
 */
export type ToolOutcome = {
  ok: boolean;
  text: string;
  data?: unknown;
};

export type DemoTool = {
  /** ASCII letters, digits and `_`, at most 30 characters. */
  name: string;
  title: string;
  /** English, for agents; at most 500 characters. */
  description: string;
  /** `read` tools change nothing; `action` tools run through the live agent. */
  kind: 'read' | 'action';
  inputSchema: ToolInputSchema;
  /** Sends or removes something: the visitor confirms in the page first. */
  consequential: boolean;
  /** The result quotes text people wrote (mail, messages, documents). */
  untrustedContent: boolean;
  run: (input: ToolInput, signal: AbortSignal) => Promise<ToolOutcome>;
};

/** One call of a tool, as the inspector lists it. */
export type ToolCall = {
  id: number;
  tool: string;
  /** Who called: the browser's agent through WebMCP, or the inspector. */
  from: 'webmcp' | 'inspector';
  input: ToolInput;
  startedAt: string;
  status: 'running' | 'done' | 'failed';
  outcome?: ToolOutcome;
};
