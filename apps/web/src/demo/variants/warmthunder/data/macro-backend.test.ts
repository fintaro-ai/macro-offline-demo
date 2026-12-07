import { beforeAll, describe, expect, it } from 'vitest';
import { executeDemoGraphql } from '../../../graphql/executor';
import { loadDemoDomains } from '../../../handlers';
import { DEMO_HOST } from '../../../mode';
import { handleDemoRequest } from '../../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../../seed';
import { setDemoStore } from '../../../store/current';
import { loadHooks } from '../../../store/hooks';
import { DemoStore } from '../../../store/store';
import {
  createMacroBackend,
  type MacroTransport,
  parseAgenda,
  parseNotes,
  parseTasks,
  soupItems,
} from './macro-backend';

/** The demo's own endpoints, as the app's requests reach them. */
const demoTransport: MacroTransport = {
  graphql: (query, variables) => executeDemoGraphql({ query, variables }),
  async rest(method, path, body) {
    const response = await handleDemoRequest(
      new Request(`https://${DEMO_HOST}/dss${path}`, {
        method,
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    );
    return response.json();
  },
};

describe('parsers', () => {
  it('reads tasks, open first', () => {
    const items = [
      {
        __typename: 'GraphqlSoupDocument',
        id: 'a',
        name: 'Done',
        updatedAt: '2026-01-02',
        subType: { __typename: 'GraphqlTaskSubType', isCompleted: true },
      },
      {
        __typename: 'GraphqlSoupDocument',
        id: 'b',
        name: 'Open',
        updatedAt: '2026-01-01',
        subType: { __typename: 'GraphqlTaskSubType', isCompleted: false },
      },
      {
        __typename: 'GraphqlSoupDocument',
        id: 'n',
        name: 'Note',
        fileType: 'md',
        updatedAt: '2026-01-03',
        subType: null,
      },
    ];
    expect(parseTasks(items).map((task) => [task.id, task.done])).toEqual([
      ['b', false],
      ['a', true],
    ]);
    expect(parseNotes(items).map((note) => note.id)).toEqual(['n']);
  });

  it('throws GraphQL errors and reads empty answers', () => {
    expect(() => soupItems({ errors: [{ message: 'nope' }] })).toThrow('nope');
    expect(soupItems({ data: { user: null } })).toEqual([]);
  });

  it('reads timed and all-day occurrences by start', () => {
    const agenda = parseAgenda({
      items: [
        {
          event: { id: 'e1', title: 'Later' },
          occurrence: {
            time: {
              startsAt: '2026-03-02T10:00:00Z',
              endsAt: '2026-03-02T11:00:00Z',
            },
          },
        },
        {
          event: { id: 'e2', title: 'Day' },
          occurrence: {
            time: { startDate: '2026-03-01', endDate: '2026-03-02' },
          },
        },
        { event: { id: 'bad' }, occurrence: {} },
      ],
    });
    expect(agenda.map((item) => [item.title, item.allDay])).toEqual([
      ['Day', true],
      ['Later', false],
    ]);
  });
});

describe('createMacroBackend over the demo endpoints', () => {
  const store = new DemoStore('de');
  const backend = createMacroBackend(demoTransport);

  beforeAll(async () => {
    setDemoStore(store);
    expect(await loadDemoDomains()).toEqual([]);
    expect(await loadDemoSeeds()).toEqual([]);
    await store.load({
      locale: 'de',
      version: 1,
      seed: seedWorld,
      hooks: loadHooks(),
    });
  }, 120_000);

  it('lists tasks and checks one off where the app reads it', async () => {
    const tasks = await backend.listTasks();
    expect(tasks.length).toBeGreaterThan(0);
    const open = tasks.find((task) => !task.done);
    if (!open) throw new Error('no open task in the seed');
    await backend.setTaskDone(open.id, true);
    const after = await backend.listTasks();
    expect(after.find((task) => task.id === open.id)?.done).toBe(true);
    await backend.setTaskDone(open.id, false);
    expect(
      (await backend.listTasks()).find((task) => task.id === open.id)?.done
    ).toBe(false);
  });

  it('creates a note that the notes list shows', async () => {
    const id = await backend.createNote('Warmthunder note', '# Hello');
    const notes = await backend.listNotes();
    expect(notes.some((note) => note.id === id)).toBe(true);
    expect(notes.every((note) => note.id !== '')).toBe(true);
  });

  it('lists the agenda of the coming week', async () => {
    const from = new Date();
    const to = new Date(from.getTime() + 7 * 86_400_000);
    const agenda = await backend.listAgenda(from, to);
    expect(Array.isArray(agenda)).toBe(true);
    for (const item of agenda) expect(item.title).not.toBe('');
  });
});
