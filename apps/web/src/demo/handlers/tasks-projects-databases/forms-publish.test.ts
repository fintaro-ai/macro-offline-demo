import {
  applyLayout,
  type CollaborativeLayout,
  readLayout,
} from '@macro-inc/collaboration/forms/layout';
import { LoroDoc } from 'loro-crdt';
import { beforeAll, expect, it } from 'vitest';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';
import { openRoom } from '../documents-editors/sync/rooms';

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

const store = new DemoStore('de');

beforeAll(async () => {
  setDemoStore(store);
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
  const world = seedWorld('de', new Date());
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
}, 180_000);

const request = (path: string, method = 'GET', body?: unknown) =>
  handleDemoRequest(
    new Request(`https://demo.invalid/dss${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers:
        body === undefined ? undefined : { 'content-type': 'application/json' },
    })
  );

async function surveyId(): Promise<string> {
  const forms = (await (await request('/forms/accessible')).json()) as {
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

it('publishes the builder layout so the preview shows the edited form', async () => {
  const id = await surveyId();
  // Before anyone edits: no room, the stored layout comes back.
  const first = (await (
    await request(`/forms/${id}/collaboration`, 'POST')
  ).json()) as { detail: Detail; publicationError?: unknown };
  expect(first.publicationError).toBeUndefined();
  const seeded = first.detail.sections[0]!.questions;
  expect(seeded.length).toBeGreaterThan(2);
  const optional = seeded.find((question) => !question.required)!;

  // The builder moves the last question first and makes an optional one required.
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
    await request(`/forms/${id}/collaboration`, 'POST')
  ).json()) as { detail: Detail };
  const questions = published.detail.sections[0]!.questions;
  expect(questions[0]!.id).toBe(seeded.at(-1)!.id);
  expect(
    questions.find((question) => question.id === optional.id)!.required
  ).toBe(true);

  // What the preview tab reads (GET /forms/:id) is the published layout.
  const detail = (await (await request(`/forms/${id}`)).json()) as Detail;
  expect(detail.sections[0]!.questions.map((question) => question.id)).toEqual(
    questions.map((question) => question.id)
  );
});

it('records a real submission against the published required questions', async () => {
  const id = await surveyId();
  const detail = (await (await request(`/forms/${id}`)).json()) as Detail;
  const required = detail.sections
    .flatMap((section) => section.questions)
    .filter((question) => question.required);
  // The question made required in the builder counts now.
  expect(required.length).toBeGreaterThan(3);

  const refused = await request(`/forms/${id}/responses`, 'POST', {
    answers: required.slice(1).map(answer),
  });
  expect(refused.status).toBe(400);
  expect(((await refused.json()) as { question: string }).question).toBe(
    required[0]!.id
  );

  const before = (await (
    await request(`/forms/${id}/responses/summary`)
  ).json()) as {
    submitted: number;
  };
  const submitted = await request(`/forms/${id}/responses`, 'POST', {
    answers: required.map(answer),
  });
  expect(submitted.status).toBe(200);
  expect(await submitted.json()).toMatchObject({ outcome: 'submitted' });
  const after = (await (
    await request(`/forms/${id}/responses/summary`)
  ).json()) as {
    submitted: number;
  };
  expect(after.submitted).toBe(before.submitted + 1);
  const mine = await request(`/forms/${id}/responses/mine`);
  expect(mine.status).toBe(200);
});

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
