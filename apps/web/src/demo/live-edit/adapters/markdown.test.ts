/**
 * The Markdown adapter against a real demo room: an agent's keystrokes arrive
 * in a second Loro document (standing in for the open editor) the way a
 * collaborator's do, parallel agents do not trample each other, and a second
 * run starts from the seed.
 */
import { LoroDoc } from 'loro-crdt';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import {
  openRoom,
  type SyncRoom,
} from '../../handlers/documents-editors/sync/rooms';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { createOverlayStore } from '../overlay';
import type { AdapterEnv, AgentSpec, LiveFileRef } from '../types';
import { createMarkdownAdapter, type MdNode, textOfBlock } from './markdown';

const FILE: LiveFileRef = {
  id: ids.uuid('live-edit:test-note'),
  fileType: 'md',
  name: { de: 'Testnotiz', en: 'Test note' },
  created: true,
  route: () => '/md/x',
};

const MARA: AgentSpec = {
  id: 'mara',
  name: 'Mara',
  color: 'blue',
  role: 'writer',
};
const JONAS: AgentSpec = {
  id: 'jonas',
  name: 'Jonas',
  color: 'green',
  role: 'editor',
};

beforeAll(async () => {
  await Promise.all([loadDemoSeeds(), loadDemoDomains()]);
}, 180_000);

let store: DemoStore;
let env: AdapterEnv;
const overlay = createOverlayStore();

beforeEach(async () => {
  store = new DemoStore('en');
  const world = seedWorld('en', new Date());
  await store.load({
    locale: 'en',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
  env = {
    locale: 'en',
    touch: false,
    signal: new AbortController().signal,
    overlay: overlay.overlay,
  };
});

function blocksOf(room: SyncRoom): MdNode[] {
  return (
    (room.doc.toJSON() as { root?: { children?: MdNode[] } }).root?.children ??
    []
  );
}

const textsOf = (room: SyncRoom) => blocksOf(room).map(textOfBlock);

/** A second document that receives what the room broadcasts, like an open editor. */
function attachEditor(room: SyncRoom) {
  const editor = new LoroDoc();
  editor.import(room.snapshot());
  const updates: Uint8Array[] = [];
  room.connections.add({
    sendInitialSync: () => undefined,
    sendAwareness: () => undefined,
    sendUpdate: (update) => {
      updates.push(update);
      editor.import(update);
    },
  });
  const texts = () =>
    (
      (editor.toJSON() as { root?: { children?: MdNode[] } }).root?.children ??
      []
    ).map(textOfBlock);
  return { texts, updates };
}

async function type(
  adapter: ReturnType<typeof createMarkdownAdapter>,
  agent: AgentSpec,
  target: string,
  text: string
) {
  for (const char of text) {
    await adapter.apply({ kind: 'insert', target, text: char }, agent, env);
  }
}

describe('prepare', () => {
  it('creates the note in Drive with its heading as the only content', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    const row = store
      .table<{ name: string; fileType: string }>('documents')
      .get(FILE.id);
    expect(row).toMatchObject({ name: 'Test note', fileType: 'md' });
    const room = await openRoom(FILE.id, store);
    expect(room.kind).toBe('markdown');
    expect(textsOf(room)).toEqual(['Test note']);
  });

  it('restores the seed when the note already holds an earlier run', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'block', target: 'intro' }, MARA, env);
    await type(adapter, MARA, 'intro', 'Hello');
    const room = await openRoom(FILE.id, store);
    expect(textsOf(room)).toEqual(['Test note', 'Hello']);

    await adapter.prepare(FILE, env);
    expect(textsOf(room)).toEqual(['Test note']);
    // A third prepare finds nothing to take back and writes nothing.
    const before = room.doc.oplogVersion().toJSON();
    await adapter.prepare(FILE, env);
    expect(room.doc.oplogVersion().toJSON()).toEqual(before);
  });

  it('brings back a note the visitor deleted', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    store.table<{ deletedAt: string | null }>('documents').update(FILE.id, {
      deletedAt: new Date().toISOString(),
    });
    await adapter.prepare(FILE, env);
    expect(
      store.table<{ deletedAt: string | null }>('documents').get(FILE.id)
        ?.deletedAt
    ).toBeNull();
  });
});

describe('typing', () => {
  it('reaches an open editor character by character, as the agent', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    const room = await openRoom(FILE.id, store);
    const editor = attachEditor(room);

    await adapter.apply({ kind: 'block', target: 'intro' }, MARA, env);
    expect(editor.texts()).toEqual(['Test note', '']);

    const seen: string[] = [];
    for (const char of 'Hallo') {
      await adapter.apply(
        { kind: 'insert', target: 'intro', text: char },
        MARA,
        env
      );
      seen.push(editor.texts()[1] ?? '');
    }
    expect(seen).toEqual(['H', 'Ha', 'Hal', 'Hall', 'Hallo']);
    // One update per keystroke, and the room holds the same text.
    expect(editor.updates).toHaveLength(6);
    expect(textsOf(room)).toEqual(['Test note', 'Hallo']);
  });

  it('takes characters back with delete, also across a text that is gone', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'block', target: 'intro' }, MARA, env);
    await adapter.apply(
      { kind: 'insert', target: 'intro', text: 'Hallx' },
      MARA,
      env
    );
    await adapter.apply(
      { kind: 'delete', target: 'intro', count: 1 },
      MARA,
      env
    );
    await adapter.apply(
      { kind: 'insert', target: 'intro', text: 'o' },
      MARA,
      env
    );
    const room = await openRoom(FILE.id, store);
    expect(textsOf(room)).toEqual(['Test note', 'Hallo']);

    await adapter.apply(
      { kind: 'delete', target: 'intro', count: 5 },
      MARA,
      env
    );
    expect(textsOf(room)).toEqual(['Test note', '']);
    // And typing starts again in the empty block.
    await adapter.apply(
      { kind: 'insert', target: 'intro', text: 'Neu' },
      MARA,
      env
    );
    expect(textsOf(room)).toEqual(['Test note', 'Neu']);
  });

  it('writes a bullet list item as a list, not as text with a dash', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply(
      { kind: 'block', target: 'point', prefix: '- ' },
      MARA,
      env
    );
    await type(adapter, MARA, 'point', 'Erster Punkt');
    const room = await openRoom(FILE.id, store);
    const block = blocksOf(room)[1];
    // The app's own list node, whatever it calls it: not a paragraph with a dash.
    expect(block?.type).toMatch(/list/);
    expect(textOfBlock(block as MdNode)).toBe('Erster Punkt');
  });

  it('gives every typed list item and table cell a node id of its own', async () => {
    // The editor binds nodes to their ids: two text nodes with one id are one
    // node to it, and only the last one typed shows.
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply(
      { kind: 'list', target: 'points', prefix: '- ', items: 3 },
      MARA,
      env
    );
    await adapter.apply(
      { kind: 'table', target: 'grid', rows: 2, cols: 2 },
      MARA,
      env
    );
    for (const [index, words] of ['Eins', 'Zwei', 'Drei'].entries()) {
      await type(adapter, MARA, `points#${index}`, words);
    }
    for (const [cell, words] of ['A', 'B', 'C', 'D'].entries()) {
      await type(
        adapter,
        MARA,
        `grid#${Math.floor(cell / 2)},${cell % 2}`,
        words
      );
    }
    const room = await openRoom(FILE.id, store);
    const seen: string[] = [];
    const visit = (node: MdNode) => {
      if (node.$?.id) seen.push(node.$.id);
      for (const child of node.children ?? []) visit(child);
    };
    for (const block of blocksOf(room)) visit(block);
    expect(new Set(seen).size).toBe(seen.length);
    expect(textOfBlock(blocksOf(room)[1] as MdNode)).toBe('EinsZweiDrei');
    expect(textOfBlock(blocksOf(room)[2] as MdNode)).toBe('ABCD');
  });

  it('lets two agents write into two blocks at once without losing a character', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'block', target: 'a' }, MARA, env);
    await adapter.apply({ kind: 'block', target: 'b' }, JONAS, env);
    const room = await openRoom(FILE.id, store);
    const editor = attachEditor(room);

    const first = 'Erster Agent schreibt hier';
    const second = 'Zweiter Agent schreibt dort';
    await Promise.all([
      type(adapter, MARA, 'a', first),
      type(adapter, JONAS, 'b', second),
    ]);

    expect(textsOf(room)).toEqual(['Test note', first, second]);
    expect(editor.texts()).toEqual(['Test note', first, second]);
  });

  it('attributes edits to the agent, not to the viewer', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'block', target: 'a' }, MARA, env);
    await type(adapter, MARA, 'a', 'x');
    const room = await openRoom(FILE.id, store);
    expect(Object.values(room.peers)).toContain(
      'macro|mara@agents.demo.invalid'
    );
  });

  it('puts a cursor on screen for the agent and takes it away at the end', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'block', target: 'a' }, MARA, env);
    expect(overlay.list().map((each) => each.agentId)).toContain('mara');
    adapter.finish(FILE, env);
    expect(overlay.list().map((each) => each.agentId)).not.toContain('mara');
  });

  it('refuses an unknown op and a block it never made', async () => {
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await expect(
      adapter.apply({ kind: 'sparkle', target: 'a' }, MARA, env)
    ).rejects.toThrow(/unknown op/);
    await expect(
      adapter.apply({ kind: 'insert', target: 'ghost', text: 'x' }, MARA, env)
    ).rejects.toThrow(/no block/);
  });

  it('sends no request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const adapter = createMarkdownAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'block', target: 'a' }, MARA, env);
    await type(adapter, MARA, 'a', 'abc');
    vi.unstubAllGlobals();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
