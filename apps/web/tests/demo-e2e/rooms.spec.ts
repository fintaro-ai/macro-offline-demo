/**
 * Offline demo, end to end: who is in a channel's room, and who wants to be
 * reached.
 *
 *   bun tests/demo-e2e/rooms.spec.ts http://localhost:3071/ \
 *     [--viewport=desktop|phone] [--locale=de|en] [--out=<dir>] [--json=<file>]
 *
 * The Chat sidebar's Live section lists the running calls. With
 * `enable-channel-room-presence` (on only with `?demo-tools`) each row that
 * the viewer has not joined also shows the faces of the people in that room,
 * read from the call record. The plain URL must stay identical to main: the
 * same rows, no faces, and no record read at all.
 *
 * `enable-user-availability` (the same switch) adds the other side of the
 * question: a one-to-one chat's row carries that person's status, unless they
 * sit in a running room or their status has run out.
 *
 * Each run boots a fresh world at `#/channels` and checks, in both modes,
 * that both seeded rooms are listed, that the faces and the status dots
 * appear only with the tools, that reading a room joins nobody, and that
 * nothing was written to the world. It fails on page errors, requests that
 * tried to leave the page, and unhandled call or availability requests.
 *
 * The Live section is the desktop sidebar's, and the phone list draws its own
 * rows, so neither surface reaches a phone: `--viewport=phone` checks that
 * Chat boots clean and that no status is drawn or read there.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import {
  type DemoIssue,
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForQuiet,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';
type Mode = 'plain' | 'tools';
type Step = { name: string; ok: boolean; detail?: string; ms: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  mode: Mode;
  steps: Step[];
  externalRequests: string[];
  pageErrors: string[];
  unhandled: DemoIssue[];
  foreignUnhandled: DemoIssue[];
  screenshots: string[];
};

/** Calls and availability: an unhandled request here fails the run. */
const OWN_KEYS = [/^\/dss\/call/, /^\/call\//, /availability/];

const ROOMS: Record<Locale, readonly string[]> = {
  de: ['entwicklung', 'kaffeeküche'],
  en: ['engineering', 'coffee-corner'],
};

/** The second seeded room: three people in it, the viewer not among them. */
const CORNER: Record<Locale, string> = {
  de: 'kaffeeküche',
  en: 'coffee-corner',
};

const LIVE = '[data-live-calls-sidebar]';
const AVATAR_GROUP = '[data-slot="avatar-group"]';
const DOT = '[data-availability]';

/**
 * The statuses the sidebar may draw: the seeded world sets six, but one of
 * those people sits in the open room (the server leaves them out) and one ran
 * out an hour ago (the client drops it), so four reach a row.
 */
const DRAWN_STATUSES = ['break', 'dnd', 'focus', 'focus'];

/**
 * Records every `/availability` fetch the page makes, including the ones the
 * demo answers in the page, which never reach the network and so are invisible
 * to Playwright's own request events. The demo installs its own `fetch` after
 * this runs, so the recorder owns the property: it hands the demo's own read
 * the native fetch and records every call made through the property after that.
 */
async function recordAvailabilityRequests(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const scope = window as unknown as {
      fetch: typeof fetch;
      __availabilityRequests?: string[];
    };
    const log: string[] = [];
    scope.__availabilityRequests = log;
    const native = scope.fetch.bind(window);
    // The demo keeps the fetch it read before installing its own and calls it
    // for every request it answers from the page, so that read must get the
    // native one: handing it this recorder makes the two call each other.
    let installed: typeof fetch | undefined;
    const recorder = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      if (url.includes('/availability')) log.push(url);
      return (installed ?? native)(input, init);
    }) as typeof fetch;
    Object.defineProperty(scope, 'fetch', {
      configurable: true,
      get: () => (installed ? recorder : native),
      set: (next: typeof fetch) => {
        installed = next;
      },
    });
  });
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

function own(issue: DemoIssue): boolean {
  return OWN_KEYS.some((pattern) => pattern.test(issue.key));
}

function assert(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}

/** The world's running calls, by channel, as the store holds them. */
type CallSnapshot = { callId: string; channelId: string; people: number }[];

class Run {
  readonly steps: Step[] = [];
  readonly screenshots: string[] = [];
  constructor(
    readonly page: Page,
    readonly baseUrl: string,
    readonly locale: Locale,
    readonly viewport: DemoViewport,
    readonly mode: Mode,
    readonly outDir: string
  ) {}

  async step(name: string, run: () => Promise<void>): Promise<void> {
    const started = Date.now();
    try {
      await run();
      this.steps.push({ name, ok: true, ms: Date.now() - started });
    } catch (error) {
      this.steps.push({
        name,
        ok: false,
        detail:
          error instanceof Error
            ? error.message.split('\n').slice(0, 3).join(' | ')
            : String(error),
        ms: Date.now() - started,
      });
      await this.shot(`fail-${this.steps.length}`);
    }
  }

  async shot(name: string): Promise<void> {
    const file = join(
      this.outDir,
      `${this.viewport}-${this.locale}-${this.mode}-${name}.png`
    );
    await this.page.screenshot({ path: file }).catch(() => undefined);
    this.screenshots.push(file);
  }

  async settle(quietMs = 500): Promise<void> {
    await waitForQuiet(this.page, quietMs, 30_000);
  }

  /** Loads the demo at `#/channels`, in this run's mode, and waits for it. */
  async boot(options: { reset: boolean }): Promise<void> {
    const url = demoUrl(
      { baseUrl: this.baseUrl, locale: this.locale, reset: options.reset },
      '/channels'
    );
    await this.page.goto(
      this.mode === 'tools' ? url.replace('#', '&demo-tools#') : url,
      { waitUntil: 'commit', timeout: 900_000 }
    );
    await this.page.waitForFunction(
      () =>
        (window as unknown as { __MACRO_DEMO__?: { isReady?: boolean } })
          .__MACRO_DEMO__?.isReady === true,
      undefined,
      { timeout: 900_000, polling: 2_000 }
    );
    await this.settle(800);
    await this.dismissTours();
  }

  /** In-app tours open by themselves on a first visit; close them. */
  async dismissTours(): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const dismiss = this.page
        .getByRole('button', {
          name: /^(Dismiss|Ausblenden|Schließen|Später|Not now)$/,
        })
        .first();
      if (!(await dismiss.isVisible().catch(() => false))) return;
      await dismiss.click({ timeout: 2_000 }).catch(() => undefined);
      await this.page.waitForTimeout(200);
    }
  }

  async liveRows(): Promise<{ label: string; faces: number }[]> {
    return this.page.evaluate(
      ([live, group]) => {
        const section = document.querySelector(live);
        if (!section) return [];
        const items = Array.from(
          section.querySelectorAll('[data-view-sidebar-item]')
        );
        return items.map((item) => ({
          label: (item.textContent ?? '').replace(/\s+/g, ' ').trim(),
          faces: item.querySelectorAll(`${group} [data-slot="avatar"]`).length,
        }));
      },
      [LIVE, AVATAR_GROUP] as const
    );
  }

  /** The `/availability` requests the page has made since it loaded. */
  async availabilityRequests(): Promise<string[]> {
    return this.page.evaluate(
      () =>
        (window as unknown as { __availabilityRequests?: string[] })
          .__availabilityRequests ?? []
    );
  }

  /** Every availability dot the sidebar drew, by kind. */
  async statusDots(): Promise<{ kind: string; label: string }[]> {
    return this.page.evaluate(
      (dot) =>
        Array.from(document.querySelectorAll(dot)).map((element) => ({
          kind: element.getAttribute('data-availability') ?? '',
          label: element.getAttribute('aria-label') ?? '',
        })),
      DOT
    );
  }

  async calls(): Promise<CallSnapshot> {
    return (await this.page.evaluate(() => {
      const world = (
        window as unknown as {
          __MACRO_DEMO__: {
            store: {
              world: { tables: Record<string, Record<string, unknown>> };
            };
          };
        }
      ).__MACRO_DEMO__.store.world;
      const rows = Object.values(world.tables.comms_calls ?? {}) as {
        id: string;
        channelId: string | null;
        isActive: boolean;
        participants: { leftAt: string | null }[];
      }[];
      return rows
        .filter((call) => call.isActive)
        .map((call) => ({
          callId: call.id,
          channelId: call.channelId ?? '',
          people: call.participants.filter((row) => !row.leftAt).length,
        }))
        .sort((a, b) => a.callId.localeCompare(b.callId));
    })) as CallSnapshot;
  }
}

async function roomSteps(run: Run): Promise<void> {
  const rooms = ROOMS[run.locale];

  await run.step('the Live section lists both running rooms', async () => {
    await run.page
      .locator(LIVE)
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 });
    const rows = await run.liveRows();
    for (const room of rooms) {
      assert(
        rows.some((row) => row.label.includes(room)),
        `${room} is not in the Live section: ${JSON.stringify(rows)}`
      );
    }
  });

  await run.step(
    run.mode === 'tools'
      ? 'the rooms show who is in them'
      : 'the plain rows show no faces',
    async () => {
      // The faces arrive with the call record, one request per row.
      await run.settle(800);
      const rows = await run.liveRows();
      const corner = rows.find((row) => row.label.includes(CORNER[run.locale]));
      assert(!!corner, `${CORNER[run.locale]} is not listed`);
      if (run.mode === 'plain') {
        const faces = rows.reduce((total, row) => total + row.faces, 0);
        assert(faces === 0, `plain rows drew ${faces} faces`);
        return;
      }
      assert(
        (corner?.faces ?? 0) === 3,
        `the corner room drew ${corner?.faces} faces, expected its 3 people`
      );
      assert(
        rows.every((row) => row.faces > 0),
        `a room drew no faces: ${JSON.stringify(rows)}`
      );
    }
  );

  await run.step('reading a room joins nobody', async () => {
    const before = await run.calls();
    // The world is stored, so a fresh boot without `demo-reset` reads it
    // back: a face the first page drew must not have written a join.
    await run.boot({ reset: false });
    const after = await run.calls();
    assert(
      JSON.stringify(before) === JSON.stringify(after),
      `the rooms changed by being looked at: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`
    );
    assert(
      before.length >= 2,
      `expected two running rooms, got ${before.length}`
    );
  });

  await run.step(
    run.mode === 'tools'
      ? 'a chat row says whether the person wants to be reached'
      : 'the plain rows carry no status',
    async () => {
      await run.settle(800);
      const dots = await run.statusDots();
      const requests = await run.availabilityRequests();
      if (run.mode === 'plain') {
        assert(
          dots.length === 0,
          `the plain sidebar drew ${dots.length} status dots`
        );
        // With the flag off the query is disabled, so the plain app asks
        // nothing: this is what keeps it identical to production.
        assert(
          requests.length === 0,
          `the plain app read availability ${requests.length} times`
        );
        return;
      }
      assert(
        requests.length > 0,
        'the sidebar drew status dots without reading availability'
      );
      assert(
        JSON.stringify(dots.map((dot) => dot.kind).sort()) ===
          JSON.stringify([...DRAWN_STATUSES]),
        `the sidebar drew ${JSON.stringify(dots)}, expected ${JSON.stringify(DRAWN_STATUSES)}`
      );
      // Each one says what it is and when it ends, in this run's language.
      assert(
        dots.every((dot) => /\d{1,2}[:.]\d{2}/.test(dot.label)),
        `a status dot has no end time: ${JSON.stringify(dots)}`
      );
    }
  );

  await run.shot('live');
}

/**
 * The phone sidebar has no Live section, and its list draws its own rows
 * rather than the desktop `SidebarRow`, so neither the faces nor the status
 * dot reach a phone today. That is a decision, not an accident, so the phone
 * run holds it: in both modes no dot is drawn and nothing is read, and
 * whoever wires the phone rows has to come past this step.
 */
async function phoneSteps(run: Run): Promise<void> {
  await run.step('the phone rows carry no status', async () => {
    await run.settle(800);
    const dots = await run.statusDots();
    const requests = await run.availabilityRequests();
    assert(
      dots.length === 0,
      `the phone sidebar drew ${dots.length} status dots`
    );
    assert(
      requests.length === 0,
      `the phone app read availability ${requests.length} times`
    );
  });

  await run.shot('chat');
}

async function runOnce(
  browser: Browser,
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  mode: Mode,
  outDir: string
): Promise<RunReport> {
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  const page = await context.newPage();
  await recordAvailabilityRequests(page);
  const run = new Run(page, baseUrl, locale, viewport, mode, outDir);
  try {
    await run.step('boot', async () => {
      await run.boot({ reset: true });
    });
    // The Live section belongs to the desktop sidebar workspace.
    if (viewport === 'desktop') await roomSteps(run);
    else await phoneSteps(run);
    const unhandled = ((await page
      .evaluate(
        () =>
          (
            window as unknown as { __MACRO_DEMO__?: { unhandled?: unknown[] } }
          ).__MACRO_DEMO__?.unhandled?.map((issue) => ({
            ...(issue as object),
          })) ?? []
      )
      .catch(() => [])) ?? []) as DemoIssue[];
    return {
      viewport,
      locale,
      mode,
      steps: run.steps,
      externalRequests: collector.externalRequests,
      pageErrors: collector.pageErrors,
      unhandled: unhandled.filter(own),
      foreignUnhandled: unhandled.filter((issue) => !own(issue)),
      screenshots: run.screenshots,
    };
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const baseUrl = process.argv[2] ?? 'http://localhost:3071/';
  const outDir = resolve(argument('out') ?? '/tmp/demo-e2e/rooms');
  mkdirSync(outDir, { recursive: true });
  const viewports: DemoViewport[] = argument('viewport')
    ? [argument('viewport') as DemoViewport]
    : ['desktop'];
  const locales: Locale[] = argument('locale')
    ? [argument('locale') as Locale]
    : ['de', 'en'];
  const modes: Mode[] = argument('mode')
    ? [argument('mode') as Mode]
    : ['plain', 'tools'];
  const browser = await loadPlaywright().chromium.launch();
  const reports: RunReport[] = [];
  try {
    for (const viewport of viewports) {
      for (const locale of locales) {
        for (const mode of modes) {
          reports.push(
            await runOnce(browser, baseUrl, viewport, locale, mode, outDir)
          );
        }
      }
    }
  } finally {
    await browser.close();
  }
  const failed = reports.some(
    (report) =>
      report.steps.some((step) => !step.ok) ||
      report.pageErrors.length > 0 ||
      report.externalRequests.length > 0 ||
      report.unhandled.length > 0
  );
  const json = JSON.stringify({ failed, reports }, null, 2);
  const file = argument('json');
  if (file) writeFileSync(resolve(file), json);
  console.log(json);
  process.exit(failed ? 1 : 0);
}

await main();
