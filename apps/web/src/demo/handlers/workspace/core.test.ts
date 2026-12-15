import { beforeAll, beforeEach, expect, it } from 'vitest';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { DEMO_PEOPLE, DEMO_VIEWER } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { memoryPersistence } from '../../store/persistence';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';
import { loadWorkspaceAreas } from '.';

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

let store: DemoStore;

beforeEach(async () => {
  store = new DemoStore('de');
  const world = seedWorld('de', new Date());
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    // A fresh world per test: the shared test localStorage would carry saves over
    persistence: memoryPersistence(),
    hooks: [],
  });
  store.setSession({ signedIn: true, userId: DEMO_VIEWER.userId });
  setDemoStore(store);
});

const MAX = DEMO_PEOPLE.find((p) => p.key === 'max')!;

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

type Me = {
  persona: { id: string; rolle: string; abteilung: string; gruppen: string[] };
  startPage: string;
  screens: string[];
  istIT: boolean;
};

it('describes Lena as an employee of the management', async () => {
  const { status, body } = await call<Me>('GET', '/me');
  expect(status).toBe(200);
  expect(body.persona).toMatchObject({
    id: 'lena',
    rolle: 'mitarbeiter',
    abteilung: 'Geschäftsführung',
  });
  expect(body.persona.gruppen).toEqual(
    expect.arrayContaining(['gf', 'nordlicht', 'polarwerk', 'alle'])
  );
  expect(body.screens).toEqual([
    'communication',
    'dashboard',
    'brain',
    'sandbox',
    'cockpit',
    'workshop',
  ]);
  // The demo starts with every dashboard built
  expect(body.startPage).toBe('dashboard');
  expect(body.istIT).toBe(false);
});

it('switches to Max, the IT admin with every screen and level 2', async () => {
  const switched = await call<{ ok: boolean }>('POST', '/switch', {
    userId: MAX.userId,
  });
  expect(switched).toEqual({ status: 200, body: { ok: true } });
  expect(store.session.userId).toBe(MAX.userId);

  const { body } = await call<Me>('GET', '/me');
  expect(body.persona).toMatchObject({
    id: 'max',
    rolle: 'it-admin',
    abteilung: 'IT',
  });
  expect(body.persona.gruppen).toEqual(
    expect.arrayContaining(['it', 'vertrieb', 'nordlicht', 'alle'])
  );
  expect(body.screens).toEqual([
    'communication',
    'dashboard',
    'brain',
    'sandbox',
    'cockpit',
    'workshop',
    'delivery-notes',
  ]);
  expect(body.startPage).toBe('overview');
  expect(body.istIT).toBe(true);
});

it('refuses to switch to an unknown person', async () => {
  const { status } = await call('POST', '/switch', {
    userId: 'macro|nobody@x.example',
  });
  expect(status).toBe(404);
});

it('lists the demo people as personas', async () => {
  const { body } = await call<{ personas: { id: string; aktiv: boolean }[] }>(
    'GET',
    '/personas'
  );
  expect(body.personas.map((p) => p.id)).toContain('max');
  expect(body.personas.find((p) => p.aktiv)?.id).toBe('lena');
});

type TeamBar = {
  ich: string;
  mitglieder: { id: string }[];
  agenten: { name: string }[];
  firmaEingerichtet: boolean;
};

it('starts set up: the first read fills the digital team once', async () => {
  const team = await call<TeamBar>('GET', '/team');
  expect(team.body.ich).toBe('lena');
  expect(team.body.mitglieder.map((m) => m.id)).not.toContain('lena');
  expect(team.body.mitglieder[0]?.id).toBe('max');
  expect(team.body.firmaEingerichtet).toBe(true);
  expect(team.body.agenten.map((a) => a.name)).toEqual(
    expect.arrayContaining(['CEO-Agent', 'Buchhaltungs-Agent'])
  );
  expect(store.kv.get('workspace:bestellung')).toMatchObject({
    status: 'eingeladen',
  });

  // Filled once: a second read keeps the same team
  const ids = store.kv
    .get<{ agenten: { id: string }[] }>('workspace:paperclip-demo')
    ?.agenten.map((a) => a.id);
  await call('GET', '/insel');
  expect(
    store.kv
      .get<{ agenten: { id: string }[] }>('workspace:paperclip-demo')
      ?.agenten.map((a) => a.id)
  ).toEqual(ids);

  await call('POST', '/switch', { userId: MAX.userId });
  const itInsel = await call<{
    istIT: boolean;
    agenten: { name: string }[];
    wartet: { art: string }[];
  }>('GET', '/insel');
  expect(itInsel.body.istIT).toBe(true);
  expect(itInsel.body.agenten.map((a) => a.name)).toEqual(
    expect.arrayContaining(['CEO-Agent', 'IT-Helpdesk-Agent'])
  );
  expect(itInsel.body.wartet.map((w) => w.art)).toEqual(
    expect.arrayContaining(['paperclip', 'anfrage'])
  );
});

it('stays empty after a reset until the demo is filled again', async () => {
  // Only the IT may reset or fill the demo
  expect((await call('POST', '/demo/reset')).status).toBe(403);
  expect((await call('POST', '/demo/befuellen')).status).toBe(403);

  await call('POST', '/switch', { userId: MAX.userId });
  const reset = await call<{ ok: boolean; geloescht: number }>(
    'POST',
    '/demo/reset'
  );
  expect(reset.body.ok).toBe(true);
  expect(reset.body.geloescht).toBeGreaterThan(0);

  for (let i = 0; i < 2; i++) {
    const team = await call<TeamBar>('GET', '/team');
    expect(team.body).toMatchObject({ firmaEingerichtet: false, agenten: [] });
  }
  expect(store.kv.get('workspace:bestellung')).toBeUndefined();

  const filled = await call<{ ok: boolean; agenten: number }>(
    'POST',
    '/demo/befuellen'
  );
  expect(filled.body).toMatchObject({ ok: true, agenten: 12 });
  expect((await call<TeamBar>('GET', '/team')).body.firmaEingerichtet).toBe(
    true
  );
});

it('delegates from the island to the best-fitting agent of the team', async () => {
  const delegated = await call<{ ok: boolean; meldung: string }>(
    'POST',
    '/insel',
    {
      aktion: 'delegieren',
      ziel: 'assistent',
      text: 'Offene Posten über 30 Tage zusammenstellen',
    }
  );
  expect(delegated.body.ok).toBe(true);
  expect(delegated.body.meldung).toContain('Buchhaltungs-Agent');
});

it('runs a data tool the person may use and refuses one they may not', async () => {
  const pipeline = await call<{ rows: unknown[]; ziel: number }>(
    'POST',
    '/werkzeuge/pipeline'
  );
  expect(pipeline.status).toBe(200);
  expect(pipeline.body.rows).toHaveLength(4);

  // Faults and maintenance are for engineering and the IT only
  const stoerungen = await call<{ error: string }>(
    'POST',
    '/werkzeuge/stoerungen'
  );
  expect(stoerungen).toEqual({ status: 403, body: { error: 'Kein Zugriff' } });
});

it('answers 403 when a right is missing', async () => {
  // The IT takes the dashboard away from everyone but itself
  await call('POST', '/switch', { userId: MAX.userId });
  store.kv.set('workspace:rechte', {
    gruppen: [
      {
        id: 'mitarbeitende',
        name: '',
        beschreibung: '',
        rechte: ['screen:wissen'],
      },
    ],
    personen: {},
    freigeber: {},
    vierAugen: [],
    version: 2,
  });
  await call('POST', '/switch', { userId: DEMO_VIEWER.userId });

  const tool = await call<{ error: string }>('POST', '/werkzeuge/pipeline');
  expect(tool).toEqual({
    status: 403,
    body: { error: 'Das ist für Sie nicht freigeschaltet.' },
  });
  const delegate = await call('POST', '/team/delegieren', {
    agentId: 'x',
    text: 'y',
  });
  expect(delegate.status).toBe(403);
});

it('keeps settings from onboarding and starts with the chat when chosen', async () => {
  const saved = await call<{ ok: boolean; einstellungen: unknown }>(
    'PUT',
    '/arbeitsplatz',
    { abteilung: 'gf', arbeitsweise: 'chat' }
  );
  expect(saved.body).toEqual({
    ok: true,
    einstellungen: { abteilung: 'gf', arbeitsweise: 'chat' },
  });
  const { body } = await call<Me>('GET', '/me');
  expect(body.startPage).toBe('communication');
});

it('counts an agent working in its sandbox as working, in the island and the cockpit', async () => {
  const island = await call<{
    laufend: { agent: string } | null;
    agenten: { name: string; arbeitet: boolean }[];
  }>('GET', '/insel');
  expect(island.body.laufend).not.toBeNull();
  const running = island.body.agenten.find(
    (a) => a.name === island.body.laufend!.agent
  );
  expect(running?.arbeitet).toBe(true);

  const cockpit = await call<{
    agenten: { name: string; arbeitet: boolean }[];
  }>('GET', '/lage');
  expect(
    cockpit.body.agenten.find((a) => a.name === running!.name)?.arbeitet
  ).toBe(true);

  const team = await call<{ agenten: { name: string; arbeitet: boolean }[] }>(
    'GET',
    '/team'
  );
  expect(
    team.body.agenten.find((a) => a.name === running!.name)?.arbeitet
  ).toBe(true);
});

it('does not count a paused agent as working because its sandbox still plays', async () => {
  const island = await call<{ laufend: { agent: string } | null }>(
    'GET',
    '/insel'
  );
  const name = island.body.laufend!.agent;

  await call('POST', '/switch', { userId: MAX.userId });
  const itTeam = await call<{ agenten: { id: string; name: string }[] }>(
    'GET',
    '/it/page/team'
  );
  const agent = itTeam.body.agenten.find((a) => a.name === name)!;
  await call('POST', '/it/agent', { id: agent.id, pause: true });
  await call('POST', '/switch', { userId: DEMO_VIEWER.userId });

  const cockpit = await call<{
    agenten: { name: string; arbeitet: boolean }[];
  }>('GET', '/lage');
  expect(cockpit.body.agenten.find((a) => a.name === name)?.arbeitet).toBe(
    false
  );
});

it('lists only colleagues of the own department in the cockpit', async () => {
  const kollegenVon = async (key: string) => {
    const person = DEMO_PEOPLE.find((p) => p.key === key)!;
    await call('POST', '/switch', { userId: person.userId });
    const cockpit = await call<{ kollegen: { id: string }[] }>('GET', '/lage');
    expect(cockpit.status).toBe(200);
    return cockpit.body.kollegen.map((k) => k.id).sort();
  };

  // Nobody else works in sales: the cockpit does not fall back to everyone
  expect(await kollegenVon('sophie')).toEqual([]);
  expect(await kollegenVon('jonas')).toEqual(['tobias']);
});

it('offers only example questions whose answer the person may read', async () => {
  const beispieleVon = async (key: string) => {
    const person = DEMO_PEOPLE.find((p) => p.key === key)!;
    await call('POST', '/switch', { userId: person.userId });
    const page = await call<{ beispiele: string[] }>('GET', '/chat/seite');
    expect(page.status).toBe(200);
    return page.body.beispiele;
  };

  expect(await beispieleVon('katharina')).toEqual(['urlaub']);
  expect(await beispieleVon('sophie')).toEqual([
    'angebot',
    'nachlass',
    'urlaub',
  ]);
});
