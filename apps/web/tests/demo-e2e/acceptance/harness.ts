/**
 * Shared plumbing of the acceptance suite: command-line options, a browser
 * session that survives renderer crashes, per-step issue collection and
 * resumable JSONL checkpoints.
 *
 * Built on `src/demo/scripts/smoke.ts` (context that aborts and records
 * every request leaving the page, quiet waits, demo URLs).
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright';
import {
  type DemoIssue,
  type DemoStart,
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
  waitForQuiet,
} from '../../../src/demo/scripts/smoke';

export type Locale = 'de' | 'en';
export type Combo = { viewport: DemoViewport; locale: Locale };

export const VIEWPORT_SIZE: Record<DemoViewport, string> = {
  desktop: '1440x900',
  phone: '390x844',
};

export function comboName(combo: Combo): string {
  return `${combo.viewport}-${combo.locale}`;
}

/** `--name=value` from the command line. */
export function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

export function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

/**
 * The dev server's HMR socket reloads every open page when a file changes;
 * the suite loads fresh pages itself, so Vite's socket stays silent.
 */
const NO_HMR = `(() => {
  const Native = window.WebSocket;
  function Patched(url, protocols) {
    const list = Array.isArray(protocols) ? protocols : [protocols];
    if (list.includes('vite-hmr') || list.includes('vite-ping')) {
      const fake = new EventTarget();
      Object.assign(fake, { readyState: 0, url: String(url), protocol: '', send() {}, close() {} });
      return fake;
    }
    return new Native(url, protocols);
  }
  Patched.prototype = Native.prototype;
  Object.assign(Patched, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
  window.WebSocket = Patched;
})();`;

/** What a step left behind, beyond its own assertions. */
export type StepIssues = {
  externalRequests: string[];
  unhandled: DemoIssue[];
  consoleErrors: string[];
  pageErrors: string[];
};

/**
 * A refusal the app answers itself, so it is not a failure of the page. The
 * upstream navigation-unread subscription (`inbox-unread.ts`) asks for
 * `navigationUnreadUpdates`, which the server schema in this repository does
 * not have; the app catches "Cannot query field" and reads the inbox counts
 * from `notificationInboxUnreadUpdates` instead. Every page logs it once.
 */
export function isExpectedRefusal(issue: DemoIssue): boolean {
  return (
    issue.kind === 'graphql-error' &&
    issue.key === 'NavigationUnreadUpdates' &&
    /(?:Cannot query|Unknown) field ["']navigationUnreadUpdates["']/.test(
      issue.detail ?? ''
    )
  );
}

export function issueCount(issues: StepIssues): number {
  return (
    issues.externalRequests.length +
    issues.unhandled.length +
    issues.consoleErrors.length +
    issues.pageErrors.length
  );
}

/**
 * Console errors that are not the app's: each entry says why it is ignored.
 * Everything else counts as a failure of the page that logged it.
 */
export const CONSOLE_ALLOW_LIST: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /^\[demo\] unhandled/,
    reason:
      'The demo logs each unanswered request once; the suite counts them from window.__MACRO_DEMO__.unhandled instead.',
  },
  {
    pattern: /net::ERR_BLOCKED_BY_CLIENT/,
    reason:
      'The suite aborts every request that leaves the page and counts it as an external request.',
  },
  {
    pattern: /GraphQL websocket session was rejected/,
    reason:
      'Sign-in pages: the app opens its GraphQL socket there too, the session refresh is refused because nobody is signed in, and the app reports that as an error. It does the same against a real backend; the socket connects after sign-in.',
  },
  {
    pattern: /engine: requestUpdatesSince failed/,
    reason:
      'A canvas opened a second time starts from its local copy before its sync connection exists (`block-canvas/queries/canvas-session.ts`), so the first catch-up request is refused, logged and repeated two seconds later. The release does the same against a real backend. A canvas that never syncs shows its error view, which fails the content check.',
  },
  {
    pattern: /Scope ID is required for hotkey registration/,
    reason:
      'Phone task pages: the release registers the task block’s shortcuts before the block has a hotkey scope (`lib/core/hotkey/hotkeys.ts` reports it and registers nothing). Shortcuts have no use on a touch screen; the page itself is checked for its content.',
  },
  {
    pattern: /GPU stall due to ReadPixels|WebGL.*software|GroupMarkerNotSet/i,
    reason:
      'Headless Chromium renders WebGL in software and says so; no graphics card in the test container.',
  },
];

function isInfrastructureNoise(text: string): boolean {
  return CONSOLE_ALLOW_LIST.some((entry) => entry.pattern.test(text));
}

/** Errors that mean the browser died (memory pressure), not that the app failed. */
export function isCrash(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /Target crashed|Page crashed|has been closed|Target closed|browser has disconnected|Protocol error|Invalid InterceptionId|Session closed|Execution context was destroyed/i.test(
    message
  );
}

/** A step did not finish in time: the page stopped answering. */
export class HangError extends Error {
  constructor(ms: number) {
    super(
      `the page stopped responding (no result after ${Math.round(ms / 1000)} s)`
    );
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new HangError(ms)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
    // The abandoned step fails once its browser is gone; nobody waits for it.
    promise.catch(() => undefined);
  }
}

export type SessionOptions = Combo & {
  baseUrl: string;
  outDir: string;
  /** Multiplies every wait, for a loaded machine. */
  slow?: number;
};

/**
 * One browser, one context, one page on the demo. `run` retries a step in a
 * fresh browser when the renderer died under it, so a starved machine costs
 * time instead of false failures.
 */
export class Session {
  browser: Browser | undefined;
  context: BrowserContext | undefined;
  page!: Page;
  restarts = 0;
  private collector:
    | {
        externalRequests: string[];
        consoleErrors: string[];
        pageErrors: string[];
      }
    | undefined;
  private marks = { external: 0, console: 0, errors: 0 };
  /** Runs after every (re)start, before the page loads anything. */
  onStart: ((session: Session) => Promise<void>) | undefined;

  constructor(readonly options: SessionOptions) {}

  get slow(): number {
    return this.options.slow ?? 1;
  }

  async start(): Promise<void> {
    await this.close();
    this.browser = await loadPlaywright().chromium.launch();
    const { context, collector } = await openDemoContext(this.browser, {
      baseUrl: this.options.baseUrl,
      viewport: this.options.viewport,
      locale: this.options.locale,
    });
    this.context = context;
    this.collector = collector;
    this.marks = { external: 0, console: 0, errors: 0 };
    await context.addInitScript(NO_HMR);
    this.page = await context.newPage();
    this.page.setDefaultTimeout(20_000 * this.slow);
    await this.onStart?.(this);
  }

  async close(): Promise<void> {
    await this.context?.close().catch(() => undefined);
    await this.browser?.close().catch(() => undefined);
    this.browser = undefined;
    this.context = undefined;
  }

  /** Loads the demo from scratch at `route`. */
  async open(
    route: string,
    options: { reset?: boolean; start?: DemoStart; shell?: boolean } = {}
  ): Promise<boolean> {
    let url = demoUrl(
      {
        baseUrl: this.options.baseUrl,
        locale: this.options.locale,
        start: options.start,
        reset: options.reset,
      },
      route
    );
    if (options.shell) url = url.replace('?demo-fast', '?demo-fast&demo-shell');
    await this.page.goto(url, {
      waitUntil: 'commit',
      timeout: 120_000 * this.slow,
    });
    return waitForDemo(this.page, 500, 120_000 * this.slow);
  }

  /** Reloads the page as a visitor would (same storage). */
  /**
   * Loads the page's own address at another route, as a link opened in a new
   * tab would: no choice of the suite (language, reset) rides on it.
   */
  async load(route: string): Promise<boolean> {
    const url = new URL(this.page.url());
    url.hash = `#${route}`;
    // Only a different document makes the next address a page load.
    await this.page.goto('about:blank');
    await this.page.goto(url.href, {
      waitUntil: 'commit',
      timeout: 120_000 * this.slow,
    });
    return waitForDemo(this.page, 500, 120_000 * this.slow);
  }

  async reload(): Promise<boolean> {
    await this.page.reload({
      waitUntil: 'commit',
      timeout: 120_000 * this.slow,
    });
    return waitForDemo(this.page, 500, 120_000 * this.slow);
  }

  /**
   * Moves the running app to a hash route without reloading it. With
   * `again`, a move that landed elsewhere is made once more: a view that was
   * still loading can write its own address after the move and win over it,
   * and a real redirect ends in the same place again.
   */
  async go(route: string, quietMs = 400, again = true): Promise<boolean> {
    const move = async () => {
      await this.page.evaluate((target) => {
        location.hash = `#${target}`;
      }, route);
      await this.page.waitForTimeout(60);
      return waitForQuiet(this.page, quietMs, 20_000 * this.slow);
    };
    const quiet = await move();
    if (!again) return quiet;
    const wanted = route.split('?')[0] ?? route;
    const landed = (await this.route()).split('?')[0] ?? '';
    if (landed !== wanted && !landed.startsWith(`${wanted}/`)) return move();
    return quiet;
  }

  async settle(quietMs = 400, timeoutMs = 15_000): Promise<boolean> {
    return waitForQuiet(this.page, quietMs, timeoutMs * this.slow);
  }

  /** The hash route the app is on, without the query. */
  async route(): Promise<string> {
    const hash = await this.page.evaluate(() => location.hash);
    return hash.replace(/^#/, '') || '/';
  }

  /** Starts counting issues for the next step. */
  async mark(): Promise<void> {
    const collector = this.collector;
    if (collector) {
      this.marks = {
        external: collector.externalRequests.length,
        console: collector.consoleErrors.length,
        errors: collector.pageErrors.length,
      };
    }
    await this.page
      .evaluate(() => window.__MACRO_DEMO__?.clearUnhandled())
      .catch(() => undefined);
  }

  /** What happened since `mark`. */
  async issues(): Promise<StepIssues> {
    const collector = this.collector;
    const unhandled = (
      await this.page
        .evaluate(() =>
          (window.__MACRO_DEMO__?.unhandled ?? []).map((issue) => ({ ...issue }))
        )
        .catch(() => [] as DemoIssue[])
    ).filter((issue) => !isExpectedRefusal(issue));
    return {
      externalRequests:
        collector?.externalRequests.slice(this.marks.external) ?? [],
      unhandled,
      consoleErrors: (collector?.consoleErrors.slice(this.marks.console) ?? [])
        .filter((text) => !isInfrastructureNoise(text))
        .map((text) => text.slice(0, 400)),
      pageErrors: collector?.pageErrors.slice(this.marks.errors) ?? [],
    };
  }

  async screenshot(name: string): Promise<string> {
    const file = join(
      this.options.outDir,
      'screenshots',
      comboName(this.options),
      `${
        name
          .replace(/[^a-z0-9]+/gi, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 120) || 'root'
      }.png`
    );
    mkdirSync(dirname(file), { recursive: true });
    await this.page.screenshot({ path: file }).catch(() => undefined);
    return file;
  }

  /**
   * Runs `step`; when the browser died under it, starts a new one, calls
   * `recover` (reopen the page under test) and tries again.
   */
  async run<T>(
    step: () => Promise<T>,
    recover: () => Promise<void> = async () => undefined,
    attempts = 4,
    /** A step that takes longer has hung the page: it fails, without a retry. */
    timeoutMs = 120_000
  ): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        if (!this.browser?.isConnected() || this.page.isClosed()) {
          await this.start();
          await recover();
        }
        return await withTimeout(step(), timeoutMs * Math.min(this.slow, 1.5));
      } catch (error) {
        lastError = error;
        if (error instanceof HangError) {
          // The renderer is busy forever; only a new browser gets rid of it.
          await this.start().catch(() => undefined);
          await recover().catch(() => undefined);
          throw error;
        }
        if (!isCrash(error) || attempt === attempts) throw error;
        this.restarts += 1;
        // Give whatever starved the machine a moment to finish.
        await new Promise((resolve) => setTimeout(resolve, 3_000 * attempt));
        try {
          await this.start();
          await recover();
        } catch (restartError) {
          lastError = restartError;
        }
      }
    }
    throw lastError;
  }
}

/** A Playwright crash must not take the whole run down. */
export function guardProcess(): void {
  process.on('uncaughtException', (error) => {
    if (!isCrash(error)) console.error('[acceptance] uncaught', error);
  });
  process.on('unhandledRejection', (error) => {
    if (!isCrash(error)) console.error('[acceptance] unhandled', error);
  });
}

/**
 * Results of a long run, one JSON line per item, so an interrupted run
 * continues where it stopped (`--resume`).
 */
export class Checkpoint<T extends { key: string }> {
  private readonly done = new Map<string, T>();

  /**
   * `again` names the recorded items that run once more (`--retry-failed`):
   * they are left out here, and their new result replaces the old one.
   */
  constructor(
    readonly file: string,
    resume: boolean,
    again?: (item: T) => boolean
  ) {
    mkdirSync(dirname(file), { recursive: true });
    if (resume && existsSync(file)) {
      for (const line of readFileSync(file, 'utf8').split('\n')) {
        if (!line.trim()) continue;
        try {
          const item = JSON.parse(line) as T;
          this.done.set(item.key, item);
        } catch {
          // A line cut off by a kill: the item runs again.
        }
      }
      if (again) {
        for (const [key, item] of this.done)
          if (again(item)) this.done.delete(key);
      }
    } else {
      writeFileSync(file, '');
    }
  }

  get(key: string): T | undefined {
    return this.done.get(key);
  }

  add(item: T): void {
    this.done.set(item.key, item);
    appendFileSync(this.file, `${JSON.stringify(item)}\n`);
  }

  all(): T[] {
    return [...this.done.values()];
  }
}

/** Runs `tasks` with at most `limit` at once, keeping their order. */
export async function pool<T>(
  tasks: (() => Promise<T>)[],
  limit: number
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next;
      next += 1;
      results[index] = await (tasks[index] as () => Promise<T>)();
    }
  };
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, tasks.length)) }, worker)
  );
  return results;
}

export function log(combo: Combo | undefined, message: string): void {
  const time = new Date().toISOString().slice(11, 19);
  console.error(`[${time}]${combo ? ` ${comboName(combo)}` : ''} ${message}`);
}
