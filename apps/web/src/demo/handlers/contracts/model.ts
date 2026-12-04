/**
 * The Contracts signing engine's storage and rules, in the page. Packets are
 * kept whole, as `crates/contracts` stores them, and every change runs the
 * web module's own lifecycle (`features/contracts/core/lifecycle.ts`, which
 * mirrors the engine's), then seals the new log entries. What each reader
 * is shown follows `crates/contracts/src/domain/views.rs`.
 */
import type { ContractDatabase } from '@app/features/contracts/core/database';
import {
  expireIfDue,
  type LifecycleContext,
  type PacketError,
  remindIfDue,
} from '@app/features/contracts/core/lifecycle';
import type {
  AdoptedSignature,
  Packet,
  PacketDocument,
  PacketEvent,
  Recipient,
} from '@app/features/contracts/core/packet';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { json } from '../../runtime/reply';
import type { DemoStore } from '../../store/store';

export const CONTRACTS_TABLES = {
  databases: 'contracts_databases',
  documents: 'contracts_documents',
  packets: 'contracts_packets',
  tokens: 'contracts_tokens',
} as const;

export type ContractDatabaseRow = ContractDatabase & {
  ownerId: string;
  position: number;
};

/** A stored PDF. Seeded ones read a shipped asset, uploads a kept blob. */
export type ContractDocumentRow = PacketDocument & {
  ownerId: string;
  /** `<key>.<locale>` of a file in `assets/contracts`. */
  asset?: string;
  /** Key of an upload in the `contracts` file bucket. */
  blobKey?: string;
  /** The packet that took it; a document no packet took can be discarded. */
  packetId?: string;
  createdAt: string;
};

/**
 * One packet, whole. Recipients' `access.token` equals `access.tokenId`
 * here: the lifecycle finds a signer by it. Neither leaves the page as a
 * secret; links are minted per request (`ContractTokenRow`).
 */
export type ContractPacketRow = {
  id: string;
  ownerId: string;
  packet: Packet;
  /** When it last changed, for the change feed. */
  updatedAt: string;
};

/**
 * A signing link's secret (the row id) and what it opens. A `sign` link
 * works while the recipient still holds the access it was issued for; a
 * `view` link opens a completed packet until it expires.
 */
export type ContractTokenRow = {
  id: string;
  packetId: string;
  recipientId: string;
  grant: 'sign' | 'view';
  tokenId?: string;
  expiresAt?: string;
};

export const PAGE_SIZE = 50;
export const CHANGES_LIMIT = 100;
const WATERMARK_MS = 30_000;
export const VIEW_LINK_DAYS = 90;
export const MAX_DATABASES = 200;
export const MAX_DATABASE_NAME = 100;
export const MAX_DOCUMENT_NAME = 200;
export const MAX_PAGES = 5000;

export const databasesTable = (store: DemoStore) =>
  store.table<ContractDatabaseRow>(CONTRACTS_TABLES.databases);
export const documentsTable = (store: DemoStore) =>
  store.table<ContractDocumentRow>(CONTRACTS_TABLES.documents);
export const packetsTable = (store: DemoStore) =>
  store.table<ContractPacketRow>(CONTRACTS_TABLES.packets);
export const tokensTable = (store: DemoStore) =>
  store.table<ContractTokenRow>(CONTRACTS_TABLES.tokens);

// ---------------------------------------------------------------- the log

/** SHA-256 of a UTF-8 string as lowercase hex, synchronously. */
export function digestText(text: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(text)));
}

/** SHA-256 of bytes as lowercase hex. */
export function digestBytes(bytes: Uint8Array): string {
  return bytesToHex(sha256(bytes));
}

const GENESIS = '0'.repeat(64);

// Same text as `packetStateText` and `eventText` in
// `features/contracts/core/audit.ts`, so a log sealed here reads as one
// sealed there (`model.test.ts` checks it).
function packetStateText(
  packet: Pick<Packet, 'id' | 'documents' | 'fields' | 'recipients'>
): string {
  const documents = packet.documents.map((document) => [
    document.id,
    document.sha256,
  ]);
  const fields = [...packet.fields]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((field) => [
      field.id,
      field.documentId,
      field.page,
      field.recipientId,
      field.kind,
      field.required,
      [field.box.xPct, field.box.yPct, field.box.widthPct, field.box.heightPct],
      field.value ?? null,
    ]);
  const signatures = packet.recipients
    .filter((recipient) => recipient.signedAt)
    .map((recipient) => [
      recipient.id,
      recipient.signedAt,
      recipient.signature ?? null,
      recipient.initials ?? null,
    ]);
  return JSON.stringify({ packet: packet.id, documents, fields, signatures });
}

function eventText(event: PacketEvent, previousHash: string): string {
  return JSON.stringify([
    previousHash,
    event.id,
    event.type,
    event.at,
    event.actor,
    event.recipientId ?? null,
    event.note ?? null,
    event.stateHash ?? null,
  ]);
}

/** Seal every entry without a hash, as `sealEvents` does. */
export function sealPacket(packet: Packet): Packet {
  if (packet.events.every((event) => event.hash)) return packet;
  const stateHash = digestText(packetStateText(packet));
  let previousHash = GENESIS;
  const events = packet.events.map((event) => {
    if (event.hash) {
      previousHash = event.hash;
      return event;
    }
    const withState = { ...event, stateHash };
    const hash = digestText(eventText(withState, previousHash));
    previousHash = hash;
    return { ...withState, hash };
  });
  return { ...packet, events };
}

/** Whether every entry follows from the one before. */
export function chainIntact(events: readonly PacketEvent[]): boolean {
  let previousHash = GENESIS;
  for (const event of events) {
    if (!event.hash) return false;
    if (digestText(eventText(event, previousHash)) !== event.hash) return false;
    previousHash = event.hash;
  }
  return true;
}

/**
 * Chain the entries again where they no longer follow: a world loaded later
 * moves every timestamp forward, which the hashes include. State digests are
 * kept as they were.
 */
export function rechain(packet: Packet): Packet {
  const relink = (events: readonly PacketEvent[]) => {
    let previousHash = GENESIS;
    return events.map((event) => {
      const hash = digestText(eventText(event, previousHash));
      previousHash = hash;
      return { ...event, hash };
    });
  };
  const merged = packet.merged?.map((entry) =>
    chainIntact(entry.events)
      ? entry
      : { ...entry, events: relink(entry.events) }
  );
  return {
    ...packet,
    events: chainIntact(packet.events) ? packet.events : relink(packet.events),
    ...(merged ? { merged } : {}),
  };
}

/** The packet and every packet merged into it are consistent with themselves. */
export function recordIsIntact(packet: Packet): boolean {
  return (
    chainIntact(packet.events) &&
    (packet.merged ?? []).every((entry) => chainIntact(entry.events))
  );
}

// ---------------------------------------------------------------- views

function withoutSecret(recipient: Recipient): Recipient {
  if (!recipient.access) return recipient;
  const { token: _token, ...access } = recipient.access;
  return { ...recipient, access };
}

/** The packet as the engine stores and sends it: no secret on it. */
export function wirePacket(packet: Packet): Packet {
  return { ...packet, recipients: packet.recipients.map(withoutSecret) };
}

function elide(mark: AdoptedSignature | undefined): {
  mark: AdoptedSignature | undefined;
  elided: boolean;
} {
  if (!mark || mark.kind === 'typed') return { mark, elided: false };
  return { mark: { ...mark, dataUrl: '' }, elided: true };
}

/** A packet in a list: drawn and uploaded marks are left out. */
export function listedPacket(packet: Packet) {
  let elided = false;
  const recipients = wirePacket(packet).recipients.map((recipient) => {
    const signature = elide(recipient.signature);
    const initials = elide(recipient.initials);
    elided ||= signature.elided || initials.elided;
    return {
      ...recipient,
      ...(signature.mark ? { signature: signature.mark } : {}),
      ...(initials.mark ? { initials: initials.mark } : {}),
    };
  });
  return { ...packet, recipients, marksElided: elided };
}

/** A packet read by its id: nothing left out. */
export function wholePacket(packet: Packet) {
  return { ...wirePacket(packet), marksElided: false };
}

/**
 * The packet as one signer sees it while signing: no other addresses, no
 * log, no filing (`views::for_signer`).
 */
export function packetForSigner(packet: Packet, recipientId: string): Packet {
  const { company: _company, ...rest } = packet;
  return {
    ...rest,
    owner: { id: '', name: packet.owner.name },
    recipients: packet.recipients.map((each) => {
      if (each.id === recipientId) {
        const { userAgent: _ua, ipAddress: _ip, ...own } = withoutSecret(each);
        return own;
      }
      return {
        id: each.id,
        name: each.name,
        email: '',
        role: each.role,
        isSender: each.isSender,
        ...(each.signedAt ? { signedAt: each.signedAt } : {}),
        ...(each.signature ? { signature: each.signature } : {}),
        ...(each.initials ? { initials: each.initials } : {}),
      };
    }),
    databaseIds: [],
    events: [],
    merged: [],
  };
}

/** A completed packet as each of its parties may read it (`views::for_party`). */
export function packetForParty(packet: Packet): Packet {
  const { company: _company, ...rest } = wirePacket(packet);
  return {
    ...rest,
    owner: { id: '', name: packet.owner.name },
    databaseIds: [],
    merged: [],
  };
}

// ---------------------------------------------------------------- refusals

type Refusal = { status: number; code: string; message: string };

const PACKET_REFUSALS: Record<PacketError['kind'], Refusal> = {
  not_draft: {
    status: 409,
    code: 'not_draft',
    message: 'the packet is not a draft',
  },
  not_in_flight: {
    status: 409,
    code: 'not_in_flight',
    message: 'the packet is not out for signature',
  },
  cannot_send: {
    status: 409,
    code: 'cannot_send',
    message: 'the packet is not ready to send',
  },
  cannot_merge: {
    status: 409,
    code: 'cannot_merge',
    message: 'these packets cannot be merged',
  },
  no_database: {
    status: 400,
    code: 'no_database',
    message: 'the packet needs a database',
  },
  not_your_turn: {
    status: 409,
    code: 'not_your_turn',
    message: 'the recipient cannot act on the packet now',
  },
  disclosure_required: {
    status: 409,
    code: 'disclosure_required',
    message: 'the signer has not agreed to sign electronically',
  },
  signature_field_lost: {
    status: 409,
    code: 'signature_field_lost',
    message: 'a signer would have nowhere to sign',
  },
  signature_missing: {
    status: 400,
    code: 'signature_missing',
    message: 'the signature or initials are blank',
  },
  signature_too_large: {
    status: 413,
    code: 'signature_too_large',
    message: 'the signature image is too large',
  },
  fields_misplaced: {
    status: 400,
    code: 'fields_misplaced',
    message: 'a field is not on the packet',
  },
  fields_incomplete: {
    status: 400,
    code: 'fields_incomplete',
    message: 'required fields are incomplete',
  },
  unknown_recipient: {
    status: 400,
    code: 'unknown_recipient',
    message: 'the recipient is not on the packet',
  },
};

const OTHER_REFUSALS = {
  invalid: {
    status: 400,
    code: 'invalid',
    message: 'the input breaks a limit',
  },
  not_found: { status: 404, code: 'not_found', message: 'not found' },
  link_unavailable: {
    status: 404,
    code: 'link_unavailable',
    message: 'the signing link is not available',
  },
  not_pdf: { status: 415, code: 'not_pdf', message: 'the file is not a PDF' },
  too_large: {
    status: 413,
    code: 'too_large',
    message: 'the file is too large',
  },
  unauthorized: {
    status: 401,
    code: 'internal',
    message: 'sign in to use Contracts',
  },
} satisfies Record<string, Refusal>;

export type OtherRefusal = keyof typeof OTHER_REFUSALS;

/** A refusal as the engine answers it: `{ code, message, fieldIds? }`. */
export function refuse(kind: OtherRefusal, message?: string): Response {
  const refusal = OTHER_REFUSALS[kind];
  return json(
    { code: refusal.code, message: message ?? refusal.message },
    refusal.status
  );
}

export function refusePacket(error: PacketError): Response {
  const refusal = PACKET_REFUSALS[error.kind];
  return json(
    {
      code: refusal.code,
      message: refusal.message,
      ...(error.kind === 'fields_incomplete'
        ? { fieldIds: error.fieldIds }
        : {}),
    },
    refusal.status
  );
}

// ---------------------------------------------------------------- time

export function lifecycleContext(
  now: string,
  fresh: () => string
): LifecycleContext {
  return {
    now,
    newId: fresh,
    newAccess: () => {
      const tokenId = fresh();
      return { token: tokenId, tokenId };
    },
  };
}

/** The moment to ask for changes from: a little before now. */
export function watermark(now: Date): string {
  return new Date(now.getTime() - WATERMARK_MS).toISOString();
}

/**
 * What the engine's worker would have recorded by now: an expiry, a due
 * reminder. The packet is returned as is when nothing is due.
 */
export function upkeep(packet: Packet, context: LifecycleContext): Packet {
  return sealPacket(remindIfDue(expireIfDue(packet, context), context));
}

/** A fresh link secret: 32 random bytes as hex, as the engine mints them. */
export function newSecret(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}
