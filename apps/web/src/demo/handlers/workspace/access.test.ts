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

async function switchTo(key: string) {
  expect((await call('POST', '/switch', { userId: key })).status).toBe(200);
}

it('refuses a room message from someone outside the room', async () => {
  const page = await call<{ agenten: { id: string }[] }>('GET', '/chat/seite');
  const agentId = page.body.agenten[0]?.id;
  expect(agentId).toBeDefined();
  const handed = await call<{ raum?: string }>('POST', '/team/delegieren', {
    agentId,
    text: 'Bitte die offenen Angebote zusammenfassen.',
  });
  expect(handed.status).toBe(200);
  expect(handed.body.raum).toBeDefined();

  await switchTo(DEMO_VIEWER.key);
  const refused = await call('POST', '/chat/raum', {
    id: handed.body.raum,
    text: 'Hallo',
  });
  expect(refused.status).toBe(403);
});

it('refuses a task for an agent that is not on the team', async () => {
  const refused = await call<{ error: string }>('POST', '/chat/raum', {
    id: 'new-agent:not-on-the-team',
    text: 'Bitte die offenen Angebote zusammenfassen.',
  });
  expect(refused.status).toBe(403);
  expect(refused.body.error).toBe(
    'Dieser Agent gehört nicht (mehr) zu deinem Team.'
  );
});

it('shows knowledge approvals only to people with the brain or the IT role', async () => {
  const rights = await call<{
    stand: { personen: Record<string, { rechtegruppen: string[] }> };
  }>('GET', '/it/page/rights');
  const stand = structuredClone(rights.body.stand);
  stand.personen.lukas!.rechtegruppen = ['manufaktur'];
  expect((await call('PUT', '/it/rechte', stand)).status).toBe(200);
  expect((await call('GET', '/freigaben/wissen')).status).toBe(200);

  await switchTo('lukas');
  expect((await call('GET', '/freigaben/wissen')).status).toBe(403);

  await switchTo('anna');
  expect((await call('GET', '/freigaben/wissen')).status).toBe(200);
});

it('lets someone else accept a workshop agent, never its builder', async () => {
  await switchTo('jonas');
  const saved = await call<{ eintrag: { id: string } }>('POST', '/manufaktur', {
    tun: 'speichern',
    art: 'skill',
    name: 'Angebotsprüfer',
    auftrag: 'Prüft neue Angebote auf fehlende Positionen und Rabatte.',
  });
  expect(saved.status).toBe(200);
  const id = saved.body.eintrag.id;
  expect(
    (await call('POST', '/manufaktur', { tun: 'probelauf', id })).status
  ).toBe(200);
  expect(
    (await call('POST', '/manufaktur', { tun: 'einreichen', id })).status
  ).toBe(200);

  const own = await call('POST', '/manufaktur', { tun: 'abnehmen', id });
  expect(own.status).toBe(403);

  await switchTo('lena');
  const accepted = await call<{ eintrag: { status: string } }>(
    'POST',
    '/manufaktur',
    { tun: 'abnehmen', id }
  );
  expect(accepted.status).toBe(200);
  expect(accepted.body.eintrag.status).toBe('abgenommen');
});
