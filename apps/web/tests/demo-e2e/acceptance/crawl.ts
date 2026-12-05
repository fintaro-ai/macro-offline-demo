/**
 * The interaction crawl: on every page, click every visible, enabled button,
 * tab, switch, menu item and in-demo link once, in document order, and the
 * items of each menu or dialog a click opens. After each click the page must
 * not have thrown, logged an error, sent a request outside or left a demo
 * request unanswered, and whatever opened must close again (Escape, its close
 * button, a click outside). Controls whose click changes nothing are listed.
 *
 * Each page starts from a freshly seeded world. The app-wide navigation is
 * crawled once per run and a view's own sidebar once per view, not again on
 * every page that shows them.
 */
import { join } from 'node:path';
import type { DemoIssue } from '../../../src/demo/scripts/smoke';
import { EVERY_PAGE_KINDS, type PageTarget, planPages } from './bindings';
import {
  Checkpoint,
  type Combo,
  comboName,
  isCrash,
  log,
  Session,
  type StepIssues,
} from './harness';
import { readWorld } from './pages';
import { readRouteTable } from './route-table';

export type ControlOutcome =
  /** The click changed the page, opened something or navigated. */
  | 'acted'
  /** Nothing changed: no request, no new content, no state, no navigation. */
  | 'nothing'
  /** The click could not be delivered (covered, moved away, detached). */
  | 'unclickable'
  /** The click broke something: see `problems`. */
  | 'failed';

export type ControlResult = {
  label: string;
  role: string;
  /** `chrome` (app navigation), `aside` (the view's sidebar), `main`, `overlay`. */
  region: string;
  /** The control that opened the menu or dialog this one is in. */
  within?: string;
  outcome: ControlOutcome;
  effect?: string;
  problems?: string[];
};

export type CrawlPage = {
  key: string;
  route: string;
  kind: string;
  controls: ControlResult[];
  clicked: number;
  failed: number;
  nothing: number;
  /** Stopped at the per-page click limit with controls left. */
  truncated: boolean;
  issues: StepIssues;
  ms: number;
};

export type CrawlReport = Combo & {
  suite: 'crawl';
  pages: CrawlPage[];
  restarts: number;
  ms: number;
};

export type CrawlOptions = {
  baseUrl: string;
  outDir: string;
  resume: boolean;
  /** With `resume`: crawl the pages that had a failing control again. */
  retryFailed: boolean;
  slow: number;
  /** Detail pages crawled per kind (views, settings tabs and studio sections: all). */
  maxPerKind: number;
  only?: RegExp;
  /** Clicks per page. */
  limit: number;
};

/**
 * Time one page may take. Slow controls (each covered one waits for its
 * click) would otherwise hold a page for minutes; what is left is reported
 * as truncated, like the controls past the click limit.
 */
const PAGE_BUDGET_MS = 100_000;

/**
 * Controls the crawl leaves alone, with the reason. Everything else is
 * clicked, destructive actions included: each page starts from a fresh world.
 */
export const CRAWL_SKIP: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /^(demo-?daten zurücksetzen|reset demo data)$/i,
    reason: 'reseeds and reloads the app; the reset journey covers it',
  },
];

type Control = {
  /** Stable across re-renders: role, label and position among equals. */
  signature: string;
  label: string;
  role: string;
  region: string;
  /** Index among the candidates right now, to click it. */
  index: number;
};

type Fingerprint = {
  hash: string;
  route: string;
  overlays: number;
  elements: number;
  answered: number;
  mark: boolean;
  signedIn: boolean;
  locale: string;
};

const CANDIDATES =
  'button, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"], a[href], summary';

const OVERLAYS =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-popper-positioner], [data-kb-top-layer]';

/** Lists the clickable controls now on screen (runs in the page). */
function listControlsInPage(args: {
  candidates: string;
  overlays: string;
  origin: string;
}): Control[] {
  const controls: Control[] = [];
  const counts = new Map<string, number>();
  const elements = [...document.querySelectorAll(args.candidates)];
  elements.forEach((element, index) => {
    const html = element as HTMLElement;
    if (html.closest('[data-demo-shell]')) return;
    if (
      !html.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })
    )
      return;
    const box = html.getBoundingClientRect();
    if (box.width < 4 || box.height < 4) return;
    if (
      (html as HTMLButtonElement).disabled ||
      html.getAttribute('aria-disabled') === 'true' ||
      html.hasAttribute('data-disabled') ||
      html.closest('[inert]')
    )
      return;
    // A control inside another control is that control's label.
    const outer = html.parentElement?.closest(args.candidates);
    if (
      outer &&
      outer !== html &&
      html.tagName !== 'BUTTON' &&
      html.tagName !== 'A'
    )
      return;
    if (html.tagName === 'A') {
      const href = html.getAttribute('href') ?? '';
      const leaves =
        /^(mailto:|tel:|sms:)/i.test(href) ||
        (/^[a-z][a-z0-9+.-]*:\/\//i.test(href) &&
          !href.startsWith(args.origin));
      if (leaves) return;
    }
    const role =
      html.getAttribute('role') ??
      (html.tagName === 'A'
        ? 'link'
        : html.tagName === 'SUMMARY'
          ? 'summary'
          : 'button');
    const label = (
      html.getAttribute('aria-label') ||
      html.innerText ||
      html.getAttribute('title') ||
      html.getAttribute('data-testid') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 70);
    const region = html.closest(args.overlays)
      ? 'overlay'
      : html.closest('[data-view-shell-aside]')
        ? 'aside'
        : html.closest('[data-split-pane], [data-split-container], main')
          ? 'main'
          : 'chrome';
    const base = `${region}|${role}|${label || `#${html.tagName.toLowerCase()}`}`;
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    controls.push({
      signature: count > 1 ? `${base}|${count}` : base,
      label: label || `(${html.tagName.toLowerCase()} without a name)`,
      role,
      region,
      index,
    });
  });
  return controls;
}

function fingerprintInPage(overlays: string): Fingerprint {
  type DemoWindow = {
    __MACRO_DEMO__?: {
      activity(): { answered: number };
      session?: { signedIn: boolean };
      locale: string;
    };
    __acceptanceMark?: boolean;
  };
  const demo = (window as unknown as DemoWindow).__MACRO_DEMO__;
  const text = document.body.innerText;
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  const states = [
    ...document.querySelectorAll(
      '[aria-pressed], [aria-checked], [aria-expanded], [aria-selected], [data-active], [open]'
    ),
  ]
    .map(
      (element) =>
        `${element.getAttribute('aria-pressed')}${element.getAttribute('aria-checked')}${element.getAttribute('aria-expanded')}${element.getAttribute('aria-selected')}${element.hasAttribute('open')}`
    )
    .join('');
  let stateHash = 0;
  for (let index = 0; index < states.length; index += 1) {
    stateHash = (stateHash * 31 + states.charCodeAt(index)) | 0;
  }
  return {
    hash: `${text.length}:${hash}:${stateHash}:${document.documentElement.className.length}:${document.documentElement.getAttributeNames().join(',').length}`,
    route: location.hash,
    overlays: document.querySelectorAll(overlays).length,
    elements: document.getElementsByTagName('*').length,
    answered: demo?.activity().answered ?? 0,
    mark: (window as unknown as DemoWindow).__acceptanceMark === true,
    signedIn: demo?.session?.signedIn ?? false,
    locale: demo?.locale ?? '',
  };
}

function describeEffect(
  before: Fingerprint,
  after: Fingerprint
): string | undefined {
  if (!after.mark) return 'reloaded the app';
  if (after.route !== before.route)
    return `navigated to ${after.route.replace(/^#/, '') || '/'}`;
  if (after.overlays > before.overlays) return 'opened a menu or dialog';
  if (after.overlays < before.overlays) return 'closed a menu or dialog';
  if (after.hash !== before.hash) return 'changed the page';
  if (after.answered !== before.answered) return 'sent a request';
  if (Math.abs(after.elements - before.elements) > 0) return 'changed the page';
  return undefined;
}

class PageCrawl {
  readonly results: ControlResult[] = [];
  private readonly done = new Set<string>();
  private clicks = 0;
  /** Times the page was opened anew to free a covered control. */
  private reopened = 0;
  private readonly deadline: number;
  truncated = false;

  constructor(
    private readonly session: Session,
    private readonly target: PageTarget,
    private readonly options: CrawlOptions,
    /** Signatures already crawled on earlier pages (`chrome`, `aside`). */
    private readonly shared: Set<string>
  ) {
    this.deadline = Date.now() + PAGE_BUDGET_MS * session.slow;
  }

  private get spent(): boolean {
    return this.clicks >= this.options.limit || Date.now() > this.deadline;
  }

  private get page() {
    return this.session.page;
  }

  private sharedKey(control: Control): string | undefined {
    if (control.region === 'chrome') return control.signature;
    if (control.region === 'aside') {
      const view = this.target.route.split('/')[1] ?? '';
      return `${view}::${control.signature}`;
    }
    return undefined;
  }

  private async controls(): Promise<Control[]> {
    return this.page.evaluate(listControlsInPage, {
      candidates: CANDIDATES,
      overlays: OVERLAYS,
      origin: new URL(this.options.baseUrl).origin,
    });
  }

  private async fingerprint(): Promise<Fingerprint> {
    return this.page.evaluate(fingerprintInPage, OVERLAYS);
  }

  /** Opens the page under test on a fresh world. */
  async openFresh(): Promise<void> {
    await this.session.open(this.target.route, { reset: true });
    await this.page.evaluate(() => {
      (window as unknown as { __acceptanceMark: boolean }).__acceptanceMark =
        true;
    });
    await this.session.settle(300, 8_000);
    // Lazy views arrive a moment after the route settles.
    await this.page.waitForTimeout(400);
    await this.session.settle(300, 6_000);
    await this.session.mark();
  }

  /** Brings the page under test back after a click navigated away. */
  private async comeBack(after: Fingerprint): Promise<void> {
    if (
      !after.mark ||
      !after.signedIn ||
      after.locale !== this.session.options.locale
    ) {
      await this.openFresh();
      return;
    }
    await this.session.go(this.target.route, 250);
  }

  /** Closes whatever is open above `baseline`; false when it will not close. */
  private async closeOverlays(baseline: number): Promise<boolean> {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const open = await this.page.evaluate(
        (selector) => document.querySelectorAll(selector).length,
        OVERLAYS
      );
      if (open <= baseline) return true;
      if (attempt < 2) {
        await this.page.keyboard.press('Escape').catch(() => undefined);
      } else if (attempt === 2) {
        const close = this.page
          .locator(OVERLAYS)
          .last()
          .getByRole('button', {
            name: /^(close|schließen|cancel|abbrechen|done|fertig|dismiss|ausblenden|ok)$/i,
          })
          .first();
        if (await close.isVisible().catch(() => false)) {
          await close.click({ timeout: 1_500 }).catch(() => undefined);
        }
      } else {
        await this.page.mouse.click(2, 2).catch(() => undefined);
      }
      await this.page.waitForTimeout(120);
    }
    const open = await this.page.evaluate(
      (selector) => document.querySelectorAll(selector).length,
      OVERLAYS
    );
    return open <= baseline;
  }

  private skipReason(control: Control): string | undefined {
    return CRAWL_SKIP.find((entry) => entry.pattern.test(control.label))
      ?.reason;
  }

  /**
   * Clicks one control and records what happened. Returns the state after
   * the click, before anything it opened is closed.
   */
  private async click(
    control: Control,
    within: string | undefined
  ): Promise<{
    before: Fingerprint;
    after: Fingerprint;
    result: ControlResult;
  }> {
    const before = await this.fingerprint();
    await this.session.mark();
    const result: ControlResult = {
      label: control.label,
      role: control.role,
      region: control.region,
      within,
      outcome: 'acted',
    };
    this.clicks += 1;
    try {
      await this.page
        .locator(CANDIDATES)
        .nth(control.index)
        .click({ timeout: 1_500 * this.session.slow, noWaitAfter: true });
    } catch (error) {
      if (isCrash(error)) throw error;
      // A click that was not delivered does not use up the page's clicks.
      this.clicks -= 1;
      const lines = (
        error instanceof Error ? error.message : String(error)
      ).split('\n');
      const covered = lines.find((line) =>
        /intercepts pointer events/.test(line)
      );
      result.outcome = 'unclickable';
      result.effect = (covered ?? lines[0] ?? '')
        .replace(/^\s*-\s*/, '')
        .slice(0, 160);
      return { before, after: before, result };
    }
    await this.page.waitForTimeout(120);
    await this.page
      .waitForFunction(
        () => window.__MACRO_DEMO__?.isReady === true,
        undefined,
        {
          timeout: 20_000 * this.session.slow,
        }
      )
      .catch(() => undefined);
    await this.session.settle(200, 4_000);
    const after = await this.fingerprint();
    const effect = describeEffect(before, after);
    const issues = await this.session.issues();
    const problems = [
      ...issues.pageErrors.map((error) => `page error: ${error}`),
      ...issues.consoleErrors.map((error) => `console: ${error.slice(0, 200)}`),
      ...issues.externalRequests.map(
        (request) => `external request: ${request}`
      ),
      ...issues.unhandled
        // Leaving the demo is blocked on purpose (a toast says so).
        .filter((issue: DemoIssue) => issue.kind !== 'blocked-navigation')
        .map(
          (issue: DemoIssue) =>
            `unanswered ${issue.kind}: ${issue.method} ${issue.key}`
        ),
    ];
    const blocked = issues.unhandled.some(
      (issue: DemoIssue) => issue.kind === 'blocked-navigation'
    );
    result.effect = blocked
      ? 'leaves the demo (blocked, with a notice)'
      : effect;
    if (problems.length) {
      result.outcome = 'failed';
      result.problems = problems;
    } else if (!effect && !blocked) {
      result.outcome = 'nothing';
    }
    return { before, after, result };
  }

  /**
   * Clicks a control of the page itself. When the click cannot be delivered,
   * something an earlier click left behind may cover the page (a popover or
   * an edit mode that is no dialog): it is closed, or the page opened anew,
   * and the click made once more.
   */
  private async clickOnPage(control: Control): Promise<{
    before: Fingerprint;
    after: Fingerprint;
    result: ControlResult;
  }> {
    let outcome = await this.click(control, undefined);
    for (const recover of ['close', 'fresh'] as const) {
      if (outcome.result.outcome !== 'unclickable') break;
      if (recover === 'close') {
        await this.page.keyboard.press('Escape').catch(() => undefined);
        await this.page.waitForTimeout(150);
      } else {
        if (this.reopened >= 3) break;
        this.reopened += 1;
        await this.openFresh();
      }
      const again = (await this.controls()).find(
        (candidate) => candidate.signature === control.signature
      );
      if (!again) break;
      outcome = await this.click(again, undefined);
    }
    return outcome;
  }

  /** Crawls the items of the menu or dialog `opener` opened. */
  private async crawlOverlay(opener: Control, baseline: number): Promise<void> {
    const inside = (await this.controls()).filter(
      (control) => control.region === 'overlay'
    );
    const items = inside
      .filter(
        (control) => !this.done.has(`${opener.signature}>>${control.signature}`)
      )
      .slice(0, 12);
    for (const item of items) {
      if (this.spent) {
        this.truncated = true;
        return;
      }
      const key = `${opener.signature}>>${item.signature}`;
      this.done.add(key);
      const reason = this.skipReason(item);
      if (reason) continue;

      // The overlay closes on most clicks: open it again for the next item.
      let current = (await this.controls()).find(
        (control) => control.signature === item.signature
      );
      if (!current) {
        const again = (await this.controls()).find(
          (control) => control.signature === opener.signature
        );
        if (!again) return;
        await this.page
          .locator(CANDIDATES)
          .nth(again.index)
          .click({ timeout: 1_500 * this.session.slow, noWaitAfter: true })
          .catch(() => undefined);
        await this.page.waitForTimeout(150);
        current = (await this.controls()).find(
          (control) => control.signature === item.signature
        );
        if (!current) continue;
      }
      const { after, result } = await this.click(current, opener.label);
      this.results.push(result);
      if (!(await this.closeOverlays(baseline))) {
        result.outcome = 'failed';
        result.problems = [
          ...(result.problems ?? []),
          'what it opened cannot be closed (Escape, close button, click outside)',
        ];
        await this.openFresh();
        return;
      }
      if (
        !after.mark ||
        !after.signedIn ||
        after.locale !== this.session.options.locale ||
        after.route.split('?')[0] !== `#${this.target.route.split('?')[0]}`
      ) {
        await this.comeBack(after);
      }
    }
  }

  async run(): Promise<void> {
    await this.openFresh();
    for (;;) {
      if (this.spent) {
        this.truncated = (await this.controls()).some(
          (control) => !this.done.has(control.signature)
        );
        return;
      }
      const control = (await this.controls()).find((candidate) => {
        if (candidate.region === 'overlay') return false;
        if (this.done.has(candidate.signature)) return false;
        const shared = this.sharedKey(candidate);
        return !(shared && this.shared.has(shared));
      });
      if (!control) return;
      this.done.add(control.signature);
      const shared = this.sharedKey(control);
      if (shared) this.shared.add(shared);
      if (this.skipReason(control)) continue;

      const { before, after, result } = await this.clickOnPage(control);
      this.results.push(result);

      if (after.mark && after.overlays > before.overlays) {
        await this.crawlOverlay(control, before.overlays);
      }
      if (!(await this.closeOverlays(before.overlays).catch(() => false))) {
        result.outcome = 'failed';
        result.problems = [
          ...(result.problems ?? []),
          'what it opened cannot be closed (Escape, close button, click outside)',
        ];
        await this.openFresh();
        continue;
      }
      const now = await this.fingerprint();
      if (
        !now.mark ||
        !now.signedIn ||
        now.locale !== this.session.options.locale ||
        now.route.split('?')[0] !== `#${this.target.route.split('?')[0]}`
      ) {
        await this.comeBack(now);
      }
    }
  }
}

function crawlTargets(
  targets: PageTarget[],
  options: CrawlOptions
): PageTarget[] {
  const counts = new Map<string, number>();
  return targets.filter((target) => {
    if (target.check !== 'content' || target.start) return false;
    if (options.only && !options.only.test(target.route)) return false;
    if (EVERY_PAGE_KINDS.has(target.kind)) return true;
    const count = (counts.get(target.kind) ?? 0) + 1;
    counts.set(target.kind, count);
    return count <= options.maxPerKind;
  });
}

export async function runCrawl(
  combo: Combo,
  options: CrawlOptions
): Promise<CrawlReport> {
  const started = Date.now();
  const session = new Session({
    ...combo,
    baseUrl: options.baseUrl,
    outDir: options.outDir,
    slow: options.slow,
  });
  session.onStart = async (current) => {
    current.page.on('dialog', (dialog) => {
      dialog.dismiss().catch(() => undefined);
    });
    // "Copy …" actions write to the clipboard, which a headless browser
    // refuses unless the page was given the permission a visitor's click has.
    await current.page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: new URL(options.baseUrl).origin,
      });
  };
  const checkpoint = new Checkpoint<CrawlPage>(
    join(options.outDir, `crawl-${comboName(combo)}.jsonl`),
    options.resume,
    options.retryFailed ? (item) => item.failed > 0 : undefined
  );
  const shared = new Set<string>();
  try {
    await session.start();
    const world = await readWorld(session);
    const plan = planPages(readRouteTable(), world, combo);
    const targets = crawlTargets(plan.targets, options);
    log(combo, `crawl: ${targets.length} pages`);

    let index = 0;
    for (const target of targets) {
      index += 1;
      if (checkpoint.get(target.route)) continue;
      const pageStarted = Date.now();
      let crawl = new PageCrawl(session, target, options, shared);
      let aborted: string | undefined;
      // What a crawl that did not finish had clicked.
      let partial: ControlResult[] = [];
      try {
        await session.run(
          () => crawl.run(),
          async () => {
            // A crashed browser loses the page's progress: start it over.
            partial = crawl.results;
            crawl = new PageCrawl(session, target, options, shared);
          },
          3,
          3 * PAGE_BUDGET_MS
        );
      } catch (error) {
        aborted =
          error instanceof Error ? error.message.split('\n')[0] : String(error);
        await session.start().catch(() => undefined);
      }
      const controls = crawl.results.length ? crawl.results : partial;
      if (aborted) {
        controls.push({
          label: '(crawl)',
          role: 'suite',
          region: 'main',
          outcome: 'failed',
          problems: [`the crawl of this page aborted: ${aborted}`],
        });
      }
      const result: CrawlPage = {
        key: target.route,
        route: target.route,
        kind: target.kind,
        controls,
        clicked: controls.filter((control) => control.outcome !== 'unclickable')
          .length,
        failed: controls.filter((control) => control.outcome === 'failed')
          .length,
        nothing: controls.filter((control) => control.outcome === 'nothing')
          .length,
        truncated: crawl.truncated,
        issues: {
          externalRequests: [],
          unhandled: [],
          consoleErrors: [],
          pageErrors: [],
        },
        ms: Date.now() - pageStarted,
      };
      checkpoint.add(result);
      log(
        combo,
        `crawl ${index}/${targets.length} ${target.route}: ${result.clicked} clicked, ${result.failed} failed, ${result.nothing} without effect${result.truncated ? ', truncated' : ''} (${result.ms} ms)`
      );
    }
    const wanted = new Set(targets.map((target) => target.route));
    return {
      ...combo,
      suite: 'crawl',
      pages: checkpoint.all().filter((page) => wanted.has(page.route)),
      restarts: session.restarts,
      ms: Date.now() - started,
    };
  } finally {
    await session.close();
  }
}
