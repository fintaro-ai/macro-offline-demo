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
 * The edit vocabulary (what a scene's `op` and `type` steps say). Block
 * changes are pure functions in `markdown-blocks.ts`; this file writes them:
 *
 * - `{ kind: 'block', target, prefix?, after? }` adds an empty block named
 *   `target`; `prefix` is the Markdown that makes its kind: `''` (paragraph,
 *   the default), `'## '` (heading), `'- '` (bullet), `'1. '` (numbered),
 *   `'> '` (quote). It goes at the end, or right behind the block `after`.
 * - `{ kind: 'list', target, prefix, items, after? }` adds a list of `items`
 *   empty items (`'- '`, `'1. '`, or `'- [ ] '` for a checklist); typed text
 *   goes into one with the target `name#<item>` (from 0).
 * - `{ kind: 'table', target, rows, cols, after? }` adds a table whose first
 *   row is the header, every cell empty; typed text goes into a cell with the
 *   target `name#<row>,<col>` (from 0).
 * - `{ kind: 'check', target: 'name#<item>', checked? }` ticks a checklist item.
 * - `insert` / `delete` (typed text) change the end of the block (or cell, or
 *   item) `target`; after `strike` they work at the caret instead.
 * - `{ kind: 'select', target, find }` shows the agent's selection over the
 *   phrase `find` (a `LiveText`) of the block, without writing.
 * - `{ kind: 'strike', target, find }` marks the phrase as struck through, as
 *   a tracked deletion looks, and puts the caret right behind it: the typed
 *   replacement lands there. `{ kind: 'accept', target }` takes the block's
 *   suggestions over (struck text goes). The editor has no suggestion mode, so
 *   this is how a suggested edit is shown.
 * - `{ kind: 'remove', target }` takes the block out again.
 *
 * `target` is a name the scene makes up; the adapter keeps the block ids it
 * derived from it (deterministic per document, so a rerun finds the same ids).
 * A seed block (`LiveFileRef.seed`) is `seed:<n>` from 0, the heading first.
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
  type LiveText,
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
import {
  acceptStrikes,
  appendToBlock,
  changeNodeAt,
  derivedId,
  emptyBlock,
  emptyList,
  emptyTable,
  firstLeaf,
  insertAt,
  leafTemplate,
  type MdNode,
  offsetOfPhrase,
  parseTarget,
  removeBefore,
  setChecked,
  strikePhrase,
  textOfBlock,
  trimBlock,
} from './markdown-blocks';
import { followDelta, scrollerOf, subElement, textRects } from './markdown-dom';

// The pure helpers keep their old home for importers of this module.
export {
  appendToBlock,
  emptyBlock,
  type MdNode,
  textOfBlock,
  trimBlock,
} from './markdown-blocks';

type MdState = { root: { children?: MdNode[]; [field: string]: unknown } };

/** The agent's stand-in account when a scene gives it none. */
function accountOf(agent: AgentSpec): string {
  return agent.userId ?? `macro|${agent.id}@agents.demo.invalid`;
}

function isLiveText(value: unknown): value is LiveText {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as LiveText).de === 'string' &&
    typeof (value as LiveText).en === 'string'
  );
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
  let update: Uint8Array;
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
    update = copy.export({ mode: 'update', from: before });
  } finally {
    mirror.dispose();
    // The copy is one per edit and holds the document's history: give its
    // memory back now, not when the collector gets to it (thousands of
    // keystrokes otherwise pile up in the page's WebAssembly memory).
    copy.free();
  }
  room.registerPeer(peer, userId);
  if (!room.applyUpdates([update], userId)) return false;
  room.broadcastUpdates(undefined, [update]);
  return true;
}

/** How long the page stays where the visitor scrolled it. */
const VISITOR_SCROLL_HOLD_MS = 5_000;
/** The page moves in one step (a smooth scroll lags the cursors drawn over it); the next look waits a moment. */
const FOLLOW_SETTLE_MS = 400;
/** An agent that wrote within this long is at work. */
const OTHER_AT_WORK_MS = 2_500;
/** Room the followed caret keeps from the window's top (the header) and bottom (the dock, a phone's own dock). */
const FOLLOW_TOP_MARGIN = 96;
const FOLLOW_BOTTOM_MARGIN = 190;
const FOLLOW_BOTTOM_MARGIN_TOUCH = 260;

/** What a run keeps for the block of a target. */
type Target = { id: string; prefix: string };

/** The seed of a created note when the scene gives none: its heading, the document's name. */
function defaultSeed(name: string): string {
  return `# ${name}`;
}

/** The text leaf of a block that never had one (a seed block with no text). */
const PLAIN_LEAF: MdNode = {
  type: 'text',
  text: '',
  format: 0,
  detail: 0,
  mode: 'normal',
  style: '',
  version: 1,
};

class MarkdownAdapter implements EditorAdapter {
  readonly kind = 'markdown' as const;
  /** The blocks the run made (and the seed's), by the scene's name for them. */
  private targets = new Map<string, Target>();
  private leaves = new Map<string, MdNode>();
  /** Where typing goes in a block after a suggestion: an offset into its text. */
  private carets = new Map<string, number>();
  /** A selection an agent shows over a phrase of a block. */
  private selections = new Map<string, { offset: number; length: number }>();
  /** Agents with a cursor on screen. */
  private shown = new Set<string>();
  /** Counts the writes of every agent, so a cursor looks its block up again after any of them. */
  private revision = 0;
  private documentId = '';
  private documentName = '';
  private seedText = '';
  /** When the visitor last scrolled the page themselves; the page then stays where they put it. */
  private visitorScrolledAt = Number.NEGATIVE_INFINITY;
  private followedAt = Number.NEGATIVE_INFINITY;
  /** Each agent's writing place and when it last wrote, so following one never turns the page away from another at work. */
  private places = new Map<
    string,
    { rects: () => readonly { top: number; height: number }[]; at: number }
  >();
  private watching: AbortController | undefined;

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
      this.seedText
    ) as unknown as MdState;
    return state.root.children ?? [];
  }

  private rememberFile(file: LiveFileRef, env: AdapterEnv): void {
    this.documentId = file.id;
    this.documentName = pickText(file.name, env.locale);
    this.seedText = file.seed
      ? pickText(file.seed, env.locale)
      : defaultSeed(this.documentName);
    this.targets = new Map();
    this.leaves = new Map();
    this.carets = new Map();
    this.selections = new Map();
    this.places.clear();
    for (const [index, block] of this.seedBlocks().entries()) {
      this.targets.set(`seed:${index}`, { id: block.$?.id ?? '', prefix: '' });
      const found = firstLeaf(block);
      if (found) this.leaves.set(`seed:${index}`, found.leaf);
    }
  }

  /** The row in Drive, restored if the visitor removed it. */
  private ensureRow(file: LiveFileRef, env: AdapterEnv): void {
    const store = this.store();
    const table = documentsTable(store);
    const now = new Date().toISOString();
    const name = pickText(file.name, env.locale);
    const existing = table.get(file.id);
    if (existing) {
      // The note was made in another language, or removed: bring it back as it is called now.
      const patch: Partial<DemoDocumentRow> = {};
      if (existing.deletedAt) patch.deletedAt = null;
      if (existing.name !== name) {
        patch.name = name;
        patch.displayName = name;
      }
      if (Object.keys(patch).length > 0) table.update(file.id, patch);
      return;
    }
    const owner = this.viewer();
    const row: DemoDocumentRow = {
      id: file.id,
      __typename: 'GraphqlSoupDocument',
      entityType: 'DOCUMENT',
      name,
      displayName: name,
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
        this.seedText,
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
        blocks.every(
          (block, index) =>
            block.$?.id === seed[index]?.$?.id &&
            textOfBlock(block) === textOfBlock(seed[index] as MdNode)
        );
      // Nothing to take back: no edit, no history entry.
      return same ? undefined : structuredClone(seed);
    });
  }

  /** Notes the visitor's own scrolling (wheel, touch, keys, scroll bar), so following never fights it. */
  private watchVisitorScroll(): void {
    if (this.watching) return;
    const watching = new AbortController();
    this.watching = watching;
    const note = () => {
      this.visitorScrolledAt = performance.now();
    };
    for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
      window.addEventListener(type, note, {
        capture: true,
        passive: true,
        signal: watching.signal,
      });
    }
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.watchVisitorScroll();
    showRoute(file.route({ touch: env.touch }));
    await waitFor(() => editorHolding(this.documentName), {
      signal: env.signal,
      timeoutMs: 30_000,
    });
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    const room = await openRoom(this.documentId, this.store());
    const userId = accountOf(agent);
    const target = String(op.target);
    const ref = parseTarget(target);

    if (op.kind === 'block') {
      const prefix = typeof op.prefix === 'string' ? op.prefix : '';
      const key = this.keyOf(ref.name);
      const block = emptyBlock(key, prefix);
      this.leaves.set(ref.name, leafTemplate(key, prefix));
      await this.addBlock(room, userId, ref.name, block, prefix, op.after);
    } else if (op.kind === 'table') {
      const { block, leaf } = emptyTable(
        this.keyOf(ref.name),
        Number(op.rows) || 2,
        Number(op.cols) || 2
      );
      this.leaves.set(ref.name, leaf);
      await this.addBlock(room, userId, ref.name, block, '|', op.after);
    } else if (op.kind === 'list') {
      const prefix = typeof op.prefix === 'string' ? op.prefix : '- ';
      const { block, leaf } = emptyList(
        this.keyOf(ref.name),
        prefix,
        Number(op.items) || 1
      );
      this.leaves.set(ref.name, leaf);
      await this.addBlock(room, userId, ref.name, block, prefix, op.after);
    } else if (op.kind === 'remove') {
      await this.removeBlock(room, userId, ref.name);
    } else if (op.kind === 'check') {
      const item = ref.path[0] ?? 0;
      const checked = op.checked !== false;
      await this.edit(room, userId, ref.name, (block) =>
        setChecked(block, item, checked)
      );
    } else if (op.kind === 'select') {
      this.select(room, ref.name, this.phrase(op, env));
    } else if (op.kind === 'strike') {
      await this.strike(room, userId, ref.name, this.phrase(op, env));
    } else if (op.kind === 'accept') {
      await this.edit(room, userId, ref.name, acceptStrikes);
      this.carets.delete(ref.name);
      this.selections.delete(ref.name);
    } else if (isInsertOp(op)) {
      await this.insert(room, userId, ref, op.text);
    } else if (isDeleteOp(op)) {
      await this.delete(room, userId, ref, op.count);
    } else {
      throw new Error(`live-edit markdown: unknown op "${op.kind}"`);
    }
    this.revision += 1;
    if (env.signal.aborted) return;
    await this.showCursor(room, agent, target, env);
  }

  /** The `find` of an op, in the world's language. */
  private phrase(op: EditOp, env: AdapterEnv): string {
    const find = (op as { find?: unknown }).find;
    if (isLiveText(find)) return pickText(find, env.locale);
    return typeof find === 'string' ? find : '';
  }

  /** The key a block's ids come from: stable for the document and the name. */
  private keyOf(name: string): string {
    return `live:${this.documentId}:${name}`;
  }

  private async addBlock(
    room: SyncRoom,
    userId: string,
    name: string,
    block: MdNode,
    prefix: string,
    after: unknown
  ): Promise<void> {
    this.targets.set(name, { id: block.$?.id ?? '', prefix });
    const behind =
      typeof after === 'string' ? this.targets.get(after) : undefined;
    await writeBlocks(room, this.documentId, userId, (blocks) => {
      if (blocks.some((each) => each.$?.id === block.$?.id)) return undefined;
      const index = behind
        ? blocks.findIndex((each) => each.$?.id === behind.id)
        : -1;
      // Right behind the block it names, or at the end.
      if (index < 0) return [...blocks, block];
      return [...blocks.slice(0, index + 1), block, ...blocks.slice(index + 1)];
    });
  }

  private async removeBlock(
    room: SyncRoom,
    userId: string,
    name: string
  ): Promise<void> {
    const known = this.targets.get(name);
    if (!known) return;
    await writeBlocks(room, this.documentId, userId, (blocks) =>
      blocks.some((each) => each.$?.id === known.id)
        ? blocks.filter((each) => each.$?.id !== known.id)
        : undefined
    );
    this.targets.delete(name);
    this.carets.delete(name);
    this.selections.delete(name);
  }

  /** Writes a changed copy of the block named `name`; nothing when the visitor removed it. */
  private async edit(
    room: SyncRoom,
    userId: string,
    name: string,
    change: (block: MdNode) => MdNode | undefined
  ): Promise<void> {
    const known = this.targets.get(name);
    if (!known) throw new Error(`live-edit markdown: no block "${name}"`);
    await writeBlocks(room, this.documentId, userId, (blocks) => {
      const index = blocks.findIndex((each) => each.$?.id === known.id);
      // A block the visitor removed is not written again.
      if (index < 0) return undefined;
      const changed = change(blocks[index] as MdNode);
      if (!changed) return undefined;
      const next = [...blocks];
      next[index] = changed;
      return next;
    });
  }

  /**
   * The text leaf an empty block, item or cell gets with its first character.
   * Items and cells share one template, but the editor binds nodes by their
   * id: two leaves with one id are one node to it, and only the last typed
   * would show. So a place inside a block gets an id of its own.
   */
  private leafOf(name: string, path: readonly number[]): () => MdNode {
    return () => {
      const template = this.leaves.get(name) ?? PLAIN_LEAF;
      if (path.length === 0) return template;
      return {
        ...template,
        $: {
          ...(template.$ ?? {}),
          id: derivedId(`${this.keyOf(name)}:leaf:${path.join(',')}`),
        },
      };
    };
  }

  private async insert(
    room: SyncRoom,
    userId: string,
    ref: { name: string; path: number[] },
    text: string
  ): Promise<void> {
    const caret = ref.path.length === 0 ? this.carets.get(ref.name) : undefined;
    if (caret !== undefined) {
      this.carets.set(ref.name, caret + text.length);
      await this.edit(room, userId, ref.name, (block) =>
        insertAt(block, caret, text, this.keyOf(ref.name))
      );
      return;
    }
    const leaf = this.leafOf(ref.name, ref.path);
    await this.edit(room, userId, ref.name, (block) =>
      changeNodeAt(block, ref.path, (node) => appendToBlock(node, text, leaf))
    );
  }

  private async delete(
    room: SyncRoom,
    userId: string,
    ref: { name: string; path: number[] },
    count: number
  ): Promise<void> {
    const caret = ref.path.length === 0 ? this.carets.get(ref.name) : undefined;
    if (caret !== undefined) {
      this.carets.set(ref.name, Math.max(0, caret - count));
      await this.edit(room, userId, ref.name, (block) =>
        removeBefore(block, caret, count)
      );
      return;
    }
    await this.edit(room, userId, ref.name, (block) =>
      changeNodeAt(block, ref.path, (node) => trimBlock(node, count))
    );
  }

  /** Shows the selection of a phrase; the block's text is read from the room. */
  private select(room: SyncRoom, name: string, find: string): void {
    const known = this.targets.get(name);
    if (!known) return;
    const block = this.blocksOf(room).find((each) => each.$?.id === known.id);
    const offset = block ? offsetOfPhrase(block, find) : -1;
    if (offset < 0) return;
    this.selections.set(name, { offset, length: find.length });
  }

  private async strike(
    room: SyncRoom,
    userId: string,
    name: string,
    find: string
  ): Promise<void> {
    let caret: number | undefined;
    await this.edit(room, userId, name, (block) => {
      const hit = strikePhrase(block, find, this.keyOf(name));
      if (!hit) return undefined;
      caret = hit.caret;
      return hit.block;
    });
    this.selections.delete(name);
    if (caret !== undefined) this.carets.set(name, caret);
  }

  private blocksOf(room: SyncRoom): MdNode[] {
    const state = room.doc.toJSON() as { root?: { children?: MdNode[] } };
    return state.root?.children ?? [];
  }

  /** The agent's cursor: at its caret or selection in the block it just wrote, else at the block's end. */
  private async showCursor(
    room: SyncRoom,
    agent: AgentSpec,
    target: string,
    env: AdapterEnv,
    range?: { offset: number; length: number }
  ): Promise<void> {
    const ref = parseTarget(target);
    const known = this.targets.get(ref.name);
    if (!known) return;
    if (!this.blocksOf(room).some((block) => block.$?.id === known.id)) return;
    this.shown.add(agent.id);
    let found: HTMLElement | undefined;
    let index = -1;
    let seen = -1;
    const rectsNow = () => {
      // Any agent's write can move the block: look its place up again after one.
      if (seen !== this.revision) {
        index = this.blocksOf(room).findIndex(
          (block) => block.$?.id === known.id
        );
        seen = this.revision;
      }
      // The editor is looked up again only when the one found has gone.
      if (!found?.isConnected) {
        found = editorHolding(this.documentName) ?? editorRoots()[0];
      }
      const block = index >= 0 ? found?.children[index] : undefined;
      const element = block && subElement(block, ref.path);
      if (!element) return [];
      const selection = range ?? this.selections.get(ref.name);
      if (selection) {
        return textRects(element, selection.offset, selection.length);
      }
      const caret =
        ref.path.length === 0 ? this.carets.get(ref.name) : undefined;
      if (caret !== undefined) return textRects(element, caret, 0);
      const rect = caretRectAtEnd(element);
      return rect ? [rect] : [];
    };
    // A name beside the caret covers whatever follows it: it goes behind the
    // caret only where nothing does (the end of a block), else above the line.
    const caretOffset =
      ref.path.length === 0 ? this.carets.get(ref.name) : undefined;
    const textFollows = (): boolean => {
      if (caretOffset === undefined) return false;
      const block = index >= 0 ? found?.children[index] : undefined;
      return (block?.textContent?.length ?? 0) > caretOffset;
    };
    rectsNow();
    env.overlay.place(agent.id, {
      kind: range || this.selections.has(ref.name) ? 'selection' : 'caret',
      rects: rectsNow,
      flag: textFollows() ? 'above' : 'after',
    });
    this.places.set(agent.id, { rects: rectsNow, at: performance.now() });
    this.follow(agent.id, rectsNow()[0], found, env);
  }

  /**
   * Keeps the writing place on screen: a note grows below the fold, and
   * nobody watches an agent type where they cannot see it. The editor's own
   * scroller moves in one step to bring the caret to a calm height (a smooth
   * scroll lags the cursors drawn over it), rarely, never within a few seconds
   * of the visitor's own scrolling, and never away from another agent that is
   * in view and at work.
   */
  private follow(
    agentId: string,
    caret: { top: number; height: number } | undefined,
    editor: HTMLElement | undefined,
    env: AdapterEnv
  ): void {
    if (!caret || !editor || env.signal.aborted) return;
    const now = performance.now();
    if (now - this.visitorScrolledAt < VISITOR_SCROLL_HOLD_MS) return;
    // A scroll that was just started is still on its way.
    if (now - this.followedAt < FOLLOW_SETTLE_MS) return;
    const margins = {
      top: FOLLOW_TOP_MARGIN,
      bottom: env.touch ? FOLLOW_BOTTOM_MARGIN_TOUCH : FOLLOW_BOTTOM_MARGIN,
    };
    if (followDelta(caret, window.innerHeight, margins) === 0) return;
    // Several agents write apart: the page stays with one that is in view and at work.
    for (const [other, place] of this.places) {
      if (other === agentId || now - place.at > OTHER_AT_WORK_MS) continue;
      const seen = place.rects()[0];
      if (seen && followDelta(seen, window.innerHeight, margins) === 0) return;
    }
    const delta = followDelta(caret, window.innerHeight, margins);
    const scroller = scrollerOf(editor);
    if (!scroller) return;
    this.followedAt = now;
    scroller.scrollBy({ top: delta, behavior: 'auto' });
  }

  async presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): Promise<void> {
    if (!position) {
      this.shown.delete(agent.id);
      this.places.delete(agent.id);
      env.overlay.place(agent.id, undefined);
      return;
    }
    const room = await openRoom(this.documentId, this.store());
    const range =
      position.offset !== undefined
        ? { offset: position.offset, length: position.length ?? 0 }
        : undefined;
    await this.showCursor(room, agent, position.target, env, range);
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.rememberFile(file, env);
    this.ensureRow(file, env);
    await this.restoreSeed();
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    this.watching?.abort();
    this.watching = undefined;
    this.places.clear();
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
  }
}

/** The one adapter of the Markdown kind. */
export function createMarkdownAdapter(): EditorAdapter {
  return new MarkdownAdapter();
}
