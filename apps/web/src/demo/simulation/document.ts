/**
 * A colleague's edit to a Markdown document while it may be open: the
 * change is made on a copy of the document's room under the author's own
 * peer, then goes through the room like an editor's update (stored, and
 * sent to every open editor), so an open document shows it live and the
 * history names the author.
 */
import { Mirror } from '@loro-mirror/core';
import { MARKDOWN_LORO_SCHEMA } from '@macro-inc/lexical-core/markdown-loro-schema';
import {
  markdownToStableState,
  seedPeerId,
} from '../handlers/documents-editors/content/markdown-loro';
import { openRoom } from '../handlers/documents-editors/sync/rooms';
import type { DemoStore } from '../store/store';

type Block = { $?: { id?: string }; [key: string]: unknown };
type MarkdownState = { root: { children?: Block[]; [key: string]: unknown } };

async function awaitMirrorSync(): Promise<void> {
  for (let turn = 0; turn < 3; turn += 1) await Promise.resolve();
}

/**
 * Changes the document's top-level blocks as `userId`; false when the
 * document has no Markdown room or the room refused the change.
 */
async function editBlocks(
  store: DemoStore,
  documentId: string,
  userId: string,
  change: (blocks: Block[]) => Block[]
): Promise<boolean> {
  const room = await openRoom(documentId, store);
  if (!room.initialized || room.kind !== 'markdown') return false;
  const copy = room.doc.fork();
  const peer = seedPeerId(`sim:${documentId}`, userId);
  copy.setPeerId(peer);
  const before = copy.oplogVersion();
  const mirror = new Mirror({ doc: copy, schema: MARKDOWN_LORO_SCHEMA });
  try {
    const state = mirror.getState() as unknown as MarkdownState;
    const next: MarkdownState = {
      root: {
        ...state.root,
        children: change([...(state.root.children ?? [])]),
      },
    };
    mirror.setState(structuredClone(next) as never);
    mirror.sync();
    await awaitMirrorSync();
    copy.commit();
  } finally {
    mirror.dispose();
  }
  const update = copy.export({ mode: 'update', from: before });
  room.registerPeer(peer, userId);
  if (!room.applyUpdates([update], userId)) return false;
  room.broadcastUpdates(undefined, [update]);
  return true;
}

/** Appends `markdown` at the end; returns the new blocks' ids. */
export async function appendMarkdown(
  store: DemoStore,
  documentId: string,
  key: string,
  markdown: string,
  userId: string
): Promise<string[] | undefined> {
  const added = (markdownToStableState(key, markdown).root.children ??
    []) as Block[];
  const blockIds = added.flatMap((block) => (block.$?.id ? [block.$.id] : []));
  const done = await editBlocks(store, documentId, userId, (blocks) => [
    ...blocks,
    ...added,
  ]);
  return done ? blockIds : undefined;
}

/** Removes the top-level blocks with these ids. */
export async function removeBlocks(
  store: DemoStore,
  documentId: string,
  blockIds: readonly string[],
  userId: string
): Promise<boolean> {
  const drop = new Set(blockIds);
  return editBlocks(store, documentId, userId, (blocks) =>
    blocks.filter((block) => !drop.has(block.$?.id ?? ''))
  );
}

/** The document's top-level block ids, in order (for tests). */
export async function blockIdsOf(
  store: DemoStore,
  documentId: string
): Promise<string[]> {
  const room = await openRoom(documentId, store);
  const json = room.doc.toJSON() as { root?: { children?: Block[] } };
  return (json.root?.children ?? []).flatMap((block) =>
    block.$?.id ? [block.$.id] : []
  );
}
