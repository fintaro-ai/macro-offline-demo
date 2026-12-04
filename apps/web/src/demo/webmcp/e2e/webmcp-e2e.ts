/**
 * End-to-end check of the demo's WebMCP tools in a real browser: what the
 * page registers with `document.modelContext`, what the tools answer, and
 * what the action tools leave on screen.
 *
 *   bun src/demo/webmcp/e2e/webmcp-e2e.ts http://localhost:3005/ \
 *     [--api=double,real,none,legacy] [--locale=de|en] \
 *     [--out=<screenshot dir>] [--json=<report file>] [--boot-timeout=<seconds>]
 *
 * It runs once per API path:
 *
 * - `double`: a minimal `document.modelContext` is injected before the app
 *   loads. It behaves as Chrome 158 was measured to: `registerTool` returns
 *   a promise and rejects a duplicate name, aborting the signal unregisters,
 *   `executeTool` resolves with the result as a JSON string.
 * - `real`: Chromium is started with `--enable-features=WebMCP`, which
 *   exposes the browser's own implementation (the same test runs against
 *   it). Skipped with a note when this Chromium has none.
 * - `none`: no API at all. The page must work, say so, and still run a tool
 *   from the inspector.
 * - `legacy`: the double on `navigator.modelContext`, where Chrome 146 to
 *   151 had the API. Only the registration is checked.
 *
 * Prints one JSON report and exits 1 when a check failed, the page threw,
 * or a request tried to leave the page.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import {
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
  waitForQuiet,
} from '../../scripts/smoke';

type Locale = 'de' | 'en';
type ApiPath = 'double' | 'real' | 'none' | 'legacy';

type Check = { name: string; ok: boolean; ms: number; detail?: string };

type PathReport = {
  api: ApiPath;
  /** What answered `document.modelContext` on this path. */
  implementation: string;
  skipped?: string;
  tools: string[];
  checks: Check[];
  externalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
  screenshots: string[];
};

/** A tool as the page's model context lists it. */
type ListedTool = {
  name: string;
  description: string;
  inputSchema: {
    properties?: Record<string, { enum?: string[] }>;
    required?: string[];
  } | null;
  annotations: {
    readOnlyHint?: boolean;
    consequentialHint?: boolean;
    untrustedContentHint?: boolean;
  } | null;
};

type ToolAnswer = { text: string; isError: boolean };

/** The members of the page's model context the checks call. */
type PageModelContext = {
  getTools: () => Promise<
    {
      name: string;
      description: string;
      inputSchema: unknown;
      annotations: ListedTool['annotations'];
    }[]
  >;
  executeTool: (tool: unknown, input: unknown) => Promise<unknown>;
};

type PageWithModelContext = {
  modelContext?: PageModelContext & { constructor?: { name?: string } };
};

const READ_TOOLS = [
  'search_workspace',
  'list_tasks',
  'get_task',
  'list_documents',
  'get_document',
  'list_mail_threads',
  'get_mail_thread',
  'list_channels',
  'list_channel_messages',
  'list_calendar_events',
  'list_crm_companies',
  'get_crm_company',
  'get_current_view',
];

const REAL_API_ARGS = ['--enable-features=WebMCP'];

/** Where a browser offers the model context: the draft's place, or the older one. */
type ModelContextHolder = 'document' | 'navigator';

/**
 * The minimal model context: enough of the draft's `ModelContext` for a page
 * to register tools and for an agent to list and run them.
 */
function installTestDouble(holder: ModelContextHolder): void {
  type DoubleTool = {
    name: string;
    title?: string;
    description: string;
    inputSchema?: object;
    annotations?: object;
    execute: (input: object, options: { signal: AbortSignal }) => unknown;
  };

  const tools = new Map<string, DoubleTool>();
  const events = new EventTarget();
  const changed = () => events.dispatchEvent(new Event('toolchange'));

  const context = {
    registerTool(tool: DoubleTool, options: { signal?: AbortSignal } = {}) {
      const valid =
        /^[A-Za-z0-9_.-]{1,128}$/.test(tool?.name ?? '') &&
        Boolean(tool.description) &&
        typeof tool.execute === 'function';
      if (!valid) {
        return Promise.reject(
          new DOMException('Invalid tool', 'InvalidStateError')
        );
      }
      if (tools.has(tool.name)) {
        return Promise.reject(
          new DOMException('Duplicate tool name', 'InvalidStateError')
        );
      }
      if (options.signal?.aborted) return Promise.resolve();

      tools.set(tool.name, tool);
      options.signal?.addEventListener('abort', () => {
        if (tools.get(tool.name) !== tool) return;
        tools.delete(tool.name);
        changed();
      });
      changed();
      return Promise.resolve();
    },
    getTools() {
      const listed = [...tools.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((tool) => ({
          name: tool.name,
          title: tool.title ?? '',
          description: tool.description,
          inputSchema: tool.inputSchema
            ? structuredClone(tool.inputSchema)
            : null,
          outputSchema: null,
          annotations: tool.annotations ? { ...tool.annotations } : null,
          origin: location.origin,
        }));
      return Promise.resolve(listed);
    },
    async executeTool(
      listed: { name: string },
      input: object = {},
      options: { signal?: AbortSignal } = {}
    ) {
      const tool = tools.get(listed.name);
      if (!tool) throw new DOMException('Unknown tool', 'InvalidStateError');
      const signal = options.signal ?? new AbortController().signal;
      return JSON.stringify(await tool.execute(input, { signal }));
    },
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };

  const owner =
    holder === 'document' ? Document.prototype : Navigator.prototype;
  Object.defineProperty(owner, 'modelContext', {
    configurable: true,
    get: () => context,
  });
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

/** A dev server on a busy machine takes minutes to hand the app's modules out. */
function bootTimeoutMs(): number {
  const seconds = Number(argument('boot-timeout') ?? 300);
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 300) * 1000;
}

function shellUrl(baseUrl: string, locale: Locale, route: string): string {
  const url = new URL(demoUrl({ baseUrl, locale, reset: true }, route));
  // The shell, which holds the live agent, is hidden under automation otherwise.
  url.searchParams.set('demo-shell', '');
  // The live agent is one of the demo's tools.
  url.searchParams.set('demo-tools', '');
  return url.href.replace(/=(?=&|#|$)/g, '');
}

function routeOf(page: Page): string {
  return new URL(page.url()).hash.replace(/^#/, '').split('?')[0] ?? '';
}

/** Which implementation the page sees: ours, the browser's, or none. */
function implementationOf(page: Page): Promise<string> {
  return page.evaluate(() => {
    const onDocument = (document as unknown as PageWithModelContext)
      .modelContext;
    const onNavigator = (navigator as unknown as PageWithModelContext)
      .modelContext;
    const context = onDocument ?? onNavigator;
    if (!context) return 'none';
    const where = onDocument ? 'document' : 'navigator';
    const native = context.constructor?.name === 'ModelContext';
    return `${native ? 'browser' : 'test double'} on ${where}.modelContext`;
  });
}

function listTools(page: Page): Promise<ListedTool[]> {
  return page.evaluate(async () => {
    const context =
      (document as unknown as PageWithModelContext).modelContext ??
      (navigator as unknown as PageWithModelContext).modelContext;
    const tools = (await context?.getTools()) ?? [];
    return tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      // Chrome before 155 listed the schema as a JSON string.
      inputSchema: (typeof tool.inputSchema === 'string'
        ? JSON.parse(tool.inputSchema)
        : tool.inputSchema) as ListedTool['inputSchema'],
      annotations: tool.annotations,
    }));
  });
}

/** Calls a tool the way an in-page agent does: `getTools`, then `executeTool`. */
function callTool(
  page: Page,
  name: string,
  input: Record<string, unknown> = {}
): Promise<ToolAnswer> {
  return page.evaluate(
    async ([toolName, toolInput]) => {
      const context =
        (document as unknown as PageWithModelContext).modelContext ??
        (navigator as unknown as PageWithModelContext).modelContext;
      const tools = (await context?.getTools()) ?? [];
      const tool = tools.find((candidate) => candidate.name === toolName);
      if (!context || !tool)
        return { text: `no tool ${toolName}`, isError: true };

      const raw = await context.executeTool(tool, toolInput);
      let result: unknown = raw;
      try {
        if (typeof raw === 'string') result = JSON.parse(raw);
      } catch {
        // A form's answer may be plain text.
      }
      // A form answers with a string, a registered tool with MCP's shape.
      if (typeof result === 'string') return { text: result, isError: false };
      const shaped = (result ?? {}) as {
        content?: { text?: string }[];
        isError?: boolean;
      };
      return {
        text: shaped.content?.[0]?.text ?? '',
        isError: shaped.isError === true,
      };
    },
    [name, input] as const
  );
}

class PathRun {
  readonly checks: Check[] = [];
  readonly screenshots: string[] = [];

  constructor(
    readonly page: Page,
    readonly api: ApiPath,
    readonly locale: Locale,
    readonly outDir: string
  ) {}

  /** Records one check; `test` resolves what is wrong, or undefined. */
  async check(
    name: string,
    test: () => Promise<string | undefined>
  ): Promise<boolean> {
    const started = Date.now();
    let problem: string | undefined;
    try {
      problem = await test();
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    const ms = Date.now() - started;
    this.checks.push({ name, ok: problem === undefined, ms, detail: problem });
    // Progress on stderr; the report on stdout stays one JSON document.
    console.error(
      `[${this.api}] ${problem === undefined ? 'ok  ' : 'FAIL'} ${name} (${ms} ms)${problem ? `: ${problem}` : ''}`
    );
    return problem === undefined;
  }

  async shot(name: string): Promise<void> {
    const file = join(
      this.outDir,
      `webmcp-${this.api}-${this.locale}-${name}.png`
    );
    await this.page.screenshot({ path: file });
    this.screenshots.push(file);
  }

  async open(baseUrl: string, route = '/home'): Promise<void> {
    await this.page.goto(shellUrl(baseUrl, this.locale, route), {
      waitUntil: 'commit',
      timeout: 120_000,
    });
    await this.settle();
  }

  /** The demo is loaded, the live agent is there, the tools are built. */
  async settle(): Promise<void> {
    await waitForDemo(this.page, 600, bootTimeoutMs());
    await this.page.waitForFunction(
      () => {
        const demo = window.__MACRO_DEMO__;
        const tools = demo?.webmcp?.state().tools ?? [];
        return (
          demo?.agent !== undefined &&
          tools.some((tool) => tool.kind === 'action')
        );
      },
      undefined,
      { timeout: 60_000 }
    );
  }

  /** The tools the browser holds, once it holds as many as the page built. */
  async registeredTools(): Promise<ListedTool[]> {
    await this.page.waitForFunction(
      () => {
        const state = window.__MACRO_DEMO__?.webmcp?.state();
        if (!state) return false;
        const settled = state.registered.length + state.failed.length;
        return settled === state.tools.length;
      },
      undefined,
      { timeout: 30_000 }
    );
    return listTools(this.page);
  }
}

/** The tool list: every read tool and one tool per catalogue command. */
async function checkRegistration(run: PathRun): Promise<ListedTool[]> {
  let tools: ListedTool[] = [];

  await run.check('the page registers its tools with the browser', async () => {
    tools = await run.registeredTools();
    const commands = await run.page.evaluate(
      () => window.__MACRO_DEMO__?.agent?.commands().map(({ id }) => id) ?? []
    );
    const expected = [
      ...READ_TOOLS,
      ...commands.map((id) => id.replaceAll('-', '_')),
    ].sort();
    // Declarative form tools come and go with their forms: not counted here.
    const names = tools
      .map((tool) => tool.name)
      .filter((name) => !name.startsWith('fill_'))
      .sort();
    if (commands.length === 0) return 'the catalogue has no commands';
    return JSON.stringify(names) === JSON.stringify(expected)
      ? undefined
      : `registered ${names.join(', ')}; expected ${expected.join(', ')}`;
  });

  await run.check(
    'read tools are marked read-only, action tools are not',
    async () => {
      const wrong = tools
        .filter((tool) => !tool.name.startsWith('fill_'))
        .filter(
          (tool) =>
            (tool.annotations?.readOnlyHint === true) !==
            READ_TOOLS.includes(tool.name)
        );
      return wrong.length === 0
        ? undefined
        : `wrong readOnlyHint: ${wrong.map((tool) => tool.name).join(', ')}`;
    }
  );

  await run.check(
    'every tool has a description and an object schema',
    async () => {
      const bad = tools.filter(
        (tool) =>
          tool.description.length < 20 ||
          tool.description.length > 500 ||
          typeof tool.inputSchema !== 'object' ||
          tool.inputSchema === null
      );
      return bad.length === 0
        ? undefined
        : `incomplete: ${bad.map((tool) => tool.name).join(', ')}`;
    }
  );

  return tools;
}

async function checkReadTools(run: PathRun): Promise<void> {
  const expectText = async (
    tool: string,
    input: Record<string, unknown>,
    wanted: RegExp
  ) => {
    const answer = await callTool(run.page, tool, input);
    if (answer.isError) return `error: ${answer.text}`;
    return wanted.test(answer.text)
      ? undefined
      : `the answer lacks ${wanted}: ${answer.text.slice(0, 300)}`;
  };

  await run.check('get_current_view names the route and who is signed in', () =>
    expectText(
      'get_current_view',
      {},
      /route: \/home.*signed in as: Lena Hofer/s
    )
  );
  await run.check('search_workspace finds the Donautal company', () =>
    expectText(
      'search_workspace',
      { query: 'Donautal' },
      /Donautal Logistik AG/
    )
  );
  await run.check('list_tasks lists open tasks with their numbers', () =>
    expectText('list_tasks', { limit: 3 }, /open tasks.*\n- task: ALP-\d+/s)
  );
  await run.check('get_task reads a task by its number', () =>
    expectText('get_task', { task: 'ALP-1' }, /Task ALP-1\n.*Description:/s)
  );
  await run.check(
    'list_documents and get_document read a document',
    async () => {
      const list = await callTool(run.page, 'list_documents', { limit: 1 });
      const id = /id: ([0-9a-f-]{36})/.exec(list.text)?.[1];
      if (!id) return `no document id in: ${list.text.slice(0, 200)}`;
      return expectText('get_document', { document: id }, /^Document "/);
    }
  );
  await run.check(
    'list_mail_threads and get_mail_thread read the inbox',
    async () => {
      const list = await callTool(run.page, 'list_mail_threads', { limit: 2 });
      const id = /id: ([0-9a-f-]{36})/.exec(list.text)?.[1];
      if (!id) return `no thread id in: ${list.text.slice(0, 200)}`;
      return expectText(
        'get_mail_thread',
        { thread: id },
        /^Mail thread ".*\n- from: /s
      );
    }
  );
  await run.check(
    'list_channels and list_channel_messages read a channel',
    async () => {
      const channels = await callTool(run.page, 'list_channels', {
        kind: 'channel',
      });
      const id = /id: ([0-9a-f-]{36})/.exec(channels.text)?.[1];
      if (!id) return `no channel id in: ${channels.text.slice(0, 200)}`;
      return expectText(
        'list_channel_messages',
        { channel: id, limit: 3 },
        /\n- from: /
      );
    }
  );
  await run.check('list_calendar_events lists the coming week', () =>
    expectText(
      'list_calendar_events',
      {},
      /calendar events from \d{4}-\d{2}-\d{2} to/
    )
  );
  await run.check(
    'list_crm_companies and get_crm_company read a deal',
    async () => {
      const problem = await expectText(
        'list_crm_companies',
        { query: 'Donautal' },
        /company: Donautal Logistik AG \| deal stage: \S+/
      );
      return (
        problem ??
        expectText('get_crm_company', { company: 'Donautal' }, /Markus Ebner/)
      );
    }
  );
  await run.check(
    'a wrong argument comes back as a message, not a crash',
    async () => {
      const answer = await callTool(run.page, 'list_tasks', {
        status: 'later',
      });
      return answer.isError &&
        /"status" must be one of: open, done, all/.test(answer.text)
        ? undefined
        : `got: ${answer.text.slice(0, 200)}`;
    }
  );
}

const TASK_TITLE: Record<ApiPath, string> = {
  double: 'WebMCP-Probe Angebot nachfassen',
  real: 'WebMCP-Probe Vertrag prüfen',
  none: '',
  legacy: '',
};

async function checkActionTools(
  run: PathRun,
  tools: ListedTool[]
): Promise<void> {
  const { page } = run;
  const has = (name: string) => tools.some((tool) => tool.name === name);
  const done = (answer: ToolAnswer) =>
    !answer.isError && /^(Done|Nothing to do)/.test(answer.text)
      ? undefined
      : `the tool answered: ${answer.text.slice(0, 300)}`;

  await run.check('show_area: the agent opens the tasks area', async () => {
    const answer = await callTool(page, 'show_area', { area: 'tasks' });
    await waitForQuiet(page);
    await run.shot('show-area');
    return (
      done(answer) ??
      (routeOf(page).startsWith('/tasks')
        ? undefined
        : `the route is ${routeOf(page)}`)
    );
  });

  await run.check(
    'show_area refuses an area the page does not have',
    async () => {
      const answer = await callTool(page, 'show_area', { area: 'moon' });
      return answer.isError && /"area" must be one of/.test(answer.text)
        ? undefined
        : `got: ${answer.text.slice(0, 200)}`;
    }
  );

  const title = TASK_TITLE[run.api];
  await run.check(
    'create_task: the agent creates a task that then exists',
    async () => {
      const answer = await callTool(page, 'create_task', {
        title,
        assignee: 'Sophie',
        due: 'tomorrow',
      });
      await waitForQuiet(page);
      await run.shot('create-task');
      const problem = done(answer);
      if (problem) return problem;

      const shown = await page
        .getByText(title)
        .first()
        .isVisible()
        .catch(() => false);
      if (!shown) return 'the new task is not on screen';

      const listed = await callTool(page, 'list_tasks', {
        query: title,
        status: 'all',
      });
      // The creator stays assigned beside the person asked for.
      return /assignee: [^|\n]*Sophie Wagner/.test(listed.text)
        ? undefined
        : `list_tasks does not show it assigned to Sophie: ${listed.text.slice(0, 300)}`;
    }
  );

  if (has('switch_brand')) {
    await run.check(
      'switch_brand: the agent applies another brand',
      async () => {
        // Word-like kit ids are offered as an enum; other kits go by name.
        const offered = tools.find((tool) => tool.name === 'switch_brand')
          ?.inputSchema?.properties?.brand?.enum;
        const answer = await callTool(page, 'switch_brand', {
          brand: offered?.includes('macro-original')
            ? 'macro-original'
            : 'Original Macro',
        });
        await waitForQuiet(page);
        await run.shot('switch-brand');
        const problem = done(answer);
        if (problem) return problem;

        const view = await callTool(page, 'get_current_view');
        return /brand: Macro\b/.test(view.text)
          ? undefined
          : `the page's brand is not Macro: ${view.text}`;
      }
    );
  }

  const consequential = tools.find(
    (tool) => tool.annotations?.consequentialHint === true
  );
  if (consequential) await checkConfirmation(run, consequential);
}

/** Arguments for a sending tool: a value for every required parameter. */
function sampleInput(tool: ListedTool): Record<string, string> {
  const properties = tool.inputSchema?.properties ?? {};
  return Object.fromEntries(
    (tool.inputSchema?.required ?? []).map((name) => [
      name,
      properties[name]?.enum?.[0] ?? `WebMCP-Probe ${name}`,
    ])
  );
}

/**
 * The question itself, whatever the catalogue holds: it shows what would be
 * done and answers with the button the visitor presses.
 */
async function checkConfirmationDialog(run: PathRun): Promise<void> {
  const { page } = run;
  const ask = async (button: 'first' | 'last') => {
    const pending = page.evaluate(
      () =>
        window.__MACRO_DEMO__?.webmcp?.confirm('WebMCP-Probe senden', [
          'Kanal: #vertrieb',
          'Text: Angebot ist raus',
        ]) ?? Promise.resolve(undefined)
    );
    const question = page.locator('[data-demo-webmcp-confirm]');
    await question.waitFor({ state: 'visible', timeout: 15_000 });
    const text = (await question.textContent()) ?? '';
    if (button === 'last') await run.shot('confirm-question');
    const buttons = page
      .locator('[role="dialog"], [role="alertdialog"]')
      .filter({ has: question })
      .getByRole('button');
    await (button === 'last' ? buttons.last() : buttons.first()).click();
    await question.waitFor({ state: 'hidden', timeout: 15_000 });
    return { answer: await pending, text };
  };

  await run.check(
    'the confirmation shows what would be sent and takes a no',
    async () => {
      const { answer, text } = await ask('first');
      if (!/#vertrieb/.test(text) || !/Angebot ist raus/.test(text)) {
        return `the question lacks the details: ${text}`;
      }
      return answer === false ? undefined : `declining answered ${answer}`;
    }
  );
  await run.check('the confirmation takes a yes', async () => {
    const { answer } = await ask('last');
    return answer === true ? undefined : `allowing answered ${answer}`;
  });
}

/** A sending tool asks in the page; declining leaves everything as it was. */
async function checkConfirmation(
  run: PathRun,
  tool: ListedTool
): Promise<void> {
  const { page } = run;
  const answerWith = async (button: 'last' | 'first') => {
    const pending = callTool(page, tool.name, sampleInput(tool));
    const question = page.locator('[data-demo-webmcp-confirm]');
    await question.waitFor({ state: 'visible', timeout: 15_000 });
    await run.shot(`confirm-${button === 'last' ? 'allow' : 'decline'}`);
    const buttons = page
      .locator('[role="dialog"], [role="alertdialog"]')
      .filter({ has: question })
      .getByRole('button');
    await (button === 'last' ? buttons.last() : buttons.first()).click();
    return pending;
  };

  await run.check(
    `${tool.name}: declined in the page, nothing is sent`,
    async () => {
      const answer = await answerWith('first');
      return answer.isError && /^Declined/.test(answer.text)
        ? undefined
        : `got: ${answer.text.slice(0, 200)}`;
    }
  );
  await run.check(
    `${tool.name}: allowed in the page, the agent does it`,
    async () => {
      const answer = await answerWith('last');
      await waitForQuiet(page);
      await run.shot('confirmed-action');
      return !answer.isError && /^Done/.test(answer.text)
        ? undefined
        : `got: ${answer.text.slice(0, 300)}`;
    }
  );
}

/** The language switch reloads the page; the tools must be there again. */
async function checkLanguageSwitch(
  run: PathRun,
  tools: ListedTool[]
): Promise<void> {
  if (!tools.some((tool) => tool.name === 'switch_language')) return;
  const { page } = run;
  const target: Locale = run.locale === 'de' ? 'en' : 'de';

  await run.check(
    'switch_language: answers before the reload, tools return after it',
    async () => {
      const answer = await callTool(page, 'switch_language', {
        locale: target,
      });
      if (answer.isError || !/^Started/.test(answer.text)) {
        return `got: ${answer.text.slice(0, 200)}`;
      }

      await page.waitForFunction(
        (locale) => window.__MACRO_DEMO__?.locale === locale,
        target,
        { timeout: 60_000 }
      );
      await run.settle();
      const after = await run.registeredTools();
      if (after.length < tools.length) {
        return `only ${after.length} tools after the reload`;
      }
      const view = await callTool(page, 'get_current_view');
      await run.shot('switch-language');
      return new RegExp(`content language: ${target}`).test(view.text)
        ? undefined
        : `the page did not switch: ${view.text}`;
    }
  );
}

/**
 * Declarative WebMCP, which only a browser's own implementation reads: the
 * sign-in page's email form is a tool, the browser fills the field, and the
 * call ends when the person has submitted the form.
 */
async function checkDeclarativeForm(
  run: PathRun,
  baseUrl: string
): Promise<void> {
  const { page } = run;
  const EMAIL = 'lena.hofer@alpenblick.example';
  const TOOL = 'fill_sign_in_email_form';

  await run.check('the sign-in email form is offered as a tool', async () => {
    await page.goto(
      demoUrl(
        { baseUrl, locale: run.locale, start: 'signed-out', reset: true },
        '/login'
      ),
      { waitUntil: 'commit', timeout: 120_000 }
    );
    await waitForDemo(page, 600, bootTimeoutMs());
    await page.getByRole('button', { name: /e-?mail/i }).click();
    await page.locator('input#email').waitFor({ state: 'visible' });
    await page.waitForFunction(
      () => document.querySelector('form[toolname]') !== null,
      undefined,
      { timeout: 15_000 }
    );

    const tool = (await listTools(page)).find((entry) => entry.name === TOOL);
    if (!tool) return 'the browser lists no tool for the form';
    return tool.inputSchema?.required?.includes('email')
      ? undefined
      : `the schema is ${JSON.stringify(tool.inputSchema)}`;
  });

  await run.check(
    'the browser fills the form and the person submits it',
    async () => {
      const pending = callTool(page, TOOL, { email: EMAIL });
      await page.waitForFunction(
        (email) =>
          document.querySelector<HTMLInputElement>('input#email')?.value ===
          email,
        EMAIL,
        { timeout: 15_000 }
      );
      await run.shot('form-filled');

      // The call is still open: the person submits.
      await page.locator('form[toolname] button[type="submit"]').click();
      const answer = await pending;
      return /submitted it in the page/.test(answer.text)
        ? undefined
        : `the call answered: ${answer.text.slice(0, 300)}`;
    }
  );
}

async function openInspector(run: PathRun): Promise<void> {
  const { page } = run;
  await page.locator('[data-demo-shell-trigger] button').click();
  await page
    .locator('[data-demo-webmcp-section]')
    .waitFor({ state: 'visible' });
}

/** The demo controls' section and the inspector, as a visitor uses them. */
async function checkInspector(
  run: PathRun,
  apiExpected: boolean
): Promise<void> {
  const { page } = run;

  await run.check(
    'the demo controls say whether the browser has WebMCP',
    async () => {
      await openInspector(run);
      const section = page.locator('[data-demo-webmcp-section]');
      await run.shot('section');
      const api = await section.getAttribute('data-api');
      const registered = Number(await section.getAttribute('data-registered'));
      if (api !== String(apiExpected)) return `data-api is ${api}`;
      if (apiExpected && registered < READ_TOOLS.length) {
        return `only ${registered} tools registered`;
      }
      if (!apiExpected && registered !== 0)
        return `${registered} registered without an API`;
      return undefined;
    }
  );

  await run.check('the inspector runs a tool with JSON arguments', async () => {
    await page.locator('[data-demo-webmcp-section] button').click();
    const inspector = page.locator('[data-demo-webmcp-inspector]');
    await inspector.waitFor({ state: 'visible' });

    await inspector.locator('[data-webmcp-tool="search_workspace"]').click();
    await inspector
      .locator('[data-webmcp-args]')
      .fill('{"query": "Donautal", "type": "company"}');
    await inspector.locator('[data-webmcp-run]').click();
    const result = inspector.locator('[data-webmcp-result]');
    await result.waitFor({ state: 'visible', timeout: 15_000 });
    await run.shot('inspector');

    const text = (await result.textContent()) ?? '';
    if ((await result.getAttribute('data-ok')) !== 'true')
      return `not ok: ${text}`;
    return /Donautal Logistik AG/.test(text)
      ? undefined
      : `the result is: ${text}`;
  });

  await run.check(
    'the inspector rejects arguments that are not a JSON object',
    async () => {
      const inspector = page.locator('[data-demo-webmcp-inspector]');
      await inspector.locator('[data-webmcp-args]').fill('[1, 2');
      await inspector.locator('[data-webmcp-run]').click();
      const alert = inspector.getByRole('alert');
      await alert.waitFor({ state: 'visible', timeout: 5_000 });
      return undefined;
    }
  );

  if (apiExpected) {
    await run.check(
      'the inspector lists the calls the browser agent made',
      async () => {
        const inspector = page.locator('[data-demo-webmcp-inspector]');
        // The tabs are radio inputs under their labels: press the label.
        await inspector.getByRole('radiogroup').locator('label').nth(1).click();
        const fromAgent = inspector.locator(
          '[data-webmcp-call][data-from="webmcp"]'
        );
        await fromAgent.first().waitFor({ state: 'visible', timeout: 5_000 });
        await run.shot('calls');
        return (await fromAgent.count()) > 0
          ? undefined
          : 'no call from the agent';
      }
    );
  }

  await page.keyboard.press('Escape');
}

async function runPath(
  browser: Browser,
  baseUrl: string,
  api: ApiPath,
  locale: Locale,
  outDir: string
): Promise<PathReport> {
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport: 'desktop',
    locale,
  });
  if (api === 'double')
    await context.addInitScript<ModelContextHolder>(
      installTestDouble,
      'document'
    );
  if (api === 'legacy')
    await context.addInitScript<ModelContextHolder>(
      installTestDouble,
      'navigator'
    );

  const page = await context.newPage();
  const run = new PathRun(page, api, locale, outDir);
  const report: PathReport = {
    api,
    implementation: 'none',
    tools: [],
    checks: run.checks,
    externalRequests: collector.externalRequests,
    pageErrors: collector.pageErrors,
    consoleErrors: collector.consoleErrors,
    screenshots: run.screenshots,
  };

  try {
    await run.open(baseUrl);
    report.implementation = await implementationOf(page);

    if (api === 'real' && !report.implementation.startsWith('browser')) {
      report.skipped = `this Chromium exposes no document.modelContext with ${REAL_API_ARGS.join(' ')}`;
      return report;
    }
    if (api === 'none') {
      await run.check(
        'without the API the page still builds its tools',
        async () => {
          const state = await page.evaluate(() =>
            window.__MACRO_DEMO__?.webmcp?.state()
          );
          if (!state) return 'no webmcp state';
          if (state.apiAvailable) return 'the page thinks it has the API';
          return state.tools.length >= READ_TOOLS.length
            ? undefined
            : `only ${state.tools.length} tools`;
        }
      );
      await checkInspector(run, false);
      return report;
    }

    const tools = await checkRegistration(run);
    report.tools = tools.map((tool) => tool.name);
    if (api === 'legacy') return report;

    await checkReadTools(run);
    await checkConfirmationDialog(run);
    await checkActionTools(run, tools);
    await checkInspector(run, true);
    await checkLanguageSwitch(run, tools);
    if (api === 'real') await checkDeclarativeForm(run, baseUrl);
    return report;
  } catch (error) {
    // A crashed page or a boot that timed out: the report says so.
    await run.check('the run reaches its end', async () =>
      error instanceof Error ? error.message : String(error)
    );
    return report;
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function main(): Promise<void> {
  const baseUrl = process.argv[2];
  if (!baseUrl || baseUrl.startsWith('--')) {
    console.error(
      'usage: bun src/demo/webmcp/e2e/webmcp-e2e.ts <demo url> [options]'
    );
    process.exit(2);
  }
  const locale: Locale = argument('locale') === 'en' ? 'en' : 'de';
  const outDir = resolve(argument('out') ?? '/tmp/demo-webmcp-e2e');
  mkdirSync(outDir, { recursive: true });
  const wanted = (argument('api') ?? 'double,real,none,legacy').split(',');
  const paths = (['double', 'real', 'none', 'legacy'] as const).filter((api) =>
    wanted.includes(api)
  );

  const playwright = loadPlaywright();
  const reports: PathReport[] = [];
  for (const api of paths) {
    const browser = await playwright.chromium.launch({
      args: api === 'real' ? REAL_API_ARGS : [],
    });
    try {
      reports.push(await runPath(browser, baseUrl, api, locale, outDir));
    } finally {
      await browser.close();
    }
  }

  const failed = reports.some(
    (report) =>
      report.checks.some((check) => !check.ok) ||
      report.pageErrors.length > 0 ||
      report.externalRequests.length > 0
  );
  const output = JSON.stringify(
    { baseUrl, locale, ok: !failed, reports },
    null,
    2
  );
  const jsonFile = argument('json');
  if (jsonFile) writeFileSync(resolve(jsonFile), output);
  console.log(output);
  process.exit(failed ? 1 : 0);
}

await main();
