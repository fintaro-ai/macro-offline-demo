/**
 * The sync service's rooms: one Loro document per document (or collab
 * surface), its awareness, and the sockets connected to it. A room is
 * loaded from the store (`docs_sync`: a base snapshot plus the updates
 * since), or built on first use from the document's seeded content; binary
 * documents (DOCX, PPTX, …) stay uninitialized until their first editor
 * posts `/initialize`. Every accepted update is saved before it is acked.
 */
import { EphemeralStore, LoroDoc } from 'loro-crdt';
import { getDemoStore } from '../../../store/current';
import type { DemoStore } from '../../../store/store';
import {
  base64FromBytes,
  bytesFromBase64,
  DOCS_TABLES,
  type DocInfo,
  findDocument,
} from '../model';

export type SyncKind = 'markdown' | 'canvas' | 'spreadsheet' | 'binary';

export type DemoSyncRow = {
  id: string;
  kind: SyncKind;
  /** Base snapshot, base64; empty while uninitialized. */
  snapshot: string;
  /** Updates since the snapshot, base64, in order. */
  updates: string[];
  /** peer id (decimal) → Macro user id. */
  peers: Record<string, string>;
  /** node id → who last changed it and when (`/blame`). */
  blame?: Record<string, { userId: string; at: string }>;
  initialized: boolean;
  updatedAt: string;
};

/** What a room needs to start: content, or nothing (wait for `/initialize`). */
export type RoomSeed = {
  kind: SyncKind;
  snapshot?: Uint8Array;
  peers?: Record<string, string>;
  blame?: DemoSyncRow['blame'];
};

export type RoomSeeder = (
  store: DemoStore,
  documentId: string,
  doc: DocInfo | undefined
) => Promise<RoomSeed | undefined>;

/** A connection to a room (one socket). */
export type RoomConnection = {
  sendInitialSync(snapshot: Uint8Array, awareness: Uint8Array): void;
  sendUpdate(update: Uint8Array): void;
  sendAwareness(awareness: Uint8Array): void;
};

const COMPACT_AFTER = 40;

let seeder: RoomSeeder | undefined;

/** The content module registers how rooms are seeded. */
export function setRoomSeeder(next: RoomSeeder): void {
  seeder = next;
}

/** A moment in a document's history. */
export type RoomMoment = ReturnType<LoroDoc['frontiers']>;

export class SyncRoom {
  readonly doc = new LoroDoc();
  readonly awareness = new EphemeralStore(30_000);
  readonly connections = new Set<RoomConnection>();
  /** Connections waiting for `/initialize`. */
  readonly waiting = new Set<RoomConnection>();
  initialized = false;
  /** The content as this page found it. */
  readonly opened: RoomMoment;

  constructor(
    readonly id: string,
    readonly store: DemoStore,
    private row: DemoSyncRow
  ) {
    this.doc.setPeerId(1n);
    if (row.initialized && row.snapshot) {
      this.doc.import(bytesFromBase64(row.snapshot));
      for (const update of row.updates) {
        this.doc.import(bytesFromBase64(update));
      }
      this.initialized = true;
    }
    this.opened = this.at;
  }

  get kind(): SyncKind {
    return this.row.kind;
  }

  get peers(): Record<string, string> {
    return this.row.peers;
  }

  get blame(): DemoSyncRow['blame'] {
    return this.row.blame;
  }

  get updatedAt(): string {
    return this.row.updatedAt;
  }

  snapshot(): Uint8Array {
    return this.doc.export({ mode: 'snapshot' });
  }

  private save(patch: Partial<DemoSyncRow>): void {
    this.row = { ...this.row, ...patch };
    this.store.table<DemoSyncRow>(DOCS_TABLES.sync).upsert(this.row);
  }

  /** Imports updates from a peer and saves them; true when accepted. */
  applyUpdates(updates: Uint8Array[], userId: string | undefined): boolean {
    if (!this.initialized) return false;
    for (const update of updates) {
      try {
        this.doc.import(update);
      } catch (error) {
        console.warn('[demo] sync: update rejected', error);
        return false;
      }
    }
    const now = new Date().toISOString();
    const pending = [
      ...this.row.updates,
      ...updates.map((update) => base64FromBytes(update)),
    ];
    if (pending.length > COMPACT_AFTER) {
      this.save({
        snapshot: base64FromBytes(this.snapshot()),
        updates: [],
        updatedAt: now,
      });
    } else {
      this.save({ updates: pending, updatedAt: now });
    }
    if (userId) this.touchBlame(userId, now);
    return true;
  }

  /** Records the editor as last author of the top-level blocks. */
  private touchBlame(userId: string, at: string): void {
    const blame = { ...(this.row.blame ?? {}) };
    const root = (this.doc.toJSON() as { root?: { children?: unknown[] } })
      .root;
    const known = new Set(Object.keys(blame));
    for (const child of root?.children ?? []) {
      const id = (child as { $?: { id?: string } }).$?.id;
      if (id && !known.has(id)) blame[id] = { userId, at };
    }
    this.save({ blame });
  }

  registerPeer(peerId: bigint, userId: string): void {
    const key = peerId.toString();
    if (this.row.peers[key] === userId) return;
    this.save({ peers: { ...this.row.peers, [key]: userId } });
  }

  /** First snapshot of a binary document's room (`POST /initialize`). */
  initialize(snapshot: Uint8Array, userId: string | undefined): boolean {
    if (this.initialized) return false;
    this.doc.import(snapshot);
    this.initialized = true;
    const now = new Date().toISOString();
    this.save({
      initialized: true,
      snapshot: base64FromBytes(this.snapshot()),
      updates: [],
      updatedAt: now,
      peers: userId ? { ...this.row.peers } : this.row.peers,
    });
    const awareness = this.awareness.encodeAll();
    for (const connection of this.waiting) {
      connection.sendInitialSync(this.snapshot(), awareness);
    }
    this.waiting.clear();
    return true;
  }

  /** Where the content is now, for `goBackTo`. */
  get at(): RoomMoment {
    return this.doc.frontiers();
  }

  /**
   * The content as it was then, written as the newest edit: open editors get
   * it like a colleague's, and a copy on the device cannot bring it back.
   */
  goBackTo(then: RoomMoment): void {
    const before = this.doc.oplogVersion();
    this.doc.revertTo(then);
    this.doc.commit();
    const update = this.doc.export({ mode: 'update', from: before });
    if (this.applyUpdates([update], undefined)) {
      this.broadcastUpdates(undefined, [update]);
    }
  }

  /** Replaces the content (a restored version); every editor reconnects. */
  replaceSnapshot(snapshot: Uint8Array): void {
    this.doc.import(snapshot);
    this.save({
      snapshot: base64FromBytes(this.snapshot()),
      updates: [],
      initialized: true,
      updatedAt: new Date().toISOString(),
    });
  }

  broadcastUpdates(from: RoomConnection | undefined, updates: Uint8Array[]) {
    for (const connection of this.connections) {
      if (connection === from) continue;
      for (const update of updates) connection.sendUpdate(update);
    }
  }

  broadcastAwareness(from: RoomConnection | undefined) {
    const all = this.awareness.encodeAll();
    for (const connection of this.connections) {
      if (connection !== from) connection.sendAwareness(all);
    }
  }
}

type RoomCache = { store: DemoStore; rooms: Map<string, Promise<SyncRoom>> };
let cache: RoomCache | undefined;

function roomsOf(store: DemoStore): Map<string, Promise<SyncRoom>> {
  if (cache?.store !== store) cache = { store, rooms: new Map() };
  return cache.rooms;
}

function emptyRow(id: string, kind: SyncKind): DemoSyncRow {
  return {
    id,
    kind,
    snapshot: '',
    updates: [],
    peers: {},
    initialized: false,
    updatedAt: new Date().toISOString(),
  };
}

async function createRoom(store: DemoStore, id: string): Promise<SyncRoom> {
  const table = store.table<DemoSyncRow>(DOCS_TABLES.sync);
  const saved = table.get(id);
  if (saved) return new SyncRoom(id, store, saved);

  const doc = findDocument(
    { store, locale: store.locale, now: () => new Date() },
    id
  );
  const seed = seeder ? await seeder(store, id, doc) : undefined;
  // Another call may have created the row meanwhile.
  const raced = table.get(id);
  if (raced) return new SyncRoom(id, store, raced);

  const row = emptyRow(id, seed?.kind ?? 'binary');
  if (seed?.snapshot) {
    row.snapshot = base64FromBytes(seed.snapshot);
    row.peers = seed.peers ?? {};
    row.blame = seed.blame;
    row.initialized = true;
  }
  table.upsert(row);
  return new SyncRoom(id, store, row);
}

/** The room for a document or surface, loaded or seeded once per page. */
export function openRoom(
  id: string,
  store = getDemoStore()
): Promise<SyncRoom> {
  const rooms = roomsOf(store);
  let room = rooms.get(id);
  if (!room) {
    room = createRoom(store, id);
    rooms.set(id, room);
    room.catch(() => rooms.delete(id));
  }
  return room;
}

/** The rooms this page has open or had open. */
export function loadedRooms(store: DemoStore): Promise<SyncRoom[]> {
  return Promise.all(roomsOf(store).values());
}

/** A room only if it was already loaded or saved (no seeding). */
export function roomIfExists(
  id: string,
  store = getDemoStore()
): Promise<SyncRoom> | undefined {
  const rooms = roomsOf(store);
  if (rooms.has(id)) return rooms.get(id);
  if (store.table<DemoSyncRow>(DOCS_TABLES.sync).get(id)) {
    return openRoom(id, store);
  }
  return undefined;
}

/**
 * Stores a new document's content before anyone opens it (a created task's
 * `initialSnapshot`, a copied version). Other domains may call it.
 */
export function putSyncSnapshot(
  store: DemoStore,
  id: string,
  snapshot: Uint8Array,
  kind: SyncKind = 'markdown',
  peers: Record<string, string> = {}
): void {
  roomsOf(store).delete(id);
  store.table<DemoSyncRow>(DOCS_TABLES.sync).upsert({
    ...emptyRow(id, kind),
    snapshot: base64FromBytes(snapshot),
    peers,
    initialized: true,
  });
}

/** Forgets a document's room (deleted permanently). */
export function dropRoom(store: DemoStore, id: string): void {
  roomsOf(store).delete(id);
  store.table<DemoSyncRow>(DOCS_TABLES.sync).remove(id);
}
