/**
 * The page matrix: every page of the plan (`bindings.ts`), per locale and
 * device. A page passes when it shows real content (what the world says it
 * holds, no failure view, no skeleton left), threw nothing, logged no error,
 * sent nothing outside the page, left no demo request unanswered and, in
 * German, shows no English interface text outside the allow-list.
 */
import { join } from 'node:path';
import type { DemoIssue } from '../../../src/demo/scripts/smoke';
import {
  type PageTarget,
  type Plan,
  planPages,
  readWorldInPage,
  type WorldSnapshot,
} from './bindings';
import {
  Checkpoint,
  type Combo,
  comboName,
  HangError,
  log,
  Session,
  type StepIssues,
} from './harness';
import { type EnglishFinding, failureTexts, findEnglish } from './i18n-check';
import { readRouteTable } from './route-table';

/** Why a page failed; one page can fail for several reasons. */
export type PageFailure =
  | 'page-error'
  | 'console-error'
  | 'external-request'
  | 'unhandled-request'
  | 'failure-view'
  | 'not-found-view'
  | 'skeleton'
  | 'missing-content'
  | 'empty'
  | 'redirected'
  | 'english-text'
  | 'not-settled'
  | 'hung'
  | 'expected-not-found';

export type PageResult = {
  key: string;
  route: string;
  routeName: string;
  kind: string;
  check: PageTarget['check'];
  note?: string;
  finalRoute: string;
  ms: number;
  failures: PageFailure[];
  /** Details behind the failures, one line each. */
  details: string[];
  issues: StepIssues;
  english: EnglishFinding[];
  screenshot?: string;
};

export type PagesReport = Combo & {
  suite: 'pages';
  pages: PageResult[];
  skipped: Plan['skipped'];
  unbound: string[];
  restarts: number;
  ms: number;
};

export type PagesOptions = {
  baseUrl: string;
  outDir: string;
  resume: boolean;
  slow: number;
  maxPerKind?: number;
  /** Only routes matching this. */
  only?: RegExp;
  brandName: string;
  /** Screenshot every page, not only failing ones. */
  screenshots: boolean;
};

/** What one look at the page finds (runs in the page). */
type Snapshot = {
  texts: string[];
  body: string;
  mainLength: number;
  skeletons: number;
  dialogs: number;
};

function snapshotInPage(): Snapshot {
  const seen = new Set<string>();
  const texts: string[] = [];
  const add = (value: string | null | undefined) => {
    const text = (value ?? '').replace(/\s+/g, ' ').trim();
    if (text.length < 2 || text.length > 400 || seen.has(text)) return;
    seen.add(text);
    texts.push(text);
  };
  const shown = (element: Element | null): boolean => {
    if (!element) return false;
    if (element.closest('[data-demo-shell], script, style, noscript, template'))
      return false;
    return (
      (element as HTMLElement).checkVisibility?.({
        checkOpacity: true,
        checkVisibilityCSS: true,
      }) ?? true
    );
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let bodyText = '';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue ?? '';
    if (!value.trim()) continue;
    const parent = node.parentElement;
    if (!shown(parent)) continue;
    // What a person wrote (editors, message bodies) is content, not interface.
    const authored = parent?.closest(
      '[contenteditable="true"], [data-lexical-editor], .ProseMirror, textarea'
    );
    bodyText += ` ${value}`;
    if (!authored && texts.length < 4000) add(value);
  }
  for (const element of document.querySelectorAll(
    '[placeholder], [aria-label], [title], img[alt]'
  )) {
    if (texts.length >= 4000) break;
    if (!shown(element)) continue;
    add(element.getAttribute('placeholder'));
    add(element.getAttribute('aria-label'));
    add(element.getAttribute('title'));
    add(element.getAttribute('alt'));
  }
  const skeletons = [
    ...document.querySelectorAll(
      '.skeleton-shimmer, [data-skeleton], [aria-busy="true"]'
    ),
  ].filter((element) => {
    if (!shown(element)) return false;
    const box = element.getBoundingClientRect();
    return (
      box.width > 0 &&
      box.height > 0 &&
      box.bottom > 0 &&
      box.top < window.innerHeight &&
      box.right > 0 &&
      box.left < window.innerWidth
    );
  }).length;
  const main =
    document.querySelector('[data-split-pane], main, [role="main"]') ??
    document.body;
  return {
    texts,
    body: bodyText.replace(/\s+/g, ' '),
    mainLength: ((main as HTMLElement).innerText ?? '').replace(/\s+/g, ' ')
      .length,
    skeletons,
    dialogs: document.querySelectorAll(
      '[role="dialog"]:not([aria-hidden="true"]), [role="alertdialog"]'
    ).length,
  };
}

const FAILURE_TEXTS = failureTexts();
const NOT_FOUND_TEXT =
  "Whoops! It doesn't look like a file exists at this link.";

function hashPath(route: string): string {
  return route.split('?')[0]?.replace(/\/+$/, '') || '/';
}

function expectationMet(target: PageTarget, snapshot: Snapshot): boolean {
  if (!target.expectAny?.length) return true;
  return target.expectAny.some((expected) => snapshot.body.includes(expected));
}

async function look(session: Session): Promise<Snapshot> {
  return session.page.evaluate(snapshotInPage);
}

/**
 * Closes what the previous page left open (a phone shows Settings as a sheet
 * over the app, and the sheet outlives the route change).
 */
async function closeLeftovers(session: Session): Promise<void> {
  const overlays = '[role="dialog"], [role="alertdialog"], [role="menu"]';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const open = await session.page.evaluate(
      (selector) => document.querySelectorAll(selector).length,
      overlays
    );
    if (!open) return;
    if (attempt < 2) {
      await session.page.keyboard.press('Escape');
    } else {
      await session.page
        .locator(overlays)
        .last()
        .getByRole('button', { name: /schließen|close/i })
        .first()
        .click({ timeout: 1_500 })
        .catch(() => undefined);
    }
    await session.page.waitForTimeout(150);
  }
}

/** Visits one page and judges it. */
async function checkPage(
  session: Session,
  target: PageTarget,
  options: PagesOptions
): Promise<PageResult> {
  const started = Date.now();
  const failures = new Set<PageFailure>();
  const details: string[] = [];

  let settled: boolean;
  if (target.start) {
    await session.mark();
    settled = await session.open(target.route, { start: target.start });
  } else {
    await closeLeftovers(session);
    await session.mark();
    settled = await session.go(target.route);
  }

  // Lazy views and their queries arrive after the route change: look until
  // the page is whole, or a few seconds have passed.
  const deadline = Date.now() + 9_000 * session.slow;
  let snapshot = await look(session);
  for (;;) {
    const whole =
      snapshot.skeletons === 0 &&
      (target.check !== 'content' || expectationMet(target, snapshot)) &&
      (target.check !== 'not-found' || snapshot.body.includes(NOT_FOUND_TEXT));
    if (whole || Date.now() > deadline) break;
    await session.page.waitForTimeout(300);
    await session.settle(300, 4_000);
    snapshot = await look(session);
  }

  const finalRoute = await session.route();
  const issues = await session.issues();

  if (!settled) {
    // Quiet never came; the checks below say whether that mattered.
    details.push('the page never went quiet (requests kept running)');
  }
  if (issues.pageErrors.length) {
    failures.add('page-error');
    details.push(...issues.pageErrors.map((error) => `page error: ${error}`));
  }
  if (issues.consoleErrors.length) {
    failures.add('console-error');
    details.push(
      ...issues.consoleErrors
        .slice(0, 5)
        .map((error) => `console: ${error.slice(0, 200)}`)
    );
  }
  if (issues.externalRequests.length) {
    failures.add('external-request');
    details.push(
      ...issues.externalRequests
        .slice(0, 5)
        .map((request) => `external: ${request}`)
    );
  }
  if (issues.unhandled.length) {
    failures.add('unhandled-request');
    details.push(
      ...issues.unhandled.map(
        (issue: DemoIssue) =>
          `unhandled ${issue.kind}: ${issue.method} ${issue.key}`
      )
    );
  }

  const failureText = FAILURE_TEXTS.find((text) =>
    snapshot.body.includes(text)
  );
  if (target.check === 'not-found') {
    if (!snapshot.body.includes(NOT_FOUND_TEXT)) {
      failures.add('expected-not-found');
      details.push('an unknown path did not show the not-found view');
    }
  } else if (failureText === NOT_FOUND_TEXT) {
    if (target.check === 'content') {
      failures.add('not-found-view');
      details.push('the page shows the not-found view');
    }
  } else if (failureText) {
    failures.add('failure-view');
    details.push(`the page shows a failure: “${failureText}”`);
  }

  if (target.check === 'content') {
    if (snapshot.skeletons > 0) {
      failures.add('skeleton');
      details.push(
        `${snapshot.skeletons} loading placeholders never went away`
      );
    }
    if (!expectationMet(target, snapshot)) {
      failures.add('missing-content');
      details.push(
        `none of the expected texts is shown: ${(target.expectAny ?? [])
          .slice(0, 3)
          .map((text) => `“${text}”`)
          .join(', ')}`
      );
    }
    if (snapshot.body.length < 40) {
      failures.add('empty');
      details.push(
        `the page shows almost nothing (${snapshot.body.length} characters)`
      );
    }
    if (
      !target.mayRedirect &&
      hashPath(finalRoute) !== hashPath(target.route) &&
      !hashPath(finalRoute).startsWith(`${hashPath(target.route)}/`)
    ) {
      failures.add('redirected');
      details.push(`ended on ${finalRoute}`);
    }
  }

  const english =
    session.options.locale === 'de' && !target.anyLanguage
      ? findEnglish(snapshot.texts, options.brandName)
      : [];
  if (english.length) {
    failures.add('english-text');
    details.push(
      `${english.length} English texts, e.g. ${english
        .slice(0, 4)
        .map((finding) => `“${finding.text.slice(0, 60)}”`)
        .join(', ')}`
    );
  }

  const failed = failures.size > 0;
  const screenshot =
    failed || options.screenshots
      ? await session.screenshot(`${failed ? 'fail-' : ''}${target.route}`)
      : undefined;

  // A page of its own start leaves the session signed out or mid-onboarding.
  if (target.start) await session.open('/home', { start: 'signed-in' });

  return {
    key: target.route,
    route: target.route,
    routeName: target.routeName,
    kind: target.kind,
    check: target.check,
    note: target.note,
    finalRoute,
    ms: Date.now() - started,
    failures: [...failures],
    details,
    issues,
    english,
    screenshot,
  };
}

/** Reads the seeded world once, from a fresh demo. */
export async function readWorld(session: Session): Promise<WorldSnapshot> {
  return session.run(
    async () => {
      await session.open('/home', { reset: true });
      return session.page.evaluate(readWorldInPage);
    },
    async () => undefined
  );
}

export async function runPages(
  combo: Combo,
  options: PagesOptions
): Promise<PagesReport> {
  const started = Date.now();
  const session = new Session({
    ...combo,
    baseUrl: options.baseUrl,
    outDir: options.outDir,
    slow: options.slow,
  });
  const checkpoint = new Checkpoint<PageResult>(
    join(options.outDir, `pages-${comboName(combo)}.jsonl`),
    options.resume
  );
  try {
    await session.start();
    const world = await readWorld(session);
    const plan = planPages(readRouteTable(), world, {
      ...combo,
      maxPerKind: options.maxPerKind,
    });
    const targets = plan.targets.filter(
      (target) => !options.only || options.only.test(target.route)
    );
    log(
      combo,
      `pages: ${targets.length} to visit, ${plan.skipped.length} routes skipped, ${plan.unbound.length} unbound`
    );

    let index = 0;
    for (const target of targets) {
      index += 1;
      if (checkpoint.get(target.route)) continue;
      let result: PageResult;
      try {
        result = await session.run(
          () => checkPage(session, target, options),
          async () => {
            await session.open('/home');
          },
          4,
          60_000
        );
      } catch (error) {
        result = {
          key: target.route,
          route: target.route,
          routeName: target.routeName,
          kind: target.kind,
          check: target.check,
          finalRoute: '',
          ms: 0,
          failures: [error instanceof HangError ? 'hung' : 'not-settled'],
          details: [
            error instanceof HangError
              ? error.message
              : `the check itself failed: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`,
          ],
          issues: {
            externalRequests: [],
            unhandled: [],
            consoleErrors: [],
            pageErrors: [],
          },
          english: [],
        };
        if (!(error instanceof HangError)) {
          await session.start().catch(() => undefined);
          await session.open('/home').catch(() => undefined);
        }
      }
      checkpoint.add(result);
      if (result.failures.length || index % 25 === 0) {
        log(
          combo,
          `pages ${index}/${targets.length} ${result.route} ${result.failures.length ? `FAIL ${result.failures.join(',')}` : 'ok'} (${result.ms} ms)`
        );
      }
    }

    const wanted = new Set(targets.map((target) => target.route));
    return {
      ...combo,
      suite: 'pages',
      pages: checkpoint.all().filter((page) => wanted.has(page.route)),
      skipped: plan.skipped,
      unbound: plan.unbound,
      restarts: session.restarts,
      ms: Date.now() - started,
    };
  } finally {
    await session.close();
  }
}
