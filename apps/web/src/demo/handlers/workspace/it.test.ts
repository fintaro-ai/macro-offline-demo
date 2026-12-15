import { beforeAll, beforeEach, expect, it } from 'vitest';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { DEMO_PEOPLE, DEMO_VIEWER } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { memoryPersistence } from '../../store/persistence';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';
import { loadWorkspaceAreas } from '.';
import { PAPERCLIP_KEY } from './lib/paperclip/demo';
import { updateJson } from './lib/store';

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(failures.filter(({ module }) => /workspace/.test(module))).toEqual(
      []
    );
  }
  // The areas load only while the shell is on (`loadParts`); here always
  await loadWorkspaceAreas();
}, 120_000);

const MAX = DEMO_PEOPLE.find((p) => p.key === 'max')!;

beforeEach(async () => {
  const store = new DemoStore('de');
  const world = seedWorld('de', new Date());
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    // A fresh world per test: the shared test localStorage would carry saves over
    persistence: memoryPersistence(),
    hooks: [],
  });
  store.setSession({ signedIn: true, userId: MAX.userId });
  setDemoStore(store);
});

async function call<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; body: T }> {
  const response = await handleDemoRequest(
    new Request(`https://demo.invalid/dss/workspace${path}`, {
      method,
      headers:
        body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );
  return { status: response.status, body: (await response.json()) as T };
}

type Overview = {
  firma: { name: string } | null;
  agenten: { id: string; role: string; status: string }[];
  freigaben: { id: string; status: string; type: string }[];
  dashboard: { runActivity: unknown[] } | null;
};

it('refuses every IT route to someone outside the IT', async () => {
  await call('POST', '/switch', { userId: DEMO_VIEWER.key });
  for (const path of [
    '/it/page/overview',
    '/it/page/ceo',
    '/it/page/team',
    '/it/page/approvals',
    '/it/page/rights',
    '/it/page/setup',
    '/it/ceo',
    '/it/rechte',
    '/it/bestellung',
  ]) {
    expect((await call('GET', path)).status).toBe(403);
  }
  expect((await call('POST', '/it/ceo', { text: 'Status?' })).status).toBe(403);
});

it('shows the IT its digital team and lets it decide an approval', async () => {
  const before = await call<Overview>('GET', '/it/page/overview');
  expect(before.status).toBe(200);
  expect(before.body.firma).not.toBeNull();
  expect(before.body.dashboard?.runActivity).toHaveLength(14);
  const pending = before.body.freigaben.find((f) => f.status === 'pending');
  expect(pending).toBeDefined();
  const decided = await call<{ status: string; decisionNote: string }>(
    'POST',
    '/it/freigaben',
    { id: pending!.id, aktion: 'reject', notiz: 'Nicht jetzt' }
  );
  expect(decided.status).toBe(200);
  expect(decided.body.status).toBe('rejected');
  expect(decided.body.decisionNote).toContain('Nicht jetzt');
});

it('lets the CEO agent hand out a task and request a new agent', async () => {
  const task = await call<{ von: string; aktionen?: { typ: string }[] }[]>(
    'POST',
    '/it/ceo',
    { text: 'Erstelle bis Freitag einen Statusbericht zu Nordlicht.' }
  );
  expect(task.status).toBe(200);
  expect(task.body.map((m) => m.von)).toEqual(['mensch', 'ceo']);
  const history = await call<unknown[]>('GET', '/it/ceo');
  expect(history.body).toHaveLength(2);
});

it('pauses an agent and changes its budget', async () => {
  const team = await call<{ agenten: { id: string; status: string }[] }>(
    'GET',
    '/it/page/team'
  );
  const agent = team.body.agenten[0]!;
  expect(
    (await call('POST', '/it/agent', { id: agent.id, pause: true })).status
  ).toBe(200);
  await call('POST', '/it/agent', { id: agent.id, budgetEuro: 123 });
  const after = await call<{
    agenten: { id: string; status: string; budgetMonthlyCents: number }[];
  }>('GET', '/it/page/team');
  const changed = after.body.agenten.find((a) => a.id === agent.id)!;
  expect(changed.status).toBe('paused');
  expect(changed.budgetMonthlyCents).toBe(12300);
});

it('orders the server and moves the order on', async () => {
  // The demo starts with a finished order; start from an empty workspace.
  expect((await call('POST', '/demo/reset', {})).status).toBe(200);
  const ordered = await call<{
    bestellung: { status: string; nummer: string };
  }>('POST', '/it/bestellung', {
    firma: 'Alpenblick',
    groesse: 100,
    datenGb: 1000,
    agentenBudget: 100,
  });
  expect(ordered.body.bestellung.status).toBe('bestellt');
  expect(ordered.body.bestellung.nummer).toMatch(/^[A-Z0-9]+-\d{4}-\d{4}$/);
  const next = await call<{ bestellung: { status: string } }>(
    'POST',
    '/it/bestellung',
    { weiter: true }
  );
  expect(next.body.bestellung.status).toBe('vorbereitet');
  const calc = await call<{ summeEinmalig: number; summeMonatlich: number }>(
    'GET',
    '/it/kalkulation?groesse=100&datenGb=1000&budget=100'
  );
  expect(calc.body.summeEinmalig).toBe(20500);
  expect(calc.body.summeMonatlich).toBe(440);
});

it('keeps the IT in the IT group when rights are saved', async () => {
  const page = await call<{
    stand: { personen: Record<string, { rechtegruppen: string[] }> };
    ich: string;
  }>('GET', '/it/page/rights');
  expect(page.body.ich).toBe('max');
  const stand = structuredClone(page.body.stand);
  stand.personen.max!.rechtegruppen = ['mitarbeitende'];
  const refused = await call('PUT', '/it/rechte', stand);
  expect(refused.status).toBe(400);
});

it('does not request a purchasing agent twice while one waits for approval', async () => {
  const pendingPurchasing = async () =>
    (
      await call<{
        freigaben: {
          type: string;
          status: string;
          payload: { title?: string };
        }[];
      }>('GET', '/it/page/overview')
    ).body.freigaben.filter(
      (f) =>
        f.type === 'hire_agent' &&
        f.status === 'pending' &&
        /einkauf/i.test(f.payload.title ?? '')
    ).length;
  // The demo starts with one purchasing agent waiting for approval
  expect(await pendingPurchasing()).toBe(1);

  const reply = await call('POST', '/it/ceo', {
    text: 'Wir brauchen jemanden für den Einkauf.',
  });
  expect(reply.status).toBe(200);
  expect(await pendingPurchasing()).toBe(1);
});

it('shows the people chosen as approvers in the setup on the team page', async () => {
  const team = await call<{ freigeber: { id: string; name: string }[] }>(
    'GET',
    '/it/page/team'
  );
  expect(team.body.freigeber).toEqual([
    expect.objectContaining({ id: 'max', name: MAX.name }),
  ]);
});

it('names the IT as approvers for a team set up before approvers were kept', async () => {
  updateJson<{ freigeber?: string[] }>(PAPERCLIP_KEY, {}, (state) => {
    delete state.freigeber;
    return state;
  });
  const team = await call<{ freigeber: { id: string }[] }>(
    'GET',
    '/it/page/team'
  );
  expect(team.body.freigeber.map((f) => f.id)).toEqual(['max']);
});
