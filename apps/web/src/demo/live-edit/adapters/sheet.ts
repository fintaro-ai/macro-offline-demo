/**
 * Live editing of a spreadsheet (the native `spreadsheet` block).
 *
 * Same technique as the Markdown adapter: the open editor is a collaborator of
 * the demo's sync room, which holds the workbook as a Loro document, and an
 * agent is one more. Each agent keeps its own copy of the room's document under
 * its own peer id; an edit is made on that copy, committed, exported as an
 * update, accepted by the room (saved, attributed to the agent) and broadcast.
 * The open editor merges it like a colleague's edit: the cell changes in the
 * real grid, formulas recalculate, a chart redraws, with no reload, no focus
 * change and no request. The edit vocabulary is in `sheet-doc.ts`.
 *
 * What the visitor sees besides the cells: each agent's cursor is a box with
 * its name around the cell it wrote last, and a cell flashes in the agent's
 * colour when a value or style lands in it.
 *
 * Only the native workbook is edited here. A `.xlsx` that was uploaded opens
 * in the read-only workbook viewer, which has no document to share.
 */
import type { LoroDoc } from 'loro-crdt';
import { seedPeerId } from '../../handlers/documents-editors/content/markdown-loro';
import { spreadsheetSnapshot } from '../../handlers/documents-editors/content/spreadsheet';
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
import { AGENT_PALETTES } from '../presence-model';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  type LiveFileRef,
  type PresencePosition,
  pickText,
  type Rect,
} from '../types';
import { showRoute, waitFor } from './dom';
import {
  applySheetOp,
  buildSeedDoc,
  parseTarget,
  type ResolvedSeedSheet,
  resetToSeed,
  resolveSeed,
  type SheetWrite,
} from './sheet-doc';
import { sheetSeedFor } from './sheet-seeds';

/** The element the grid draws a cell in. */
function cellElement(ref: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-address="${ref}"]`);
}

/** The window box around a cell or a range (`A1`, `A1:F1`); none while it is not drawn. */
export function boxRects(ref: string): Rect[] {
  const [from, to] = ref.split(':');
  const first = from ? cellElement(from) : null;
  const last = to ? cellElement(to) : first;
  const a = first ?? last;
  const b = last ?? first;
  if (!a || !b) return [];
  const one = a.getBoundingClientRect();
  const two = b.getBoundingClientRect();
  const left = Math.min(one.left, two.left);
  const top = Math.min(one.top, two.top);
  const right = Math.max(one.right, two.right);
  const bottom = Math.max(one.bottom, two.bottom);
  if (right <= left || bottom <= top) return [];
  return [{ left, top, width: right - left, height: bottom - top }];
}

/** The nearest ancestor the page scrolls inside (the grid's own scroller). */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (
    let parent = element.parentElement;
    parent;
    parent = parent.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (/(auto|scroll)/.test(`${overflowX} ${overflowY}`)) return parent;
  }
  return null;
}

const REVEAL_MARGIN = 12;

/**
 * Scrolls the grid just far enough that the cell (or the first cell of a
 * range) is fully on screen, past the sticky row and column headers. A phone
 * shows only the first columns, so without this the visitor would watch A to C
 * fill up while everything the agent writes further right happens off screen.
 * The distance is the smallest that fits, and a cell already in view does not
 * move the grid. Does nothing for a cell that is not drawn (the grid draws the
 * cells near its window, which covers a row's next few columns).
 */
export function revealCell(ref: string): void {
  const first = ref.split(':')[0];
  const cell = first ? cellElement(first) : null;
  if (!cell) return;
  const scroller = scrollerOf(cell);
  const corner = cellElement('A1');
  if (!scroller || !corner) return;
  const view = scroller.getBoundingClientRect();
  // A1 sits right under the headers when the grid is scrolled to its start.
  const home = corner.getBoundingClientRect();
  const headerWidth = Math.max(0, home.left - view.left + scroller.scrollLeft);
  const headerHeight = Math.max(0, home.top - view.top + scroller.scrollTop);
  const box = cell.getBoundingClientRect();
  const minLeft = view.left + headerWidth + REVEAL_MARGIN;
  const maxRight = view.right - REVEAL_MARGIN;
  const minTop = view.top + headerHeight + REVEAL_MARGIN;
  const maxBottom = view.bottom - REVEAL_MARGIN;
  let dx = 0;
  let dy = 0;
  if (box.right > maxRight) dx = box.right - maxRight;
  // A cell wider than the window shows its start.
  if (box.left - dx < minLeft) dx = box.left - minLeft;
  if (box.bottom > maxBottom) dy = box.bottom - maxBottom;
  if (box.top - dy < minTop) dy = box.top - minTop;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  scroller.scrollTo({
    left: Math.max(0, scroller.scrollLeft + dx),
    top: Math.max(0, scroller.scrollTop + dy),
  });
}

const FLASH_MS = 700;

/**
 * A short wash of the agent's colour over the written cells. It sits under the
 * cursor layer, never takes a pointer event and is skipped for people who
 * asked for less motion.
 */
function flash(rects: readonly Rect[], color: string): void {
  if (typeof document === 'undefined' || rects.length === 0) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.querySelector('[data-demo-live-cursors]');
  for (const rect of rects) {
    const wash = document.createElement('span');
    wash.setAttribute('aria-hidden', 'true');
    wash.setAttribute('data-demo-live-flash', '');
    Object.assign(wash.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      background: color,
      opacity: '0',
      pointerEvents: 'none',
      borderRadius: '2px',
      zIndex: layer ? getComputedStyle(layer).zIndex : '50',
    });
    // Before the cursor layer in the tree: painted under it at the same level.
    if (layer?.parentNode) layer.parentNode.insertBefore(wash, layer);
    else document.body.append(wash);
    if (typeof wash.animate !== 'function') {
      wash.remove();
      continue;
    }
    const animation = wash.animate(
      [{ opacity: 0.55 }, { opacity: 0.25, offset: 0.35 }, { opacity: 0 }],
      { duration: FLASH_MS, easing: 'ease-out' }
    );
    animation.onfinish = () => wash.remove();
    animation.oncancel = () => wash.remove();
  }
}

/** The agent's stand-in account when a scene gives it none. */
function accountOf(agent: AgentSpec): string {
  return agent.userId ?? `macro|${agent.id}@agents.demo.invalid`;
}

/** One agent's copy of the room's workbook. */
type Held = { doc: LoroDoc; peer: bigint; userId: string };

class SheetAdapter implements EditorAdapter {
  readonly kind = 'sheet' as const;
  private fileId = '';
  private documentName = '';
  private seed: ResolvedSeedSheet[] = [];
  private held = new Map<string, Held>();
  private shown = new Set<string>();
  private followed: string | undefined;

  private store(): DemoStore {
    return getDemoStore();
  }

  private viewer(): string {
    return this.store().session.userId ?? 'macro|lena.hofer@alpenblick.example';
  }

  private remember(file: LiveFileRef, env: AdapterEnv): void {
    this.fileId = file.id;
    this.documentName = pickText(file.name, env.locale);
    this.seed = resolveSeed(sheetSeedFor(file.id), env.locale);
    this.held.clear();
  }

  /** The row in Drive, restored if the visitor removed it. */
  private ensureRow(file: LiveFileRef): void {
    const table = documentsTable(this.store());
    const existing = table.get(file.id);
    if (existing) {
      if (existing.deletedAt) table.update(file.id, { deletedAt: null });
      return;
    }
    const now = new Date().toISOString();
    const owner = this.viewer();
    const row: DemoDocumentRow = {
      id: file.id,
      __typename: 'GraphqlSoupDocument',
      entityType: 'DOCUMENT',
      name: this.documentName,
      displayName: this.documentName,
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

  /** This agent's copy, brought up to date with the room. */
  private copyFor(room: SyncRoom, key: string, userId: string): Held {
    let held = this.held.get(key);
    if (!held) {
      const doc = room.doc.fork();
      const peer = seedPeerId(`live:${this.fileId}`, userId);
      doc.setPeerId(peer);
      held = { doc, peer, userId };
      this.held.set(key, held);
    }
    // The room's news (the visitor's edits, the other agents'): what it has that the copy lacks.
    let news: Uint8Array;
    try {
      news = room.doc.export({ mode: 'update', from: held.doc.oplogVersion() });
    } catch {
      news = room.doc.export({ mode: 'update' });
    }
    held.doc.import(news);
    return held;
  }

  /**
   * Changes the workbook as `key` on that agent's copy and sends the result
   * through the room like an editor's update. Everything after the room is
   * known is synchronous, so two agents never interleave inside an edit.
   */
  private write<T>(
    room: SyncRoom,
    key: string,
    userId: string,
    change: (doc: LoroDoc) => T | undefined | false
  ): T | undefined {
    if (!room.initialized || room.kind !== 'spreadsheet') return undefined;
    const held = this.copyFor(room, key, userId);
    const before = held.doc.oplogVersion();
    const result = change(held.doc);
    if (result === undefined || result === false) return undefined;
    const update = held.doc.export({ mode: 'update', from: before });
    room.registerPeer(held.peer, userId);
    if (!room.applyUpdates([update], userId)) return undefined;
    room.broadcastUpdates(undefined, [update]);
    return result;
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    this.ensureRow(file);
    const store = this.store();
    const existing = roomIfExists(file.id, store);
    if (!existing) {
      const blank = spreadsheetSnapshot(file.id, store.locale);
      const doc = buildSeedDoc(blank, this.seed);
      putSyncSnapshot(
        store,
        file.id,
        doc.export({ mode: 'snapshot' }),
        'spreadsheet'
      );
      return;
    }
    await this.restoreSeed(await existing);
  }

  /** Puts the workbook back to the seed through the room, as the viewer. */
  private async restoreSeed(room?: SyncRoom): Promise<void> {
    const target = room ?? (await openRoom(this.fileId, this.store()));
    const viewer = this.viewer();
    this.write(target, 'restore', viewer, (doc) =>
      resetToSeed(doc, this.seed) ? true : undefined
    );
    this.held.delete('restore');
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    showRoute(file.route({ touch: env.touch }));
    await waitFor(() => cellElement('A1'), {
      signal: env.signal,
      timeoutMs: 30_000,
    });
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    const room = await openRoom(this.fileId, this.store());
    const written = this.write<SheetWrite>(
      room,
      agent.id,
      accountOf(agent),
      (doc) => applySheetOp(doc, op, env.locale)
    );
    if (!written || env.signal.aborted) return;
    this.showCursor(agent, written.ref, env);
    if (written.flash) {
      flash(boxRects(written.ref), AGENT_PALETTES[agent.color].solid);
    }
  }

  private showCursor(agent: AgentSpec, ref: string, env: AdapterEnv): void {
    this.shown.add(agent.id);
    // The grid follows one agent at a time (the first one on it, the next when
    // that one leaves); several agents pulling it around would only make it jump.
    if (!this.followed || !this.shown.has(this.followed)) {
      this.followed = agent.id;
    }
    if (this.followed === agent.id) revealCell(ref);
    env.overlay.place(agent.id, { kind: 'box', rects: () => boxRects(ref) });
  }

  presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): void {
    if (!position) {
      this.shown.delete(agent.id);
      env.overlay.place(agent.id, undefined);
      return;
    }
    const target = parseTarget(position.target);
    if (target) this.showCursor(agent, target.ref, env);
    // A range (`A1:F1`) is a place to be, too.
    else if (/^[A-Z]+\d+:[A-Z]+\d+$/.test(position.target)) {
      this.showCursor(agent, position.target, env);
    }
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    this.ensureRow(file);
    if (roomIfExists(file.id, this.store())) await this.restoreSeed();
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
    this.followed = undefined;
    this.held.clear();
  }
}

/** The one adapter of the sheet kind. */
export function createSheetAdapter(): EditorAdapter {
  return new SheetAdapter();
}
