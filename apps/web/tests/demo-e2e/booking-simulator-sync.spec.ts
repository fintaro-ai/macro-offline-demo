/**
 * Offline demo, end to end: calendar connections with the simulated provider
 * sign-in and their Sync log, and the booking page simulator.
 *
 *   bun tests/demo-e2e/booking-simulator-sync.spec.ts http://localhost:3005/ \
 *     [--viewport=desktop|phone] [--locale=de|en] [--out=<dir>] [--json=<file>]
 *
 * Without --viewport/--locale it runs all four combinations (desktop
 * 1440×900 and phone 390×844, German and English), each from a fresh world:
 *
 * 1. Settings → Calendar → Connect account for Outlook and Gmail through the
 *    simulated sign-in; the first sync imports both accounts' events, the
 *    Sync log in the demo controls lists them, „Sync now“ applies a change,
 *    the calendar shows an imported event and no bookable slot overlaps an
 *    imported busy time.
 * 2. The simulator from the demo controls: three frames load the real
 *    booking page, a booking made in the phone frame reaches the host panel,
 *    the page's world and the other frames; variants, event type, dark
 *    appearance, guest time zone and language work.
 * 3. Disconnecting an account in Settings removes what it brought.
 *
 * It fails on page errors, requests that tried to leave the page and
 * unhandled demo requests of the calendar, scheduling and email link routes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, BrowserContext, Frame, Page } from 'playwright';
import {
  type DemoIssue,
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForQuiet,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';
type Step = { name: string; ok: boolean; detail?: string; ms: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  steps: Step[];
  facts: Record<string, unknown>;
  externalRequests: string[];
  pageErrors: string[];
  unhandled: DemoIssue[];
  foreignUnhandled: DemoIssue[];
  screenshots: string[];
};

/** An unhandled request to one of these fails the run. */
const OWN_KEYS = [/calendar/i, /scheduling/i, /^\/email\//, /\/auth\/link/];

const TEXT = {
  de: {
    allow: 'Zulassen',
    demoBadge: /simulierte Anmeldung/,
    simulator: 'Buchungsseiten-Simulator',
    team: 'Team (Round Robin)',
    portal: 'Kundenportal',
    individual: 'Einzelperson',
    dark: 'Dunkel',
    light: 'Hell',
    eventType: 'Terminart',
    timeZone: 'Zeitzone des Gasts',
    otherLanguage: 'English',
    otherTitle: 'Booking page simulator',
    connectAccount: 'Konto verbinden',
    bookings: 'Buchungen',
    disconnect: 'Trennen',
    connectCalendar: 'Kalender verbinden',
  },
  en: {
    allow: 'Allow',
    demoBadge: /simulated sign-in/i,
    simulator: 'Booking page simulator',
    team: 'Team round robin',
    portal: 'Customer portal',
    individual: 'Individual',
    dark: 'Dark',
    light: 'Light',
    eventType: 'Event type',
    timeZone: 'Guest time zone',
    otherLanguage: 'Deutsch',
    otherTitle: 'Buchungsseiten-Simulator',
    connectAccount: 'Connect account',
    bookings: 'Bookings',
    disconnect: 'Disconnect',
    connectCalendar: 'Connect calendar',
  },
} as const;

const DEVICES = ['phone', 'tablet', 'desktop'] as const;
type Device = (typeof DEVICES)[number];

const GUEST = {
  name: 'Sophie Gruber',
  email: 'sophie.gruber@beispiel.example',
};
/** A dev server serves every module on its own, so loads take long. */
const LOAD_MS = 600_000;
/** How often a step starts again after its page crashed, and the pause before each. */
const CRASH_RETRIES = 3;
const CRASH_PAUSE_MS = 45_000;
const FRAME_MS = 420_000;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

function own(issue: DemoIssue): boolean {
  return OWN_KEYS.some((pattern) => pattern.test(issue.key));
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

class Run {
  readonly steps: Step[] = [];
  readonly facts: Record<string, unknown> = {};
  readonly screenshots: string[] = [];
  readonly pageErrors: string[] = [];
  /** Steps that ran again after the page crashed. */
  readonly crashes: string[] = [];
  /** Unhandled demo requests of every document the run opened, by request. */
  readonly unhandled = new Map<string, DemoIssue>();
  private shots = 0;
  private pageCrashed = false;

  constructor(
    readonly context: BrowserContext,
    public page: Page,
    readonly baseUrl: string,
    readonly locale: Locale,
    readonly viewport: DemoViewport,
    readonly outDir: string
  ) {
    this.watch(page);
  }

  get text() {
    return TEXT[this.locale];
  }

  private watch(page: Page): void {
    page.setDefaultTimeout(120_000);
    page.on('pageerror', (error) =>
      this.pageErrors.push(String(error).slice(0, 300))
    );
    page.on('crash', () => {
      this.pageCrashed = true;
    });
  }

  /** Keeps what the page's demo backend could not answer; a reload forgets it. */
  async noteUnhandled(): Promise<void> {
    try {
      const issues = await this.page.evaluate(
        () => window.__MACRO_DEMO__?.unhandled ?? []
      );
      for (const issue of issues)
        this.unhandled.set(`${issue.method} ${issue.key}`, issue);
    } catch {
      // A page that is loading or gone has nothing to read.
    }
  }

  log(message: string): void {
    console.error(`[${this.viewport}/${this.locale}] ${message}`);
  }

  /**
   * Runs one step. With `route`, a step whose page crashed (the browser ran
   * out of memory) runs once more on a new page opened at that route; the
   * demo world is saved, so the new page continues where the old one was.
   */
  async step(
    name: string,
    run: () => Promise<void>,
    route?: string
  ): Promise<void> {
    const started = Date.now();
    const seconds = () => Math.round((Date.now() - started) / 1000);
    for (let attempt = 0; ; attempt++) {
      try {
        await run();
        await this.noteUnhandled();
        this.steps.push({ name, ok: true, ms: Date.now() - started });
        this.log(`ok   ${name} (${seconds()} s)`);
        return;
      } catch (error) {
        const detail = String(error).slice(0, 600);
        const crashed =
          this.pageCrashed || /crash|has been closed/i.test(detail);
        if (crashed && route && attempt < CRASH_RETRIES) {
          this.crashes.push(name);
          this.log(`page crashed in ${name}, opening it again`);
          await this.reopenAfterCrash(route);
          continue;
        }
        this.steps.push({ name, ok: false, detail, ms: Date.now() - started });
        this.log(`FAIL ${name}: ${detail}`);
        await this.tryShot(`fail-${name}`);
        return;
      }
    }
  }

  /**
   * Opens the page again once the machine has had a moment to free memory.
   * A page that crashes while it loads is left for the step's next attempt.
   */
  private async reopenAfterCrash(route: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, CRASH_PAUSE_MS));
    try {
      await this.reopen(route);
    } catch (error) {
      this.pageCrashed = true;
      this.log(`opening it again failed: ${String(error).slice(0, 200)}`);
    }
  }

  /** A new page in the same browser profile, at `route`. */
  async reopen(route: string): Promise<void> {
    try {
      await this.page.close();
    } catch {
      this.log('the old page was gone already');
    }
    this.page = await this.context.newPage();
    this.pageCrashed = false;
    this.watch(this.page);
    await this.open(route, false);
  }

  async shot(name: string): Promise<string> {
    const index = String(this.shots++).padStart(2, '0');
    const file = join(
      this.outDir,
      `${this.viewport}-${this.locale}-${index}-${name}.png`
    );
    await this.page.screenshot({ path: file });
    this.screenshots.push(file);
    return file;
  }

  /** A screenshot that may fail, of a page that is gone. */
  async tryShot(name: string): Promise<void> {
    try {
      await this.shot(name);
    } catch {
      this.log(`no screenshot for ${name}`);
    }
  }

  async settle(quietMs = 800): Promise<void> {
    await waitForQuiet(this.page, quietMs, 12_000);
  }

  async ready(): Promise<void> {
    // The language switch reloads once more after the first ready.
    for (let pass = 0; pass < 2; pass++) {
      await this.page.waitForFunction(
        () => window.__MACRO_DEMO__?.isReady === true,
        undefined,
        { timeout: LOAD_MS, polling: 1000 }
      );
      await this.page.waitForTimeout(2500);
    }
    await this.settle();
  }

  /** Loads the demo at `route` with the demo tools and controls showing. */
  async open(route: string, reset: boolean): Promise<void> {
    const url = new URL(
      demoUrl({ baseUrl: this.baseUrl, locale: this.locale, reset }, route)
    );
    const hash = url.hash;
    url.hash = '';
    const join = url.search ? '&' : '?';
    await this.page.goto(`${url.href}${join}demo-tools&demo-shell${hash}`, {
      waitUntil: 'commit',
      timeout: LOAD_MS,
    });
    await this.ready();
    const start = this.page.locator('[data-demo-start-dialog]');
    if (await start.count()) {
      await this.page.keyboard.press('Escape');
      await this.settle();
    }
  }

  async go(route: string): Promise<void> {
    await this.page.evaluate((target) => {
      location.hash = target;
    }, route);
    await this.page.waitForTimeout(1200);
    await this.settle();
  }

  /** Runs `read` with the page's demo store. */
  store<R>(read: string): Promise<R> {
    return this.page.evaluate(
      `(() => { const store = window.__MACRO_DEMO__.store; return (${read})(store); })()`
    ) as Promise<R>;
  }

  async openPanel(): Promise<void> {
    await this.page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent('macro-demo:shell-open', { detail: 'panel' })
      )
    );
    // The controls open on the overview; the Sync log is on Options.
    const panel = this.page.locator('[data-demo-panel]');
    await panel.waitFor({ timeout: 60_000 });
    if ((await panel.locator('[data-demo-options]').count()) === 0) {
      await panel.locator('label', { hasText: /^(Optionen|Options)$/ }).click();
    }
    await this.page.waitForSelector('[data-demo-sync-log]', {
      timeout: 60_000,
    });
    await this.page.waitForTimeout(700);
  }

  async closePanel(): Promise<void> {
    const panel = this.page.locator('[data-demo-panel]');
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!(await panel.isVisible())) return;
      await this.page.keyboard.press('Escape');
      await this.page.waitForTimeout(700);
    }
    expect(!(await panel.isVisible()), 'the demo controls did not close');
  }

  async frame(device: Device): Promise<Frame> {
    const handle = await this.page.waitForSelector(
      `[data-demo-device="${device}"] iframe`,
      { timeout: FRAME_MS, state: 'attached' }
    );
    const frame = await handle.contentFrame();
    expect(frame, `no frame for ${device}`);
    return frame;
  }

  async framesReady(): Promise<void> {
    for (const device of DEVICES) {
      await this.page.waitForSelector(
        `[data-demo-device="${device}"][data-demo-device-ready]`,
        { timeout: FRAME_MS }
      );
    }
    await this.page.waitForTimeout(1500);
  }

  async frameText(device: Device): Promise<string> {
    const frame = await this.frame(device);
    return frame.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  }

  /** A choice of a segmented control (radio group or tab list). */
  choice(name: string) {
    return this.page
      .getByRole('radio', { name, exact: true })
      .or(this.page.getByRole('tab', { name, exact: true }))
      .first();
  }

  /**
   * Chooses `name` in a segmented control. Its radio input lies under the
   * label and takes no pointer events, so the click goes to the label.
   */
  async pick(name: string): Promise<void> {
    const choice = this.choice(name);
    await choice.waitFor({ state: 'attached', timeout: 60_000 });
    const chosen = await choice.evaluate((element) =>
      element instanceof HTMLInputElement
        ? element.checked
        : element.getAttribute('aria-selected') === 'true'
    );
    if (chosen) return;
    const labelId = await choice.getAttribute('aria-labelledby');
    const target = labelId ? this.page.locator(`[id="${labelId}"]`) : choice;
    await target.scrollIntoViewIfNeeded();
    await target.click();
    await this.page.waitForTimeout(400);
  }

  /** Waits until the hash of a device's frame is no longer `before`. */
  async frameHashChanged(device: Device, before: string): Promise<string> {
    const frame = await this.frame(device);
    const deadline = Date.now() + 90_000;
    let hash = before;
    while (Date.now() < deadline) {
      hash = await frame.evaluate(() => location.hash);
      if (hash !== before) return hash;
      await this.page.waitForTimeout(500);
    }
    throw new Error(`the ${device} frame stayed on ${before}`);
  }

  /** Chooses `option` in the select labelled `label`. */
  async select(label: string, option: string | RegExp): Promise<void> {
    const trigger = this.page
      .getByRole('combobox', { name: label })
      .or(this.page.getByRole('button', { name: label }))
      .first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const item = this.page.getByRole('option', { name: option }).first();
    await item.waitFor({ timeout: 20_000 });
    await item.click();
    await this.page.waitForTimeout(600);
  }
}

type SlotCheck = {
  profileId: string;
  eventTitle: string;
  total: number;
  /** Slots that overlap a busy event of a connected calendar. */
  overlaps: string[];
  busyEvents: number;
};

/** The viewer's first event type: its slots over two weeks against the connected busy times. */
function slotCheck(run: Run): Promise<SlotCheck> {
  return run.page.evaluate(async () => {
    const store = window.__MACRO_DEMO__?.store;
    if (!store) throw new Error('no demo store');
    type Timing = {
      allDay: boolean;
      startDay: number;
      startTime: string;
      endTime: string;
      timeZone: string;
    };
    type Row = Record<string, unknown> & { id: string };
    const viewer = store.session?.userId;
    const profile = store
      .table<Row & { owner: string; eventTypes: Row[] }>('sched_profiles')
      .list()
      .find((row) => row.owner === viewer);
    if (!profile) throw new Error('the viewer has no booking link');
    const eventType = profile.eventTypes.find((row) => row.enabled);
    if (!eventType) throw new Error('no enabled event type');
    const calendars = store
      .table<Row>('cal_calendars')
      .list()
      .filter(
        (row) =>
          String(row.emailLinkKey ?? '').startsWith('connected:') &&
          row.contributesToAvailability === true
      )
      .map((row) => row.id);
    const busy = store
      .table<Row & { timing: Timing; recurrence: string[] }>('cal_events')
      .list()
      .filter(
        (row) =>
          calendars.includes(String(row.calendarId)) &&
          row.transparency !== 'transparent' &&
          row.status !== 'cancelled' &&
          !row.timing.allDay &&
          row.recurrence.length === 0
      );
    const minutes = (time: string) =>
      Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    const local = (iso: string, timeZone: string) => {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date(iso));
      const part = (type: string) =>
        Number(parts.find((entry) => entry.type === type)?.value ?? 0);
      return {
        day: part('year') * 10_000 + part('month') * 100 + part('day'),
        minute: part('hour') * 60 + part('minute'),
      };
    };
    let total = 0;
    const overlaps: string[] = [];
    for (let offset = 0; offset < 14; offset++) {
      const date = new Date(Date.now() + offset * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const response = await fetch(
        `https://demo.invalid/calendar/scheduling/public/${profile.id}/${eventType.id}/slots?date=${date}&timeZone=Europe/Vienna`
      );
      const body: { slots?: { startsAt: string; endsAt: string }[] } =
        await response.json();
      for (const slot of body.slots ?? []) {
        total += 1;
        for (const event of busy) {
          const from = local(slot.startsAt, event.timing.timeZone);
          const to = local(slot.endsAt, event.timing.timeZone);
          if (
            from.day === event.timing.startDay &&
            from.minute < minutes(event.timing.endTime) &&
            to.minute > minutes(event.timing.startTime)
          )
            overlaps.push(`${slot.startsAt} ↔ ${String(event.title)}`);
        }
      }
    }
    return {
      profileId: profile.id,
      eventTitle: String(eventType.title),
      total,
      overlaps,
      busyEvents: busy.length,
    };
  });
}

type LogEntry = { kind: string; count: number; provider: string };

const syncLog = (run: Run) =>
  run.store<LogEntry[]>(`(store) => store.kv.get('booking:sync-log') ?? []`);

const connectedCount = (run: Run) =>
  run.store<number>(
    `(store) => Object.keys(store.kv.get('booking:connected-accounts') ?? {}).length`
  );

const connectedCalendars = (run: Run) =>
  run.store<number>(
    `(store) => store.table('cal_calendars').list().filter((row) => String(row.emailLinkKey ?? '').startsWith('connected:')).length`
  );

const SETTINGS_ROUTE = '/settings/calendar';

/** Settings → Calendar is back on screen (a page on desktop, a sheet on a phone). */
async function settingsCalendarShown(run: Run): Promise<void> {
  await run.page
    .getByRole('button', { name: run.text.connectAccount })
    .first()
    .waitFor({ timeout: 120_000 });
  await run.page.waitForTimeout(2500);
  await run.settle();
}

/** Whether the app came back to Settings → Calendar by itself. */
async function returnedToSettings(run: Run): Promise<boolean> {
  try {
    await run.page
      .getByRole('button', { name: run.text.connectAccount })
      .first()
      .waitFor({ timeout: 30_000 });
    return true;
  } catch {
    return false;
  }
}

/** Opens Settings → Calendar unless it is on screen already. */
async function openSettingsCalendar(run: Run): Promise<void> {
  const shown = run.page
    .getByRole('button', { name: run.text.connectAccount })
    .first();
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await shown.isVisible()) break;
    // A phone shows the settings as a sheet; the same route opens it again.
    if (attempt > 0) await run.go('/');
    await run.go(SETTINGS_ROUTE);
    await run.page.waitForTimeout(1500);
  }
  await settingsCalendarShown(run);
}

const connectedProviders = (run: Run) =>
  run.store<string[]>(
    `(store) => Object.values(store.kv.get('booking:connected-accounts') ?? {}).map((account) => account.provider)`
  );

async function connect(
  run: Run,
  provider: 'OUTLOOK' | 'GMAIL',
  menuItem: string
): Promise<void> {
  if ((await connectedProviders(run)).includes(provider)) return;
  await openSettingsCalendar(run);
  const before = await connectedCount(run);
  const connectButton = run.page
    .getByRole('button', { name: run.text.connectAccount })
    .first();
  await connectButton.scrollIntoViewIfNeeded();
  await connectButton.click();
  await run.page
    .getByRole('menuitem', { name: menuItem })
    .or(run.page.getByRole('button', { name: menuItem }))
    .first()
    .click();
  await run.page.waitForSelector('[data-demo-sign-in]', { timeout: 120_000 });
  await run.page.waitForTimeout(600);
  const card = await run.page.locator('[data-demo-sign-in]').innerText();
  expect(
    run.text.demoBadge.test(card),
    'the sign-in step is not marked as a demo'
  );
  expect(
    (await run.page.locator('[data-demo-sign-in] img').count()) === 0,
    'the sign-in step shows an image (provider logo?)'
  );
  await run.shot(`sign-in-${provider.toLowerCase()}`);
  await run.page
    .getByRole('button', { name: run.text.allow, exact: true })
    .click();
  await run.page.waitForFunction(
    ([wanted, count]) => {
      const accounts = Object.values(
        window.__MACRO_DEMO__?.store.kv.get<
          Record<string, { provider: string }>
        >('booking:connected-accounts') ?? {}
      );
      return (
        accounts.length > Number(count) &&
        accounts.some((account) => account.provider === wanted)
      );
    },
    [provider, before] as const,
    { timeout: 120_000, polling: 500 }
  );
  await settingsCalendarShown(run);
}

async function connectionSteps(run: Run): Promise<void> {
  let before: SlotCheck | undefined;

  await run.step('settings-before', async () => {
    expect((await connectedCount(run)) === 0, 'accounts are connected already');
    before = await slotCheck(run);
    run.facts.slotsBefore = before.total;
    expect(before.total > 0, 'the booking link offers no slots');
    await run.shot('settings-calendar-before');
  });

  await run.step(
    'connect-outlook',
    () => connect(run, 'OUTLOOK', 'Outlook / Microsoft 365'),
    SETTINGS_ROUTE
  );
  await run.step(
    'connect-google',
    () => connect(run, 'GMAIL', 'Gmail'),
    SETTINGS_ROUTE
  );

  await run.step('first-sync', async () => {
    await run.page.waitForFunction(
      () => {
        const log =
          window.__MACRO_DEMO__?.store.kv.get<
            { kind: string; provider: string }[]
          >('booking:sync-log') ?? [];
        const imported = (provider: string) =>
          log.some(
            (entry) => entry.kind === 'imported' && entry.provider === provider
          );
        return imported('OUTLOOK') && imported('GMAIL');
      },
      undefined,
      { timeout: 60_000, polling: 500 }
    );
    const log = await syncLog(run);
    run.facts.syncLogAfterConnect = log.map(
      (entry) => `${entry.provider}:${entry.kind}:${entry.count}`
    );
    const imported = log
      .filter((entry) => entry.kind === 'imported')
      .reduce((sum, entry) => sum + entry.count, 0);
    run.facts.importedEvents = imported;
    run.facts.connectedCalendars = await connectedCalendars(run);
    expect(imported > 0, 'the first sync imported nothing');
    expect(
      log.filter((entry) => entry.kind === 'connected').length === 2,
      'the log does not show two connected accounts'
    );
    await openSettingsCalendar(run);
    const settings = await run.page.evaluate(() => document.body.innerText);
    expect(
      /techhub-wien\.example/.test(settings) &&
        /familie-hofer\.example/.test(settings),
      'Settings → Calendar does not list both connected accounts'
    );
    await run.shot('settings-calendar-connected');
  });

  await run.step('availability-excludes-busy', async () => {
    const after = await slotCheck(run);
    run.facts.slotsAfterConnect = after.total;
    run.facts.connectedBusyEvents = after.busyEvents;
    run.facts.slotOverlaps = after.overlaps;
    expect(after.busyEvents > 0, 'the connected calendars hold no busy event');
    expect(
      after.overlaps.length === 0,
      `slots overlap imported busy times: ${after.overlaps.slice(0, 3).join(', ')}`
    );
    expect(
      before !== undefined && after.total < before.total,
      `the imported busy times removed no slot (${before?.total} → ${after.total})`
    );
  });

  await run.step('sync-log-panel', async () => {
    await run.openPanel();
    const section = run.page.locator('[data-demo-sync-log]');
    await section.scrollIntoViewIfNeeded();
    const entries = await section
      .locator('[data-demo-sync-entries] li')
      .count();
    run.facts.syncLogRowsShown = entries;
    expect(entries >= 4, `the Sync log shows ${entries} rows`);
    const kinds = await section
      .locator('[data-demo-sync-entries] li')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-kind')));
    for (const kind of ['connected', 'imported'])
      expect(kinds.includes(kind), `the Sync log shows no "${kind}" row`);
    await run.shot('panel-sync-log');

    const logBefore = (await syncLog(run)).length;
    await section.locator('button[aria-label]').first().click();
    await run.page.waitForFunction(
      (count) =>
        (
          window.__MACRO_DEMO__?.store.kv.get<unknown[]>('booking:sync-log') ??
          []
        ).length > count,
      logBefore,
      { timeout: 30_000, polling: 300 }
    );
    await run.page.waitForTimeout(600);
    const log = await syncLog(run);
    run.facts.syncNowAdded = log
      .slice(0, log.length - logBefore)
      .map((entry) => `${entry.provider}:${entry.kind}:${entry.count}`);
    expect(
      log
        .slice(0, log.length - logBefore)
        .some((entry) => ['updated', 'unchanged'].includes(entry.kind)),
      '„Sync now“ logged neither an update nor "unchanged"'
    );
    await section.scrollIntoViewIfNeeded();
    await run.shot('panel-sync-log-after-sync-now');
    await run.closePanel();
  });

  await run.step('calendar-shows-imported', async () => {
    const titles = await run.store<string[]>(
      `(store) => {
        const calendars = store.table('cal_calendars').list().filter((row) => String(row.emailLinkKey ?? '').startsWith('connected:')).map((row) => row.id);
        return store.table('cal_events').list().filter((row) => calendars.includes(row.calendarId)).map((row) => row.title);
      }`
    );
    run.facts.importedTitles = titles.length;
    let found: string | undefined;
    for (const route of ['/calendar/week', '/calendar/agenda']) {
      await run.go(route);
      await run.page.waitForTimeout(2500);
      const text = await run.page.evaluate(() => document.body.innerText);
      found = titles.find((title) => text.includes(title.slice(0, 14)));
      if (found) break;
    }
    run.facts.calendarShowsImported = found ?? null;
    await run.shot('calendar-imported');
    expect(found, 'the calendar shows none of the imported events');
  });
}

/** Books the first free time in a frame through the booking page's own controls. */
async function bookIn(run: Run, frame: Frame): Promise<boolean> {
  const days = frame.locator('button[aria-pressed]:not([disabled])');
  for (let attempt = 0; attempt < 14; attempt++) {
    const count = await days.count();
    if (attempt >= count) return false;
    await days.nth(attempt).click();
    await run.page.waitForTimeout(1500);
    const times = frame
      .locator('button')
      .filter({ hasText: /^\s*\d{1,2}[:.]\d{2}/ });
    if ((await times.count()) === 0) continue;
    await times.first().click();
    await run.page.waitForTimeout(1200);
    const name = frame.locator('input[autocomplete="name"]');
    if ((await name.count()) === 0) continue;
    await name.fill(GUEST.name);
    await frame.locator('input[type="email"]').first().fill(GUEST.email);
    const required = frame.locator(
      'input[required]:not([type=email]):not([autocomplete=name]), textarea[required]'
    );
    for (let index = 0; index < (await required.count()); index++) {
      const field = required.nth(index);
      if (!(await field.inputValue())) await field.fill('Demo');
    }
    await frame.locator('button[type="submit"]').first().click();
    return true;
  }
  return false;
}

const bookingCount = (target: Page | Frame) =>
  target.evaluate(
    () =>
      window.__MACRO_DEMO__?.store.table('sched_bookings').list().length ?? -1
  );

const SIMULATOR_ROUTE = '/booking-simulator';

/** The simulator with all three frames loaded (again, after a new page). */
async function simulatorShown(run: Run): Promise<void> {
  await run.page.waitForSelector('[data-demo-booking-simulator]', {
    timeout: 120_000,
  });
  await run.framesReady();
}

async function simulatorSteps(run: Run): Promise<void> {
  // Four copies of the app on a dev server need a browser with free memory.
  await run.step('fresh-page', () => run.reopen('/settings/calendar'));

  await run.step('simulator-from-panel', async () => {
    await run.go('/settings/calendar');
    await run.openPanel();
    const link = run.page
      .locator('[data-demo-sync-log]')
      .getByRole('button', { name: run.text.simulator });
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await run.page.waitForSelector('[data-demo-booking-simulator]', {
      timeout: 120_000,
    });
    await run.closePanel();
  });

  await run.step(
    'simulator-frames',
    async () => {
      await simulatorShown(run);
      const check = await slotCheck(run);
      const title = check.eventTitle.slice(0, 12);
      for (const device of DEVICES) {
        const text = await run.frameText(device);
        expect(
          text.includes(title),
          `the ${device} frame does not show "${title}": ${text.slice(0, 80)}`
        );
      }
      const widths = await run.page.evaluate(() => ({
        page: document.documentElement.scrollWidth,
        window: innerWidth,
        view:
          document.querySelector('[data-demo-booking-simulator]')
            ?.scrollWidth ?? 0,
        viewClient:
          document.querySelector('[data-demo-booking-simulator]')
            ?.clientWidth ?? 0,
      }));
      run.facts.simulatorWidths = widths;
      expect(
        widths.page <= widths.window && widths.view <= widths.viewClient,
        `the simulator scrolls sideways: ${JSON.stringify(widths)}`
      );
      await run.shot('simulator-individual');
      await run.page
        .locator('[data-demo-device="tablet"]')
        .scrollIntoViewIfNeeded();
      await run.shot('simulator-individual-tablet');
      await run.page
        .locator('[data-demo-device="desktop"]')
        .scrollIntoViewIfNeeded();
      await run.shot('simulator-individual-desktop');
    },
    SIMULATOR_ROUTE
  );

  await run.step(
    'book-in-phone-frame',
    async () => {
      await simulatorShown(run);
      const phone = await run.frame('phone');
      const tablet = await run.frame('tablet');
      const before = await bookingCount(run.page);
      const tabletBefore = await bookingCount(tablet);
      const busyBefore = Number(
        await run.page.getAttribute(
          '[data-demo-host-busy]',
          'data-demo-host-busy'
        )
      );
      await run.page
        .locator('[data-demo-device="phone"]')
        .scrollIntoViewIfNeeded();
      expect(await bookIn(run, phone), 'no free time could be booked');
      await run.page.waitForSelector('[data-demo-host-bookings] li[data-new]', {
        timeout: 60_000,
      });
      await run.page.waitForTimeout(1500);
      const host = await run.page.locator('[data-demo-host-panel]').innerText();
      expect(
        host.includes(GUEST.name),
        'the host panel does not name the guest'
      );
      expect(
        (await bookingCount(run.page)) === before + 1,
        "the booking did not reach the page's world"
      );
      expect(
        (await bookingCount(tablet)) === tabletBefore + 1,
        'the booking did not reach the tablet frame'
      );
      const busyAfter = Number(
        await run.page.getAttribute(
          '[data-demo-host-busy]',
          'data-demo-host-busy'
        )
      );
      run.facts.hostBusy = [busyBefore, busyAfter];
      expect(
        busyAfter >= busyBefore,
        `the host's busy times went down (${busyBefore} → ${busyAfter})`
      );
      await run.shot('simulator-phone-receipt');
      await run.page.locator('[data-demo-host-panel]').scrollIntoViewIfNeeded();
      await run.shot('simulator-host-panel-new-booking');
    },
    SIMULATOR_ROUTE
  );

  await run.step(
    'variants',
    async () => {
      await simulatorShown(run);
      await run.pick(run.text.individual);
      await run.page.waitForTimeout(2500);
      const desktop = await run.frame('desktop');
      const loadedAt = await desktop.evaluate(() => performance.timeOrigin);
      const hashBefore = await desktop.evaluate(() => location.hash);
      const accent = () =>
        desktop.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue('--color-accent')
            .trim()
        );
      const accentBefore = await accent();

      await run.pick(run.text.team);
      await run.frameHashChanged('desktop', hashBefore);
      await run.page.waitForTimeout(3000);
      const teamHash = await desktop.evaluate(() => location.hash);
      run.facts.teamPath = teamHash;
      expect(
        (await desktop.evaluate(() => performance.timeOrigin)) === loadedAt,
        'the desktop frame loaded again for another variant'
      );
      expect(
        (await run.frameText('desktop')).trim().length > 40,
        'the team variant shows an empty frame'
      );
      await run.page
        .locator('[data-demo-device="phone"]')
        .scrollIntoViewIfNeeded();
      await run.shot('simulator-team-round-robin');

      await run.pick(run.text.portal);
      await run.page.waitForSelector('[data-demo-portal-chrome]', {
        timeout: 30_000,
      });
      await run.page.waitForTimeout(4000);
      const accentPortal = await accent();
      run.facts.accent = { before: accentBefore, portal: accentPortal };
      expect(
        accentPortal !== accentBefore,
        `the portal variant kept the brand colour ${accentBefore} in the frame`
      );
      await run.page
        .locator('[data-demo-device="desktop"]')
        .scrollIntoViewIfNeeded();
      await run.shot('simulator-customer-portal');
    },
    SIMULATOR_ROUTE
  );

  await run.step(
    'dark-and-time-zone',
    async () => {
      await simulatorShown(run);
      await run.framesReady();
      const desktop = await run.frame('desktop');
      const phoneFrame = await run.frame('phone');
      // Scheme and zone reach loaded frames as messages: no frame loads again.
      const loadedAt = {
        desktop: await desktop.evaluate(() => performance.timeOrigin),
        phone: await phoneFrame.evaluate(() => performance.timeOrigin),
      };
      const lightBackground = await desktop.evaluate(
        () => getComputedStyle(document.body).backgroundColor
      );
      const chromeBackground = () =>
        run.page.evaluate(() => {
          const chrome = document.querySelector('[data-demo-portal-chrome]');
          return chrome ? getComputedStyle(chrome).backgroundColor : null;
        });
      const lightChrome = await chromeBackground();
      await run.pick(run.text.dark);
      const switchedAt = Date.now();
      let dark = { query: false, page: lightBackground };
      while (Date.now() - switchedAt < 20_000) {
        dark = await desktop.evaluate(() => ({
          query: matchMedia('(prefers-color-scheme: dark)').matches,
          page: getComputedStyle(document.body).backgroundColor,
        }));
        if (dark.query && dark.page !== lightBackground) break;
        await run.page.waitForTimeout(250);
      }
      const pageBackground = await run.page.evaluate(
        () => getComputedStyle(document.body).backgroundColor
      );
      const darkChrome = await chromeBackground();
      run.facts.dark = {
        ...dark,
        around: pageBackground,
        ms: Date.now() - switchedAt,
        chrome: { light: lightChrome, dark: darkChrome },
      };
      expect(dark.query, 'the frame does not answer the dark colour scheme');
      expect(
        dark.page !== pageBackground,
        'the dark frame has the background of the light page around it'
      );
      expect(
        (await desktop.evaluate(() => performance.timeOrigin)) ===
          loadedAt.desktop,
        'the desktop frame loaded again for the dark scheme'
      );
      if (lightChrome)
        expect(
          darkChrome !== lightChrome,
          `the portal header kept its light background ${lightChrome}`
        );
      await run.page
        .locator('[data-demo-device="desktop"]')
        .scrollIntoViewIfNeeded();
      await run.shot('simulator-portal-dark');

      await run.select(run.text.timeZone, /America\/New York/);
      const zoneAt = Date.now();
      let text = '';
      while (Date.now() - zoneAt < 30_000) {
        text = await run.frameText('phone');
        if (/New.York/.test(text)) break;
        await run.page.waitForTimeout(500);
      }
      run.facts.newYorkShown = /New.York/.test(text);
      run.facts.newYorkMs = Date.now() - zoneAt;
      expect(
        (await phoneFrame.evaluate(() => performance.timeOrigin)) ===
          loadedAt.phone,
        'the phone frame loaded again for the guest zone'
      );
      expect(
        /New.York/.test(text),
        `the phone frame does not show the guest zone: ${text.slice(0, 160)}`
      );
      await run.page
        .locator('[data-demo-device="phone"]')
        .scrollIntoViewIfNeeded();
      await run.shot('simulator-dark-new-york');

      await run.pick(run.text.light);
      await run.select(run.text.timeZone, /Europe\/Vienna/);
      await run.pick(run.text.individual);
      await run.framesReady();
    },
    SIMULATOR_ROUTE
  );

  await run.step(
    'event-type',
    async () => {
      await simulatorShown(run);
      const phone = await run.frame('phone');
      const before = await phone.evaluate(() => location.hash);
      const trigger = run.page
        .getByRole('combobox', { name: run.text.eventType })
        .or(run.page.getByRole('button', { name: run.text.eventType }))
        .first();
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      const options = run.page.getByRole('option');
      await options.first().waitFor({ timeout: 20_000 });
      run.facts.eventTypeOptions = await options.count();
      expect(
        (await options.count()) >= 3,
        'fewer than three event type options'
      );
      const chosen = (await options.nth(2).innerText()).trim();
      await options.nth(2).click();
      const after = await run.frameHashChanged('phone', before);
      run.facts.eventTypeChange = { chosen, before, after };
      await run.page.waitForTimeout(2500);
      await run.page
        .locator('[data-demo-device="phone"]')
        .scrollIntoViewIfNeeded();
      await run.shot('simulator-other-event-type');
    },
    SIMULATOR_ROUTE
  );

  await run.step(
    'host-bookings-list',
    async () => {
      await run.go('/scheduling');
      await run.page.waitForTimeout(2000);
      const bookings = run.page
        .getByRole('button', { name: run.text.bookings, exact: true })
        .or(run.page.getByRole('tab', { name: run.text.bookings, exact: true }))
        .or(
          run.page.getByRole('link', { name: run.text.bookings, exact: true })
        )
        .or(run.page.getByText(run.text.bookings, { exact: true }))
        .first();
      await bookings.click();
      await run.page.waitForTimeout(2500);
      await run.settle();
      run.facts.bookingsRoute = await run.page.evaluate(() => location.hash);
      const text = await run.page.evaluate(() => document.body.innerText);
      await run.shot('host-bookings');
      expect(
        text.includes(GUEST.name),
        'Bookings does not list the booking made in the simulator'
      );
    },
    '/scheduling'
  );
}

/** The button `name` in the Settings row of the second connected account. */
function accountRow(run: Run, name: string) {
  return run.page
    .locator('div')
    .filter({ hasText: /familie-hofer\.example/ })
    .filter({ hasNotText: /techhub-wien\.example/ })
    .filter({ has: run.page.getByRole('button', { name, exact: true }) })
    .first()
    .getByRole('button', { name, exact: true })
    .first();
}

async function disconnectStep(run: Run): Promise<void> {
  // Read once: the step runs again on a new page if the first one crashed.
  let before: { calendars: number; slots: number } | undefined;
  await run.step(
    'disconnect',
    async () => {
      await openSettingsCalendar(run);
      before ??= {
        calendars: await connectedCalendars(run),
        slots: (await slotCheck(run)).total,
      };
      if ((await connectedCount(run)) > 1) {
        const button = accountRow(run, run.text.disconnect);
        await button.scrollIntoViewIfNeeded();
        await button.click();
        await run.page.waitForTimeout(800);
        await run.shot('disconnect-confirm');
        const confirm = run.page
          .getByRole('dialog')
          .or(run.page.getByRole('alertdialog'))
          .getByRole('button', {
            name: /Disconnect|Turn off|Trennen|Deaktivieren/,
          });
        if (await confirm.count()) await confirm.last().click();
        await run.page.waitForFunction(
          () =>
            Object.keys(
              window.__MACRO_DEMO__?.store.kv.get<Record<string, unknown>>(
                'booking:connected-accounts'
              ) ?? {}
            ).length === 1,
          undefined,
          { timeout: 60_000, polling: 500 }
        );
        await run.page.waitForTimeout(2000);
        await run.settle();
      }
      const log = await syncLog(run);
      run.facts.logAfterDisconnect = log
        .slice(0, 2)
        .map((entry) => `${entry.provider}:${entry.kind}:${entry.count}`);
      expect(
        log[0]?.kind === 'disconnected' && log[0]?.provider === 'GMAIL',
        'the Sync log does not end with the disconnected account'
      );
      const calendarsAfter = await connectedCalendars(run);
      const slotsAfter = (await slotCheck(run)).total;
      run.facts.calendarsAroundDisconnect = [before.calendars, calendarsAfter];
      run.facts.slotsAroundDisconnect = [before.slots, slotsAfter];
      expect(
        calendarsAfter < before.calendars,
        'the disconnected account kept its calendars'
      );
      expect(
        slotsAfter >= before.slots,
        `disconnecting removed slots (${before.slots} → ${slotsAfter})`
      );
      // The inbox stays; its row offers the calendar again and lists none.
      const offer = accountRow(run, run.text.connectCalendar);
      await offer.waitFor({ timeout: 30_000 });
      expect(
        (await accountRow(run, run.text.disconnect).count()) === 0,
        'the disconnected account still offers "Disconnect"'
      );
      await offer.scrollIntoViewIfNeeded();
      await run.shot('settings-calendar-after-disconnect');
    },
    SETTINGS_ROUTE
  );
}

async function reconnectStep(run: Run): Promise<void> {
  // Read once: the step runs again on a new page if the first one crashed.
  let logBefore: number | undefined;
  await run.step(
    'reconnect',
    async () => {
      await openSettingsCalendar(run);
      logBefore ??= (await syncLog(run)).length;
      const entriesBefore = logBefore;
      if ((await connectedCount(run)) < 2) {
        const offer = accountRow(run, run.text.connectCalendar);
        await offer.scrollIntoViewIfNeeded();
        await run.noteUnhandled();
        await offer.click();
        // The app names the account in the address, which loads the page anew.
        await run.page.waitForSelector('[data-demo-sign-in]', {
          timeout: LOAD_MS,
        });
        await run.page.waitForTimeout(600);
        const card = await run.page.locator('[data-demo-sign-in]').innerText();
        run.facts.reconnectAddress = await run.page.evaluate(
          () => location.search + location.hash
        );
        expect(
          /familie-hofer\.example/.test(card),
          'the sign-in step does not name the account that connects again'
        );
        await run.shot('sign-in-reconnect');
        await run.page
          .getByRole('button', { name: run.text.allow, exact: true })
          .click();
        await run.page.waitForFunction(
          (count) => {
            const log =
              window.__MACRO_DEMO__?.store.kv.get<{ kind: string }[]>(
                'booking:sync-log'
              ) ?? [];
            return log
              .slice(0, log.length - count)
              .some((entry) => entry.kind === 'imported');
          },
          entriesBefore,
          { timeout: LOAD_MS, polling: 500 }
        );
        // A phone shows the settings as a sheet, which a page load closes:
        // there the app returns to the page under it.
        const returned = await returnedToSettings(run);
        run.facts.reconnectReturnsToSettings = returned;
        expect(
          returned || run.viewport === 'phone',
          'the app did not return to Settings → Calendar'
        );
        await openSettingsCalendar(run);
      }
      const log = await syncLog(run);
      run.facts.logAfterReconnect = log
        .slice(0, log.length - entriesBefore)
        .map((entry) => `${entry.provider}:${entry.kind}:${entry.count}`);
      run.facts.calendarsAfterReconnect = await connectedCalendars(run);
      expect(
        (await connectedCount(run)) === 2,
        'the account did not come back'
      );
      const disconnect = accountRow(run, run.text.disconnect);
      await disconnect.waitFor({ timeout: 30_000 });
      await disconnect.scrollIntoViewIfNeeded();
      await run.shot('settings-calendar-after-reconnect');
    },
    SETTINGS_ROUTE
  );
}

async function languageStep(run: Run): Promise<void> {
  await run.step(
    'language-switch',
    async () => {
      await run.go('/booking-simulator');
      await run.page.waitForSelector('[data-demo-booking-simulator]', {
        timeout: 120_000,
      });
      await run.pick(run.text.otherLanguage);
      await run.page.waitForFunction(
        (title) =>
          document
            .querySelector('[data-demo-booking-simulator] h1')
            ?.textContent?.includes(title) === true,
        run.text.otherTitle,
        { timeout: LOAD_MS, polling: 1000 }
      );
      await run.ready();
      await run.page.waitForSelector(
        '[data-demo-device="phone"][data-demo-device-ready]',
        { timeout: FRAME_MS }
      );
      await run.page.waitForTimeout(1500);
      await run.shot('simulator-other-language');
    },
    SIMULATOR_ROUTE
  );
}

async function runOne(
  browser: Browser,
  baseUrl: string,
  viewport: DemoViewport,
  locale: Locale,
  outDir: string
): Promise<RunReport> {
  const { context, collector } = await openDemoContext(browser, {
    baseUrl,
    viewport,
    locale,
  });
  const run = new Run(
    context,
    await context.newPage(),
    baseUrl,
    locale,
    viewport,
    outDir
  );
  let unhandled: DemoIssue[] = [];
  try {
    await run.step('boot', () => run.open('/settings/calendar', true));
    await connectionSteps(run);
    await simulatorSteps(run);
    await disconnectStep(run);
    await reconnectStep(run);
    await languageStep(run);
    unhandled = [...run.unhandled.values()];
  } finally {
    await context.close();
  }
  return {
    viewport,
    locale,
    steps: run.steps,
    facts: { ...run.facts, pageCrashes: run.crashes },
    externalRequests: collector.externalRequests,
    pageErrors: [...new Set([...collector.pageErrors, ...run.pageErrors])],
    unhandled: unhandled.filter(own),
    foreignUnhandled: unhandled.filter((issue) => !own(issue)),
    screenshots: run.screenshots,
  };
}

function failed(report: RunReport): boolean {
  return (
    report.steps.some((step) => !step.ok) ||
    report.externalRequests.length > 0 ||
    report.pageErrors.length > 0 ||
    report.unhandled.length > 0
  );
}

async function main(): Promise<void> {
  const baseUrl = process.argv[2];
  if (!baseUrl || baseUrl.startsWith('--')) {
    console.error(
      'usage: bun tests/demo-e2e/booking-simulator-sync.spec.ts <demo url> [--viewport=] [--locale=] [--out=] [--json=]'
    );
    process.exit(2);
  }
  const outDir = resolve(argument('out') ?? 'demo-e2e-booking-simulator');
  mkdirSync(outDir, { recursive: true });
  const viewports: DemoViewport[] = argument('viewport')
    ? [argument('viewport') === 'phone' ? 'phone' : 'desktop']
    : ['desktop', 'phone'];
  const locales: Locale[] = argument('locale')
    ? [argument('locale') === 'en' ? 'en' : 'de']
    : ['de', 'en'];

  const reports: RunReport[] = [];
  for (const viewport of viewports) {
    for (const locale of locales) {
      // One browser per run keeps a long suite within memory.
      const browser = await loadPlaywright().chromium.launch({
        args: ['--disable-gpu', '--disable-dev-shm-usage'],
      });
      try {
        reports.push(await runOne(browser, baseUrl, viewport, locale, outDir));
      } finally {
        await browser.close();
      }
    }
  }
  const json = JSON.stringify({ baseUrl, reports }, null, 2);
  const file = argument('json');
  if (file) writeFileSync(resolve(file), json);
  console.log(json);
  process.exit(reports.some(failed) ? 1 : 0);
}

await main();
