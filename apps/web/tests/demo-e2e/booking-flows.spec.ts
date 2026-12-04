/**
 * Offline demo, end to end: booking links for the host and the guest.
 *
 *   bun tests/demo-e2e/booking-flows.spec.ts http://localhost:3005/ \
 *     [--viewport=desktop|phone] [--locale=de|en] [--out=<dir>] [--json=<file>]
 *
 * Without --viewport/--locale it runs all four combinations (desktop
 * 1440×900 and phone 390×844, German and English). Each run starts from a
 * fresh world and clicks through the host's Scheduling tabs (links,
 * availability, bookings, insights, booking page, team scope), confirms a
 * pending request, cancels a booking and records attendance, then books as a
 * guest on the public page (time-zone switch, next month, day, time, form),
 * finds the booking on the host's calendar and bookings list, reschedules it
 * through the guest's link (past a public holiday) and cancels it, and books
 * the team's round-robin link. It fails on page errors, requests that tried
 * to leave the page, and unhandled demo requests of the calendar service.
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
  visitRoute,
  waitForQuiet,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';
type Step = { name: string; ok: boolean; detail?: string; ms: number };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  steps: Step[];
  externalRequests: string[];
  pageErrors: string[];
  unhandled: DemoIssue[];
  foreignUnhandled: DemoIssue[];
  screenshots: string[];
};

type StoredBooking = {
  id: string;
  eventTypeId: string;
  name: string;
  email: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  hosts: string[];
  status: string;
  attendance: string;
  rescheduleCount: number;
  calendarEventId: string | null;
};

/** The calendar service: an unhandled request here fails the run. */
const OWN_KEYS = [/^\/calendar\//, /^\/dss\/calendar-events/];

const PROFILE_ID = '113ba15b-7ac0-5efd-84ed-02b14d36894f';
const TEAM_PROFILE_ID = '6cabe8c7-c489-51cd-b5ee-fd159ca06e74';
const VIEWER = 'macro|lena.hofer@alpenblick.example';

const SEEDED = {
  de: {
    links: ['Erstgespräch 30 min', 'Produktdemo 45 min'],
    coffee: 'Kaffee-Chat 15 min',
    schedules: ['Arbeitszeiten Wien'],
    team: 'Produktdemo mit dem Vertriebsteam',
    teamName: 'Alpenblick Software GmbH',
    intro: 'erstgespraech',
    teamDemo: 'vertrieb-demo',
    company: 'Beispiel Bau GmbH',
  },
  en: {
    links: ['Intro call 30 min', 'Product demo 45 min'],
    coffee: 'Coffee chat 15 min',
    schedules: ['Working hours Vienna'],
    team: 'Product demo with the sales team',
    teamName: 'Alpenblick Software GmbH',
    intro: 'intro-call',
    teamDemo: 'sales-demo',
    company: 'Example Builders Ltd',
  },
} as const;

const SLOT = /^\d{1,2}:\d{2}( ?[AP]M)?$/;
const CONFIRM =
  /^(Confirm booking|Request booking|Buchung bestätigen|Buchung anfragen)$/;
const RECEIPT =
  /(You’re booked|Booking requested|Ihr Termin ist gebucht|Buchung angefragt|Termin angefragt)/;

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
      console.error(`ok   ${this.viewport}/${this.locale} ${name}`);
    } catch (error) {
      console.error(`FAIL ${this.viewport}/${this.locale} ${name}`);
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
      await this.page.keyboard.press('Escape').catch(() => undefined);
    }
  }

  async shot(name: string): Promise<void> {
    const file = join(
      this.outDir,
      `${this.viewport}-${this.locale}-${name}.png`
    );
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
        .getByRole('button', {
          name: /^(Dismiss|Ausblenden|Schließen|Später|Not now)$/,
        })
        .first();
      if (!(await dismiss.isVisible().catch(() => false))) return;
      await dismiss.click({ timeout: 2_000 }).catch(() => undefined);
      await this.page.waitForTimeout(200);
    }
  }

  async expectText(text: string | RegExp): Promise<void> {
    await this.page
      .getByText(text, { exact: false })
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 });
  }

  /** Reads a value from the demo store. */
  async store<T>(read: string): Promise<T> {
    return (await this.page.evaluate(
      (source) =>
        new Function('world', `return (${source});`)(
          (
            window as unknown as {
              __MACRO_DEMO__: { store: { world: unknown } };
            }
          ).__MACRO_DEMO__.store.world
        ),
      read
    )) as T;
  }

  /**
   * Every booking as the host's API returns it (personal and team links),
   * with the calendar event the store keeps for it.
   */
  async bookings(): Promise<StoredBooking[]> {
    return (await this.page.evaluate(async () => {
      const world = (
        window as unknown as {
          __MACRO_DEMO__: {
            store: {
              world: {
                tables: Record<
                  string,
                  Record<
                    string,
                    { owner?: string; calendarEventId?: string | null }
                  >
                >;
              };
            };
          };
        }
      ).__MACRO_DEMO__.store.world;
      const scopes = Object.values(world.tables.sched_profiles ?? {}).map(
        (profile) =>
          profile.owner?.startsWith('team:')
            ? `?teamId=${profile.owner.slice(5)}`
            : ''
      );
      const rows = world.tables.sched_bookings ?? {};
      const all: unknown[] = [];
      for (const scope of scopes) {
        const reply = await window.fetch(
          `https://demo.invalid/calendar/scheduling/bookings${scope}`
        );
        const body = (await reply.json()) as { bookings: { id: string }[] };
        for (const booking of body.bookings) {
          all.push({
            ...booking,
            calendarEventId: rows[booking.id]?.calendarEventId ?? null,
          });
        }
      }
      return all;
    })) as StoredBooking[];
  }

  /** Opens a tab of the bookings list. */
  async statusTab(name: 'Upcoming' | 'Unconfirmed' | 'Past'): Promise<void> {
    const german = {
      Upcoming: 'Anstehend',
      Unconfirmed: 'Unbestätigt',
      Past: 'Vergangen',
    };
    const group = this.page.locator(
      '[aria-label="Booking status"], [aria-label="Buchungsstatus"]'
    );
    const scope = (await group.count()) ? group.first() : this.page;
    await scope
      .getByText(new RegExp(`^(${name}|${german[name]})`))
      .first()
      .click({ timeout: 10_000 });
    await this.settle();
  }

  async waitForStore(read: string, what: string): Promise<void> {
    const started = Date.now();
    while (Date.now() - started < 15_000) {
      if (await this.store<boolean>(read)) return;
      await this.page.waitForTimeout(250);
    }
    throw new Error(`the store never showed ${what}`);
  }

  /** Opens a Scheduling section from its sidebar (or the phone's switcher). */
  async section(label: RegExp): Promise<void> {
    const item = this.page
      .getByRole('link', { name: label })
      .or(this.page.getByRole('button', { name: label }))
      .or(this.page.getByRole('tab', { name: label }));
    if (
      !(await item
        .first()
        .isVisible()
        .catch(() => false))
    ) {
      // Phones list the sections behind the header's menu.
      const opener = this.page
        .getByRole('button', {
          name: /^(Scheduling|Show navigation|Navigation anzeigen|Kalenderinhaber|Termine|Open sidebar|Seitenleiste)/,
        })
        .first();
      await opener.click({ timeout: 5_000 }).catch(() => undefined);
      await this.page.waitForTimeout(300);
    }
    await item.first().click({ timeout: 10_000 });
    await this.settle();
  }
}

/**
 * Books on a public page through the picker: optionally switches the time
 * zone, opens the next month and comes back, picks the first day from
 * `fromDay` with free times and its first time, fills the form and confirms.
 * Returns the receipt's URL.
 */
async function bookAsGuest(
  run: Run,
  options: {
    profileId: string;
    slug: string;
    guest: string;
    email: string;
    zone?: string;
    fromDay?: number;
    shots?: string;
  }
): Promise<string> {
  const { page } = run;
  await run.go(`/book/${options.profileId}/${options.slug}`);
  await page
    .getByRole('button', { name: /^(Next month|Nächster Monat)$/ })
    .waitFor({ timeout: 20_000 });
  if (options.shots) await run.shot(`${options.shots}-event`);
  if (options.zone) {
    await page
      .getByRole('button', { name: /^(Zeitzone|Timezone|Time zone)$/ })
      .first()
      .click();
    await page.getByRole('combobox').first().fill(options.zone.split('/')[1]!);
    await page
      .getByRole('option', { name: new RegExp(options.zone) })
      .first()
      .click();
    await page.waitForTimeout(300);
    const shown = await page
      .getByRole('button', { name: /^(Zeitzone|Timezone|Time zone)$/ })
      .first()
      .innerText();
    if (!shown.includes(options.zone))
      throw new Error(`time zone shows ${shown}`);
  }
  // The next month has days too; come back to this one.
  await page
    .getByRole('button', { name: /^(Next month|Nächster Monat)$/ })
    .click();
  await page.waitForTimeout(300);
  const nextMonthDays = await page
    .locator('button[aria-pressed]:not([disabled])')
    .count();
  if (nextMonthDays < 20)
    throw new Error(`the next month offers ${nextMonthDays} days`);
  if (options.shots) await run.shot(`${options.shots}-next-month`);
  await page
    .getByRole('button', { name: /^(Previous month|Vorheriger Monat)$/ })
    .click();
  await page.waitForTimeout(300);
  const days = page.locator('button[aria-pressed]:not([disabled])');
  const count = await days.count();
  for (let index = options.fromDay ?? 0; index < count; index++) {
    await days.nth(index).click();
    await page
      .getByRole('status')
      .filter({ hasText: /Checking calendars|Kalender werden geprüft/ })
      .waitFor({ state: 'detached', timeout: 15_000 })
      .catch(() => undefined);
    await page.waitForTimeout(250);
    const slots = page.getByRole('button', { name: SLOT });
    if (!(await slots.count())) continue;
    if (options.shots) await run.shot(`${options.shots}-times`);
    await slots.first().click();
    await page
      .getByLabel(/^(Name)$/)
      .first()
      .fill(options.guest);
    await page
      .getByLabel(/^(Email address|E-Mail-Adresse)$/)
      .first()
      .fill(options.email);
    for (const field of await page.locator('textarea:visible').all()) {
      await field.fill(run.text.company);
    }
    if (options.shots) await run.shot(`${options.shots}-form`);
    await page.getByRole('button', { name: CONFIRM }).click();
    await run.expectText(RECEIPT);
    await run.settle();
    if (options.shots) await run.shot(`${options.shots}-receipt`);
    return page.url();
  }
  throw new Error('no day offered a free time');
}

async function hostSteps(run: Run): Promise<void> {
  const { page } = run;
  await run.step('booking links list personal links', async () => {
    await run.go('/scheduling');
    for (const title of run.text.links) await run.expectText(title);
    await run.shot('host-links');
  });

  await run.step('a booking link shows its details', async () => {
    await page
      .getByRole('button', { name: run.text.links[0], exact: true })
      .first()
      .click();
    await run.expectText(/Booking link details|Details zum Buchungslink/);
    await run.shot('host-link-details');
    await page
      .getByRole('button', {
        name: /^(Close booking link details|Details zum Buchungslink schließen)$/,
      })
      .click();
  });

  const personal = `Object.values(world.tables.sched_profiles).find((p) => p.id === '${PROFILE_ID}')`;

  await run.step('a booking link switches off and on', async () => {
    const toggle = page
      .locator(
        `xpath=//button[@aria-label="${run.text.coffee}"]/preceding::input[@role="switch"][1]`
      )
      .first();
    const enabled = `${personal}.eventTypes.find((e) => e.title === '${run.text.coffee}').enabled`;
    for (const wanted of [false, true]) {
      await toggle.focus();
      await page.keyboard.press('Space');
      await run.waitForStore(
        `${enabled} === ${wanted}`,
        `the link ${wanted ? 'on' : 'off'}`
      );
      await run.settle(300);
    }
  });

  await run.step('a new booking link is created', async () => {
    const before = await run.store<number>(`${personal}.eventTypes.length`);
    await page
      .getByRole('button', { name: /^(New booking link|Neuer Buchungslink)$/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog').last();
    await dialog.locator('input').first().fill('Beratung 20 min');
    await run.shot('host-new-link');
    for (let step = 0; step < 6; step++) {
      const primary = dialog.locator('button[type="submit"]').last();
      if (!(await primary.isVisible().catch(() => false))) break;
      const last = /Create link|Link erstellen/.test(await primary.innerText());
      if (last) await run.shot('host-new-link-review');
      await primary.click();
      await page.waitForTimeout(400);
      if (last) break;
    }
    await run.waitForStore(
      `${personal}.eventTypes.length === ${before + 1}`,
      'the new link'
    );
    await page.keyboard.press('Escape');
    await run.go('/scheduling');
    await run.expectText('Beratung 20 min');
  });

  await run.step('availability shows the schedules', async () => {
    await run.section(/^(Availability|Verfügbarkeit)$/);
    await run.expectText(run.text.schedules[0]);
    await run.shot('host-availability');
    const holidays = await run.store<number>(
      "Object.values(world.tables.sched_profiles).find((p) => !p.owner.startsWith('team:')).schedules[0].overrides.filter((o) => o.windows.length === 0).length"
    );
    if (holidays < 10)
      throw new Error(`only ${holidays} days off and holidays`);
  });

  await run.step('a schedule opens in its editor', async () => {
    await page
      .getByRole('button', { name: /Edit schedule|Zeitplan bearbeiten/ })
      .first()
      .click();
    await page
      .getByLabel(/^(Schedule name|Name des Zeitplans)$/)
      .waitFor({ timeout: 15_000 });
    // Mariä Empfängnis and Christmas are days off in Vienna.
    const daysOff = await page
      .getByRole('button', {
        name: /unavailable, All day|nicht verfügbar, Ganztägig/,
      })
      .count();
    if (daysOff < 1) throw new Error('the month shows no day off');
    await run.shot('host-schedule-editor');
    await page
      .getByRole('button', {
        name: /^(Back to availability|Zurück zur Verfügbarkeit)$/,
      })
      .first()
      .click();
    await run.expectText(run.text.schedules[0]);
  });

  await run.step('confirm a pending booking request', async () => {
    await run.section(/^(Bookings|Buchungen)$/);
    await run.statusTab('Unconfirmed');
    await run.shot('host-unconfirmed');
    const pending = (await run.bookings()).filter(
      (b) => b.status === 'pending'
    ).length;
    await page
      .getByRole('button', { name: /^(Confirm|Bestätigen)$/ })
      .first()
      .click({ timeout: 10_000 });
    await run.waitForStore(
      `Object.values(world.tables.sched_bookings).filter((b) => b.status === 'pending').length === ${pending - 1}`,
      'the request confirmed'
    );
  });

  await run.step('cancel an upcoming booking', async () => {
    await run.statusTab('Upcoming');
    await run.shot('host-upcoming');
    const cancelled = (await run.bookings()).filter(
      (b) => b.status === 'cancelled'
    ).length;
    await page
      .locator('button[aria-label*=" with "], button[aria-label*=" mit "]')
      .first()
      .click();
    await page
      .getByRole('button', { name: /^(Cancel|Absagen)$/ })
      .last()
      .click({ timeout: 10_000 });
    await run.shot('host-cancel-confirm');
    await page
      .getByRole('button', { name: /^(Cancel booking|Buchung absagen)$/ })
      .last()
      .click({ timeout: 10_000 });
    await run.waitForStore(
      `Object.values(world.tables.sched_bookings).filter((b) => b.status === 'cancelled').length === ${cancelled + 1}`,
      'the booking cancelled'
    );
    await page.keyboard.press('Escape');
  });

  await run.step('record a guest no-show on a past booking', async () => {
    await run.statusTab('Past');
    await run.shot('host-past');
    const noShows = (await run.bookings()).filter(
      (b) => b.attendance === 'guestNoShow'
    ).length;
    await page
      .locator('button[aria-label*=" with "], button[aria-label*=" mit "]')
      .first()
      .click();
    await page
      .getByRole('button', { name: /^(Attendance for|Teilnahme von) / })
      .click({ timeout: 10_000 });
    await page
      .getByRole('option', { name: /^(Guest no-show|Gast nicht erschienen)$/ })
      .click();
    await run.waitForStore(
      `Object.values(world.tables.sched_bookings).filter((b) => b.attendance === 'guestNoShow').length === ${noShows + 1}`,
      'the no-show recorded'
    );
    await run.shot('host-attendance');
    await page.keyboard.press('Escape');
  });

  await run.step('insights summarise the quarter', async () => {
    await run.section(/^(Insights|Auswertungen)$/);
    await page.waitForTimeout(800);
    await run.shot('host-insights');
    const all = await run.bookings();
    if (all.length < 100)
      throw new Error(`only ${all.length} bookings behind Insights`);
    // The default range is the last seven days.
    const recent = all.filter((booking) => {
      const ended = Date.parse(booking.endsAt);
      return ended <= Date.now() && ended > Date.now() - 7 * 86_400_000;
    }).length;
    if (recent < 5)
      throw new Error(`only ${recent} bookings in the last seven days`);
  });

  await run.step('booking page', async () => {
    await run.section(/^(Booking page|Buchungsseite)$/);
    await page.waitForTimeout(800);
    await run.shot('host-booking-page');
  });

  await run.step('team scope lists the team links', async () => {
    await run.section(/^(Booking links|Buchungslinks)$/);
    await run.section(new RegExp(`^${run.text.teamName}`));
    await run.expectText(run.text.team);
    await run.shot('host-team-links');
  });
}

async function guestSteps(run: Run): Promise<void> {
  const { page } = run;
  const email = `gast.${run.viewport}.${run.locale}@beispiel.example`;
  let receipt = '';

  await run.step('the public profile lists the booking links', async () => {
    await run.go(`/book/${PROFILE_ID}`);
    await run.expectText(run.text.links[0]);
    await run.shot('guest-profile');
  });

  await run.step('a guest books in another time zone', async () => {
    const before = (await run.bookings()).length;
    receipt = await bookAsGuest(run, {
      profileId: PROFILE_ID,
      slug: run.text.intro,
      guest: 'Theresa Gast',
      email,
      zone: 'Europe/London',
      fromDay: 1,
      shots: 'guest',
    });
    const after = await run.bookings();
    if (after.length !== before + 1)
      throw new Error('the booking was not stored');
    const booking = after.find((b) => b.email === email);
    if (!booking) throw new Error('no booking for the guest');
    if (booking.status !== 'confirmed')
      throw new Error(`status ${booking.status}`);
    if (booking.timeZone !== 'Europe/London')
      throw new Error(`guest zone ${booking.timeZone}`);
    if (!booking.hosts.includes(VIEWER))
      throw new Error('the viewer is not a host');
    if (!booking.calendarEventId) throw new Error('no calendar event');
    const onCalendar = await run.store<boolean>(
      `!!(world.tables.cal_events ?? {})['${booking.calendarEventId}']`
    );
    if (!onCalendar) throw new Error('the calendar event is missing');
  });

  await run.step('the booking shows in the host bookings', async () => {
    await run.go('/scheduling');
    await run.section(/^(Bookings|Buchungen)$/);
    await run.expectText('Theresa Gast');
    await run.shot('host-new-booking');
  });

  await run.step('the guest reschedules past a public holiday', async () => {
    if (!receipt) throw new Error('no receipt');
    const before = (await run.bookings()).find((b) => b.email === email)!;
    // Days off and public holidays of the link's schedule, from today on.
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Vienna',
    }).format(new Date());
    const daysOff = (
      await run.store<string[]>(
        `Object.values(world.tables.sched_profiles).find((p) => p.id === '${PROFILE_ID}').schedules[0].overrides.filter((o) => o.windows.length === 0).map((o) => o.date)`
      )
    )
      .filter((date) => date >= today)
      .sort();
    if (!daysOff.length) throw new Error('the schedule has no day off ahead');
    const offered = await page.evaluate(
      async ([profile, slug, date]) => {
        const reply = await window.fetch(
          `https://demo.invalid/calendar/scheduling/public/${profile}/${slug}/slots?date=${date}&timeZone=Europe/Vienna`
        );
        return ((await reply.json()) as { slots: unknown[] }).slots.length;
      },
      [PROFILE_ID, run.text.intro, daysOff[0]!] as const
    );
    if (offered !== 0)
      throw new Error(`${daysOff[0]} is a day off but offers ${offered} times`);

    await page.goto(receipt);
    await run.expectText(RECEIPT);
    await page
      .getByRole('button', {
        name: /^(Reschedule|Verschieben|Termin verschieben)$/,
      })
      .click();
    const dateButton = page.getByRole('button', { name: /^(Date|Datum)$/ });
    const label = page.locator('[data-corvu-calendar-label]').first();
    const cell = (day: number) =>
      page
        .locator('[data-corvu-calendar-celltrigger]:not([disabled])')
        .filter({ hasText: new RegExp(`^${day}$`) })
        .first();
    const settled = async () => {
      await page
        .getByRole('status')
        .filter({
          hasText: /Checking availability|Verfügbarkeit wird geprüft/,
        })
        .waitFor({ state: 'detached', timeout: 15_000 })
        .catch(() => undefined);
      await page.waitForTimeout(250);
    };
    // The picker opens on this month; later months are reached from it.
    const months: string[] = [];
    const openMonth = async (offset: number) => {
      await dateButton.click();
      await label.waitFor({ timeout: 10_000 });
      let shown = months.indexOf((await label.innerText()).trim());
      if (shown < 0) {
        months[0] = (await label.innerText()).trim();
        shown = 0;
      }
      for (; shown < offset; shown++) {
        await page.getByRole('button', { name: /^Go to next month$/ }).click();
        await page.waitForTimeout(200);
        months[shown + 1] = (await label.innerText()).trim();
      }
    };

    const dayOff = daysOff.find(
      (date) => date.slice(0, 7) === today.slice(0, 7)
    );
    if (dayOff) {
      await openMonth(0);
      await cell(Number(dayOff.slice(8))).click();
      await settled();
      await run.expectText(
        /No available times on this date|An diesem Tag sind keine Zeiten verfügbar/
      );
      await run.shot('guest-reschedule-day-off');
    }

    const [year, month] = today.split('-').map(Number) as [number, number];
    const earliest = Math.max(
      Date.parse(before.startsAt) + 2 * 86_400_000,
      Date.now()
    );
    let moved = false;
    search: for (let offset = 0; offset < 3; offset++) {
      const days = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
      for (let day = 1; day <= days; day++) {
        if (Date.UTC(year, month - 1 + offset, day) <= earliest) continue;
        await openMonth(offset);
        await cell(day).click();
        await settled();
        const confirm = page.getByRole('button', {
          name: /^(Confirm new time|Neue Zeit bestätigen)$/,
        });
        if (!(await confirm.isEnabled().catch(() => false))) continue;
        await run.shot('guest-reschedule');
        await confirm.click();
        moved = true;
        break search;
      }
    }
    if (!moved) throw new Error('no later day had a free time');
    await run.waitForStore(
      `Object.values(world.tables.sched_bookings).some((b) => b.email === '${email}' && b.rescheduleCount === ${before.rescheduleCount + 1})`,
      'the new time'
    );
    const after = (await run.bookings()).find((b) => b.email === email)!;
    if (Date.parse(after.startsAt) <= Date.parse(before.startsAt))
      throw new Error(`moved from ${before.startsAt} to ${after.startsAt}`);
    const event = await run.store<{ sequence: number } | undefined>(
      `(world.tables.cal_events ?? {})['${after.calendarEventId}']`
    );
    if (!event || event.sequence < 1)
      throw new Error('the calendar event did not move with the booking');
    await run.settle();
    await run.shot('guest-rescheduled');
  });

  await run.step('the guest cancels', async () => {
    await page
      .getByRole('button', {
        name: /^(Cancel booking|Buchung stornieren|Termin absagen)$/,
      })
      .click();
    await page
      .getByRole('button', {
        name: /^(Confirm cancellation|Stornierung bestätigen|Absage bestätigen)$/,
      })
      .click();
    await run.waitForStore(
      `Object.values(world.tables.sched_bookings).some((b) => b.email === '${email}' && b.status === 'cancelled')`,
      'the cancellation'
    );
    await run.expectText(
      /(Booking cancelled|Buchung storniert|Termin abgesagt)/
    );
    await run.shot('guest-cancelled');
  });

  await run.step('a guest books the team round robin', async () => {
    const teamEmail = `team.${run.viewport}.${run.locale}@beispiel.example`;
    await bookAsGuest(run, {
      profileId: TEAM_PROFILE_ID,
      slug: run.text.teamDemo,
      guest: 'Jakob Gast',
      email: teamEmail,
      fromDay: 2,
      shots: 'team',
    });
    const booking = (await run.bookings()).find((b) => b.email === teamEmail);
    if (!booking) throw new Error('no team booking');
    if (booking.hosts.length !== 1)
      throw new Error(`round robin gave ${booking.hosts.length} hosts`);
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
      await page.goto(
        demoUrl({ baseUrl, locale, reset: true }, '/calendar/week'),
        {
          waitUntil: 'commit',
          timeout: 900_000,
        }
      );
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
    await hostSteps(run);
    await guestSteps(run);
    const unhandled = (await page.evaluate(() =>
      (
        window as unknown as { __MACRO_DEMO__: { unhandled: DemoIssue[] } }
      ).__MACRO_DEMO__.unhandled.map((issue) => ({ ...issue }))
    )) as DemoIssue[];
    return {
      viewport,
      locale,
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
  const baseUrl = process.argv[2] ?? 'http://localhost:3005/';
  const outDir = resolve(argument('out') ?? '/tmp/demo-e2e/booking-flows');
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
  const json = JSON.stringify(
    {
      failed,
      reports: reports.map((report) => ({
        ...report,
        screenshots: report.screenshots.length,
      })),
    },
    null,
    2
  );
  const file = argument('json');
  if (file) writeFileSync(resolve(file), json);
  console.log(json);
  process.exit(failed ? 1 : 0);
}

await main();
