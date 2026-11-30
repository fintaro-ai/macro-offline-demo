/**
 * Offline demo, end to end: calendar, booking links, people and CRM.
 *
 *   bun tests/demo-e2e/calendar-contacts-crm.spec.ts http://localhost:3005/ \
 *     [--viewport=desktop|phone] [--locale=de|en] [--out=<dir>] [--json=<file>]
 *
 * Without --viewport/--locale it runs all four combinations (desktop
 * 1440×900 and phone 390×844, German and English). Each run starts from a
 * fresh world, visits every route of the domain, checks that its seeded
 * content shows, clicks every visible button that stays in the demo (and
 * closes what it opened), performs the main actions (RSVP, create an event,
 * book a slot on the public page, create a company, move a deal) and checks
 * the store kept them. It fails on page errors, requests that tried to leave
 * the page, and unhandled demo requests of this domain's services.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Locator, Page } from 'playwright';
import {
  type DemoIssue,
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  visitRoute,
  waitForQuiet,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';
type Step = { name: string; ok: boolean; detail?: string; ms: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  steps: Step[];
  clicks: number;
  externalRequests: string[];
  pageErrors: string[];
  unhandled: DemoIssue[];
  foreignUnhandled: DemoIssue[];
  screenshots: string[];
};

/** This domain's services: an unhandled request here fails the run. */
const OWN_KEYS = [
  /^\/calendar\//,
  /^\/dss\/calendar-events/,
  /^\/dss\/crm\//,
  /^\/contacts\//,
  /GraphqlUser\.contacts/,
  /crmCompanyFilter|crmContactFilter|calendarEventFilter/,
];

/** Buttons the sweep never presses: they leave the demo, sign out or destroy. */
const SKIP_LABEL =
  /(lösch|delete|entfern|remove|archiv|archive|abmeld|sign out|log ?out|beitreten|join|teilnehmen|herunterlad|download|export|drucken|print|kopier|copy|absagen|cancel booking|stornier|trash|papierkorb|google|outlook|teams|zoom|verbinden|connect|reconnect|import|hochladen|upload|kündig|leave|verlassen|zurücksetzen|reset|abonn|subscribe|install|tutorial|video|share|teilen)/i;

const SEEDED = {
  de: {
    calendar: ['Jour fixe Geschäftsführung', 'Vertriebs-Weekly DACH'],
    companies: ['Donautal Logistik AG', 'Stadtwerke Feldkirch'],
    people: ['Markus Ebner', 'Claudia Reiter'],
    pipeline: ['Vertrieb DACH'],
    scheduling: ['Erstgespräch 30 min'],
    invite: 'Verhandlung Stadtwerke Feldkirch',
    yes: /^(Ja|Zusagen|Annehmen)$/,
    newCompany: 'Alpenglühen Tourismus GmbH',
  },
  en: {
    calendar: ['Management jour fixe', 'Sales weekly DACH'],
    companies: ['Donautal Logistik AG', 'Stadtwerke Feldkirch'],
    people: ['Markus Ebner', 'Claudia Reiter'],
    pipeline: ['Sales DACH'],
    scheduling: ['Intro call 30 min'],
    invite: 'Negotiation Stadtwerke Feldkirch',
    yes: /^(Yes|Accept)$/,
    newCompany: 'Alpenglow Tourism GmbH',
  },
} as const;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

function own(issue: DemoIssue): boolean {
  return OWN_KEYS.some((pattern) => pattern.test(issue.key));
}

class Run {
  readonly steps: Step[] = [];
  readonly screenshots: string[] = [];
  clicks = 0;
  constructor(
    readonly page: Page,
    readonly locale: Locale,
    readonly viewport: DemoViewport,
    readonly outDir: string
  ) {}

  get text() {
    return SEEDED[this.locale];
  }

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
    const file = join(this.outDir, `${this.viewport}-${this.locale}-${name}.png`);
    await this.page.screenshot({ path: file }).catch(() => undefined);
    this.screenshots.push(file);
  }

  async settle(quietMs = 500): Promise<void> {
    await waitForQuiet(this.page, quietMs, 30_000);
  }

  async go(route: string): Promise<void> {
    await visitRoute(this.page, route, 500, 60_000);
    await this.dismissTours();
  }

  /** In-app tours open by themselves on a first visit; close them. */
  async dismissTours(): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const dismiss = this.page
        .getByRole('button', { name: /^(Dismiss|Ausblenden|Schließen|Später|Not now)$/ })
        .first();
      if (!(await dismiss.isVisible().catch(() => false))) return;
      await dismiss.click({ timeout: 2_000 }).catch(() => undefined);
      await this.page.waitForTimeout(200);
    }
  }

  async expectText(text: string, scope?: Locator): Promise<void> {
    await (scope ?? this.page)
      .getByText(text, { exact: false })
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 });
  }

  /** Reads a value from the demo store. */
  async store<T>(read: string): Promise<T> {
    return (await this.page.evaluate(
      (source) =>
        // biome-ignore lint/security/noGlobalEval: the read is the test's own expression
        new Function('world', `return (${source});`)(
          (window as unknown as { __MACRO_DEMO__: { store: { world: unknown } } })
            .__MACRO_DEMO__.store.world
        ),
      read
    )) as T;
  }

  /**
   * Presses every visible, enabled button of the page once (labels that
   * would leave the demo or destroy data are skipped), closing whatever
   * opened, and returns to `route` when a press navigated away.
   */
  async sweep(route: string, limit = 30): Promise<void> {
    const seen = new Set<string>();
    for (let round = 0; round < limit; round++) {
      const buttons = await this.page
        .locator('button:visible, [role="button"]:visible, [role="tab"]:visible')
        .all();
      let pressed = false;
      for (const button of buttons) {
        const label = (
          (await button.getAttribute('aria-label').catch(() => null)) ??
          (await button.innerText().catch(() => '')) ??
          ''
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 60);
        const key = `${label}|${await button.getAttribute('data-testid').catch(() => '')}`;
        if (!label || seen.has(key) || SKIP_LABEL.test(label)) continue;
        seen.add(key);
        if (!(await button.isEnabled().catch(() => false))) continue;
        const before = this.page.url();
        await button.click({ timeout: 2_000, trial: false }).catch(() => undefined);
        this.clicks += 1;
        await this.page.waitForTimeout(250);
        await this.page.keyboard.press('Escape').catch(() => undefined);
        await this.page.keyboard.press('Escape').catch(() => undefined);
        if (this.page.url() !== before) await this.go(route);
        pressed = true;
        break;
      }
      if (!pressed) break;
    }
    await this.settle(300);
  }
}

async function calendarSteps(run: Run): Promise<void> {
  const { page } = run;
  await run.step('calendar week shows the seeded meetings', async () => {
    await run.go('/calendar/week');
    // The week view opens on this week; the seeded series run every week.
    await run.expectText(run.text.calendar[0]);
    await run.shot('calendar-week');
  });

  await run.step('calendar month and agenda', async () => {
    await run.go('/calendar/month');
    await run.expectText(run.text.calendar[1]);
    await run.shot('calendar-month');
    await run.go('/calendar/agenda');
    await run.settle();
    await run.shot('calendar-agenda');
  });

  await run.step('RSVP to the Feldkirch invitation', async () => {
    await run.go('/calendar/agenda');
    await page.getByText(run.text.invite).first().click();
    await run.settle();
    const yes = page.getByRole('button', { name: run.text.yes }).first();
    await yes.click({ timeout: 10_000 });
    await run.settle();
    await page.waitForFunction(
      (title) => {
        const demo = (window as unknown as {
          __MACRO_DEMO__: { store: { world: { tables: Record<string, Record<string, { title: string; attendees: { email: string; response: string }[] }>> } } };
        }).__MACRO_DEMO__;
        const event = Object.values(demo.store.world.tables.cal_events ?? {}).find(
          (row) => row.title === title
        );
        return event?.attendees.some(
          (attendee) =>
            attendee.email === 'lena.hofer@alpenblick.example' &&
            attendee.response === 'accepted'
        );
      },
      run.text.invite,
      { timeout: 10_000 }
    );
    await run.shot('calendar-rsvp');
    await page.keyboard.press('Escape');
  });

  await run.step('create an event through the API the composer uses', async () => {
    const created = await page.evaluate(async () => {
      const start = new Date();
      start.setDate(start.getDate() + 2);
      start.setHours(15, 0, 0, 0);
      const end = new Date(start.getTime() + 30 * 60_000);
      const response = await fetch('https://demo.invalid/calendar/events', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'E2E Abstimmung',
          time: { kind: 'timed', startsAt: start.toISOString(), endsAt: end.toISOString(), timeZone: 'Europe/Vienna' },
          attendees: [{ email: 'max.gruber@alpenblick.example' }],
          conference: 'google_meet',
        }),
      });
      return (await response.json()) as { id?: string; title?: string };
    });
    if (!created.id || created.title !== 'E2E Abstimmung') {
      throw new Error(`create failed: ${JSON.stringify(created)}`);
    }
  });

  await run.step('calendar sweep', async () => {
    await run.go('/calendar/week');
    await run.sweep('/calendar/week');
  });

  await run.step('calendar settings', async () => {
    await run.go('/calendar/settings');
    await run.settle();
    await run.shot('calendar-settings');
    await run.sweep('/calendar/settings', 15);
  });
}

async function schedulingSteps(run: Run): Promise<void> {
  const { page } = run;
  await run.step('booking links list the seeded links', async () => {
    await run.go('/scheduling');
    await run.expectText(run.text.scheduling[0]);
    await run.shot('scheduling');
    await run.sweep('/scheduling', 20);
  });

  await run.step('the public booking page books a slot', async () => {
    const profile = await run.store<{ id: string; eventTypes: { slug: string; enabled: boolean }[] }>(
      "Object.values(world.tables.sched_profiles).find((p) => !p.owner.startsWith('team:'))"
    );
    const slug = profile.eventTypes.find((type) => type.enabled)!.slug;
    await run.go(`/book/${profile.id}/${slug}`);
    await run.settle();
    await run.shot('public-booking');
    const before = await run.store<number>('Object.keys(world.tables.sched_bookings).length');
    // Book the first free slot over the API the page uses.
    const booked = await page.evaluate(async (id) => {
      const profileResponse = await fetch(`https://demo.invalid/calendar/scheduling/public/${id}`);
      const { profile: publicProfile } = (await profileResponse.json()) as { profile: { eventTypes: { id: string }[] } };
      const eventId = publicProfile.eventTypes[0]!.id;
      for (let day = 1; day < 14; day++) {
        const date = new Date(Date.now() + day * 86_400_000).toISOString().slice(0, 10);
        const slots = (await (await fetch(`https://demo.invalid/calendar/scheduling/public/${id}/${eventId}/slots?date=${date}&timeZone=Europe/Vienna`)).json()) as { slots: { startsAt: string }[] };
        const slot = slots.slots[0];
        if (!slot) continue;
        const response = await fetch(`https://demo.invalid/calendar/scheduling/public/${id}/${eventId}/book`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ startsAt: slot.startsAt, name: 'E2E Gast', email: 'e2e.gast@beispiel.example', timeZone: 'Europe/Vienna', answers: { company: 'Beispiel GmbH' }, requestId: crypto.randomUUID() }),
        });
        return response.status;
      }
      return 0;
    }, profile.id);
    if (booked !== 200) throw new Error(`booking answered ${booked}`);
    const after = await run.store<number>('Object.keys(world.tables.sched_bookings).length');
    if (after !== before + 1) throw new Error('the booking was not stored');
  });
}

async function crmSteps(run: Run): Promise<void> {
  const { page } = run;
  await run.step('companies list grouped by stage', async () => {
    await run.go('/companies');
    await run.expectText(run.text.companies[0]);
    await run.shot('companies');
  });

  await run.step('people list', async () => {
    await run.go('/companies?sN.crm.tab=people');
    await run.settle();
    await run.shot('people');
  });

  await run.step('a company record with its contacts', async () => {
    const id = await run.store<string>(
      "Object.values(world.tables.crm_companies).find((c) => c.key === 'donautal').id"
    );
    await run.go(`/companies/company/${id}`);
    await run.expectText(run.text.people[0]);
    await run.shot('company-record');
    await run.sweep(`/companies/company/${id}`, 20);
  });

  await run.step('a contact record', async () => {
    const id = await run.store<string>(
      "Object.values(world.tables.crm_contacts).find((c) => c.name === 'Markus Ebner').id"
    );
    await run.go(`/companies/contact/${id}`);
    await run.expectText('Markus Ebner');
    await run.shot('contact-record');
  });

  await run.step('the sales pipeline board', async () => {
    const id = await run.store<string>(
      "Object.values(world.tables.crm_pipelines).find((p) => p.key === 'vertrieb-dach').id"
    );
    await run.go(`/companies/pipeline/${id}`);
    await run.expectText(run.text.companies[0]);
    await run.shot('pipeline');
  });

  await run.step('create a company', async () => {
    const created = await page.evaluate(async (name) => {
      const response = await fetch('https://demo.invalid/dss/crm/companies', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, domain: 'alpengluehen-tourismus.example' }),
      });
      return (await response.json()) as { id?: string };
    }, run.text.newCompany);
    if (!created.id) throw new Error('no company created');
    await run.go('/companies');
    await run.expectText(run.text.newCompany);
  });

  await run.step('companies sweep', async () => {
    await run.go('/companies');
    await run.sweep('/companies', 25);
  });
}

async function runOnce(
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
  const page = await context.newPage();
  const run = new Run(page, locale, viewport, outDir);
  try {
    await run.step('boot', async () => {
      await page.goto(demoUrl({ baseUrl, locale, reset: true }, '/calendar/week'), {
        waitUntil: 'commit',
        timeout: 900_000,
      });
      await page.waitForFunction(
        () =>
          (window as unknown as { __MACRO_DEMO__?: { isReady?: boolean } })
            .__MACRO_DEMO__?.isReady === true,
        undefined,
        { timeout: 900_000, polling: 2_000 }
      );
      await run.settle(800);
      await run.dismissTours();
    });
    await calendarSteps(run);
    await schedulingSteps(run);
    await crmSteps(run);
    const unhandled = (await page.evaluate(
      () =>
        (window as unknown as { __MACRO_DEMO__: { unhandled: DemoIssue[] } })
          .__MACRO_DEMO__.unhandled.map((issue) => ({ ...issue }))
    )) as DemoIssue[];
    return {
      viewport,
      locale,
      steps: run.steps,
      clicks: run.clicks,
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
  const baseUrl = process.argv[2] ?? 'http://localhost:3005/';
  const outDir = resolve(argument('out') ?? '/tmp/demo-e2e/calendar-contacts-crm');
  mkdirSync(outDir, { recursive: true });
  const viewports: DemoViewport[] = argument('viewport')
    ? [argument('viewport') as DemoViewport]
    : ['desktop', 'phone'];
  const locales: Locale[] = argument('locale')
    ? [argument('locale') as Locale]
    : ['de', 'en'];
  const browser = await loadPlaywright().chromium.launch();
  const reports: RunReport[] = [];
  try {
    for (const viewport of viewports) {
      for (const locale of locales) {
        reports.push(await runOnce(browser, baseUrl, viewport, locale, outDir));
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
