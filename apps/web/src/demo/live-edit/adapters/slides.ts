/**
 * Live editing of a presentation (the `slides` block).
 *
 * The open editor is a collaborator of the demo's sync room, which holds the
 * deck as flat string maps of a Loro document (the layout the presentation
 * engine defines). An agent is one more: it keeps its own copy of the room's
 * document under its own peer id and its own instance of the real
 * presentation engine (the Rust engine the editor runs, in the page's
 * worker). An op becomes engine edits (`slides-doc.ts`); the entry changes
 * the engine reports are written into the agent's copy and handed to the room
 * (saved, attributed to the agent, broadcast). The open editor merges them
 * like a colleague's edit, with no reload and no request, and renders the
 * slide the way it renders any change.
 *
 * What the visitor sees besides the slides: each agent's cursor is a box with
 * its name around the shape it works at (or around its thumbnail while the
 * stage shows another slide), the stage follows the agent to a new slide, and
 * a new shape flashes in the agent's colour.
 */
import {
  applyCollabChanges,
  applyEdits,
  closePresentation,
  getOutline,
  openPresentationEntries,
} from '@core/pptx-engine/client';
import type { CollabEntries, DeckOutline } from '@core/pptx-engine/types';
import { LoroDoc } from 'loro-crdt';
import { seedPeerId } from '../../handlers/documents-editors/content/markdown-loro';
import {
  assetBlob,
  assetKeyForDocument,
} from '../../handlers/documents-editors/files/assets';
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
import { ensureDriveRow, viewerOf } from './drive-row';
import { flashRects } from './flash';
import {
  type DeckFacts,
  emptyRefs,
  entryChanges,
  planSlideOp,
  type Refs,
  type SlidePlan,
  shapeBox,
  slideRefOfShape,
  type TypedTexts,
  withChanges,
} from './slides-doc';

const PPTX_MIME =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const STAGE = '[data-testid="pptx-slide-canvas"]';
const THUMBNAIL = '[data-testid="pptx-thumbnail"]';
/** The origin the editor gives its own writes; an agent's copy tags its own. */
const AGENT_ORIGIN = 'pptx-edit';

/** The agent's stand-in account when a scene gives it none. */
function accountOf(agent: AgentSpec): string {
  return agent.userId ?? `macro|${agent.id}@agents.demo.invalid`;
}

/** A random seed for an engine instance's new part names and ids (53 bits). */
function engineSeed(): number {
  return Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
}

/** One agent's copy of the deck: its document, its engine and what the engine knows. */
type Held = {
  doc: LoroDoc;
  peer: bigint;
  key: string;
  known: CollabEntries;
  facts: DeckFacts;
};

/** Where an agent works, for the cursor. */
type Where = {
  slide: number;
  box?: { x: number; y: number; w: number; h: number };
};

function thumbnails(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(THUMBNAIL)];
}

function rectOf(element: Element): Rect | undefined {
  const box = element.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return undefined;
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

/** The window box of a place on a slide: its shape on the stage, else its thumbnail. */
export function placeRects(where: Where): Rect[] {
  const thumbs = thumbnails();
  const current = thumbs.findIndex(
    (thumb) => thumb.getAttribute('aria-current') === 'true'
  );
  const stage = document.querySelector(STAGE);
  if (where.box && stage && current === where.slide) {
    const area = stage.getBoundingClientRect();
    if (area.width > 0) {
      return [
        {
          left: area.left + where.box.x * area.width,
          top: area.top + where.box.y * area.height,
          width: Math.max(8, where.box.w * area.width),
          height: Math.max(8, where.box.h * area.height),
        },
      ];
    }
  }
  const thumb = thumbs[where.slide];
  const rect = thumb ? rectOf(thumb) : undefined;
  return rect ? [rect] : [];
}

class SlidesAdapter implements EditorAdapter {
  readonly kind = 'slides' as const;
  private fileId = '';
  private documentName = '';
  private held = new Map<string, Held>();
  private where = new Map<string, Where>();
  private followed = new Map<string, string>();
  private placed = new Map<string, string>();
  private refs: Refs = emptyRefs();
  private typed: TypedTexts = new Map();
  private runs = 0;

  private store(): DemoStore {
    return getDemoStore();
  }

  private remember(file: LiveFileRef, env: AdapterEnv): void {
    this.fileId = file.id;
    this.documentName = pickText(file.name, env.locale);
    this.refs = emptyRefs();
    this.typed = new Map();
    this.followed.clear();
    this.placed.clear();
  }

  /** The shared maps a fresh seed of the file holds, built by the real engine. */
  private async seedDoc(): Promise<LoroDoc> {
    const key = assetKeyForDocument(this.fileId);
    if (!key) {
      throw new Error(`live slides: no file bytes for "${this.fileId}"`);
    }
    const blob = await assetBlob(key, this.store().locale, PPTX_MIME);
    if (!blob) throw new Error(`live slides: the file "${key}" has no bytes`);
    const { buildPresentationSeed } = await import(
      '../../../features/block-pptx/queries/presentation-engine'
    );
    const snapshot = await buildPresentationSeed(
      await blob.arrayBuffer(),
      () => new LoroDoc()
    );
    const doc = new LoroDoc();
    doc.import(snapshot);
    return doc;
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    const store = this.store();
    ensureDriveRow(store, file, this.documentName);
    const existing = roomIfExists(file.id, store);
    if (!existing) {
      const doc = await this.seedDoc();
      putSyncSnapshot(
        store,
        file.id,
        doc.export({ mode: 'snapshot' }),
        'binary'
      );
      return;
    }
    await this.restore(await existing);
  }

  /** Puts the deck back to the file's own content, through the room, as the viewer. */
  private async restore(room?: SyncRoom): Promise<void> {
    const target = room ?? (await openRoom(this.fileId, this.store()));
    if (!target.initialized) return;
    const { readEntries, writeEntryChanges } = await import(
      '../../../features/block-pptx/core/collab-entries'
    );
    const seed = await this.seedDoc();
    const copy = target.doc.fork();
    const peer = seedPeerId(`live:${this.fileId}`, 'restore');
    copy.setPeerId(peer);
    const before = copy.oplogVersion();
    const changes = entryChanges(readEntries(copy), readEntries(seed));
    if (changes.length === 0) return;
    writeEntryChanges(copy, changes, 'pptx-import');
    const update = copy.export({ mode: 'update', from: before });
    const viewer = viewerOf(this.store());
    target.registerPeer(peer, viewer);
    if (target.applyUpdates([update], viewer)) {
      target.broadcastUpdates(undefined, [update]);
    }
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    showRoute(file.route({ touch: env.touch }));
    await waitFor(() => document.querySelector(STAGE), {
      signal: env.signal,
      timeoutMs: 60_000,
    });
  }

  /** This agent's copy and engine, created on first use. */
  private async heldFor(room: SyncRoom, agent: AgentSpec): Promise<Held> {
    const existing = this.held.get(agent.id);
    if (existing) return existing;
    const { readEntries } = await import(
      '../../../features/block-pptx/core/collab-entries'
    );
    const doc = room.doc.fork();
    const peer = seedPeerId(`live:${this.fileId}`, accountOf(agent));
    doc.setPeerId(peer);
    this.runs += 1;
    const key = `live-slides-${agent.id}-${this.runs}-${Date.now().toString(36)}`;
    const known = readEntries(doc);
    await openPresentationEntries(key, known, engineSeed());
    const outline = await getOutline(key);
    const held: Held = { doc, peer, key, known, facts: factsOf(outline) };
    this.held.set(agent.id, held);
    return held;
  }

  /** Brings the agent's copy and engine up to date with what others wrote. */
  private async catchUp(room: SyncRoom, held: Held): Promise<void> {
    const { readEntries } = await import(
      '../../../features/block-pptx/core/collab-entries'
    );
    const news = room.doc.export({
      mode: 'update',
      from: held.doc.oplogVersion(),
    });
    held.doc.import(news);
    const now = readEntries(held.doc);
    const changes = entryChanges(held.known, now);
    if (changes.length === 0) return;
    await applyCollabChanges(held.key, changes);
    held.known = now;
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    const room = await openRoom(this.fileId, this.store());
    if (!room.initialized || env.signal.aborted) return;
    const held = await this.heldFor(room, agent);
    await this.catchUp(room, held);
    const plan = planSlideOp(op, held.facts, this.typed, env.locale);
    if (!plan) return;
    const { writeEntryChanges } = await import(
      '../../../features/block-pptx/core/collab-entries'
    );
    const before = held.doc.oplogVersion();
    let wrote = false;
    for (const stage of plan.stages) {
      const ops = stage.ops(this.refs);
      if (ops.length > 0) {
        const outcome = await applyEdits(held.key, ops);
        if (outcome.result) stage.bind?.(outcome.result.created, this.refs);
        if (outcome.changes?.length) {
          writeEntryChanges(held.doc, outcome.changes, AGENT_ORIGIN);
          held.known = withChanges(held.known, outcome.changes);
          wrote = true;
        }
      }
      if (stage.bindOutline) {
        stage.bindOutline(await getOutline(held.key), this.refs);
      }
    }
    if (wrote) this.send(room, held, agent, before);
    if (env.signal.aborted) return;
    await this.show(agent, held, plan, wrote, env);
  }

  /** Hands the agent's new changes to the room, as the agent's own update. */
  private send(
    room: SyncRoom,
    held: Held,
    agent: AgentSpec,
    before: ReturnType<LoroDoc['oplogVersion']>
  ): void {
    const update = held.doc.export({ mode: 'update', from: before });
    const userId = accountOf(agent);
    room.registerPeer(held.peer, userId);
    if (room.applyUpdates([update], userId)) {
      room.broadcastUpdates(undefined, [update]);
    }
  }

  /** Where the agent now works: the cursor, the followed slide, the flash. */
  private async show(
    agent: AgentSpec,
    held: Held,
    plan: SlidePlan,
    wrote: boolean,
    env: AdapterEnv
  ): Promise<void> {
    const { focus } = plan;
    const placeKey = `${focus.slide}|${focus.shape ?? ''}`;
    // Typing into the same place changes neither the cursor nor the slide.
    if (!plan.flash && this.placed.get(agent.id) === placeKey) return;
    this.placed.set(agent.id, placeKey);
    const outline = await getOutline(held.key);
    const slideRef =
      focus.slide || slideRefOfShape(this.refs, focus.shape ?? '');
    const slideId = slideRef ? this.refs.slides.get(slideRef) : undefined;
    if (slideId === undefined) return;
    const index = outline.slides.findIndex((slide) => slide.id === slideId);
    if (index < 0) return;
    const at = focus.shape ? this.refs.shapes.get(focus.shape) : undefined;
    const box = at ? shapeBox(outline, at) : undefined;
    const where: Where = { slide: index, ...(box ? { box } : {}) };
    this.where.set(agent.id, where);
    env.overlay.place(agent.id, {
      kind: 'box',
      rects: () => placeRects(where),
    });
    await this.follow(agent, slideRef ?? '', index, env);
    if (plan.flash && wrote && box) {
      const color = AGENT_PALETTES[agent.color].solid;
      // The editor renders the change after merging it.
      setTimeout(() => {
        if (!env.signal.aborted) flashRects(placeRects(where), color);
      }, 420);
    }
  }

  /** Shows the slide the agent has moved to, once per move, like following a colleague. */
  private async follow(
    agent: AgentSpec,
    slideRef: string,
    index: number,
    env: AdapterEnv
  ): Promise<void> {
    if (this.followed.get(agent.id) === slideRef) return;
    this.followed.set(agent.id, slideRef);
    try {
      const thumb = await waitFor(() => thumbnails()[index], {
        signal: env.signal,
        timeoutMs: 4_000,
      });
      if (thumb.getAttribute('aria-current') !== 'true') thumb.click();
    } catch {
      // The editor did not draw the slide in time: the cursor stays on the rail.
    }
  }

  presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): void {
    if (!position) {
      this.where.delete(agent.id);
      env.overlay.place(agent.id, undefined);
      return;
    }
    // A cursor move is shown by the next edit; until the agent has worked
    // somewhere, there is nothing to point at.
    const where = this.where.get(agent.id);
    if (!where) return;
    env.overlay.place(agent.id, {
      kind: 'box',
      rects: () => placeRects(where),
    });
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    ensureDriveRow(this.store(), file, this.documentName);
    if (roomIfExists(file.id, this.store())) await this.restore();
  }

  finish(_file: LiveFileRef, env: AdapterEnv): void {
    for (const id of this.where.keys()) env.overlay.place(id, undefined);
    this.where.clear();
    for (const held of this.held.values()) closePresentation(held.key);
    this.held.clear();
  }
}

function factsOf(outline: DeckOutline): DeckFacts {
  return {
    width: outline.width,
    height: outline.height,
    layouts: outline.layouts.map((layout) => ({
      name: layout.name,
      kind: layout.kind,
    })),
  };
}

/** The one adapter of the slides kind. */
export function createSlidesAdapter(): EditorAdapter {
  return new SlidesAdapter();
}
