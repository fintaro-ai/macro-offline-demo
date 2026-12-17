import type { ArtifactResponse } from '@service-storage/generated/schemas/artifactResponse';
import type { ArtifactVersionsResponse } from '@service-storage/generated/schemas/artifactVersionsResponse';
import type { ArtifactViewUrlResponse } from '@service-storage/generated/schemas/artifactViewUrlResponse';
import { beforeEach, expect, it } from 'vitest';
import { handleDemoRequest } from '../../../runtime/router';
import { DEMO_PEOPLE, DEMO_VIEWER } from '../../../seed/world';
import { setDemoStore } from '../../../store/current';
import { ids } from '../../../store/ids';
import {
  type DemoPersistence,
  memoryPersistence,
} from '../../../store/persistence';
import { DemoStore } from '../../../store/store';
import { AUTH_TABLES } from '../../auth/model';
import {
  documentAccess,
  documentsTable,
} from '../../storage-drive-projects/model';
import { TPD } from '../../tasks-projects-databases/model';
import type { TaskRow } from '../../tasks-projects-databases/tasks';
import { dashboardArtifact } from '../generate/artifacts/dashboard';
import './artifacts';

type TestTask = Pick<TaskRow, 'id' | 'name' | 'ownerId'>;
type Dashboard = {
  id: string;
  title: string;
  blocks: string[];
  version: number;
};
const DEFAULT_SETTINGS = { published: null, pinned: false };
const EXAMPLE = { title: 'Gastgarten', blocks: ['stornos', 'montage'] };
const OTHER = DEMO_PEOPLE.find((person) => person.key === 'sophie')!;
let store: DemoStore;
let persistence: DemoPersistence;

async function openWorld() {
  store = new DemoStore('de');
  await store.load({
    locale: 'de',
    version: 1,
    seed: (locale, now) => ({
      locale,
      version: 1,
      seededAt: now.toISOString(),
      session: { signedIn: true, userId: DEMO_VIEWER.userId },
      tables: {},
      kv: {},
    }),
    persistence,
    hooks: [],
  });
  setDemoStore(store);
}

beforeEach(async () => {
  persistence = memoryPersistence();
  await openWorld();
});

function request(path: string, body?: unknown, viewer?: string) {
  return handleDemoRequest(
    new Request(`https://demo.invalid/dss/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: viewer ? { 'x-dashboard-viewer': viewer } : undefined,
    })
  );
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await request(path, body);
  expect(response.status).toBe(200);
  return response.json();
}

it('persists a private Drive artifact and restores both the layout and published page after reload', async () => {
  const first = await call<Dashboard>('my-dashboards', EXAMPLE);
  const { id } = first;
  const path = `artifacts/${id}`;
  expect(first).toEqual({ ...EXAMPLE, id, version: 1 });
  const doc = documentsTable(store).get(id)!;
  expect(doc).toMatchObject({
    fileType: 'artifact',
    ownerId: DEMO_VIEWER.userId,
  });
  expect(documentAccess(store, doc, OTHER.userId)).toBeNull();
  const original = await call<ArtifactViewUrlResponse>(`${path}/view_url`, {});
  const updated = await call<Dashboard>('my-dashboards', {
    id,
    expectedVersion: 1,
    title: 'Vertrieb',
    blocks: ['pipeline'],
  });
  expect(updated.version).toBe(2);
  const latest = await call<ArtifactViewUrlResponse>(`${path}/view_url`, {});
  const pinned = await call<ArtifactViewUrlResponse>(`${path}/view_url`, {
    version: 1,
  });
  expect(pinned.url).toBe(original.url);
  expect(latest.url).not.toBe(original.url);
  expect(await (await fetch(latest.url)).text()).toBe(
    dashboardArtifact('de', 'Vertrieb', ['pipeline'], {}, undefined, {
      number: 2,
      previous: EXAMPLE.blocks,
    })
  );
  expect(
    (await request('my-dashboards', { ...EXAMPLE, id, expectedVersion: 1 }))
      .status
  ).toBe(409);
  expect(await call('my-dashboards')).toEqual({
    dashboards: [{ ...updated, ...DEFAULT_SETTINGS }],
  });

  await openWorld();
  const restored = await call<{ number: number }>(
    `${path}/versions/1/restore`,
    {}
  );
  expect(restored.number).toBe(3);
  await openWorld();
  expect(await call('my-dashboards')).toEqual({
    dashboards: [{ ...first, version: 3, ...DEFAULT_SETTINGS }],
  });
  const history = await call<ArtifactVersionsResponse>(`${path}/versions`);
  expect(history.versions.map((v) => v.number)).toEqual([3, 2, 1]);
  const current = await call<ArtifactResponse>(path);
  expect(current.current?.number).toBe(3);
  expect(current.name).toBe(first.title);
  const view = await call<ArtifactViewUrlResponse>(`${path}/view_url`, {});
  expect(view.version).toBe(3);
  expect(await (await fetch(view.url)).text()).toBe(
    dashboardArtifact('de', first.title, first.blocks, {}, undefined, {
      number: 1,
    })
  );
});

it('keeps pages of different documents apart and guards all routes after a user switch or deletion', async () => {
  const first = await call<Dashboard>('my-dashboards', EXAMPLE);
  const second = await call<Dashboard>('my-dashboards', {
    title: 'Bilanz',
    blocks: ['cashflow'],
  });
  const path = `artifacts/${first.id}`;
  const view = await call<ArtifactViewUrlResponse>(`${path}/view_url`, {});
  const other = await call<ArtifactViewUrlResponse>(
    `artifacts/${second.id}/view_url`,
    {}
  );
  expect(view.url).not.toBe(other.url);
  expect(await (await fetch(other.url)).text()).toBe(
    dashboardArtifact('de', second.title, second.blocks, {}, undefined, {
      number: 1,
    })
  );
  store.setSession({ signedIn: true, userId: OTHER.userId });
  expect(await call('my-dashboards')).toEqual({ dashboards: [] });
  expect((await request(path)).status).toBe(404);
  expect((await request(`${path}/versions`)).status).toBe(404);
  expect((await request(`${path}/versions/1`)).status).toBe(404);
  expect((await request(`${path}/view_url`, {})).status).toBe(404);
  expect((await request(`${path}/versions/1/restore`, {})).status).toBe(404);
  expect(
    (
      await request('my-dashboards', {
        ...EXAMPLE,
        id: first.id,
        expectedVersion: 1,
      })
    ).status
  ).toBe(404);
  store.setSession({ signedIn: false, userId: null });
  expect((await request('my-dashboards')).status).toBe(401);
  expect((await request('my-dashboards', EXAMPLE)).status).toBe(401);

  store.setSession({ signedIn: true, userId: DEMO_VIEWER.userId });
  documentsTable(store).update(first.id, {
    deletedAt: new Date().toISOString(),
  });
  expect(await call('my-dashboards')).toEqual({
    dashboards: [{ ...second, ...DEFAULT_SETTINGS }],
  });
  expect((await request(path)).status).toBe(404);
});

it('rejects invalid layouts and never overwrites a seeded document', async () => {
  for (const invalid of [
    { ...EXAMPLE, title: '  ' },
    { ...EXAMPLE, blocks: [] },
    { ...EXAMPLE, blocks: ['stornos', 'stornos'] },
    { ...EXAMPLE, blocks: ['unknown'] },
    { ...EXAMPLE, html: '<script>unsafe()</script>' },
    { ...EXAMPLE, id: ids.fresh() },
  ]) {
    expect((await request('my-dashboards', invalid)).status).toBe(400);
  }
  const id = ids.uuid('doc:management-cockpit');
  documentsTable(store).insert({
    id,
    fileType: 'artifact',
    name: 'Cockpit',
    ownerId: DEMO_VIEWER.userId,
    projectId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    deletedAt: null,
  });
  expect(
    (await request('my-dashboards', { ...EXAMPLE, id, expectedVersion: 1 }))
      .status
  ).toBe(404);
  expect((await call<ArtifactResponse>(`artifacts/${id}`)).name).toBe(
    'Cockpit'
  );
  expect(await call('my-dashboards')).toEqual({ dashboards: [] });
});

it('keeps the selected local release and home pin independent of saves and restores', async () => {
  const { id } = await call<Dashboard>('my-dashboards', EXAMPLE);
  const path = `my-dashboards/${id}`;
  expect(await call(path)).toMatchObject({ ...DEFAULT_SETTINGS, version: 1 });
  const second = await call<Dashboard>('my-dashboards', {
    id,
    expectedVersion: 1,
    title: 'Filialen',
    blocks: ['montage'],
  });
  const published = { slug: 'filialen-2026', version: 1, audience: 'team' };
  expect(
    await call(`${path}/settings`, { expectedVersion: 2, published })
  ).toEqual({
    published,
    pinned: false,
  });
  expect(
    await call(`${path}/settings`, { expectedVersion: 2, pinned: true })
  ).toEqual({
    published,
    pinned: true,
  });
  await openWorld();
  expect(await call('my-dashboards')).toEqual({
    dashboards: [{ ...second, published, pinned: true }],
  });
  expect(await call(`${path}/revisions/1`)).toEqual({
    html: dashboardArtifact(
      'de',
      EXAMPLE.title,
      EXAMPLE.blocks,
      {},
      undefined,
      { number: 1 }
    ),
  });
  expect(await call(`${path}/revisions/2`)).toEqual({
    html: dashboardArtifact('de', second.title, second.blocks, {}, undefined, {
      number: 2,
      previous: EXAMPLE.blocks,
    }),
  });
  await call('my-dashboards', {
    id,
    expectedVersion: 2,
    title: 'Vertrieb',
    blocks: ['pipeline'],
  });
  await call(`artifacts/${id}/versions/2/restore`, {});
  expect(await call(path)).toMatchObject({
    id,
    title: second.title,
    version: 4,
    versions: [
      { number: 4, blocks: second.blocks, createdAt: expect.any(String) },
      { number: 3, blocks: ['pipeline'] },
      { number: 2, blocks: second.blocks },
      { number: 1, blocks: EXAMPLE.blocks },
    ],
    published,
    pinned: true,
  });
  expect(
    (await request(`${path}/settings`, { expectedVersion: 3, published: null }))
      .status
  ).toBe(409);
  expect(
    await call(`${path}/settings`, { expectedVersion: 4, published: null })
  ).toEqual({
    published: null,
    pinned: true,
  });
  expect(
    await call(`${path}/settings`, { expectedVersion: 4, pinned: false })
  ).toEqual(DEFAULT_SETTINGS);
  await openWorld();
  expect(await call(path)).toMatchObject({ ...DEFAULT_SETTINGS, version: 4 });
});

it('validates each slug and version and protects local releases across accounts', async () => {
  const { id } = await call<Dashboard>('my-dashboards', EXAMPLE);
  const path = `my-dashboards/${id}`;
  const settings = `${path}/settings`;
  for (const slug of ['', '-a', 'a-', 'UPPER', 'a.b', 'a b', 'a'.repeat(64)]) {
    expect(
      (
        await request(settings, {
          published: { slug, version: 1, audience: 'private' },
          expectedVersion: 1,
        })
      ).status
    ).toBe(400);
  }
  for (const invalid of [
    { pinned: true },
    { expectedVersion: 1 },
    { expectedVersion: 1, pinned: 'false' },
    {
      expectedVersion: 1,
      published: { slug: 'a', version: 2, audience: 'private' },
    },
    { expectedVersion: 1, published: { slug: 'a', version: 1 } },
    {
      expectedVersion: 1,
      published: { slug: 'a', version: 1, audience: 'everyone' },
    },
    { expectedVersion: 1, title: 'Replacement' },
  ]) {
    expect((await request(settings, invalid)).status).toBe(400);
  }
  expect((await request(`${path}/revisions/2`)).status).toBe(404);
  await call(settings, {
    expectedVersion: 1,
    published: { slug: 'x'.repeat(63), version: 1, audience: 'private' },
  });
  const patch = {
    published: { slug: 'x', version: 1, audience: 'private' },
    expectedVersion: 1,
  };
  await call(settings, patch);
  const denied = async (code: number) => {
    expect((await request(path)).status).toBe(code);
    expect((await request(`${path}/revisions/1`)).status).toBe(code);
    expect((await request(settings, patch)).status).toBe(code);
  };
  store.setSession({ signedIn: false, userId: null });
  await denied(401);
  store.setSession({ signedIn: true, userId: OTHER.userId });
  await denied(404);
  const other = await call<Dashboard>('my-dashboards', EXAMPLE);
  const otherSettings = `my-dashboards/${other.id}/settings`;
  expect((await request(otherSettings, patch)).status).toBe(409);
  store.setSession({ signedIn: true, userId: DEMO_VIEWER.userId });
  await call(settings, { expectedVersion: 1, published: null });
  documentsTable(store).update(id, { deletedAt: new Date().toISOString() });
  await denied(404);
  store.setSession({ signedIn: true, userId: OTHER.userId });
  expect(await call(otherSettings, patch)).toEqual({
    ...DEFAULT_SETTINGS,
    published: patch.published,
  });
});

it('previews aggregates only for the current viewer and keeps source data out of later revisions', async () => {
  const preview = (viewer: string, blocks: string[]) =>
    handleDemoRequest(
      new Request('https://demo.invalid/dss/my-dashboards/preview', {
        method: 'POST',
        headers: { 'x-dashboard-viewer': viewer },
        body: JSON.stringify({ blocks }),
      })
    );
  expect((await preview(OTHER.userId, ['tasks'])).status).toBe(403);
  expect((await preview(DEMO_VIEWER.userId, ['passwords'])).status).toBe(400);
  const metrics = await (
    await preview(DEMO_VIEWER.userId, ['mail', 'tasks'])
  ).json();
  expect(Object.keys(metrics)).toEqual(['mail', 'tasks']);
  expect(await call('my-dashboards')).toEqual({ dashboards: [] });
  const first = await call<Dashboard>('my-dashboards', {
    title: 'Übersicht',
    blocks: ['tasks', 'documents', 'cashflow'],
  });
  const path = 'my-dashboards/' + first.id;
  const before = await call<{ html: string }>(path + '/revisions/1');
  expect(before.html).toContain('data-block="tasks"');
  expect(before.html).not.toContain('data-block="mail"');
  expect(before.html).not.toContain(DEMO_VIEWER.userId);
  await call('my-dashboards', {
    id: first.id,
    title: first.title,
    expectedVersion: 1,
    blocks: ['mail'],
  });
  expect(await call(path + '/revisions/1')).toEqual(before);
  const after = await call<{ html: string }>(path + '/revisions/2');
  expect(after.html).not.toContain('data-block="tasks"');
  expect(after.html).toContain('data-block="mail"');
});

it('preserves selected native detail pages on a restore and deduplicates pipeline', async () => {
  const saved = await call<Dashboard>('my-dashboards', {
    title: 'Sales',
    blocks: [
      'umsatz',
      'pipeline',
      'regionen',
      'umfrage',
      'roi',
      'cashflow',
      'projekte',
      'support',
    ],
  });
  const path = 'artifacts/' + saved.id;
  const latest = await call<{ scenes: { id: string }[] }>(path + '/versions/1');
  expect(latest.scenes.map((s) => s.id)).toEqual([
    'pipeline',
    'regionen',
    'umfrage',
    'roi',
    'cashflow',
    'projekte',
    'support',
  ]);
  await call('my-dashboards', {
    id: saved.id,
    title: saved.title,
    expectedVersion: 1,
    blocks: ['stornos'],
  });
  await call(path + '/versions/1/restore', {});
  expect(
    (await call<{ scenes: unknown[] }>(path + '/versions/3')).scenes
  ).toEqual(latest.scenes);
});

it('resolves rows for the viewed revision and viewer only, keeping snapshots free of names and ids', async () => {
  const viewer = DEMO_VIEWER.userId;
  store.table(AUTH_TABLES.users).upsert({ id: viewer });
  const insert = (id: string) =>
    store
      .table<TestTask>(TPD.tasks)
      .upsert({ id, ownerId: viewer, name: 'PRIVATE TASK ' + id });
  insert('private-row-alpha');
  const board = await call<Dashboard>('my-dashboards', {
    title: 'Fokus',
    blocks: ['tasks'],
  });
  const url = 'my-dashboards/' + board.id;
  const query = { block: 'tasks', version: 1 };
  const rows = (body: unknown, who = viewer) =>
    handleDemoRequest(
      new Request('https://demo.invalid/dss/' + url + '/records', {
        method: 'POST',
        headers: { 'x-dashboard-viewer': who },
        body: JSON.stringify(body),
      })
    );
  expect((await request(url + '/records', query)).status).toBe(403);
  expect((await rows(query, OTHER.userId)).status).toBe(403);
  expect((await rows({ ...query, action: 'navigate' })).status).toBe(400);
  expect((await rows({ ...query, block: '__proto__' })).status).toBe(400);
  expect((await rows({ ...query, block: 'mail' })).status).toBe(404);
  expect((await rows({ ...query, version: 2 })).status).toBe(404);
  insert('private-row-beta');
  await call<Dashboard>('my-dashboards', {
    id: board.id,
    title: 'Fokus',
    blocks: ['stornos'],
    expectedVersion: 1,
  });
  expect((await rows({ ...query, version: 2 })).status).toBe(404);
  const details = await (await rows(query)).json();
  expect(details.rows).toHaveLength(2);
  expect(details.rows[0].title).toContain('PRIVATE TASK');
  expect(details.snapshot.value).toBe('1');
  expect(details.metric.value).toBe('2');
  expect(JSON.stringify(await call(url + '/revisions/1'))).not.toMatch(
    /PRIVATE TASK|private-row/
  );
  expect(JSON.stringify(await call(url))).not.toMatch(
    /PRIVATE TASK|private-row/
  );
  store.setSession({ signedIn: true, userId: OTHER.userId });
  expect((await rows(query)).status).toBe(403);
  expect((await rows(query, OTHER.userId)).status).toBe(404);
  store.setSession({ signedIn: true, userId: viewer });
  documentsTable(store).update(board.id, {
    deletedAt: new Date().toISOString(),
  });
  expect((await rows(query)).status).toBe(404);
});

it('copies an older layout privately with current data, but restores its exact snapshot', async () => {
  const viewer = DEMO_VIEWER.userId;
  const tasks = store.table<TestTask>(TPD.tasks);
  tasks.upsert({ id: 'secret-id-a', name: 'Private subject', ownerId: viewer });
  const source = await call<Dashboard>('my-dashboards', {
    title: 'Filialen',
    blocks: ['regionen', 'tasks', 'montage'],
  });
  const path = 'my-dashboards/' + source.id;
  const original = await call<{ html: string }>(path + '/revisions/1');
  const published = { slug: 'filialen', version: 1, audience: 'team' };
  await call(path + '/settings', {
    expectedVersion: 1,
    published,
    pinned: true,
  });
  tasks.upsert({ id: 'secret-id-b', name: 'Another subject', ownerId: viewer });
  await call('my-dashboards', {
    id: source.id,
    title: 'Zentrale',
    blocks: ['stornos'],
    expectedVersion: 1,
  });
  const before = await call(path);
  expect(before).toMatchObject({
    published,
    pinned: true,
    version: 2,
    versions: [
      { number: 2, title: 'Zentrale', blocks: ['stornos'] },
      {
        number: 1,
        title: source.title,
        blocks: source.blocks,
        metrics: { tasks: { value: '1' } },
      },
    ],
  });
  expect(JSON.stringify(before)).not.toMatch(
    /subject|secret-id|<html|"(?:rows|pages|html|createdBy)"/
  );
  const pick = { version: 1, expectedVersion: 2 };
  const response = await request(
    path + '/copy',
    { ...pick, title: '  Zweigstelle  ' },
    viewer
  );
  expect(response.status).toBe(200);
  const copy: Dashboard = await response.json();
  expect(copy.id).not.toBe(source.id);
  expect(copy).toEqual({
    id: copy.id,
    title: 'Zweigstelle',
    blocks: source.blocks,
    version: 1,
  });
  await openWorld();
  expect(await call(path)).toEqual(before);
  const copyPath = 'my-dashboards/' + copy.id;
  const copyDetails = await call(copyPath);
  expect(copyDetails).toMatchObject({
    ...DEFAULT_SETTINGS,
    version: 1,
    versions: [{ title: copy.title, metrics: { tasks: { value: '2' } } }],
  });
  expect(JSON.stringify(copyDetails)).not.toMatch(
    /subject|secret-id|filialen/i
  );
  const copyDoc = documentsTable(store).get(copy.id)!;
  expect(documentAccess(store, copyDoc, OTHER.userId)).toBeNull();
  const page = await call<{ html: string }>(copyPath + '/revisions/1');
  expect(page.html).toContain('Zweigstelle');
  expect(page.html).not.toMatch(/subject|secret-id/);
  expect(await call('artifacts/' + copy.id + '/versions/1')).toMatchObject({
    scenes: [{ id: 'regionen' }],
  });
  const restored = await request(path + '/restore', pick, viewer);
  expect(restored.status).toBe(200);
  expect(await restored.json()).toEqual({ id: source.id, version: 3 });
  expect((await request(path + '/restore', pick, viewer)).status).toBe(409);
  await openWorld();
  expect(await call(path + '/revisions/3')).toEqual(original);
  expect(await call(path)).toMatchObject({
    title: source.title,
    published,
    pinned: true,
    version: 3,
  });
  expect(await call(copyPath)).toEqual(copyDetails);
});

it('rejects stale, invalid and unauthorized revision actions without creating or changing any dashboard', async () => {
  const viewer = DEMO_VIEWER.userId;
  const { id } = await call<Dashboard>('my-dashboards', EXAMPLE);
  const dashboards = await call('my-dashboards');
  const path = 'my-dashboards/' + id;
  const selection = { version: 1, expectedVersion: 1 };
  for (const action of ['copy', 'restore']) {
    const url = path + '/' + action;
    const body =
      action === 'copy' ? { ...selection, title: 'Filiale' } : selection;
    expect((await request(url, body)).status).toBe(403);
    expect((await request(url, body, OTHER.userId)).status).toBe(403);
    for (const invalid of [
      { ...body, version: 0 },
      { ...body, expectedVersion: undefined },
      { ...body, blocks: ['mail'] },
      { ...body, html: '<script>bad()</script>' },
      { ...body, pinned: true },
      { ...body, published: null },
      { ...body, title: '   ' },
      { ...body, title: 'x'.repeat(121) },
      action === 'copy' ? selection : { ...body, title: 'Unexpected' },
    ]) {
      expect((await request(url, invalid, viewer)).status).toBe(400);
    }
    expect((await request(url, { ...body, version: 2 }, viewer)).status).toBe(
      404
    );
    const conflict = await request(
      url,
      { ...body, expectedVersion: 2 },
      viewer
    );
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({
      error: 'version_conflict',
      version: 1,
    });
    store.setSession({ signedIn: false, userId: null });
    expect((await request(url, body, viewer)).status).toBe(403);
    store.setSession({ signedIn: true, userId: OTHER.userId });
    expect((await request(url, body, OTHER.userId)).status).toBe(404);
    expect((await request(path)).status).toBe(404);
    store.setSession({ signedIn: true, userId: viewer });
    documentsTable(store).update(id, { deletedAt: new Date().toISOString() });
    expect((await request(url, body, viewer)).status).toBe(404);
    documentsTable(store).update(id, { deletedAt: null });
  }
  expect(await call('my-dashboards')).toEqual(dashboards);
});

it('prevents a stale settings dialog from overwriting a pin or release without a revision change', async () => {
  const { id } = await call<Dashboard>('my-dashboards', EXAMPLE);
  await call('my-dashboards', { ...EXAMPLE, id, expectedVersion: 1 });
  const path = 'my-dashboards/' + id + '/settings';
  const published = { slug: 'filialen', version: 2, audience: 'private' };
  const current = { published, pinned: true };
  expect(
    await call(path, {
      expectedVersion: 2,
      expectedSettings: DEFAULT_SETTINGS,
      ...current,
    })
  ).toEqual(current);
  for (const expectedSettings of [
    { ...current, pinned: false },
    { ...current, published: null },
    { ...current, published: { ...published, slug: 'anders' } },
    { ...current, published: { ...published, version: 1 } },
    { ...current, published: { ...published, audience: 'team' } },
  ]) {
    const response = await request(path, {
      expectedVersion: 2,
      expectedSettings,
      published: null,
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'settings_conflict' });
  }
  expect(await call('my-dashboards/' + id)).toMatchObject(current);
  expect(
    await call(path, {
      expectedVersion: 2,
      expectedSettings: current,
      published: null,
    })
  ).toEqual({ pinned: true, published: null });
});

it('records who released which version to whom, and reads older releases as private', async () => {
  const { id } = await call<Dashboard>('my-dashboards', EXAMPLE);
  await call('my-dashboards', { ...EXAMPLE, id, expectedVersion: 1 });
  const path = 'my-dashboards/' + id;
  const release = (published: unknown) =>
    call(path + '/settings', { expectedVersion: 2, published });
  expect(await call(path)).toMatchObject({ published: null, releases: [] });

  const team = { slug: 'gastgarten', version: 2, audience: 'team' };
  await release({ ...team, audience: 'private' });
  await release(team);
  // Pinning or sending the same release again adds no history entry.
  await call(path + '/settings', { expectedVersion: 2, pinned: true });
  await release(team);
  await release(null);
  await openWorld();
  const detail = await call<{ releases: unknown[] }>(path);
  expect(detail).toMatchObject({ published: null, pinned: true });
  expect(detail.releases).toEqual([
    {
      slug: null,
      version: null,
      audience: null,
      by: DEMO_VIEWER.userId,
      at: expect.any(String),
    },
    { ...team, by: DEMO_VIEWER.userId, at: expect.any(String) },
    {
      ...team,
      audience: 'private',
      by: DEMO_VIEWER.userId,
      at: expect.any(String),
    },
  ]);

  // A page published before the audience choice stays private.
  store.kv.set('documents-editors:dashboard-settings:' + id, {
    published: { slug: 'alt', version: 1 },
    pinned: false,
  });
  const legacy = { slug: 'alt', version: 1, audience: 'private' };
  expect(await call(path)).toMatchObject({ published: legacy });
  expect(await call('my-dashboards')).toEqual({
    dashboards: [expect.objectContaining({ published: legacy })],
  });
  expect(
    await call(path + '/settings', {
      expectedVersion: 2,
      expectedSettings: { published: legacy, pinned: false },
      published: { ...legacy, audience: 'signed-in' },
    })
  ).toEqual({
    published: { ...legacy, audience: 'signed-in' },
    pinned: false,
  });
});
