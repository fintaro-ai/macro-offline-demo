/**
 * End-to-end check of the demo's tasks, projects, databases, forms, reviews
 * and activity screens, on a desktop and a phone, in German and English.
 *
 *   bun tests/demo-e2e/tasks-projects-databases.spec.ts http://localhost:3005/ \
 *     [--out=<screenshot dir>] [--json=<report file>] \
 *     [--viewport=desktop|phone] [--locale=de|en] [--max-clicks=<n>]
 *
 * Without --viewport/--locale it runs all four combinations. Each run resets
 * the demo, visits every route of the domain (Tasks with its saved views,
 * Projects and a project's overview, tasks and time, a task, Time, Reviews
 * and a pull request, Activity, the three databases, a survey, a sign-up
 * form's respond page), checks that the screen shows content, then clicks
 * every visible button, tab and menu item in the screen's pane that does not
 * leave the demo (Escape closes what opened; a click that navigated returns
 * to the route). It also runs the main write flows once per run: a task's
 * status, a database cell, a form response, a project rename. Fails on page
 * errors, requests that left the page, the domain's unhandled demo requests,
 * or a route without content.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import {
  type DemoViewport,
  demoUrl,
  loadPlaywright,
  openDemoContext,
  visitRoute,
  waitForDemo,
  waitForQuiet,
} from '../../src/demo/scripts/smoke';

type Locale = 'de' | 'en';
type Step = { name: string; ok: boolean; detail?: string; ms: number };
type Issue = { kind: string; method: string; key: string; count: number; detail?: string };

type RunReport = {
  viewport: DemoViewport;
  locale: Locale;
  steps: Step[];
  clicks: number;
  externalRequests: string[];
  pageErrors: string[];
  domainUnhandled: Issue[];
  screenshots: string[];
};

/** Unhandled entries that belong to this domain. */
const DOMAIN_ISSUE =
  /\/databases|\/forms|\/github_pull_requests|\/foreign_entity|create_task|duplicates|short_id|branch_name|\/documents\/slug|github_prs|similarity_search|task_templates|\/import\/|slack\/imports|\/properties\/|saved_views|collab_surfaces|database-query|chat\/completions|propertyDefinitions|propertyOptions|tagSets|savedView|activity|databaseViewRows|timeTracking|timeSummary|nitiative|taskDependencyStates|setEntityProperty|setTaskProperty|EntityPropertyOptions|deleteEntityProperty|PropertyDefinition|PropertyOption|TagSet|promoteTag|mergeTag|logTime|TimeEntry|Timer|initiativeFilter|databaseRowFilter|foreignEntityFilter|githubPullRequestFilter|documentFilter/i;

/** Buttons whose click leaves the demo, signs out or deletes for good. */
const SKIP_LABEL =
  /abmelden|sign out|log out|endgültig|permanently|löschen|delete|entfernen|remove|papierkorb|trash|github\.example|öffnen in github|open in github|download|herunterladen|drucken|print|kopieren|copy/i;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

type Ids = Record<string, string | undefined>;

async function domainIds(page: Page): Promise<Ids> {
  return page.evaluate(() => {
    const store = window.__MACRO_DEMO__!.store;
    const find = (table: string, match: (row: Record<string, unknown>) => boolean) =>
      (store.table(table).list() as Record<string, unknown>[]).find(match)?.id as string | undefined;
    const named = (needle: RegExp) => (row: Record<string, unknown>) => needle.test(String(row.name));
    return {
      iso: find('tpd_initiatives', named(/27001/)),
      release: find('tpd_initiatives', named(/4\.3/)),
      task: find('tpd_tasks', named(/Donautal.*120/)),
      bewerbungen: find('tpd_databases', named(/^(Bewerbungen|Applications)$/)),
      lieferanten: find('tpd_databases', named(/^(Lieferanten|Suppliers)$/)),
      checkliste: find('tpd_databases', named(/^Release/)),
      survey: find('tpd_forms', named(/Q4/)),
      signup: find('tpd_forms', named(/2026 –/)),
      pr: find('tpd_github_prs', (row) => row.number === 1842),
    };
  });
}

function routesFor(ids: Ids): { name: string; route: string }[] {
  return [
    { name: 'tasks', route: '/tasks' },
    { name: 'projects', route: '/tasks/projects' },
    { name: 'project-overview', route: `/tasks/projects/${ids.iso}/overview` },
    { name: 'project-tasks', route: `/tasks/projects/${ids.release}/tasks` },
    { name: 'project-time', route: `/tasks/projects/${ids.release}/time` },
    { name: 'task', route: `/tasks/${ids.task}` },
    { name: 'time-week', route: '/tasks/time/week' },
    { name: 'time-team', route: '/tasks/time/team' },
    { name: 'reviews', route: '/reviews' },
    { name: 'pull-request', route: `/reviews/pr/${ids.pr}` },
    { name: 'activity', route: '/activity' },
    { name: 'db-bewerbungen', route: `/database/${ids.bewerbungen}` },
    { name: 'db-lieferanten', route: `/database/${ids.lieferanten}` },
    { name: 'db-checkliste', route: `/database/${ids.checkliste}` },
    { name: 'form-survey', route: `/form/${ids.survey}` },
    { name: 'form-respond', route: `/form/${ids.signup}/respond` },
  ];
}

async function issuesOf(page: Page): Promise<Issue[]> {
  return page.evaluate(() => (window.__MACRO_DEMO__?.unhandled ?? []).map((issue) => ({ ...issue })));
}

/** Text of the pane the route shows (the active split), else the body. */
async function paneText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const panes = [...document.querySelectorAll<HTMLElement>('[data-split-pane], main')];
    const visible = panes.filter((pane) => pane.offsetWidth > 0 && pane.offsetHeight > 0);
    return (visible.at(-1) ?? document.body).innerText.trim();
  });
}

async function waitForContent(page: Page, timeoutMs = 90_000): Promise<number> {
  const end = Date.now() + timeoutMs;
  let length = 0;
  while (Date.now() < end) {
    length = (await paneText(page).catch(() => '')).length;
    const loading = await page
      .locator('[aria-busy="true"], .animate-pulse, [data-skeleton]')
      .count()
      .catch(() => 0);
    if (length > 40 && loading === 0) return length;
    await page.waitForTimeout(500);
  }
  return length;
}

/** Clicks every visible control of the current pane that keeps the demo open. */
async function clickEverything(page: Page, route: string, maxClicks: number): Promise<{ clicks: number; failures: string[] }> {
  const failures: string[] = [];
  let clicks = 0;
  const selector = 'button:visible, [role="tab"]:visible, [role="menuitem"]:visible';
  const seen = new Set<string>();
  for (let index = 0; index < maxClicks; index += 1) {
    const controls = page.locator(selector);
    const count = await controls.count();
    let target: { label: string; nth: number } | undefined;
    for (let nth = 0; nth < count; nth += 1) {
      const control = controls.nth(nth);
      const label =
        ((await control.getAttribute('aria-label').catch(() => null)) ??
          (await control.innerText().catch(() => '')))
          .trim()
          .slice(0, 60);
      const box = await control.boundingBox().catch(() => null);
      const key = `${label}@${box ? Math.round(box.x / 20) : -1},${box ? Math.round(box.y / 20) : -1}`;
      if (!box || seen.has(key) || SKIP_LABEL.test(label)) continue;
      if (await control.isDisabled().catch(() => true)) continue;
      seen.add(key);
      target = { label, nth };
      break;
    }
    if (!target) break;
    try {
      await controls.nth(target.nth).click({ timeout: 2_000 });
      clicks += 1;
      await page.waitForTimeout(250);
      await page.keyboard.press('Escape').catch(() => undefined);
      await page.keyboard.press('Escape').catch(() => undefined);
    } catch (error) {
      // A control covered by an overlay or gone after a re-render is skipped.
      if (!String(error).includes('Timeout')) failures.push(`${target.label}: ${String(error).slice(0, 120)}`);
    }
    const hash = await page.evaluate(() => location.hash);
    if (hash !== `#${route}`) await visitRoute(page, route, 400, 15_000);
  }
  return { clicks, failures };
}

/** The domain's main writes, through the demo's own endpoints and the UI's reads. */
async function mainFlows(page: Page, ids: Ids): Promise<Step[]> {
  const steps: Step[] = [];
  const step = async (name: string, run: () => Promise<boolean | string>) => {
    const started = Date.now();
    try {
      const result = await run();
      steps.push({ name, ok: result === true, detail: result === true ? undefined : String(result), ms: Date.now() - started });
    } catch (error) {
      steps.push({ name, ok: false, detail: String(error).slice(0, 300), ms: Date.now() - started });
    }
  };
  const graphql = (operationName: string, query: string, variables: Record<string, unknown>) =>
    page.evaluate(
      async ({ operationName, query, variables }) => {
        const response = await fetch('https://demo.invalid/dss/items/soup/graphql', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ operationName, query, variables }),
        });
        return response.json();
      },
      { operationName, query, variables }
    );
  await step('task status → completed', async () => {
    const result = await graphql(
      'SetEntityProperty',
      'mutation SetEntityProperty($input: SetEntityPropertyInput!) { setEntityProperty(input: $input) { id value { __typename ... on GraphqlSelectOptionPropertyValue { optionIds } } } }',
      { input: { entityType: 'DOCUMENT', entityId: ids.task, propertyDefinitionId: '00000001-0000-0000-0000-000000000002', value: { selectOption: '00000001-0000-0000-0002-000000000004' } } }
    );
    const read = await graphql(
      'TaskCompleted',
      'query TaskCompleted($input: SoupEntityInput!) { user { id soupEntity(input: $input) { ... on GraphqlSoupDocument { subType { ... on GraphqlTaskSubType { isCompleted } } } } } }',
      { input: { entityType: 'DOCUMENT', entityId: ids.task } }
    );
    return result.errors ? JSON.stringify(result.errors) : read.data?.user?.soupEntity?.subType?.isCompleted === true || 'not completed';
  });
  await step('project rename', async () => {
    const result = await graphql(
      'UpdateInitiative',
      'mutation UpdateInitiative($initiativeId: ID!, $input: UpdateInitiativeInput!) { updateInitiative(initiativeId: $initiativeId, input: $input) { id displayName } }',
      { initiativeId: ids.iso, input: { name: 'ISO/IEC 27001 & NIS2 (E2E)' } }
    );
    return result.data?.updateInitiative?.displayName === 'ISO/IEC 27001 & NIS2 (E2E)' || JSON.stringify(result.errors ?? result);
  });
  await step('database cell write', async () =>
    page.evaluate(async (databaseId) => {
      const detail = await (await fetch(`https://demo.invalid/dss/databases/${databaseId}`)).json();
      const table = detail.tables[0];
      const column = table.columns[0].column.id;
      const response = await fetch(`https://demo.invalid/dss/databases/${databaseId}/ops`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ops: [{ kind: 'rows', table: table.table.id, change: { kind: 'insert', rows: [[{ column, value: { type: 'text', value: 'E2E-Lieferant GmbH' } }]] } }] }),
      });
      const after = await (await fetch(`https://demo.invalid/dss/databases/${databaseId}`)).json();
      return response.ok && after.tables[0].table.version > table.table.version ? true : `ops ${response.status}`;
    }, ids.lieferanten)
  );
  await step('form response', async () =>
    page.evaluate(async (formId) => {
      const detail = await (await fetch(`https://demo.invalid/dss/forms/${formId}`)).json();
      const answers = detail.sections
        .flatMap((section: { questions: { id: string; kind: { type: string }; options: { id: string }[] }[] }) => section.questions)
        .map((question: { id: string; kind: { type: string }; options: { id: string }[] }) => ({
          question: question.id,
          value: question.options.length ? { type: 'options', value: [{ id: question.options[0]!.id }] } : { type: 'text', value: 'E2E' },
        }));
      const before = (await (await fetch(`https://demo.invalid/dss/forms/${formId}/responses/summary`)).json()).submitted;
      const response = await fetch(`https://demo.invalid/dss/forms/${formId}/responses`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers }) });
      const after = (await (await fetch(`https://demo.invalid/dss/forms/${formId}/responses/summary`)).json()).submitted;
      return response.ok && after === before + 1 ? true : `submit ${response.status}`;
    }, ids.signup)
  );
  return steps;
}

async function run(browser: Browser, baseUrl: string, viewport: DemoViewport, locale: Locale, outDir: string, maxClicks: number): Promise<RunReport> {
  const { context, collector } = await openDemoContext(browser, { baseUrl, viewport, locale });
  // The dev server's HMR socket would reload the page on any edit; keep it silent.
  await context.routeWebSocket((url) => new URL(url).host === new URL(baseUrl).host, () => {});
  // Under a dev server, edits stamp re-transformed modules (`?t=`), and a
  // chunk loaded later would import a second copy of a shared module (a
  // context): strip the stamps so every import resolves to one instance.
  const origin = new URL(baseUrl).origin;
  await context.route(
    (url) => url.origin === origin && /^\/(src|@fs|@id|node_modules|packages)\//.test(url.pathname),
    async (route) => {
      const response = await route.fetch().catch(() => undefined);
      if (!response) return route.abort();
      if (!/javascript|typescript/.test(response.headers()['content-type'] ?? '')) return route.fulfill({ response });
      const body = (await response.text()).replace(/\?t=\d{10,}&/g, '?').replace(/[?&]t=\d{10,}/g, '');
      return route.fulfill({ response, body });
    }
  );
  const page = await context.newPage();
  const report: RunReport = { viewport, locale, steps: [], clicks: 0, externalRequests: [], pageErrors: [], domainUnhandled: [], screenshots: [] };
  try {
    await page.goto(demoUrl({ baseUrl, locale, reset: true }, '/tasks'), { waitUntil: 'commit', timeout: 600_000 });
    await waitForDemo(page, 600, 600_000);
    const ids = await domainIds(page);
    for (const { name, route } of routesFor(ids)) {
      const started = Date.now();
      const errors = collector.pageErrors.length;
      await visitRoute(page, route, 600, 60_000);
      const length = await waitForContent(page);
      const file = join(outDir, `${viewport}-${locale}-${name}.png`);
      await page.screenshot({ path: file }).catch(() => undefined);
      report.screenshots.push(file);
      const clicked = await clickEverything(page, route, maxClicks);
      report.clicks += clicked.clicks;
      await waitForQuiet(page, 400, 15_000);
      const thrown = collector.pageErrors.slice(errors);
      const ok = length > 40 && thrown.length === 0 && clicked.failures.length === 0;
      report.steps.push({
        name: `${name}: content and ${clicked.clicks} clicks`,
        ok,
        detail: ok ? undefined : JSON.stringify({ length, thrown, failures: clicked.failures }).slice(0, 600),
        ms: Date.now() - started,
      });
    }
    await visitRoute(page, '/tasks', 600, 60_000);
    report.steps.push(...(await mainFlows(page, ids)));
  } finally {
    report.externalRequests = [...collector.externalRequests];
    report.pageErrors = [...collector.pageErrors];
    report.domainUnhandled = (await issuesOf(page).catch(() => [])).filter(
      (issue) => issue.kind !== 'external' && DOMAIN_ISSUE.test(`${issue.key} ${issue.detail ?? ''}`)
    );
    await context.close();
  }
  return report;
}

async function main(): Promise<void> {
  const baseUrl = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (!baseUrl) {
    console.error('usage: bun tests/demo-e2e/tasks-projects-databases.spec.ts <demo URL> [options]');
    process.exit(2);
  }
  const outDir = resolve(argument('out') ?? 'demo-e2e-tasks');
  mkdirSync(outDir, { recursive: true });
  const viewports: DemoViewport[] = argument('viewport') ? [argument('viewport') as DemoViewport] : ['desktop', 'phone'];
  const locales: Locale[] = argument('locale') ? [argument('locale') as Locale] : ['de', 'en'];
  const maxClicks = Number(argument('max-clicks') ?? 40);
  const browser = await loadPlaywright().chromium.launch();
  const runs: RunReport[] = [];
  try {
    for (const viewport of viewports) {
      for (const locale of locales) runs.push(await run(browser, baseUrl, viewport, locale, outDir, maxClicks));
    }
  } finally {
    await browser.close();
  }
  const failed = runs.some(
    (report) =>
      report.steps.some((step) => !step.ok) ||
      report.externalRequests.length > 0 ||
      report.pageErrors.length > 0 ||
      report.domainUnhandled.length > 0
  );
  const json = JSON.stringify({ baseUrl, ok: !failed, runs }, null, 2);
  const target = argument('json');
  if (target) writeFileSync(resolve(target), `${json}\n`);
  console.log(json);
  if (failed) process.exit(1);
}

if (import.meta.main) await main();
