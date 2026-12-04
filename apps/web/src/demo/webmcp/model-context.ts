/**
 * The browser's side of WebMCP: finds `document.modelContext` and registers
 * tools with it. The shapes follow the WebMCP draft
 * (https://webmachinelearning.github.io/webmcp/) as Chrome implements it:
 * `registerTool(tool, { signal })` returns a promise, a tool is unregistered
 * by aborting its signal, and `execute` gets `(input, { signal })`.
 *
 * Nothing here exists in browsers without the API; every caller checks
 * `findModelContext()` first.
 */

/** What a registered tool tells the agent about itself. */
export type ToolAnnotations = {
  readOnlyHint: boolean;
  untrustedContentHint: boolean;
  consequentialHint: boolean;
};

/** MCP's tool result shape, which the WebMCP explainer returns as well. */
export type ToolResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
};

/** `ModelContextTool` of the draft. */
export type ModelContextTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations: ToolAnnotations;
  execute: (
    input: Record<string, unknown>,
    options?: { signal?: AbortSignal }
  ) => Promise<ToolResult>;
};

/** A tool as `getTools()` lists it (`Tool` of the draft, read-only). */
export type ListedTool = {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: object | string | null;
  readonly annotations: Partial<ToolAnnotations> | null;
};

/** The members of `ModelContext` this module uses. */
export type ModelContext = {
  registerTool: (
    tool: ModelContextTool,
    options?: { signal?: AbortSignal }
  ) => Promise<void> | undefined;
  getTools?: () => Promise<ListedTool[]>;
  executeTool?: (
    tool: ListedTool,
    input?: Record<string, unknown>,
    options?: { signal?: AbortSignal }
  ) => Promise<string | null>;
  waitForToolsUntil?: (promise: Promise<unknown>) => void;
};

function isModelContext(value: unknown): value is ModelContext {
  return (
    typeof value === 'object' &&
    value !== null &&
    'registerTool' in value &&
    typeof value.registerTool === 'function'
  );
}

/**
 * The page's model context, or undefined where the browser has none. The
 * getter is on `document` (Chrome 150 and later); Chrome 146 to 151 had it
 * on `navigator`.
 */
export function findModelContext(): ModelContext | undefined {
  if (typeof document === 'undefined') return undefined;
  if ('modelContext' in document && isModelContext(document.modelContext)) {
    return document.modelContext;
  }
  if ('modelContext' in navigator && isModelContext(navigator.modelContext)) {
    return navigator.modelContext;
  }
  return undefined;
}

export type Registration = {
  /** Names the browser took. */
  registered: string[];
  /** Tools the browser refused, with its reason. */
  failed: { name: string; error: string }[];
  /** Unregisters every tool of this registration. */
  unregister: () => void;
};

/**
 * Registers `tools`; one refused tool does not stop the others. Tells the
 * browser's agent to wait until all of them are in (Chrome 160).
 */
export async function registerTools(
  context: ModelContext,
  tools: readonly ModelContextTool[]
): Promise<Registration> {
  const controller = new AbortController();

  const results = Promise.allSettled(
    tools.map(async (tool) => {
      await context.registerTool(tool, { signal: controller.signal });
    })
  );
  context.waitForToolsUntil?.(results);

  const registered: string[] = [];
  const failed: Registration['failed'] = [];
  for (const [index, result] of (await results).entries()) {
    const name = tools[index]?.name ?? '';
    if (result.status === 'fulfilled') registered.push(name);
    else failed.push({ name, error: String(result.reason) });
  }

  return { registered, failed, unregister: () => controller.abort() };
}
