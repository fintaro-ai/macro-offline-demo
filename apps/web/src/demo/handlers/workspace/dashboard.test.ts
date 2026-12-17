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

type Page = {
  programm: string | null;
  versionen: number;
  werkzeuge: string[];
  vorschlaege: string[];
};

it('starts a person with their role’s dashboard', async () => {
  const { status, body } = await call<Page>('GET', '/dashboard/page');
  expect(status).toBe(200);
  expect(body.programm).toMatch(/^root = Dashboard\(/);
  expect(body.versionen).toBe(0);
  expect(body.werkzeuge).toContain('termine_heute');
});

it('starts a sales employee with the model-built sales dashboard', async () => {
  const sales = DEMO_PEOPLE.find((p) => p.key === 'sophie')!;
  store.setSession({ signedIn: true, userId: sales.userId });
  const { body } = await call<Page>('GET', '/dashboard/page');
  expect(body.programm).toContain('Übersicht Vertrieb');
  // Its own tiles count as their blocks: nothing it shows is offered again
  expect(body.vorschlaege).toEqual([
    'Volumen je Kunde',
    'Pipeline-Anteile',
    'Service-Tickets',
    'Wissenssuche',
  ]);
});

it('changes by a sentence, saves versions and undoes', async () => {
  const { body: start } = await call<Page>('GET', '/dashboard/page');
  const { body: change } = await call<{ programm: string; antwort: string }>(
    'POST',
    '/dashboard/bauen',
    { modus: 'aendern', programm: start.programm, wunsch: 'Termine nach oben' }
  );
  expect(change.antwort).toContain('ganz oben');
  expect(change.programm).toMatch(/Dashboard\("[^"]*", \[b_termine,/);

  const saved = await call('PUT', '/dashboard', {
    programm: change.programm,
    anlass: 'Termine nach oben',
  });
  expect(saved.status).toBe(200);
  expect((await call<Page>('GET', '/dashboard/page')).body.versionen).toBe(1);

  const broken = await call('PUT', '/dashboard', {
    programm: 'root = Karte()',
  });
  expect(broken.status).toBe(400);

  const undone = await call<{ programm: string }>('DELETE', '/dashboard');
  expect(undone.body.programm).toBe(start.programm);
});

it('builds a new dashboard from wishes and clears it for the welcome page', async () => {
  const { body } = await call<{ programm: string }>(
    'POST',
    '/dashboard/bauen',
    {
      modus: 'neu',
      wuensche: ['b_aufgaben'],
      freitext: 'meine Termine bitte',
    }
  );
  expect(body.programm).toContain('b_aufgaben = Liste(');
  expect(body.programm).toContain('b_termine = Liste(');

  await call('DELETE', '/dashboard?alles=1');
  expect((await call<Page>('GET', '/dashboard/page')).body.programm).toBeNull();
});

it('keeps the old dashboard when building anew, so undo brings it back', async () => {
  const { body: alt } = await call<Page>('GET', '/dashboard/page');
  await call('DELETE', '/dashboard?alles=1');
  const leer = (await call<Page>('GET', '/dashboard/page')).body;
  expect(leer.programm).toBeNull();
  expect(leer.versionen).toBe(1);

  const { body: neu } = await call<{ programm: string }>(
    'POST',
    '/dashboard/bauen',
    { modus: 'neu', wuensche: ['b_aufgaben'], freitext: '' }
  );
  await call('PUT', '/dashboard', {
    programm: neu.programm,
    anlass: 'Onboarding',
  });
  const undone = await call<{ programm: string }>('DELETE', '/dashboard');
  expect(undone.body.programm).toBe(alt.programm);
});

it('adds a suggested block by its id', async () => {
  const { body: start } = await call<Page>('GET', '/dashboard/page');
  const { body } = await call<{ programm: string; antwort: string }>(
    'POST',
    '/dashboard/bauen',
    { modus: 'hinzufuegen', programm: start.programm, id: 'b_risiken' }
  );
  expect(body.programm).toContain('b_risiken = Liste(');
  expect(body.antwort).toBe('„Risiken“ hinzugefügt.');
});

it('serves the welcome page its templates and wishes', async () => {
  const { body } = await call<{
    chips: { id: string }[];
    abteilungStart: string;
    abteilungen: unknown[];
  }>('GET', '/dashboard/welcome');
  expect(body.chips.length).toBeGreaterThan(3);
  expect(body.abteilungen).toHaveLength(6);
  expect(body.abteilungStart).toBe('gf');
});
