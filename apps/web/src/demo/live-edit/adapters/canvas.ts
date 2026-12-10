/**
 * Live editing of a canvas (the `canvas` block).
 *
 * The open canvas is a collaborator of the demo's sync room, which holds the
 * scene as a Loro document; an agent is one more. Each agent keeps its own
 * copy of the room's document under its own peer id. An op reads the scene
 * from that copy, changes it with the pure functions of `canvas-doc.ts`, and
 * commits it through the graphics package's own Loro backend (the one the
 * editor uses), so the scene is written the way the editor writes it. The
 * update is handed to the room (saved, attributed to the agent) and
 * broadcast: the open canvas merges it like a colleague's edit, with no
 * reload, no focus change and no request.
 *
 * What the visitor sees besides the shapes: each agent's cursor is a box with
 * its name around the item it works at, and a new shape flashes in the
 * agent's colour. The camera is the visitor's own, so scenes draw inside the
 * area a canvas shows when it opens.
 */
import { createLoroGraphicsBackendFromDoc } from '@macro-inc/graphics/loro';
import type { LoroDoc } from 'loro-crdt';
import { canvasSnapshot } from '../../handlers/documents-editors/content/canvas';
import { seedPeerId } from '../../handlers/documents-editors/content/markdown-loro';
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
import {
  applyCanvasOp,
  type CanvasChange,
  compactOp,
  drawnIds,
  emptyScene,
  type TypedTexts,
} from './canvas-doc';
import { showRoute, waitFor } from './dom';
import { ensureDriveRow, viewerOf } from './drive-row';
import { flashRects } from './flash';

/** Below this window width the scene's compact layout is drawn. */
const NARROW_SCREEN_PX = 720;

/** The element the canvas draws a scene item in. */
function itemElement(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-graphics-item="${id}"]`);
}

/** The window box around a scene item; none while it is not drawn. */
export function itemRects(id: string): Rect[] {
  const element = itemElement(id);
  if (!element) return [];
  const box = element.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return [];
  return [
    { left: box.left, top: box.top, width: box.width, height: box.height },
  ];
}

/** The agent's stand-in account when a scene gives it none. */
function accountOf(agent: AgentSpec): string {
  return agent.userId ?? `macro|${agent.id}@agents.demo.invalid`;
}

/** One agent's copy of the room's scene. */
type Held = { doc: LoroDoc; peer: bigint };

class CanvasAdapter implements EditorAdapter {
  readonly kind = 'canvas' as const;
  private fileId = '';
  private documentName = '';
  private held = new Map<string, Held>();
  private shown = new Set<string>();
  private typed: TypedTexts = new Map();
  /** A narrow screen draws the scene's `compact` layout. */
  private compact = false;

  private store(): DemoStore {
    return getDemoStore();
  }

  private remember(file: LiveFileRef, env: AdapterEnv): void {
    this.fileId = file.id;
    this.documentName = pickText(file.name, env.locale);
    this.held.clear();
    this.typed = new Map();
  }

  /** This agent's copy, brought up to date with the room. */
  private copyFor(room: SyncRoom, key: string, userId: string): Held {
    let held = this.held.get(key);
    if (!held) {
      const doc = room.doc.fork();
      const peer = seedPeerId(`live:${this.fileId}`, userId);
      doc.setPeerId(peer);
      held = { doc, peer };
      this.held.set(key, held);
    }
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
   * Changes the scene as `key` on that agent's copy and sends the result
   * through the room like an editor's update. Everything after the room is
   * known is synchronous, so two agents never interleave inside an edit.
   */
  private write(
    room: SyncRoom,
    key: string,
    userId: string,
    change: (
      scene: ReturnType<
        ReturnType<typeof createLoroGraphicsBackendFromDoc>['getDocument']
      >
    ) => CanvasChange | undefined
  ): CanvasChange | undefined {
    if (!room.initialized || room.kind !== 'canvas') return undefined;
    const held = this.copyFor(room, key, userId);
    const rootId = held.doc.getMap('canvasMeta').get('rootId');
    if (typeof rootId !== 'string') return undefined;
    const before = held.doc.oplogVersion();
    const backend = createLoroGraphicsBackendFromDoc(held.doc, rootId);
    let result: CanvasChange | undefined;
    try {
      result = change(backend.getDocument());
      if (!result) return undefined;
      backend.commit(result.document);
    } finally {
      backend.dispose();
    }
    const update = held.doc.export({ mode: 'update', from: before });
    room.registerPeer(held.peer, userId);
    if (!room.applyUpdates([update], userId)) return undefined;
    room.broadcastUpdates(undefined, [update]);
    return result;
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    ensureDriveRow(this.store(), file, this.documentName);
    const store = this.store();
    const existing = roomIfExists(file.id, store);
    if (!existing) {
      putSyncSnapshot(
        store,
        file.id,
        canvasSnapshot(file.id, store.locale),
        'canvas'
      );
      return;
    }
    await this.clear(await existing);
  }

  /** Takes everything off the canvas, through the room, as the viewer. */
  private async clear(room?: SyncRoom): Promise<void> {
    const target = room ?? (await openRoom(this.fileId, this.store()));
    this.write(target, 'restore', viewerOf(this.store()), (scene) =>
      drawnIds(scene).length === 0
        ? undefined
        : { document: emptyScene(scene), ref: '', flash: false }
    );
    this.held.delete('restore');
    this.typed.clear();
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.compact = env.touch || window.innerWidth < NARROW_SCREEN_PX;
    showRoute(file.route({ touch: env.touch }));
    await waitFor(
      () =>
        document.querySelector('[data-graphics-item], [data-graphics-grid]'),
      { signal: env.signal, timeoutMs: 45_000 }
    );
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    const room = await openRoom(this.fileId, this.store());
    const drawn = this.compact ? compactOp(op) : op;
    const written = this.write(room, agent.id, accountOf(agent), (scene) =>
      applyCanvasOp(scene, drawn, this.typed)
    );
    if (!written || env.signal.aborted || !written.ref) return;
    this.showCursor(agent, written.ref, env);
    if (written.flash) {
      // The shape is drawn after the editor merged the update.
      const color = AGENT_PALETTES[agent.color].solid;
      requestAnimationFrame(() => flashRects(itemRects(written.ref), color));
    }
  }

  private showCursor(agent: AgentSpec, id: string, env: AdapterEnv): void {
    this.shown.add(agent.id);
    env.overlay.place(agent.id, { kind: 'box', rects: () => itemRects(id) });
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
    // A target is a scene item's id, or `label:<id>` / `text:<id>` for its text.
    const id = position.target.replace(/^(label|text):/, '');
    this.showCursor(agent, id, env);
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    ensureDriveRow(this.store(), file, this.documentName);
    if (roomIfExists(file.id, this.store())) await this.clear();
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
    this.held.clear();
  }
}

/** The one adapter of the canvas kind. */
export function createCanvasAdapter(): EditorAdapter {
  return new CanvasAdapter();
}
