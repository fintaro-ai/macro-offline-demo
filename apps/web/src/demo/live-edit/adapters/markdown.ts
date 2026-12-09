/**
 * Live editing of a Markdown document (the `md` block).
 *
 * The technique: the real editor is a collaborator of the demo's sync room
 * (`handlers/documents-editors/sync`), which holds the document as a Loro
 * document and relays every accepted update to each editor that has it open.
 * An agent is one more collaborator: each of its edits is made on a copy of
 * the room's document under the agent's own peer id, exported as a Loro
 * update, accepted by the room (saved, blamed on the agent) and broadcast.
 * The open editor merges it the way it merges a colleague's, so the text
 * appears character by character in the real block, with no reload and no
 * request. (`simulation/document.ts` does the same for its agent teammate.)
 * The editor's own commands are not driven: they would need its focus, and
 * they write as the viewer.
 *
 * The edit vocabulary (what a scene's `op` and `type` steps say):
 *
 * - `{ kind: 'block', target, prefix? }` appends an empty block named `target`;
 *   `prefix` is the Markdown that makes its kind: `''` (paragraph, the
 *   default), `'## '` (heading), `'- '` (bullet), `'1. '` (numbered), `'> '` (quote).
 * - `insert` / `delete` (typed text) change the end of the block `target`.
 * - `{ kind: 'remove', target }` takes the block out again.
 *
 * `target` is a name the scene makes up; the adapter keeps the block ids it
 * derived from it (deterministic per document, so a rerun finds the same ids).
 */
import { Mirror } from '@loro-mirror/core';
import { MARKDOWN_LORO_SCHEMA } from '@macro-inc/lexical-core/markdown-loro-schema';
import {
  buildNewMarkdownSnapshot,
  markdownToStableState,
  seedPeerId,
} from '../../handlers/documents-editors/content/markdown-loro';
import {
  type DemoDocumentRow,
  documentsTable,
} from '../../handlers/documents-editors/model';
import {
  openRoom,
  putSyncSnapshot,
  roomIfExists,
  type SyncRoom,
} from '../../handlers/documents-editors/sync/rooms';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  isDeleteOp,
  isInsertOp,
  type LiveFileRef,
  type PresencePosition,
  pickText,
} from '../types';
import {
  caretRectAtEnd,
  editorHolding,
  editorRoots,
  showRoute,
  waitFor,
} from './dom';

/** A node of the document's Lexical state as the Loro schema stores it. */
export type MdNode = {
  $?: { id?: string };
  type?: string;
  text?: string;
  children?: MdNode[];
  [field: string]: unknown;
};
type MdState = { root: { children?: MdNode[]; [field: string]: unknown } };

/** The agent's stand-in account when a scene gives it none. */
function accountOf(agent: AgentSpec): string {
  return agent.userId ?? `macro|${agent.id}@agents.demo.invalid`;
}

/** The first text leaf under `node`, with the list it sits in. */
function firstLeaf(
  node: MdNode
): { parent: MdNode; index: number; leaf: MdNode } | undefined {
  const children = node.children ?? [];
  for (const [index, child] of children.entries()) {
    if (child.type === 'text') return { parent: node, index, leaf: child };
    const inner = firstLeaf(child);
    if (inner) return inner;
  }
  return undefined;
}

function lastLeaf(
  node: MdNode
): { parent: MdNode; index: number; leaf: MdNode } | undefined {
  const children = node.children ?? [];
  for (let index = children.length - 1; index >= 0; index -= 1) {
    const child = children[index] as MdNode;
    if (child.type === 'text') return { parent: node, index, leaf: child };
    const inner = lastLeaf(child);
    if (inner) return inner;
  }
  return undefined;
}

/** The text of a block: its text leaves, in order. */
export function textOfBlock(block: MdNode): string {
  if (block.type === 'text') return block.text ?? '';
  return (block.children ?? []).map(textOfBlock).join('');
}

/**
 * The empty block of a kind: the converted Markdown of `<prefix>x` with its
 * text taken out. Ids come from `key` and are the same every time.
 */
export function emptyBlock(key: string, prefix: string): MdNode {
  const state = markdownToStableState(key, `${prefix}x`) as unknown as MdState;
  const block = state.root.children?.[0];
  if (!block) throw new Error(`live-edit: "${prefix}" makes no block`);
  const found = firstLeaf(block);
  if (found) found.parent.children?.splice(found.index, 1);
  return block;
}

/** The leaf an empty block's first character goes into: a copy of the template's. */
function leafTemplate(key: string, prefix: string): MdNode {
  const state = markdownToStableState(key, `${prefix}x`) as unknown as MdState;
  const found = state.root.children?.[0] && firstLeaf(state.root.children[0]);
  if (!found) throw new Error(`live-edit: "${prefix}" has no text`);
  return found.leaf;
}

/** The block with `text` added at its end (in its last leaf, or in a new one). */
export function appendToBlock(
  block: MdNode,
  text: string,
  leaf: () => MdNode
): MdNode {
  const next = structuredClone(block);
  const found = lastLeaf(next);
  if (found) {
    found.leaf.text = `${found.leaf.text ?? ''}${text}`;
    return next;
  }
  // An empty block: the first character brings the text leaf.
  const fresh = structuredClone(leaf());
  fresh.text = text;
  const holder = innermostParent(next);
  holder.children = [...(holder.children ?? []), fresh];
  return next;
}

/** Where an empty block's text leaf goes: the deepest element along its first children. */
function innermostParent(block: MdNode): MdNode {
  let node = block;
  for (;;) {
    const first = node.children?.[0];
    if (!first || first.type === 'text') return node;
    node = first;
  }
}

/** The block with `count` characters taken off its end; a leaf left empty goes. */
export function trimBlock(block: MdNode, count: number): MdNode {
  const next = structuredClone(block);
  let left = count;
  while (left > 0) {
    const found = lastLeaf(next);
    if (!found) break;
    const text = found.leaf.text ?? '';
    if (text.length > left) {
      found.leaf.text = text.slice(0, text.length - left);
      break;
    }
    left -= text.length;
    found.parent.children?.splice(found.index, 1);
  }
  return next;
}

async function settleMirror(): Promise<void> {
  for (let turn = 0; turn < 3; turn += 1) await Promise.resolve();
}

/**
 * Changes the document's top-level blocks as `userId` on a copy of the room
 * and sends the result through the room like an editor's update. False when
 * the room is no Markdown room or refuses the update.
 */
export async function writeBlocks(
  room: SyncRoom,
  documentId: string,
  userId: string,
  change: (blocks: MdNode[]) => MdNode[] | undefined
): Promise<boolean> {
  if (!room.initialized || room.kind !== 'markdown') return false;
  const copy = room.doc.fork();
  const peer = seedPeerId(`live:${documentId}`, userId);
  copy.setPeerId(peer);
  const before = copy.oplogVersion();
  const mirror = new Mirror({ doc: copy, schema: MARKDOWN_LORO_SCHEMA });
  try {
    const state = mirror.getState() as unknown as MdState;
    const next = change([...(state.root.children ?? [])]);
    if (!next) return false;
    mirror.setState(
      structuredClone({ root: { ...state.root, children: next } }) as never
    );
    mirror.sync();
    await settleMirror();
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

/** What a run keeps for the block of a target. */
type Target = { id: string; prefix: string };

/** The seed text of a created note: its heading, the document's name. */
function seedMarkdown(name: string): string {
  return `# ${name}`;
}

class MarkdownAdapter implements EditorAdapter {
  readonly kind = 'markdown' as const;
  /** The blocks the run made, by the scene's name for them. */
  private targets = new Map<string, Target>();
  private leaves = new Map<string, MdNode>();
  /** Agents with a cursor on screen. */
  private shown = new Set<string>();
  private documentId = '';
  private documentName = '';

  private store(): DemoStore {
    return getDemoStore();
  }

  private viewer(): string {
    return this.store().session.userId ?? 'macro|lena.hofer@alpenblick.example';
  }

  /** The seed blocks (their ids are fixed by the document's key). */
  private seedBlocks(): MdNode[] {
    const state = markdownToStableState(
      `doc:${this.documentId}`,
      seedMarkdown(this.documentName)
    ) as unknown as MdState;
    return state.root.children ?? [];
  }

  private rememberFile(file: LiveFileRef, env: AdapterEnv): void {
    this.documentId = file.id;
    this.documentName = pickText(file.name, env.locale);
    this.targets = new Map();
    this.leaves = new Map();
  }

  /** The row in Drive, restored if the visitor removed it. */
  private ensureRow(file: LiveFileRef, env: AdapterEnv): void {
    const store = this.store();
    const table = documentsTable(store);
    const now = new Date().toISOString();
    const existing = table.get(file.id);
    if (existing) {
      if (existing.deletedAt) table.update(file.id, { deletedAt: null });
      return;
    }
    const owner = this.viewer();
    const row: DemoDocumentRow = {
      id: file.id,
      __typename: 'GraphqlSoupDocument',
      entityType: 'DOCUMENT',
      name: pickText(file.name, env.locale),
      displayName: pickText(file.name, env.locale),
      ownerId: owner,
      ownerType: 'USER',
      fileType: file.fileType,
      projectId: null,
      createdAt: now,
      updatedAt: now,
      viewedAt: now,
      deletedAt: null,
      subType: null,
      isFavorited: false,
      properties: [],
      documentSubType: null,
      documentVersionId: 1,
      sha: null,
      contentKey: null,
      createdBy: owner,
      teamAccess: 'edit',
      source: 'documents-editors',
    };
    table.insert(row);
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.rememberFile(file, env);
    this.ensureRow(file, env);
    const store = this.store();
    if (!roomIfExists(file.id, store)) {
      const built = await buildNewMarkdownSnapshot(
        `doc:${file.id}`,
        seedMarkdown(this.documentName),
        this.viewer(),
        new Date()
      );
      putSyncSnapshot(store, file.id, built.snapshot, 'markdown', built.peers);
      return;
    }
    await this.restoreSeed();
  }

  /** Puts the document's blocks back to the seed through the room, as the viewer. */
  private async restoreSeed(): Promise<void> {
    const room = await openRoom(this.documentId, this.store());
    const seed = this.seedBlocks();
    await writeBlocks(room, this.documentId, this.viewer(), (blocks) => {
      const same =
        blocks.length === seed.length &&
        blocks.every((block, index) => block.$?.id === seed[index]?.$?.id);
      // Nothing to take back: no edit, no history entry.
      return same ? undefined : structuredClone(seed);
    });
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    showRoute(file.route({ touch: env.touch }));
    await waitFor(() => editorHolding(this.documentName), {
      signal: env.signal,
      timeoutMs: 30_000,
    });
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    const room = await openRoom(this.documentId, this.store());
    const userId = accountOf(agent);

    if (op.kind === 'block') {
      const target = String(op.target);
      const prefix = typeof op.prefix === 'string' ? op.prefix : '';
      await this.addBlock(room, userId, target, prefix);
    } else if (op.kind === 'remove') {
      await this.removeBlock(room, userId, String(op.target));
    } else if (isInsertOp(op)) {
      await this.edit(room, userId, op.target, (block, leaf) =>
        appendToBlock(block, op.text, leaf)
      );
    } else if (isDeleteOp(op)) {
      await this.edit(room, userId, op.target, (block) =>
        trimBlock(block, op.count)
      );
    } else {
      throw new Error(`live-edit markdown: unknown op "${op.kind}"`);
    }
    if (env.signal.aborted) return;
    await this.showCursor(room, agent, String(op.target), env);
  }

  private async addBlock(
    room: SyncRoom,
    userId: string,
    target: string,
    prefix: string
  ): Promise<void> {
    const key = `live:${this.documentId}:${target}`;
    const block = emptyBlock(key, prefix);
    this.targets.set(target, { id: block.$?.id ?? '', prefix });
    this.leaves.set(target, leafTemplate(key, prefix));
    await writeBlocks(room, this.documentId, userId, (blocks) =>
      blocks.some((each) => each.$?.id === block.$?.id)
        ? undefined
        : [...blocks, block]
    );
  }

  private async removeBlock(
    room: SyncRoom,
    userId: string,
    target: string
  ): Promise<void> {
    const known = this.targets.get(target);
    if (!known) return;
    await writeBlocks(room, this.documentId, userId, (blocks) =>
      blocks.some((each) => each.$?.id === known.id)
        ? blocks.filter((each) => each.$?.id !== known.id)
        : undefined
    );
    this.targets.delete(target);
  }

  private async edit(
    room: SyncRoom,
    userId: string,
    target: string,
    change: (block: MdNode, leaf: () => MdNode) => MdNode
  ): Promise<void> {
    const known = this.targets.get(target);
    if (!known) throw new Error(`live-edit markdown: no block "${target}"`);
    const leaf = () => this.leaves.get(target) as MdNode;
    await writeBlocks(room, this.documentId, userId, (blocks) => {
      const index = blocks.findIndex((each) => each.$?.id === known.id);
      // A block the visitor removed is not written again.
      if (index < 0) return undefined;
      const next = [...blocks];
      next[index] = change(blocks[index] as MdNode, leaf);
      return next;
    });
  }

  /** The agent's cursor: at the end of the block it just wrote. */
  private async showCursor(
    room: SyncRoom,
    agent: AgentSpec,
    target: string,
    env: AdapterEnv
  ): Promise<void> {
    const known = this.targets.get(target);
    if (!known) return;
    const state = room.doc.toJSON() as { root?: { children?: MdNode[] } };
    const index = (state.root?.children ?? []).findIndex(
      (block) => block.$?.id === known.id
    );
    if (index < 0) return;
    this.shown.add(agent.id);
    let found: HTMLElement | undefined;
    env.overlay.place(agent.id, {
      kind: 'caret',
      rects: () => {
        // The editor is looked up again only when the one found has gone.
        if (!found?.isConnected) {
          found = editorHolding(this.documentName) ?? editorRoots()[0];
        }
        const element = found?.children[index];
        const rect = element && caretRectAtEnd(element);
        return rect ? [rect] : [];
      },
    });
  }

  async presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): Promise<void> {
    if (!position) {
      this.shown.delete(agent.id);
      env.overlay.place(agent.id, undefined);
      return;
    }
    const room = await openRoom(this.documentId, this.store());
    await this.showCursor(room, agent, position.target, env);
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.rememberFile(file, env);
    this.ensureRow(file, env);
    await this.restoreSeed();
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
  }
}

/** The one adapter of the Markdown kind. */
export function createMarkdownAdapter(): EditorAdapter {
  return new MarkdownAdapter();
}
