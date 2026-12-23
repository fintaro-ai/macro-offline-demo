/**
 * Plays a show's tutorial (`agent/show/practice/`) in a real browser the way
 * a viewer does, and reports what does not work. Run it against a served
 * static build, from `apps/web`:
 *
 *   bun src/demo/scripts/play-tutorial.ts --show=kira-tag \
 *     [--url=http://localhost:4173/macro-offline-demo/] \
 *     [--case=<act>,<act>] [--by=figure|hand] [--locale=de|en] \
 *     [--size=1280x720] [--out=<folder>]
 *
 * It opens the tutorial's link, waits for the overview and its tiles, and
 * starts each case (`--case`: only these) from its tile. When the page is the
 * viewer's, nothing may be done yet. `--by=figure` has the figure do every
 * task it offers to do, `--by=hand` does with mouse and keys what the hint
 * says at the place its ring goes around, and nothing else. A decision is a
 * yes, and a no the second time. The first case is shown again and done a
 * second time. The coach may never lie over what its hint points at. At the
 * end the tutorial is stopped, and the demo's data has to be as it was.
 *
 * Prints one JSON report, and exits 1 when it has findings. `--out` keeps a
 * picture of every task and of every finding.
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Locator, Page } from 'playwright';
import type { TranslationKey } from '../../lib/i18n';
import { lookupMessage } from '../../lib/i18n/dictionary';
import de from '../../lib/i18n/locales/de';
import en from '../../lib/i18n/locales/en';
import { LONGEST_OVERVIEW_MS } from '../agent/show/core/quality';
import { CHOICE_ID, OWN_TRY } from '../agent/show/practice/scene-ids';
import { followHint } from './play-tutorial/hand';
import {
  type Coach,
  isInside,
  look,
  overlapOf,
  type Screen,
} from './play-tutorial/screen';
import { changesSince, rememberWorld } from './play-tutorial/world';
import { WEBGL_ARGS } from './record-show/film-page';
import { SERVED_URL, START_DATE, showPageUrl } from './record-show/options';
import { loadPlaywright, openDemoContext, waitForQuiet } from './smoke';

type PlayOptions = {
  url: string;
  show: string;
  /** Undefined for all of them. */
  cases: string[] | undefined;
  by: 'figure' | 'hand';
  locale: 'de' | 'en';
  size: { width: number; height: number };
  out: string | undefined;
};

type Finding = { where: string; what: string };

type TaskReport = { name: string; by: 'figure' | 'hand'; seconds: number };

type CaseReport = {
  id: string;
  /** How long it was shown, on this machine. */
  shownSeconds: number;
  tasks: TaskReport[];
  /** What the figure said at the end. */
  result?: string;
};

type Answer = 'approve' | 'decline';

/** Beside the viewer's own work, and above everything else. */
const CONTROLS = '.demo-coach, .demo-show-bar';
const LOOK_MS = 150;
const LOAD_TIMEOUT_MS = 120_000;
const SHOWN_TIMEOUT_MS = 240_000;
const CARD_TIMEOUT_MS = 90_000;
const TASK_TIMEOUT_MS = 120_000;
const PRESS_TIMEOUT_MS = 10_000;
/** An answer may take this long; then the hint is followed once more. */
const ANSWER_TIMEOUT_MS = 60_000;
/** A task that is done by itself is done within this time. */
const SETTLE_MS = 2000;
const MOST_MOVES = 8;
const MOST_HINT_PRESSES = 3;
/** Late answers of the demo write, too. */
const AFTERMATH_MS = 3000;

function readOptions(args: string[]): PlayOptions {
  const { values } = parseArgs({
    args,
    options: {
      url: { type: 'string', default: SERVED_URL },
      show: { type: 'string' },
      case: { type: 'string' },
      by: { type: 'string', default: 'figure' },
      locale: { type: 'string', default: 'de' },
      size: { type: 'string', default: '1280x720' },
      out: { type: 'string' },
    },
  });
  const { url, show, by, locale, out } = values;
  if (!show) throw new Error('--show=<chapter id> is missing');
  if (by !== 'figure' && by !== 'hand') {
    throw new Error(`--by must be figure or hand, not ${by}`);
  }
  if (locale !== 'de' && locale !== 'en') {
    throw new Error(`--locale must be de or en, not ${locale}`);
  }
  const [, width, height] = /^(\d+)x(\d+)$/.exec(values.size) ?? [];
  if (!width || !height) throw new Error(`--size=${values.size} is no size`);
  return {
    url,
    show,
    cases: values.case?.split(','),
    by,
    locale,
    size: { width: Number(width), height: Number(height) },
    out: out && resolve(out),
  };
}

/** The tutorial cannot go on from here. */
class Stuck extends Error {
  override name = 'Stuck';
}

/** An error in one line: the browser's own go on for many. */
function reasonOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.split('\n')[0] ?? text;
}

class TutorialPlayer {
  readonly findings: Finding[] = [];
  readonly cases: CaseReport[] = [];
  private pictures = 0;
  /** Where coach and ring were at the last look. */
  private lastPlaces = '';

  constructor(
    private readonly page: Page,
    private readonly options: PlayOptions
  ) {}

  private news(text: string): void {
    console.error(text);
  }

  async find(where: string, what: string): Promise<void> {
    const known = this.findings.some(
      (finding) => finding.where === where && finding.what === what
    );
    if (known) return;
    this.findings.push({ where, what });
    this.news(`  FINDING ${where}: ${what}`);
    await this.picture(`finding-${where}`);
  }

  async picture(name: string): Promise<void> {
    const { out } = this.options;
    if (!out) return;
    this.pictures += 1;
    const number = `${this.pictures}`.padStart(3, '0');
    const file = `${number}-${name.replace(/[^\p{L}\d-]+/gu, '-')}.jpg`;
    await this.page.screenshot({
      path: join(out, file),
      type: 'jpeg',
      quality: 80,
    });
  }

  /** A button by the app's own name for it, whoever the figure is. */
  private button(key: TranslationKey, within = '.demo-coach'): Locator {
    const dictionary = { de, en }[this.options.locale];
    const message = lookupMessage(dictionary, key);
    if (typeof message !== 'string') throw new Error(`no text for ${key}`);
    const name = message
      .split('{{name}}')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+');
    return this.page
      .locator(within)
      .getByRole('button', { name: new RegExp(`^${name}$`) });
  }

  private async press(button: Locator): Promise<void> {
    await button.click({ timeout: PRESS_TIMEOUT_MS });
  }

  /** Looks until `ready` says yes. A run that has ended cannot get there. */
  private async until(
    what: string,
    ready: (screen: Screen) => boolean,
    timeoutMs: number
  ): Promise<Screen> {
    const deadline = Date.now() + timeoutMs;
    let screen = await look(this.page);
    while (!ready(screen)) {
      const { status, error, scene } = screen;
      if (status !== undefined && status !== 'running') {
        throw new Stuck(`${what}: the run is ${status} ${error ?? ''}`);
      }
      if (Date.now() > deadline) {
        const seconds = timeoutMs / 1000;
        throw new Stuck(`${what}: not within ${seconds} s, scene ${scene}`);
      }
      await this.page.waitForTimeout(LOOK_MS);
      screen = await look(this.page);
      await this.checkCoach(screen);
    }
    return screen;
  }

  /** The coach never lies over what its hint points at, once both rest. */
  private async checkCoach({ scene = '', coach }: Screen): Promise<void> {
    const places = JSON.stringify([coach?.box, coach?.ring]);
    const resting = places === this.lastPlaces;
    this.lastPlaces = places;
    if (!resting || !coach?.ring || coach.phase !== 'doing') return;
    const covered = overlapOf(coach.ring, coach.box);
    if (!covered) return;
    await this.find(
      `${scene} "${coach.beside}"`,
      `the coach covers ${covered.width}x${covered.height} px of what the hint points at`
    );
  }

  /** The cards of the overview, and the tiles they end in. */
  async overview(): Promise<{ seconds: number; cases: string[] }> {
    await this.page
      .locator('[data-demo-show-layer]')
      .waitFor({ timeout: LOAD_TIMEOUT_MS });
    const began = Date.now();
    await this.board('the overview');
    const ms = Date.now() - began;
    const where = 'the overview';
    if (ms >= LONGEST_OVERVIEW_MS) {
      await this.find(where, `it took ${Math.round(ms / 1000)} s`);
    }
    // The tiles come in one after the other.
    await this.page.waitForTimeout(SETTLE_MS);
    const { tiles, window } = await look(this.page);
    for (const tile of tiles) {
      const { id, title, can, pictured, box } = tile;
      if (!title || !can) await this.find(where, `${id} has no text`);
      if (!pictured) await this.find(where, `${id} has no picture`);
      if (!isInside(box, window)) {
        await this.find(where, `${id} is not all inside the window`);
      }
      const under = tiles.find(
        (other) => other !== tile && overlapOf(box, other.box)
      );
      if (under) await this.find(where, `${id} and ${under.id} overlap`);
    }
    const scenes = await this.sceneIds();
    // Between the overview and the last choice: every act once.
    const acts = scenes.slice(1, -1).filter((id) => !id.endsWith(OWN_TRY));
    const ids = tiles.map(({ id }) => id);
    if (ids.join() !== acts.join()) {
      await this.find(where, `tiles ${ids.join()}, acts ${acts.join()}`);
    }
    await this.picture('overview');
    this.news(`overview: ${tiles.length} tiles after ${ms / 1000} s`);
    return { seconds: ms / 1000, cases: ids };
  }

  private async sceneIds(): Promise<string[]> {
    const { show } = this.options;
    const ids = await this.page.evaluate(
      () =>
        window.__MACRO_DEMO__?.agent?.state().scenes.map(({ id }) => id) ?? []
    );
    return ids.map((id) => id.replace(`${show}:`, ''));
  }

  private board(what: string): Promise<Screen> {
    return this.until(what, ({ tiles }) => tiles.length > 0, CARD_TIMEOUT_MS);
  }

  /** The wanted cases, each from the tiles; the first one twice. */
  async playCases(wanted: string[]): Promise<void> {
    const scenes = await this.sceneIds();
    for (const [at, id] of wanted.entries()) {
      try {
        await this.playCase(id, {
          practised: scenes.includes(id + OWN_TRY),
          twice: at === 0,
        });
      } catch (error) {
        await this.find(id, reasonOf(error));
        await this.toTiles();
      }
    }
    for (const { scene, step, detail } of (await look(this.page)).problems) {
      await this.find(scene, `step "${step}" ${detail}`);
    }
  }

  /** From its tile to its end, and back; `twice` presses "Show it again". */
  private async playCase(
    id: string,
    { practised, twice }: { practised: boolean; twice: boolean }
  ): Promise<void> {
    const next = practised ? id + OWN_TRY : CHOICE_ID;
    await this.watch(id, next, this.page.locator(`[data-demo-case="${id}"]`));
    if (practised) await this.ownTry(id, 'approve');
    if (practised && twice) {
      await this.watch(id, next, this.button('demo.learnAgain'));
      await this.ownTry(id, 'decline');
    }
    await this.toTiles();
    const { tiles } = await look(this.page);
    const tried = tiles.some((tile) => tile.id === id && tile.tried);
    if (practised && !tried) {
      await this.find(id, 'its tile does not say that it was done');
    }
  }

  private async toTiles(): Promise<void> {
    const overview = this.button('demo.learnOverview', CONTROLS);
    if (await overview.isVisible()) await this.press(overview);
    await this.board('back to the tiles');
    await this.page.waitForTimeout(SETTLE_MS);
  }

  /** A case that breaks off goes back to the tiles, not on to `next`. */
  private async watch(id: string, next: string, begin: Locator): Promise<void> {
    this.news(`${id}:`);
    await this.press(begin);
    await this.until(`${id} begins`, ({ scene }) => scene === id, 15_000);
    const began = Date.now();
    const { scene } = await this.until(
      `${id} is shown`,
      ({ scene }) => scene !== id,
      SHOWN_TIMEOUT_MS
    );
    if (scene !== next) throw new Stuck(`${id} broke off, scene ${scene}`);
    const shownSeconds = (Date.now() - began) / 1000;
    this.cases.push({ id, shownSeconds, tasks: [] });
    this.news(`  shown in ${shownSeconds.toFixed(1)} s`);
  }

  private async ownTry(id: string, answer: Answer): Promise<void> {
    const scene = id + OWN_TRY;
    const before = (await look(this.page)).tasksDone;
    const { coach } = await this.until(
      `the own try of ${id}`,
      (screen) =>
        screen.scene === scene &&
        (screen.coach?.phase === 'doing' || screen.coach?.phase === 'done'),
      CARD_TIMEOUT_MS
    );
    const names = coach?.tasks ?? [];
    const report = this.cases.at(-1);
    for (const [at, name] of names.entries()) {
      const isOver = ({ tasksDone }: Screen) => tasksDone - before > at;
      await this.page.waitForTimeout(SETTLE_MS);
      if (isOver(await look(this.page))) {
        const what = 'it was done before the viewer did anything';
        await this.find(`${scene} "${name}"`, what);
        continue;
      }
      const began = Date.now();
      const by = await this.doTask(`${scene} "${name}"`, answer, isOver);
      const seconds = (Date.now() - began) / 1000;
      report?.tasks.push({ name, by, seconds });
      this.news(`  "${name}" by ${by} in ${seconds.toFixed(1)} s`);
    }

    const done = await this.until(
      `the end of ${scene}`,
      (screen) => screen.coach?.phase === 'done',
      CARD_TIMEOUT_MS
    );
    if (report) report.result = done.coach?.ask;
    this.news(`  done: ${done.coach?.ask}`);
    await this.picture(`${scene}-done`);
  }

  /** Asks for the hint until its ring is on, as a viewer does. */
  private async askWhere(where: string): Promise<void> {
    for (let asked = 0; asked < MOST_HINT_PRESSES; asked += 1) {
      const { coach } = await look(this.page);
      if (coach?.ring) break;
      await this.press(this.button('demo.learnHint'));
      await this.page.waitForTimeout(SETTLE_MS / 2);
    }
    const { coach, window } = await look(this.page);
    if (!coach?.ring) {
      await this.find(where, `the hint's place is not on screen`);
    } else if (!isInside(coach.ring, window)) {
      await this.find(where, `the hint's place is partly outside the window`);
    }
    await this.picture(where);
  }

  private async doTask(
    where: string,
    answer: Answer,
    isOver: (screen: Screen) => boolean
  ): Promise<TaskReport['by']> {
    await this.askWhere(where);
    const help = this.button('demo.learnDoIt');
    const helps = this.options.by === 'figure' && (await help.isVisible());
    if (helps && (await this.letFigure(where, help, isOver))) return 'figure';
    await this.byHand(where, answer, isOver);
    return 'hand';
  }

  /** The figure does it; false when it could not. */
  private async letFigure(
    where: string,
    help: Locator,
    isOver: (screen: Screen) => boolean
  ): Promise<boolean> {
    await this.press(help);
    const phase = ({ coach }: Screen) => coach?.phase;
    await this.until(
      `${where}: the figure begins`,
      (screen) => isOver(screen) || phase(screen) === 'helping',
      PRESS_TIMEOUT_MS
    );
    await this.until(
      `${where}: the figure does it`,
      (screen) => isOver(screen) || phase(screen) !== 'helping',
      TASK_TIMEOUT_MS
    );
    await this.page.waitForTimeout(SETTLE_MS / 2);
    if (isOver(await look(this.page))) return true;
    await this.find(where, 'the figure could not do it');
    return false;
  }

  /** Follows one hint after the other until the task is over. */
  private async byHand(
    where: string,
    answer: Answer,
    isOver: (screen: Screen) => boolean
  ): Promise<void> {
    for (let move = 0; move < MOST_MOVES; move += 1) {
      const screen = await this.until(
        `${where}: a hint to follow`,
        (now) => isOver(now) || now.coach?.ring !== undefined,
        PRESS_TIMEOUT_MS
      );
      const { coach } = screen;
      if (isOver(screen) || !coach) return;
      await this.follow(coach, answer);
      const next = (later: Screen) =>
        isOver(later) ||
        (later.coach !== undefined && later.coach.beside !== coach.beside);
      await this.until(`${where}: "${coach.beside}"`, next, ANSWER_TIMEOUT_MS);
      await this.page.waitForTimeout(SETTLE_MS / 2);
    }
    const over = isOver(await look(this.page));
    if (!over) throw new Stuck(`${where}: its hints do not lead to its end`);
  }

  private async follow(coach: Coach, answer: Answer): Promise<void> {
    if (!coach.ring) return;
    const did = await followHint(this.page, {
      ring: coach.ring,
      hint: coach.beside ?? '',
      ask: coach.ask,
    });
    // A decision's hint shows what to read; the answer is the viewer's.
    const decision = this.page.locator(`[data-request-part="${answer}"]`);
    if (did === 'look' && (await decision.isVisible())) {
      await this.press(decision);
    }
  }

  /** Ends the tutorial with its own button. */
  async stop(): Promise<void> {
    await this.press(this.button('demo.agentStop', CONTROLS));
    await this.page
      .locator('[data-demo-show-layer]')
      .waitFor({ state: 'detached', timeout: CARD_TIMEOUT_MS });
    await waitForQuiet(this.page);
    await this.page.waitForTimeout(AFTERMATH_MS);
    await this.picture('stopped');
  }
}

/** The page's day begins in the morning, as in the story, and goes on. */
function beginDayAt(start: number): void {
  const ahead = start - Date.now();
  window.Date = new Proxy(Date, {
    construct: (real, given, derived) =>
      Reflect.construct(
        real,
        given.length > 0 ? given : [real.now() + ahead],
        derived
      ),
    get: (real, key, self) =>
      key === 'now' ? () => real.now() + ahead : Reflect.get(real, key, self),
  });
}

async function play(options: PlayOptions): Promise<boolean> {
  const { show, url, locale, size, by, out } = options;
  if (out) mkdirSync(out, { recursive: true });
  const browser = await loadPlaywright().chromium.launch({ args: WEBGL_ARGS });
  try {
    const { context, collector } = await openDemoContext(browser, {
      baseUrl: url,
      viewport: 'desktop',
      locale,
    });
    await context.addInitScript(beginDayAt, Date.parse(START_DATE));
    const page = await context.newPage();
    await page.setViewportSize(size);
    const params: [string, string][] = [['demo-tour-mode', 'lernen']];
    const address = showPageUrl({ url, show, locale, params });
    await page.goto(address, { waitUntil: 'commit' });

    const player = new TutorialPlayer(page, options);
    const overview = await player.overview();
    const wanted = options.cases ?? overview.cases;
    const unknown = wanted.filter((id) => !overview.cases.includes(id));
    if (unknown.length > 0) {
      throw new Error(`no case ${unknown.join()}: ${overview.cases.join()}`);
    }
    const before = await rememberWorld(page);
    try {
      await player.playCases(wanted);
      await player.stop();
    } catch (error) {
      await player.find('the tutorial', reasonOf(error));
    }
    for (const change of await changesSince(page, before)) {
      await player.find('the data afterwards', change);
    }

    const { pageErrors, externalRequests, consoleErrors } = collector;
    for (const error of pageErrors) await player.find('the page', error);
    for (const request of externalRequests) {
      await player.find('the page', `asked for ${request}`);
    }
    const { findings, cases } = player;
    const report = {
      ...{ show, url, locale, by, size },
      overviewSeconds: overview.seconds,
      ...{ cases, findings, consoleErrors },
    };
    const json = JSON.stringify(report, null, 2);
    if (out) await Bun.write(join(out, 'report.json'), json);
    console.log(json);
    return findings.length === 0;
  } finally {
    await browser.close();
  }
}

if (import.meta.main) {
  const good = await play(readOptions(process.argv.slice(2)));
  if (!good) process.exit(1);
}
