import {
  applyLayout,
  type CollaborativeLayout,
  readLayout,
} from '@macro-inc/collaboration/forms/layout';
import { LoroDoc } from 'loro-crdt';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { announceDemoWindow } from '../../runtime/opened-windows';
import { handleDemoRequest } from '../../runtime/router';
import {
  WORLD_BRIDGE_DEBOUNCE_MS,
  type WorldBridge,
} from '../../runtime/world-bridge';
import { demoSeedVersion, loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import {
  type DemoPersistence,
  memoryPersistence,
} from '../../store/persistence';
import { DemoStore } from '../../store/store';
import { refreshAfterRemoteWrites } from '../../variants/bridge-refresh';
import { loadDemoDomains } from '..';
import { openRoom } from '../documents-editors/sync/rooms';
import { isFormRespondUrl, startFormsBridge } from './forms-bridge';

type Question = {
  id: string;
  column: string;
  required: boolean;
  kind?: { type: string };
  options?: { id: string }[];
};
type Detail = {
  form: { id: string; name: string };
  sections: { id: string; questions: Question[] }[];
};

type World = { store: DemoStore; persistence: DemoPersistence };

vi.mock('../../variants/bridge-refresh', () => ({
  refreshAfterRemoteWrites: vi.fn(),
}));

const NOW = new Date();

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(
      failures.filter(({ module }) =>
        /tasks-projects-databases|documents-editors/.test(module)
      )
    ).toEqual([]);
  }
}, 180_000);

const bridges: WorldBridge[] = [];
afterEach(() => {
  for (const bridge of bridges.splice(0)) bridge.stop();
});

/**
 * A demo document's store: a fresh world, or the one saved in
 * `persistence` (what a second tab reads from IndexedDB).
 */
async function openWorld(
  persistence: DemoPersistence = memoryPersistence()
): Promise<World> {
  const store = new DemoStore('de');
  await store.load({
    locale: 'de',
    version: demoSeedVersion(),
    seed: (locale) => seedWorld(locale, NOW),
    hooks: [],
    persistence,
  });
  return { store, persistence };
}

/** A request answered by `store`, as the page that owns it would send it. */
function request(
  store: DemoStore,
  path: string,
  method = 'GET',
  body?: unknown
) {
  setDemoStore(store);
  return handleDemoRequest(
    new Request(`https://demo.invalid/dss${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers:
        body === undefined ? undefined : { 'content-type': 'application/json' },
    })
  );
}

async function surveyId(store: DemoStore): Promise<string> {
  const forms = (await (await request(store, '/forms/accessible')).json()) as {
    form: { id: string; name: string };
  }[];
  const survey = forms.find(({ form }) => form.name.includes('Q4 2026'));
  expect(survey).toBeDefined();
  return survey!.form.id;
}

/** An editor peer's change to the shared layout, as the builder sends it. */
function edit(
  base: Uint8Array,
  change: (layout: CollaborativeLayout) => CollaborativeLayout
): Uint8Array {
  const peer = new LoroDoc();
  peer.import(base);
  const before = peer.oplogVersion();
  const previous = readLayout(peer);
  applyLayout(peer, previous, change(previous));
  peer.commit();
  return peer.export({ mode: 'update', from: before });
}

/**
 * The builder moves the last question first and makes an optional one
 * required, then asks for the Preview (which publishes the layout).
 */
async function editAndPublish(store: DemoStore, id: string) {
  // Before anyone edits: no room, the stored layout comes back.
  const first = (await (
    await request(store, `/forms/${id}/collaboration`, 'POST')
  ).json()) as { detail: Detail; publicationError?: unknown };
  expect(first.publicationError).toBeUndefined();
  const seeded = first.detail.sections[0]!.questions;
  expect(seeded.length).toBeGreaterThan(2);
  const optional = seeded.find((question) => !question.required)!;

  const room = await openRoom(id, store);
  const update = edit(room.snapshot(), (layout) => ({
    sections: layout.sections.map((section, index) => {
      if (index !== 0 || !section.questions) return section;
      const questions = section.questions.map((question) =>
        question.id === optional.id ? { ...question, required: true } : question
      );
      return {
        ...section,
        questions: [questions.at(-1)!, ...questions.slice(0, -1)],
      };
    }),
  }));
  expect(room.applyUpdates([update], undefined)).toBe(true);

  const published = (await (
    await request(store, `/forms/${id}/collaboration`, 'POST')
  ).json()) as { detail: Detail };
  return { seeded, optional, published: published.detail };
}

async function requiredQuestions(store: DemoStore, id: string) {
  const detail = (await (
    await request(store, `/forms/${id}`)
  ).json()) as Detail;
  return detail.sections
    .flatMap((section) => section.questions)
    .filter((question) => question.required);
}

async function submitted(store: DemoStore, id: string): Promise<number> {
  const summary = (await (
    await request(store, `/forms/${id}/responses/summary`)
  ).json()) as { submitted: number };
  return summary.submitted;
}

/** Waits for the channel's messages and the bridge's debounce. */
function settle(): Promise<void> {
  return new Promise((resolve) =>
    setTimeout(resolve, WORLD_BRIDGE_DEBOUNCE_MS + 150)
  );
}

it('publishes the builder layout so the preview shows the edited form', async () => {
  const { store } = await openWorld();
  const id = await surveyId(store);
  const { seeded, optional, published } = await editAndPublish(store, id);
  const questions = published.sections[0]!.questions;
  expect(questions[0]!.id).toBe(seeded.at(-1)!.id);
  expect(
    questions.find((question) => question.id === optional.id)!.required
  ).toBe(true);

  // What the preview tab reads (GET /forms/:id) is the published layout.
  const detail = (await (
    await request(store, `/forms/${id}`)
  ).json()) as Detail;
  expect(detail.sections[0]!.questions.map((question) => question.id)).toEqual(
    questions.map((question) => question.id)
  );
}, 120_000);

it('records a real submission against the published required questions', async () => {
  const { store } = await openWorld();
  const id = await surveyId(store);
  const seededRequired = await requiredQuestions(store, id);
  const { optional } = await editAndPublish(store, id);
  const required = await requiredQuestions(store, id);
  // The question made required in the builder counts now.
  expect(required.map((question) => question.id)).toContain(optional.id);
  expect(required).toHaveLength(seededRequired.length + 1);

  const missing = required.find((question) => question.id === optional.id)!;
  const refused = await request(store, `/forms/${id}/responses`, 'POST', {
    answers: required.filter((question) => question !== missing).map(answer),
  });
  expect(refused.status).toBe(400);
  expect(((await refused.json()) as { question: string }).question).toBe(
    missing.id
  );

  const before = await submitted(store, id);
  const sent = await request(store, `/forms/${id}/responses`, 'POST', {
    answers: required.map(answer),
  });
  expect(sent.status).toBe(200);
  expect(await sent.json()).toMatchObject({ outcome: 'submitted' });
  expect(await submitted(store, id)).toBe(before + 1);
  expect((await request(store, `/forms/${id}/responses/mine`)).status).toBe(
    200
  );
}, 120_000);

it('shows a response sent from the preview tab in the builder and keeps it', async () => {
  expect(isFormRespondUrl('https://x.invalid/#/form/f1/respond')).toBe(true);
  expect(
    isFormRespondUrl(
      'file:///Demo.html?demo-fast#/form/f1/respond?preview=true'
    )
  ).toBe(true);
  expect(isFormRespondUrl('https://x.invalid/#/form/f1')).toBe(false);
  expect(isFormRespondUrl('about:blank')).toBe(false);

  // The builder's document: edits, publishes, then opens the Preview tab.
  const builder = await openWorld();
  const id = await surveyId(builder.store);
  const { optional } = await editAndPublish(builder.store, id);
  const before = await submitted(builder.store, id);
  setDemoStore(builder.store);
  announceDemoWindow(`https://x.invalid/app/#/form/${id}/respond?preview=true`);
  bridges.push(startFormsBridge(builder.store));

  // The tab is a second document: its own store, loaded from the saved world.
  const tab = await openWorld(builder.persistence);
  bridges.push(startFormsBridge(tab.store));
  const required = await requiredQuestions(tab.store, id);
  expect(required.map((question) => question.id)).toContain(optional.id);
  const sent = await request(tab.store, `/forms/${id}/responses`, 'POST', {
    answers: required.map(answer),
  });
  expect(sent.status).toBe(200);
  await settle();

  // The builder shows it without a reload, and its views were refreshed.
  expect(await submitted(builder.store, id)).toBe(before + 1);
  expect(
    (await request(builder.store, `/forms/${id}/responses/mine`)).status
  ).toBe(200);
  expect(vi.mocked(refreshAfterRemoteWrites)).toHaveBeenCalled();

  // The builder's next save keeps the response (whole-world saves).
  const patched = await request(builder.store, `/forms/${id}`, 'PATCH', {
    description: 'Danke für Ihr Feedback.',
  });
  expect(patched.status).toBe(200);
  await tab.store.flush();
  await builder.store.flush();
  const reloaded = await openWorld(builder.persistence);
  expect(await submitted(reloaded.store, id)).toBe(before + 1);
}, 120_000);

function answer(question: Question) {
  const kind = question.kind?.type;
  if (kind === 'boolean')
    return { question: question.id, value: { type: 'boolean', value: true } };
  if (question.options?.length) {
    return {
      question: question.id,
      value: { type: 'options', value: [{ id: question.options[0]!.id }] },
    };
  }
  return { question: question.id, value: { type: 'text', value: 'Demo GmbH' } };
}
