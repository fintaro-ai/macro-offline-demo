/**
 * The form adapter against a real demo store and the form's own shared layout
 * room: a second Loro document (standing in for the open builder) receives
 * what an agent writes the way it receives a collaborator's, questions are
 * columns of the form's table, the typed help text and section text follow
 * every keystroke, publishing writes the layout into the form, and a second
 * run starts from an empty form.
 */

import { readLayout } from '@macro-inc/collaboration/forms/layout';
import { LoroDoc } from 'loro-crdt';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  openRoom,
  type SyncRoom,
} from '../../../../handlers/documents-editors/sync/rooms';
import {
  DB,
  tableColumns,
} from '../../../../handlers/tasks-projects-databases/databases-model';
import { formsTable } from '../../../../handlers/tasks-projects-databases/forms';
import {
  definitions,
  optionLabel,
  options,
} from '../../../../handlers/tasks-projects-databases/properties';
import { ids } from '../../../../store/ids';
import type { AgentSpec, LiveFileRef } from '../../../types';
import {
  createFormAdapter,
  FORM_SECTION_DESCRIPTION,
  FORM_SECTION_TITLE,
  formIds,
  helpTarget,
  registerFormScene,
} from './form';
import {
  freshWorld,
  loadWorldCode,
  type TestWorld,
  WORLD_LOAD_TIMEOUT_MS,
} from './test-world';

const FILE: LiveFileRef = {
  id: ids.uuid('live-edit:test-form'),
  fileType: 'form',
  name: { de: 'Testformular', en: 'Test form' },
  created: true,
  route: () => `/form/${FILE.id}`,
};
const MARA: AgentSpec = {
  id: 'mara',
  name: 'Mara',
  color: 'violet',
  role: 'designer',
};
registerFormScene(FILE.id, { tableName: { de: 'Antworten', en: 'Responses' } });

let world: TestWorld;
const fids = formIds(FILE.id);

// The world's seeds and a fresh store are slow on a busy machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

beforeAll(loadWorldCode, WORLD_LOAD_TIMEOUT_MS);

beforeEach(async () => {
  world = await freshWorld('en');
});

function adapter() {
  return createFormAdapter({
    store: () => world.store,
    settle: async () => undefined,
    rect: () => undefined,
  });
}

/** A second document that receives what the room broadcasts, like the open builder. */
function attachBuilder(room: SyncRoom): LoroDoc {
  const builder = new LoroDoc();
  builder.import(room.snapshot());
  room.connections.add({
    sendInitialSync: () => undefined,
    sendAwareness: () => undefined,
    sendUpdate: (update) => {
      builder.import(update);
    },
  });
  return builder;
}

async function prepared() {
  const form = adapter();
  await form.prepare(FILE, world.env);
  const room = await openRoom(fids.form, world.store);
  return { form, room, builder: attachBuilder(room) };
}

const questionOp = (key: string, type: string) => ({
  kind: 'question',
  key,
  type,
  name: { de: `Frage ${key}`, en: `Question ${key}` },
});

describe('prepare', () => {
  it('makes an empty form with one empty section over a new table', async () => {
    await prepared();
    const form = formsTable(world.store).get(fids.form);
    expect(form?.name).toBe('Test form');
    expect(form?.sections).toHaveLength(1);
    expect(form?.sections[0]?.questions).toEqual([]);
    expect(tableColumns(world.store, fids.database.table)).toHaveLength(0);
    expect(DB.databases(world.store).get(fids.databaseId)).toBeDefined();
  });

  it('starts empty again when an earlier run left questions', async () => {
    const { form } = await prepared();
    await form.apply(questionOp('a', 'short'), MARA, world.env);
    await form.prepare(FILE, world.env);
    const room = await openRoom(fids.form, world.store);
    expect(readLayout(room.doc).sections[0]?.questions).toEqual([]);
    expect(tableColumns(world.store, fids.database.table)).toHaveLength(0);
  });
});

describe('apply', () => {
  it('adds a question as a column and in the shared layout', async () => {
    const { form, builder } = await prepared();
    await form.apply(questionOp('size', 'choice'), MARA, world.env);
    const columns = tableColumns(world.store, fids.database.table);
    expect(columns).toHaveLength(1);
    const questions = readLayout(builder).sections[0]?.questions ?? [];
    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatchObject({
      id: fids.question('size'),
      column: fids.database.column('size'),
      widget: 'choice',
      required: false,
      helpText: '',
    });
    const definition = definitions(world.store).get(
      columns[0]?.definitionId ?? ''
    );
    expect(definition?.displayName).toBe('Question size');
  });

  it('adds the same question only once', async () => {
    const { form, builder } = await prepared();
    await form.apply(questionOp('a', 'short'), MARA, world.env);
    await form.apply(questionOp('a', 'short'), MARA, world.env);
    expect(readLayout(builder).sections[0]?.questions).toHaveLength(1);
    expect(tableColumns(world.store, fids.database.table)).toHaveLength(1);
  });

  it('adds choices one by one', async () => {
    const { form } = await prepared();
    await form.apply(questionOp('size', 'choice'), MARA, world.env);
    for (const [key, label] of [
      ['s', 'Small'],
      ['m', 'Medium'],
    ] as const) {
      await form.apply(
        {
          kind: 'option',
          key: 'size',
          option: { key, label: { de: label, en: label } },
        },
        MARA,
        world.env
      );
    }
    const column = DB.columns(world.store).get(fids.database.column('size'));
    const labels = options(world.store)
      .list((o) => o.propertyDefinitionId === column?.definitionId)
      .map((o) => optionLabel(world.store, o.id));
    expect(labels.sort()).toEqual(['Medium', 'Small']);
  });

  it('marks a question required and types its help text', async () => {
    const { form, builder } = await prepared();
    await form.apply(questionOp('n', 'number'), MARA, world.env);
    await form.apply({ kind: 'required', key: 'n' }, MARA, world.env);
    await form.apply(
      { kind: 'insert', target: helpTarget('n'), text: 'From 0 to 1' },
      MARA,
      world.env
    );
    await form.apply(
      { kind: 'delete', target: helpTarget('n'), count: 1 },
      MARA,
      world.env
    );
    const question = readLayout(builder).sections[0]?.questions?.[0];
    expect(question?.required).toBe(true);
    expect(question?.helpText).toBe('From 0 to ');
    expect(question?.widget).toBeNull();
  });

  it('types the section title and description', async () => {
    const { form, builder } = await prepared();
    await form.apply(
      { kind: 'insert', target: FORM_SECTION_TITLE, text: 'Feed' },
      MARA,
      world.env
    );
    await form.apply(
      { kind: 'insert', target: FORM_SECTION_TITLE, text: 'back' },
      MARA,
      world.env
    );
    await form.apply(
      { kind: 'insert', target: FORM_SECTION_DESCRIPTION, text: 'Tell us.' },
      MARA,
      world.env
    );
    const section = readLayout(builder).sections[0];
    expect(section?.title).toBe('Feedback');
    expect(section?.description).toBe('Tell us.');
  });

  it('keeps a question the visitor added to the builder meanwhile', async () => {
    const { form, builder, room } = await prepared();
    await form.apply(questionOp('a', 'short'), MARA, world.env);
    // The visitor adds a question in the builder, which sends its update to the room.
    const before = builder.oplogVersion();
    const { applyLayout } = await import(
      '@macro-inc/collaboration/forms/layout'
    );
    const layout = readLayout(builder);
    applyLayout(builder, layout, {
      sections: layout.sections.map((section) => ({
        ...section,
        questions: [
          ...(section.questions ?? []),
          {
            id: 'visitor-q',
            column: 'c',
            helpText: '',
            required: false,
            widget: null,
          },
        ],
      })),
    });
    builder.commit();
    room.registerPeer(builder.peerId, world.store.session.userId as string);
    room.applyUpdates(
      [builder.export({ mode: 'update', from: before })],
      world.store.session.userId as string
    );
    await form.apply(questionOp('b', 'short'), MARA, world.env);
    const ids = (readLayout(room.doc).sections[0]?.questions ?? []).map(
      (q) => q.id
    );
    expect(ids).toEqual(
      expect.arrayContaining([
        fids.question('a'),
        'visitor-q',
        fids.question('b'),
      ])
    );
  });

  it('ignores a question the visitor removed for help text', async () => {
    const { form, builder } = await prepared();
    await expect(
      form.apply(
        { kind: 'insert', target: helpTarget('missing'), text: 'x' },
        MARA,
        world.env
      )
    ).resolves.toBeUndefined();
    expect(readLayout(builder).sections[0]?.questions ?? []).toHaveLength(0);
  });

  it('publishes the layout into the form', async () => {
    const { form } = await prepared();
    await form.apply(questionOp('a', 'short'), MARA, world.env);
    expect(
      formsTable(world.store).get(fids.form)?.sections[0]?.questions
    ).toHaveLength(0);
    await form.apply({ kind: 'publish' }, MARA, world.env);
    const questions = formsTable(world.store).get(fids.form)?.sections[0]
      ?.questions;
    expect(questions).toHaveLength(1);
    expect(questions?.[0]?.column).toBe(fids.database.column('a'));
  });

  it('rejects an unknown op, type or target', async () => {
    const { form } = await prepared();
    await expect(form.apply({ kind: 'nope' }, MARA, world.env)).rejects.toThrow(
      /unknown op/
    );
    await expect(
      form.apply(questionOp('a', 'hologram'), MARA, world.env)
    ).rejects.toThrow(/unknown question type/);
    await expect(
      form.apply(
        { kind: 'insert', target: 'nowhere', text: 'x' },
        MARA,
        world.env
      )
    ).rejects.toThrow(/unknown target/);
  });
});

describe('presence', () => {
  it('shows a box for the agent and hides it on finish', async () => {
    const { form } = await prepared();
    await form.apply(questionOp('a', 'short'), MARA, world.env);
    expect(world.overlay.list().map((entry) => entry.agentId)).toEqual([
      'mara',
    ]);
    form.finish(FILE, world.env);
    expect(world.overlay.list()).toHaveLength(0);
  });
});
