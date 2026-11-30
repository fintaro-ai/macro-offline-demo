import { LoroManager } from '@macro-inc/collaboration/collab/manager';
import { createNoopLiveSyncSource } from '@macro-inc/collaboration/collab/source';
import { MARKDOWN_LORO_SCHEMA } from '@macro-inc/lexical-core/markdown-loro-schema';
import { markdownToLoroSnapshot } from '@macro-inc/lexical-core/markdown-loro-snapshot';
import { LoroDoc } from 'loro-crdt';
import { describe, expect, it } from 'vitest';
import { DocumentOpsBody } from '../endpoints/document-ops';
import { applyDocumentOps, documentRevision } from './run';

const DOC = 'doc-1';

type Node = {
  $?: { id?: string };
  type?: string;
  text?: string;
  children?: Node[];
};

async function setup(md: string) {
  const snapshot = (await markdownToLoroSnapshot(md))!;
  const manager = new LoroManager(MARKDOWN_LORO_SCHEMA, { documentId: DOC });
  (await manager.initializeFromSnapshot(snapshot))._unsafeUnwrap();
  const peer = new LoroDoc();
  peer.import(snapshot);
  return { manager, peer };
}

function blocks(doc: LoroDoc): Node[] {
  return (doc.toJSON() as { root: Node }).root.children ?? [];
}

function textOf(node: Node): string {
  return (node.text ?? '') + (node.children ?? []).map(textOf).join('');
}

function sync(from: LoroDoc, to: LoroDoc) {
  to.import(from.export({ mode: 'update', from: to.oplogVersion() }));
}

function idOf(node: Node): string {
  return node.$!.id!;
}

const source = () => createNoopLiveSyncSource(DOC);

describe('applyDocumentOps', () => {
  it('reopens with all occurrences replaced and the appended paragraph', async () => {
    const { manager, peer } = await setup('Old and Old.\n\nOld.');
    const [first, second] = blocks(peer).map(idOf);
    const live = source();
    const result = await applyDocumentOps(
      manager,
      {
        ...live,
        pushUpdate: async (updates) => {
          for (const update of updates) peer.import(update);
          return true;
        },
      },
      {
        ops: [
          {
            kind: 'replaceText',
            node: first!,
            find: 'Old',
            to: 'New',
            scope: { kind: 'all' },
          },
          {
            kind: 'replaceText',
            node: second!,
            find: 'Old',
            to: 'New',
            scope: { kind: 'all' },
          },
          {
            kind: 'insertNode',
            ref: 'last',
            spec: { block: 'paragraph', text: 'Appended paragraph.' },
            at: { appendToRoot: true },
          },
        ],
      }
    );

    expect(result).toMatchObject({ ok: true, applied: 3 });
    const reopened = new LoroDoc();
    reopened.import(peer.export({ mode: 'snapshot' }));
    expect(blocks(reopened).map(textOf)).toEqual([
      'New and New.',
      'New.',
      'Appended paragraph.',
    ]);
  });

  it('reports zero applied edits when the batch leaves the document unchanged', async () => {
    const { manager, peer } = await setup('Text.');
    const [node] = blocks(peer).map(idOf);
    const read = await applyDocumentOps(manager, source(), { ops: [] });

    const result = await applyDocumentOps(manager, source(), {
      ops: [{ kind: 'appendText', node: node!, text: '' }],
    });

    expect(result).toEqual(read);
    expect(result).toMatchObject({ applied: 0 });
  });

  it('does not report a write if the sync service did not acknowledge it', async () => {
    const { manager, peer } = await setup('Text.');
    const [node] = blocks(peer).map(idOf);
    await expect(
      applyDocumentOps(
        manager,
        { ...source(), pushUpdate: async () => false },
        { ops: [{ kind: 'appendText', node: node!, text: ' More.' }] }
      )
    ).rejects.toThrow('sync service did not acknowledge');
    expect(blocks(peer).map(textOf)).toEqual(['Text.']);
  });

  it('applies ops in order and reaches other peers', async () => {
    const { manager, peer } = await setup('First.\n\nSecond.');
    const [first, second] = blocks(peer).map(idOf);
    const result = await applyDocumentOps(manager, source(), {
      ops: [
        { kind: 'setText', node: first!, text: 'Eins.' },
        {
          kind: 'insertNode',
          ref: 'h',
          spec: { block: 'heading', level: 2, text: 'Neu' },
          at: { after: first! },
        },
        { kind: 'appendText', node: 'h', text: '!' },
        { kind: 'removeNode', node: second! },
      ],
    });
    expect(result).toMatchObject({ ok: true, applied: 4 });
    sync(manager.doc, peer);
    expect(blocks(peer).map(textOf)).toEqual(['Eins.', 'Neu!']);
    if (!result.ok) throw new Error('unreachable');
    expect(idOf(blocks(peer)[1]!)).toBe(result.refs.h);
  });

  it('keeps ids of untouched blocks', async () => {
    const { manager, peer } = await setup('Keep.\n\nChange.');
    const [keep, change] = blocks(peer).map(idOf);
    await applyDocumentOps(manager, source(), {
      ops: [{ kind: 'setText', node: change!, text: 'Changed.' }],
    });
    sync(manager.doc, peer);
    expect(blocks(peer).map(idOf)).toEqual([keep, change]);
  });

  it('applies nothing when one op fails', async () => {
    const { manager, peer } = await setup('Only.');
    const before = blocks(peer).map(textOf);
    const [only] = blocks(peer).map(idOf);
    const result = await applyDocumentOps(manager, source(), {
      ops: [
        { kind: 'setText', node: only!, text: 'Changed.' },
        { kind: 'setText', node: 'missing', text: 'x' },
      ],
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'invalid_op',
      opIndex: 1,
    });
    sync(manager.doc, peer);
    expect(blocks(peer).map(textOf)).toEqual(before);
  });

  it('refuses a stale revision and reports the current one', async () => {
    const { manager } = await setup('Text.');
    const current = await documentRevision(manager.mirror!.getState());
    const result = await applyDocumentOps(manager, source(), {
      expectedRevision: 'a'.repeat(64),
      ops: [],
    });
    expect(result).toMatchObject({
      ok: false,
      reason: 'conflict',
      revision: current,
    });
  });

  it('reads the revision with no ops and accepts it back', async () => {
    const { manager, peer } = await setup('Text.');
    const read = await applyDocumentOps(manager, source(), { ops: [] });
    if (!read.ok) throw new Error('read failed');
    const [node] = blocks(peer).map(idOf);
    const write = await applyDocumentOps(manager, source(), {
      expectedRevision: read.revision,
      ops: [{ kind: 'appendText', node: node!, text: ' More.' }],
    });
    expect(write).toMatchObject({ ok: true, applied: 1 });
    if (!write.ok) throw new Error('unreachable');
    expect(write.revision).not.toBe(read.revision);
  });

  it('rejects a ref label used twice', async () => {
    const { manager, peer } = await setup('Text.');
    const [node] = blocks(peer).map(idOf);
    const spec = { block: 'paragraph', text: 'x' } as const;
    const result = await applyDocumentOps(manager, source(), {
      ops: [
        { kind: 'insertNode', ref: 'a', spec, at: { after: node! } },
        { kind: 'insertNode', ref: 'a', spec, at: { after: node! } },
      ],
    });
    expect(result).toMatchObject({ ok: false, opIndex: 1 });
  });

  it('treats prototype names as ordinary ref labels', async () => {
    const { manager, peer } = await setup('Text.');
    const [node] = blocks(peer).map(idOf);
    const result = await applyDocumentOps(manager, source(), {
      ops: [
        {
          kind: 'insertNode',
          ref: 'toString',
          spec: { block: 'paragraph', text: 'x' },
          at: { after: node! },
        },
        { kind: 'appendText', node: 'toString', text: 'y' },
      ],
    });
    expect(result).toMatchObject({ ok: true, applied: 2 });
    sync(manager.doc, peer);
    expect(blocks(peer).map(textOf)).toEqual(['Text.', 'xy']);
  });
});

describe('DocumentOpsBody', () => {
  const base = {
    documentId: '0199a1b2-0000-7000-8000-000000000001',
    documentToken: 't',
  };

  it('fills defaults for scope and on', () => {
    const parsed = DocumentOpsBody.parse({
      ...base,
      ops: [{ kind: 'formatText', node: 'n', match: 'x', format: 'bold' }],
    });
    expect(parsed.ops[0]).toMatchObject({ on: true, scope: { kind: 'all' } });
  });

  it('rejects ops outside the deterministic subset', () => {
    expect(
      DocumentOpsBody.safeParse({
        ...base,
        ops: [{ kind: 'setImageUrl', node: 'n', url: 'https://x' }],
      }).success
    ).toBe(false);
    expect(
      DocumentOpsBody.safeParse({
        ...base,
        ops: [
          {
            kind: 'insertNode',
            ref: 'r',
            spec: { block: 'html-render', html: '<b/>' },
            at: { appendToRoot: true },
          },
        ],
      }).success
    ).toBe(false);
  });
});
