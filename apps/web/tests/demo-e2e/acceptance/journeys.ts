/**
 * The core journeys, each from a freshly seeded demo, each through the
 * interface a visitor uses, and each verified again after a reload: what was
 * done must still be there, in the store and on screen.
 */
import { join } from 'node:path';
import type { Locator, Page } from 'playwright';
import type { DemoStart } from '../../../src/demo/scripts/smoke';
import {
  Checkpoint,
  type Combo,
  comboName,
  HangError,
  log,
  Session,
  type StepIssues,
} from './harness';
import { message } from './i18n-check';

export type JourneyStep = {
  name: string;
  ok: boolean;
  detail?: string;
  ms: number;
};

export type JourneyResult = {
  key: string;
  name: string;
  ok: boolean;
  steps: JourneyStep[];
  detail?: string;
  issues: StepIssues;
  screenshot?: string;
  ms: number;
};

export type JourneysReport = Combo & {
  suite: 'journeys';
  journeys: JourneyResult[];
  restarts: number;
  ms: number;
};

export type JourneysOptions = {
  baseUrl: string;
  outDir: string;
  resume: boolean;
  /** With `resume`: walk the journeys that failed last time again. */
  retryFailed: boolean;
  slow: number;
  brandName: string;
  /** Only journeys whose key matches this. */
  only?: string;
};

type Row = Record<string, unknown>;

const MARK = 'E2E';

/** A regular expression that matches `text` as a whole accessible name. */
function exactly(...texts: string[]): RegExp {
  return new RegExp(
    `^\\s*(?:${texts.map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\s*$`
  );
}

/** One journey's tools: the page, labels in the run's language, the store. */
class Journey {
  readonly steps: JourneyStep[] = [];
  private gathered: StepIssues = {
    externalRequests: [],
    unhandled: [],
    consoleErrors: [],
    pageErrors: [],
  };

  constructor(
    readonly session: Session,
    readonly options: JourneysOptions
  ) {}

  get page(): Page {
    return this.session.page;
  }

  get locale(): 'de' | 'en' {
    return this.session.options.locale;
  }

  get phone(): boolean {
    return this.session.options.viewport === 'phone';
  }

  /** A catalog message as the page shows it (brand name applied). */
  l(key: string, params?: Record<string, string | number>): string {
    return message(this.locale, key, params).replace(
      /\bMacro\b/g,
      this.options.brandName
    );
  }

  /**
   * A message in either language: parts of the interface are not translated
   * yet, and a journey checks what works, not how it is worded.
   */
  either(key: string, params?: Record<string, string | number>): RegExp {
    return exactly(
      message('de', key, params).replace(/\bMacro\b/g, this.options.brandName),
      message('en', key, params).replace(/\bMacro\b/g, this.options.brandName)
    );
  }

  async step(name: string, run: () => Promise<void>): Promise<void> {
    const started = Date.now();
    try {
      await run();
      this.steps.push({ name, ok: true, ms: Date.now() - started });
    } catch (error) {
      if (error instanceof HangError) throw error;
      const detail =
        error instanceof Error
          ? error.message.split('\n').slice(0, 2).join(' | ').slice(0, 400)
          : String(error);
      this.steps.push({ name, ok: false, detail, ms: Date.now() - started });
      throw new StepFailed(name, detail);
    }
  }

  /** Issues are per page load: keep them before the page goes away. */
  async gather(): Promise<void> {
    const issues = await this.session.issues();
    this.gathered.externalRequests.push(...issues.externalRequests);
    this.gathered.unhandled.push(...issues.unhandled);
    this.gathered.consoleErrors.push(...issues.consoleErrors);
    this.gathered.pageErrors.push(...issues.pageErrors);
    await this.session.mark();
  }

  async issues(): Promise<StepIssues> {
    await this.gather();
    return this.gathered;
  }

  async open(route: string, start?: DemoStart, shell = false): Promise<void> {
    await this.session.open(route, { reset: true, start, shell });
    await this.session.mark();
    await this.settle();
  }

  async go(route: string): Promise<void> {
    await this.session.go(route);
    await this.settle();
  }

  async settle(): Promise<void> {
    await this.page.waitForTimeout(250);
    await this.session.settle(300, 10_000);
  }

  /** Reloads as a visitor would, after the store has been written. */
  async reload(): Promise<void> {
    await this.page.evaluate(() => window.__MACRO_DEMO__?.flush());
    await this.gather();
    await this.session.reload();
    await this.session.mark();
    await this.settle();
  }

  /** Reads from the demo world: `expression` sees `world` and `tables`. */
  async world<T>(expression: string): Promise<T> {
    return (await this.page.evaluate((source) => {
      type DemoWindow = {
        __MACRO_DEMO__: { store: { world: { tables: unknown } } };
      };
      const world = (window as unknown as DemoWindow).__MACRO_DEMO__.store
        .world;
      return new Function('world', 'tables', `return (${source});`)(
        world,
        world.tables
      );
    }, expression)) as T;
  }

  /** Waits until the world satisfies `expression`, and returns its value. */
  async waitWorld<T>(
    expression: string,
    what: string,
    timeoutMs = 10_000
  ): Promise<T> {
    const deadline = Date.now() + timeoutMs * this.session.slow;
    for (;;) {
      const value = await this.world<T>(expression).catch(() => undefined);
      if (value) return value;
      if (Date.now() > deadline)
        throw new Error(`the demo world never had ${what}`);
      await this.page.waitForTimeout(250);
    }
  }

  async sees(text: string | RegExp, timeoutMs = 15_000): Promise<void> {
    await this.page
      .getByText(text, { exact: false })
      .first()
      .waitFor({ state: 'visible', timeout: timeoutMs * this.session.slow });
  }

  async seesNot(text: string, timeoutMs = 8_000): Promise<void> {
    await this.page
      .getByText(text, { exact: false })
      .first()
      .waitFor({ state: 'hidden', timeout: timeoutMs * this.session.slow });
  }

  button(name: string | RegExp, scope?: Locator): Locator {
    return (scope ?? this.page)
      .getByRole(
        'button',
        typeof name === 'string' ? { name, exact: true } : { name }
      )
      .first();
  }

  /**
   * An entry of the open menu. A phone shows menus as sheets, whose entries
   * are buttons.
   */
  menuItem(name: string | RegExp): Locator {
    const options = typeof name === 'string' ? { name, exact: true } : { name };
    const item = this.page.getByRole('menuitem', options);
    if (!this.phone) return item.first();
    return item
      .or(
        this.page
          .locator('[role="dialog"], [role="menu"]')
          .getByRole('button', options)
      )
      .first();
  }

  /**
   * Starts creating something in the open view: the view's New menu and its
   * entry on a desktop, the floating button on a phone (which creates the
   * view's own kind at once, or offers the same entries in a sheet).
   */
  async create(entry: RegExp, floating: RegExp): Promise<void> {
    if (!this.phone) {
      await this.newButton().click();
      await this.menuItem(entry).click();
      return;
    }
    await this.page.getByRole('button', { name: floating }).last().click();
    await this.page.waitForTimeout(500);
    const offered = this.menuItem(entry);
    if (await offered.isVisible().catch(() => false)) await offered.click();
  }

  /**
   * Goes to a route as a link would: a phone opens some pages (Settings)
   * only on a page load. The load keeps the address, so it carries none of
   * the choices a link of the suite makes (language, reset).
   */
  async visit(route: string): Promise<void> {
    if (this.phone) await this.session.load(route);
    else await this.session.go(route);
    await this.settle();
  }

  /** Holds a finger on `target`, which opens its actions on a phone. */
  async longPress(target: Locator): Promise<void> {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) throw new Error('nothing to press');
    const point = {
      x: box.x + Math.min(box.width / 2, 60),
      y: box.y + box.height / 2,
    };
    const cdp = await this.page.context().newCDPSession(this.page);
    try {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [point],
      });
      await this.page.waitForTimeout(900);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    } finally {
      await cdp.detach();
    }
    await this.page.waitForTimeout(400);
  }

  /** The content pane (the list and the detail of a view), not the app navigation. */
  get pane(): Locator {
    return this.page
      .locator('[data-split-pane], [data-split-container]')
      .last();
  }

  /** The view's "New" button, which opens its create menu. */
  newButton(): Locator {
    return this.page
      .locator('[data-view-shell-main] button, [data-view-shell-aside] button')
      .filter({ hasText: /^\s*(Neu|New)\s*$/ })
      .first();
  }

  /**
   * The menu of the open item (rename, move, delete): the "…" button on a
   * desktop, the item's title in the top bar on a phone.
   */
  async openFileActions(): Promise<void> {
    if (!this.phone) {
      await this.button(
        this.either('splitMenu.fileActions'),
        this.pane
      ).click();
      return;
    }
    // The title is the widest control of the top bar.
    await this.page.evaluate(() => {
      let widest: HTMLElement | undefined;
      for (const button of document.querySelectorAll<HTMLElement>(
        'button, [role="button"]'
      )) {
        const box = button.getBoundingClientRect();
        if (box.width === 0 || box.top > 70 || box.bottom < 0) continue;
        if (button.closest('[role="dialog"]')) continue;
        if (!widest || box.width > widest.getBoundingClientRect().width)
          widest = button;
      }
      for (const marked of document.querySelectorAll('[data-e2e-title]'))
        marked.removeAttribute('data-e2e-title');
      widest?.setAttribute('data-e2e-title', '');
    });
    await this.page.locator('[data-e2e-title]').click();
    await this.page.waitForTimeout(400);
  }

  /** Replaces the text of the focused field. */
  async retype(text: string): Promise<void> {
    await this.page.keyboard.press('ControlOrMeta+a');
    await this.page.keyboard.type(text, { delay: 10 });
  }
}

class StepFailed extends Error {
  constructor(
    readonly step: string,
    detail: string
  ) {
    super(`${step}: ${detail}`);
  }
}

type JourneyDefinition = {
  key: string;
  name: string;
  run(journey: Journey): Promise<void>;
};

const VIEWER_EMAIL = 'lena.hofer@alpenblick.example';

const JOURNEYS: JourneyDefinition[] = [
  {
    key: 'sign-in',
    name: 'Sign in with an email code',
    async run(j) {
      let asksForCode = false;
      await j.step('the sign-in page offers email', async () => {
        await j.open('/login', 'signed-out');
        await j
          .button(exactly('Continue with email', 'Weiter mit E-Mail'))
          .click();
        await j.page.locator('input#email').fill(VIEWER_EMAIL);
        await j.button(exactly('Continue', 'Weiter')).click();
        // A dev build fills in the code its local backend returns and signs
        // in at once; a built demo asks for the code.
        await j.page.waitForFunction(
          () =>
            window.__MACRO_DEMO__?.session?.signedIn === true ||
            document.querySelector('[aria-label="One-time code"]') !== null,
          undefined,
          { timeout: 30_000 * j.session.slow }
        );
        asksForCode = await j.page
          .locator('[aria-label="One-time code"]')
          .first()
          .isVisible()
          .catch(() => false);
      });
      await j.step('a wrong code is refused', async () => {
        if (!asksForCode) return;
        await j.page.locator('[aria-label="One-time code"]').first().click();
        await j.page.keyboard.type('000000', { delay: 20 });
        await j.sees(/Invalid code|Ungültiger Code/);
      });
      await j.step('a six-digit code signs in', async () => {
        if (asksForCode) {
          await j.page.locator('[aria-label="One-time code"]').first().click();
          await j.page.keyboard.type('123456', { delay: 20 });
        }
        await j.page.waitForFunction(
          () =>
            window.__MACRO_DEMO__?.session?.signedIn === true &&
            !/login/.test(location.hash),
          undefined,
          { timeout: 30_000 * j.session.slow }
        );
        await j.settle();
      });
      await j.step('still signed in after a reload', async () => {
        await j.reload();
        const state = await j.page.evaluate(() => ({
          signedIn: window.__MACRO_DEMO__?.session?.signedIn,
          hash: location.hash,
        }));
        if (!state.signedIn || /login|welcome/.test(state.hash))
          throw new Error(`after the reload: ${JSON.stringify(state)}`);
      });
    },
  },
  {
    key: 'onboarding',
    name: 'Onboarding to the end',
    async run(j) {
      const trail: string[] = [];
      await j.step('the new hire walks through every step', async () => {
        await j.open('/', 'onboarding');
        const forward = [
          exactly('Get started', 'Loslegen', 'Los geht’s'),
          exactly('Continue', 'Weiter'),
          exactly(
            'Skip for now',
            'Vorerst überspringen',
            'Erst einmal überspringen'
          ),
          /^(Fertig|Done|Finish|Abschließen|Loslegen|Zum Arbeitsbereich|Weiter zum Arbeitsbereich|Continue to workspace|Go to workspace|Open workspace|Skip|Überspringen|Später|Not now|Maybe later|Vielleicht später|Start|Starten)\b.*$/i,
          // A phone is offered the mobile app before the workspace opens.
          exactly('Continue in browser', 'Im Browser fortfahren'),
        ];
        for (let round = 0; round < 40; round += 1) {
          // The last step reloads the app: a read during that is "not yet".
          const done = await j.page
            .evaluate(() => {
              type Users = Record<string, { tutorialComplete?: boolean }>;
              const demo = window.__MACRO_DEMO__;
              const users = demo?.store.world.tables.users as Users | undefined;
              const me = demo?.session?.userId;
              return (
                Boolean(me && users?.[me]?.tutorialComplete) &&
                !/onboarding|login|welcome/.test(location.hash)
              );
            })
            .catch(() => false);
          if (done) return;
          let clicked = false;
          for (const name of forward) {
            const button = j.page.getByRole('button', { name }).last();
            if (
              (await button.isVisible().catch(() => false)) &&
              (await button.isEnabled().catch(() => false))
            ) {
              trail.push(
                (await button.innerText().catch(() => '')).trim().slice(0, 30)
              );
              await button.click({ timeout: 5_000 });
              clicked = true;
              break;
            }
          }
          await j.settle().catch(() => undefined);
          if (!clicked) await j.page.waitForTimeout(700);
        }
        const buttons = await j.page
          .getByRole('button')
          .allInnerTexts()
          .catch(() => []);
        throw new Error(
          `stuck after ${trail.join(' → ')}; buttons here: ${buttons
            .map((text) => text.trim())
            .filter(Boolean)
            .slice(0, 12)
            .join(' | ')}`
        );
      });
      await j.step('the workspace opens and stays after a reload', async () => {
        await j.reload();
        const state = await j.page.evaluate(() => ({
          hash: location.hash,
          signedIn: window.__MACRO_DEMO__?.session?.signedIn,
        }));
        if (!state.signedIn || /onboarding|login|welcome/.test(state.hash))
          throw new Error(`after the reload: ${JSON.stringify(state)}`);
      });
    },
  },
  {
    key: 'task',
    name: 'Task: create, rename, delete',
    async run(j) {
      const title = `${MARK} Aufgabe Abnahme`;
      const renamed = `${MARK} Aufgabe umbenannt`;
      let id = '';
      await j.step('create a task from the Tasks view', async () => {
        await j.open('/tasks');
        await j.create(
          j.either('create.taskLabel'),
          /^(Neue Aufgabe|New task)$/
        );
        // Keys typed before the dialog has focus would run list hotkeys.
        await j.page
          .locator('[role="dialog"] [role="textbox"]')
          .first()
          .click();
        await j.page.keyboard.type(title, { delay: 10 });
        await j.button(j.either('create.taskCreate')).click();
        id = await j.waitWorld<string>(
          `Object.values(tables.tpd_tasks).find((task) => task.name === ${JSON.stringify(title)} && !task.deletedAt)?.id`,
          'the new task'
        );
      });
      await j.step('the task opens and is listed after a reload', async () => {
        await j.reload();
        await j.go(`/tasks/${id}`);
        await j.sees(title);
      });
      await j.step('rename it', async () => {
        await j.openFileActions();
        await j.menuItem(j.either('entityActions.rename')).click();
        await j.page.waitForTimeout(400);
        await j.retype(renamed);
        await j.page.keyboard.press('Enter');
        await j.waitWorld(
          `tables.tpd_tasks[${JSON.stringify(id)}]?.name === ${JSON.stringify(renamed)}`,
          'the new name'
        );
        await j.reload();
        await j.go(`/tasks/${id}`);
        await j.sees(renamed);
      });
      await j.step('delete it', async () => {
        await j.openFileActions();
        await j.menuItem(/^(Löschen|Delete)$/).click();
        await confirmIfAsked(j);
        await j.waitWorld(
          `!tables.tpd_tasks[${JSON.stringify(id)}] || Boolean(tables.tpd_tasks[${JSON.stringify(id)}].deletedAt)`,
          'the task in the trash'
        );
        await j.reload();
        const gone = await j.world<boolean>(
          `!tables.tpd_tasks[${JSON.stringify(id)}] || Boolean(tables.tpd_tasks[${JSON.stringify(id)}].deletedAt)`
        );
        if (!gone) throw new Error('the task is back after the reload');
      });
    },
  },
  {
    key: 'document',
    name: 'Document: create, write, rename, delete',
    async run(j) {
      const name = `${MARK} Dokument Abnahme`;
      const body = `${MARK} Inhalt der Abnahme`;
      let id = '';
      await j.step('create a document in Drive', async () => {
        await j.open('/drive');
        await j.create(
          j.either('create.documentLabel'),
          /^(Neues Dokument|New document)$/
        );
        await j.page.waitForFunction(
          () => /\/(drive\/)?md\//.test(location.hash),
          undefined,
          {
            timeout: 20_000 * j.session.slow,
          }
        );
        id = (await j.session.route()).split('/').pop()?.split('?')[0] ?? '';
        await j.settle();
      });
      await j.step('write into it', async () => {
        const editor = (j.phone ? j.page : j.pane)
          .locator('[role="textbox"][contenteditable="true"]')
          .first();
        await editor.click();
        await j.page.keyboard.type(body, { delay: 10 });
        await j.page.waitForTimeout(1_500);
        await j.settle();
      });
      await j.step('rename it', async () => {
        await j.openFileActions();
        await j.menuItem(j.either('entityActions.rename')).click();
        await j.page.waitForTimeout(400);
        await j.retype(name);
        await j.page.keyboard.press('Enter');
        await j.waitWorld(
          `tables.documents[${JSON.stringify(id)}]?.name === ${JSON.stringify(name)}`,
          'the new name'
        );
      });
      await j.step('name and text are there after a reload', async () => {
        await j.reload();
        await j.sees(name);
        await j.sees(body);
      });
      await j.step('delete it', async () => {
        await j.openFileActions();
        await j.menuItem(/^(Löschen|Delete)$/).click();
        await confirmIfAsked(j);
        await j.waitWorld(
          `Boolean(tables.documents[${JSON.stringify(id)}]?.deletedAt) || !tables.documents[${JSON.stringify(id)}]`,
          'the document in the trash'
        );
        await j.reload();
        const gone = await j.world<boolean>(
          `Boolean(tables.documents[${JSON.stringify(id)}]?.deletedAt) || !tables.documents[${JSON.stringify(id)}]`
        );
        if (!gone) throw new Error('the document is back after the reload');
      });
    },
  },
  {
    key: 'channel-message',
    name: 'Channel message: send, edit, delete',
    async run(j) {
      const text = `${MARK} Nachricht Abnahme`;
      const edited = `${MARK} Nachricht bearbeitet`;
      let channel = '';
      let id = '';
      await j.step('send a message in a team channel', async () => {
        await j.open('/channels');
        channel = await j.world<string>(
          `Object.values(tables.comms_channels).filter((row) => row.channelType === 'team')[1].id`
        );
        await j.go(`/channels/${channel}`);
        await send(j, text);
        id = await j.waitWorld<string>(
          `Object.values(tables.comms_messages).find((row) => row.content.includes(${JSON.stringify(text)}) && !row.deletedAt)?.id`,
          'the sent message'
        );
        await j.sees(text);
      });
      await j.step('it is there after a reload', async () => {
        await j.reload();
        await j.sees(text);
      });
      await j.step('edit it', async () => {
        await messageAction(
          j,
          text,
          /^(Bearbeiten|Edit|Nachricht bearbeiten|Edit message)$/
        );
        await j.page.waitForTimeout(400);
        await j.retype(edited);
        // A phone edits in the composer, where Enter is a new line.
        if (j.phone) await sendButton(j).click();
        else await j.page.keyboard.press('Enter');
        await j.waitWorld(
          `tables.comms_messages[${JSON.stringify(id)}]?.content.includes(${JSON.stringify(edited)})`,
          'the edited message'
        );
        await j.reload();
        await j.sees(edited);
      });
      await j.step('delete it', async () => {
        await messageAction(
          j,
          edited,
          /^(Löschen|Delete|Nachricht löschen|Delete message)$/
        );
        await confirmIfAsked(j);
        await j.waitWorld(
          `!tables.comms_messages[${JSON.stringify(id)}] || Boolean(tables.comms_messages[${JSON.stringify(id)}].deletedAt)`,
          'the deleted message'
        );
        await j.reload();
        await j.seesNot(edited);
      });
    },
  },
  {
    key: 'mail-reply',
    name: 'Mail: reply, and the reply is in Sent',
    async run(j) {
      const text = `${MARK} Antwort zur Abnahme`;
      let thread = '';
      let subject = '';
      await j.step('reply to a thread', async () => {
        await j.open('/mail');
        thread = await j.world<string>(
          `Object.values(tables.email_threads)[0].id`
        );
        subject = await j.world<string>(
          `Object.values(tables.email_messages).find((row) => row.threadId === ${JSON.stringify(thread)}).subject`
        );
        await j.go(`/mail/${thread}`);
        // A phone writes the reply in a composer over the thread.
        const scope = j.phone
          ? j.page.locator('[role="dialog"]').last()
          : j.pane;
        if (j.phone && !(await scope.isVisible().catch(() => false))) {
          await j.page
            .getByRole('button', { name: /^(Reply|Antworten)\b/ })
            .last()
            .click();
        }
        const reply = scope
          .locator('[role="textbox"][contenteditable="true"]')
          .last();
        await reply.scrollIntoViewIfNeeded();
        await reply.click();
        await j.retype(text);
        await j
          .button(/^(Send email|E-Mail senden|Senden|Send)$/, scope)
          .click();
        await j.waitWorld(
          `Object.values(tables.email_messages).some((row) => row.threadId === ${JSON.stringify(thread)} && JSON.stringify(row).includes(${JSON.stringify(text)}) && !row.isDraft)`,
          'the sent reply',
          20_000
        );
      });
      await j.step('the reply is in Sent after a reload', async () => {
        await j.reload();
        await j.go('/mail');
        if (j.phone) {
          // The folders are in the navigation sheet.
          await j.page
            .getByRole('button', { name: /^(Show sidebar|Seitenleiste)/ })
            .first()
            .click();
          await j.page.waitForTimeout(400);
        }
        await j.page
          .locator(
            j.phone
              ? '[role="dialog"] button, [data-view-shell-aside] button'
              : '[data-view-shell-aside] button'
          )
          .filter({ hasText: j.either('viewMenus.sent') })
          .first()
          .click();
        await j.settle();
        await j.sees(subject.replace(/^(Re|AW):\s*/i, '').slice(0, 30));
        await j.go(`/mail/${thread}`);
        await j.sees(text);
      });
    },
  },
  {
    key: 'event',
    name: 'Calendar event: create, rename, delete',
    async run(j) {
      const title = `${MARK} Termin Abnahme`;
      const renamed = `${MARK} Termin verschoben`;
      let id = '';
      const titleField = () =>
        j.page
          .getByRole('textbox', { name: exactly('Title', 'Titel') })
          .first();
      await j.step('create an event', async () => {
        await j.open('/calendar/week');
        await j.create(j.either('create.eventLabel'), /^(Neu|New)$/);
        await titleField().fill(title);
        await j.button(exactly('Create event', 'Termin erstellen')).click();
        id = await j.waitWorld<string>(
          `Object.values(tables.cal_events).find((row) => row.title === ${JSON.stringify(title)})?.id`,
          'the new event'
        );
      });
      await j.step('it is in the calendar after a reload', async () => {
        await j.reload();
        await j.go('/calendar/agenda');
        await j.sees(title);
      });
      await j.step('rename it', async () => {
        await j.page.getByText(title).first().click();
        await j.page.waitForTimeout(500);
        const edit = j.page
          .getByRole('button', {
            name: /^(Bearbeiten|Edit|Termin bearbeiten|Edit event)$/,
          })
          .first();
        if (await edit.isVisible().catch(() => false)) await edit.click();
        await titleField().fill(renamed);
        const save = j.page
          .getByRole('button', {
            name: /^(Speichern|Save|Änderungen speichern|Save changes|Fertig|Done)$/,
          })
          .first();
        if (await save.isVisible().catch(() => false)) await save.click();
        else await j.page.keyboard.press('Enter');
        await j.waitWorld(
          `tables.cal_events[${JSON.stringify(id)}]?.title === ${JSON.stringify(renamed)}`,
          'the new title'
        );
        await j.reload();
        await j.go('/calendar/agenda');
        await j.sees(renamed);
      });
      await j.step('delete it', async () => {
        await j.page.getByText(renamed).first().click();
        await j.page.waitForTimeout(500);
        await j.page
          .getByRole('button', {
            name: /^(Löschen|Delete|Termin löschen|Delete event)$/,
          })
          .first()
          .click();
        await confirmIfAsked(j);
        await j.waitWorld(
          `!tables.cal_events[${JSON.stringify(id)}] || tables.cal_events[${JSON.stringify(id)}].status === 'cancelled'`,
          'the deleted event'
        );
        await j.reload();
        await j.go('/calendar/agenda');
        await j.seesNot(renamed);
      });
    },
  },
  {
    key: 'crm-deal-stage',
    name: 'CRM: move a deal to another stage',
    async run(j) {
      let pipeline: { id: string; tableId: string } = { id: '', tableId: '' };
      let before = '';
      await j.step('open a pipeline', async () => {
        await j.open('/companies');
        pipeline = await j.waitWorld(
          `(() => { const row = Object.values(tables.crm_pipelines ?? {})[0]; return row && { id: row.id, tableId: row.tableId ?? row.table_id ?? '' }; })()`,
          'a seeded pipeline'
        );
        await j.go(`/companies/pipeline/${pipeline.id}`);
        await j.settle();
        before = await j.world<string>(
          `JSON.stringify(tables.tpd_database_rows)`
        );
      });
      await j.step('change the stage of the first deal', async () => {
        // The first deal's stage cell: its name is the column and the value.
        const stage = j.page
          .getByRole('button', { name: /^(Phase|Stage): / })
          .first();
        const current = (await stage.innerText()).replace(/\s+/g, ' ').trim();
        await stage.click();
        const option = j.page.getByRole('option');
        await option.first().waitFor({
          state: 'visible',
          timeout: 10_000 * j.session.slow,
        });
        const names = (await option.allInnerTexts()).map((name) =>
          name.replace(/\s+/g, ' ').trim()
        );
        const other = names.findIndex((name) => name && name !== current);
        if (names.length < 2 || other < 0)
          throw new Error(
            `the stage menu offers ${names.length} choices: ${names.join(', ')}`
          );
        await option.nth(other).click();
        await j.settle();
        await j.waitWorld(
          `JSON.stringify(tables.tpd_database_rows) !== ${JSON.stringify(before)}`,
          'a changed pipeline row'
        );
      });
      await j.step('the stage is kept after a reload', async () => {
        const after = await j.world<string>(
          `JSON.stringify(tables.tpd_database_rows)`
        );
        await j.reload();
        const reloaded = await j.world<string>(
          `JSON.stringify(tables.tpd_database_rows)`
        );
        if (reloaded !== after)
          throw new Error('the pipeline rows changed back after the reload');
      });
    },
  },
  {
    key: 'language',
    name: 'Switch the interface language',
    async run(j) {
      const other = j.locale === 'de' ? 'en' : 'de';
      await j.step(
        'choose the other language in Settings → Appearance',
        async () => {
          await j.open('/settings/appearance');
          // The select's accessible name also carries its value.
          await j.page
            .locator(
              `button[aria-label="${message('de', 'settingsLanguage.yourLanguage')}"], button[aria-label="${message('en', 'settingsLanguage.yourLanguage')}"]`
            )
            .first()
            .click();
          await j.page
            .getByRole('option', {
              name: other === 'en' ? /^English\b/ : /^Deutsch\b/,
            })
            .first()
            .click();
          await j.page.waitForFunction(
            (locale) =>
              window.__MACRO_DEMO__?.isReady === true &&
              window.__MACRO_DEMO__.locale === locale,
            other,
            { timeout: 40_000 * j.session.slow }
          );
          await j.settle();
        }
      );
      await j.step(
        'interface and content are in the other language after a reload',
        async () => {
          await j.gather();
          await j.session.reload();
          await j.session.mark();
          await j.settle();
          const locale = await j.page.evaluate(
            () => window.__MACRO_DEMO__?.locale
          );
          if (locale !== other)
            throw new Error(`the world is ${locale} after the reload`);
          await j.visit('/settings/appearance');
          await j.sees(
            message(other, 'settingsLanguage.yourLanguage').replace(
              /\bMacro\b/g,
              j.options.brandName
            )
          );
        }
      );
    },
  },
  {
    key: 'brand',
    name: 'Switch the brand in the Branding Studio',
    async run(j) {
      let applied = '';
      await j.step('apply another brand preset', async () => {
        await j.open('/branding-studio/gallery');
        const pattern = new RegExp(
          `^(?:${message('de', 'brandingStudio.applyBrand', { name: '(.+)' })}|${message('en', 'brandingStudio.applyBrand', { name: '(.+)' })})$`
        );
        const apply = j.page.getByRole('button', { name: pattern }).first();
        await apply.scrollIntoViewIfNeeded();
        const label = (await apply.getAttribute('aria-label')) ?? '';
        const match = pattern.exec(label);
        applied = (match?.[1] ?? match?.[2] ?? '').trim();
        if (!applied)
          throw new Error(`cannot read the preset name from “${label}”`);
        await apply.click();
        await j.settle();
        await activeBrandIs(j, applied);
      });
      await j.step('the brand is kept after a reload', async () => {
        await j.reload();
        await activeBrandIs(j, applied);
      });
    },
  },
  {
    key: 'reset',
    name: 'Reset the demo data',
    async run(j) {
      const text = `${MARK} Nachricht vor dem Zurücksetzen`;
      let channel = '';
      // Colleagues also post on their own after a start (the live moments),
      // so the journey follows its own message, not the number of messages.
      const posted = `Object.values(tables.comms_messages).some((row) => row.content.includes(${JSON.stringify(text)}))`;
      await j.step('change something', async () => {
        await j.open('/channels', undefined, true);
        channel = await j.world<string>(
          `Object.values(tables.comms_channels).filter((row) => row.channelType === 'team')[1].id`
        );
        await j.go(`/channels/${channel}`);
        await send(j, text);
        await j.waitWorld(posted, 'the sent message');
        await j.page.evaluate(() => window.__MACRO_DEMO__?.flush());
      });
      await j.step('reset the demo', async () => {
        const controls = j.page
          .getByRole('button', { name: j.either('demo.shellTriggerLabel') })
          .or(j.page.getByText(j.either('demo.shellTriggerLabel')))
          .first();
        const more = j.page
          .getByRole('button', { name: /^(Mehr|More)…?$/ })
          .last();
        if (j.phone && (await more.isVisible().catch(() => false))) {
          await more.click();
          await j.page.waitForTimeout(400);
        }
        if (await controls.isVisible().catch(() => false)) {
          await controls.click();
          // The controls open on the overview; Reset is on Options.
          await j.page
            .locator('[data-demo-panel]')
            .locator('label', { hasText: j.either('demoOverview.tabOptions') })
            .click();
          await j.page
            .getByRole('button', { name: j.either('demo.panelReset') })
            .first()
            .click();
          await j.gather();
          await j.button(j.either('demo.resetConfirm')).click();
        } else {
          // A build without the demo controls resets by its link
          // (`?demo-reset`, see src/demo/README.md).
          if (j.phone) await j.page.keyboard.press('Escape');
          await j.gather();
          await j.session.open(`/channels/${channel}`, { reset: true });
        }
        await j.page.waitForFunction(
          (needle) => {
            type Messages = Record<string, { content: string }>;
            const demo = window.__MACRO_DEMO__;
            const messages = demo?.store.world.tables.comms_messages as
              | Messages
              | undefined;
            return (
              demo?.isReady === true &&
              messages !== undefined &&
              Object.keys(messages).length > 0 &&
              !Object.values(messages).some((row) =>
                row.content.includes(needle)
              )
            );
          },
          text,
          { timeout: 60_000 * j.session.slow }
        );
        await j.session.mark();
        await j.settle();
      });
      await j.step('the change is gone, also after a reload', async () => {
        await j.reload();
        if (await j.world<boolean>(posted))
          throw new Error('the message survived the reset');
        await j.go(`/channels/${channel}`);
        await j.seesNot(text);
      });
    },
  },
];

/** Writes `text` into the open conversation's composer and sends it. */
async function send(j: Journey, text: string): Promise<void> {
  if (!j.phone) {
    await j.pane.locator('[contenteditable="true"]').last().click();
    await j.page.keyboard.type(text, { delay: 10 });
    await j.page.keyboard.press('Enter');
    return;
  }
  // A phone shows the composer as a pill that opens on a tap, and Enter
  // there is a new line: its send button sends.
  const editor = j.page.locator('[contenteditable="true"]').last();
  if (!(await editor.isVisible().catch(() => false))) {
    await j.page
      .getByRole('button', { name: /^Type @ to share\b/ })
      .last()
      .click();
  }
  await editor.click();
  await j.page.keyboard.type(text, { delay: 10 });
  await sendButton(j).click();
}

function sendButton(j: Journey): Locator {
  return j.page
    .getByRole('button', {
      name: /^(Senden|Send|Nachricht senden|Send message)$/,
    })
    .last();
}

/** Runs an action of a message's own menu (hover toolbar, then its "more" menu). */
async function messageAction(
  j: Journey,
  text: string,
  action: RegExp
): Promise<void> {
  const message = j.page.getByText(text, { exact: false }).last();
  if (j.phone) {
    // A long press opens the message's actions as a sheet of buttons.
    await j.longPress(message);
    await j.page
      .locator('[role="dialog"]')
      .getByRole('button', { name: action })
      .first()
      .click();
    return;
  }
  await message.scrollIntoViewIfNeeded();
  await message.hover();
  await j.page.waitForTimeout(300);
  const direct = j.page.getByRole('button', { name: action }).first();
  if (await direct.isVisible().catch(() => false)) {
    await direct.click();
    return;
  }
  await message.click({ button: 'right' });
  await j.page.waitForTimeout(300);
  const item = j.page.getByRole('menuitem', { name: action }).first();
  if (await item.isVisible().catch(() => false)) {
    await item.click();
    return;
  }
  await j.page.keyboard.press('Escape');
  await message.hover();
  const more = j.page
    .getByRole('button', {
      name: /^(Mehr|More|Weitere Aktionen|More actions|Nachrichtenaktionen|Message actions).*$/,
    })
    .last();
  await more.click();
  await j.page.getByRole('menuitem', { name: action }).first().click();
}

/** Confirms a "really delete?" dialog when one opens. */
async function confirmIfAsked(j: Journey): Promise<void> {
  await j.page.waitForTimeout(400);
  const dialog = j.page.locator('[role="alertdialog"], [role="dialog"]').last();
  if (!(await dialog.isVisible().catch(() => false))) return;
  const confirm = dialog
    .getByRole('button', {
      name: /^(Löschen|Delete|Delete item|Element löschen|In den Papierkorb|Move to trash|Bestätigen|Confirm|Ja|Yes|Termin löschen|Delete event|Endgültig löschen|Delete permanently)$/,
    })
    .first();
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
}

async function activeBrandIs(j: Journey, name: string): Promise<void> {
  if (j.phone) {
    // The phone studio lists the brands and marks the active one.
    await j.page
      .locator('li')
      .filter({ hasText: name })
      .getByText(j.either('brandingStudio.active'))
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 * j.session.slow });
    return;
  }
  const active = j.page
    .getByRole('button', { name: j.either('brandingStudio.activeBrand') })
    .first();
  await active.waitFor({ state: 'visible', timeout: 20_000 * j.session.slow });
  const deadline = Date.now() + 8_000 * j.session.slow;
  for (;;) {
    const shown = (await active.innerText().catch(() => ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (shown.includes(name)) return;
    if (Date.now() > deadline)
      throw new Error(`the active brand reads “${shown}”, expected “${name}”`);
    await j.page.waitForTimeout(250);
  }
}

export async function runJourneys(
  combo: Combo,
  options: JourneysOptions
): Promise<JourneysReport> {
  const started = Date.now();
  const session = new Session({
    ...combo,
    baseUrl: options.baseUrl,
    outDir: options.outDir,
    slow: options.slow,
  });
  const checkpoint = new Checkpoint<JourneyResult>(
    join(options.outDir, `journeys-${comboName(combo)}.jsonl`),
    options.resume,
    options.retryFailed ? (item) => !item.ok : undefined
  );
  const wanted = JOURNEYS.filter(
    (journey) => !options.only || new RegExp(options.only).test(journey.key)
  );
  try {
    await session.start();
    for (const definition of wanted) {
      if (checkpoint.get(definition.key)) continue;
      const journeyStarted = Date.now();
      let journey = new Journey(session, options);
      let detail: string | undefined;
      try {
        await session.run(
          () => definition.run(journey),
          async () => {
            // A crashed browser loses the journey's state: it starts over.
            journey = new Journey(session, options);
          },
          3,
          240_000
        );
      } catch (error) {
        detail =
          error instanceof Error
            ? error.message.split('\n')[0]?.slice(0, 500)
            : String(error);
      }
      const failed = detail !== undefined;
      const screenshot = failed
        ? await session
            .screenshot(`journey-${definition.key}`)
            .catch(() => undefined)
        : undefined;
      const issues = await journey.issues().catch(() => ({
        externalRequests: [],
        unhandled: [],
        consoleErrors: [],
        pageErrors: [],
      }));
      const leaked =
        issues.pageErrors.length +
        issues.consoleErrors.length +
        issues.externalRequests.length +
        issues.unhandled.length;
      if (!failed && leaked) {
        detail = [
          ...issues.pageErrors.map((error) => `page error: ${error}`),
          ...issues.consoleErrors.map(
            (error) => `console: ${error.slice(0, 160)}`
          ),
          ...issues.externalRequests.map((request) => `external: ${request}`),
          ...issues.unhandled.map(
            (issue) => `unanswered ${issue.kind}: ${issue.method} ${issue.key}`
          ),
        ]
          .slice(0, 6)
          .join('; ');
      }
      const result: JourneyResult = {
        key: definition.key,
        name: definition.name,
        ok: !failed && leaked === 0,
        steps: journey.steps,
        detail,
        issues,
        screenshot,
        ms: Date.now() - journeyStarted,
      };
      checkpoint.add(result);
      log(
        combo,
        `journey ${definition.key}: ${result.ok ? 'ok' : `FAILED ${detail ?? ''}`} (${result.ms} ms)`
      );
    }
    const keys = new Set(wanted.map((journey) => journey.key));
    return {
      ...combo,
      suite: 'journeys',
      journeys: checkpoint.all().filter((journey) => keys.has(journey.key)),
      restarts: session.restarts,
      ms: Date.now() - started,
    };
  } finally {
    await session.close();
  }
}

/** The journeys' keys and names, for the documentation. */
export function listJourneys(): { key: string; name: string }[] {
  return JOURNEYS.map(({ key, name }) => ({ key, name }));
}

export type { Row };
