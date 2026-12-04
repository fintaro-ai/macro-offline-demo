/**
 * Contracts packets of Alpenblick Software GmbH: an order form, a master
 * services agreement and a data-processing addendum with customers of the
 * world, one packet in each state. Every packet is built with the web
 * module's real lifecycle and sealed after each step, as the engine does,
 * so its log, its hashes and its certificate are genuine. The PDFs are the
 * demo's own (`assets/contracts`).
 */
import type { DatabaseColor } from '@app/features/contracts/core/database';
import {
  acceptDisclosure,
  createDraft,
  type DraftInput,
  declinePacket,
  expireIfDue,
  type LifecycleContext,
  markSignedOffline,
  recordView,
  remindPending,
  sendPacket,
  setFields,
  signPacket,
  voidPacket,
} from '@app/features/contracts/core/lifecycle';
import type {
  FieldKind,
  Packet,
  PacketDocument,
  PacketField,
} from '@app/features/contracts/core/packet';
import type { Result } from 'neverthrow';
import { type PartyBoxes, SHIPPED_PDFS } from '../handlers/contracts/documents';
import {
  CONTRACTS_TABLES,
  type ContractDatabaseRow,
  type ContractDocumentRow,
  type ContractPacketRow,
  sealPacket,
} from '../handlers/contracts/model';
import type { DemoSeedContext } from './registry';
import { registerSeed } from './registry';
import type { DemoText } from './world';

type Kind = 'order-form' | 'msa' | 'dpa';
type Column = 'customer' | 'provider';

const DATABASES: { key: string; name: DemoText; color: DatabaseColor }[] = [
  {
    key: 'customers',
    name: { de: 'Kundenverträge', en: 'Customer Agreements' },
    color: 'green',
  },
  {
    key: 'vendors',
    name: { de: 'Lieferantenverträge', en: 'Vendor MSAs' },
    color: 'violet',
  },
  {
    key: 'privacy',
    name: { de: 'Datenschutz', en: 'Data Protection' },
    color: 'cyan',
  },
  { key: 'ndas', name: { de: 'Geheimhaltung', en: 'NDAs' }, color: 'amber' },
];

/** Browsers the seeded signers acted from, as the log records them. */
const BROWSERS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
];

type Party = { key: string; name: string; email: string; self?: boolean };

type Offset = { days?: number; hours?: number; minutes?: number };

/** One packet built step by step: each step at its own moment, sealed. */
class Script {
  private counter = 0;
  packet: Packet;
  private readonly context: LifecycleContext;

  constructor(
    private readonly ctx: DemoSeedContext,
    private readonly key: string,
    at: Offset,
    input: DraftInput
  ) {
    const fresh = () => ctx.ids.uuid(`contracts:${key}:${++this.counter}`);
    this.context = {
      now: ctx.at(at),
      newId: fresh,
      newAccess: () => {
        const tokenId = fresh();
        return { token: tokenId, tokenId };
      },
    };
    this.packet = this.apply(at, (context) => createDraft(input, context));
  }

  /** Run one lifecycle step at `at` and seal what it recorded. */
  apply(
    at: Offset,
    change: (context: LifecycleContext) => Result<Packet, unknown>
  ): Packet {
    this.context.now = this.ctx.at(at);
    const next = change(this.context);
    if (next.isErr()) {
      throw new Error(
        `[demo] contracts seed "${this.key}": ${JSON.stringify(next.error)}`
      );
    }
    this.packet = sealPacket(next.value);
    return this.packet;
  }

  /** A step that cannot fail. */
  plain(
    at: Offset,
    change: (packet: Packet, context: LifecycleContext) => Packet
  ) {
    this.context.now = this.ctx.at(at);
    this.packet = sealPacket(change(this.packet, this.context));
  }

  token(recipientKey: string): string {
    const id = this.recipientId(recipientKey);
    const access = this.packet.recipients.find(
      (each) => each.id === id
    )?.access;
    if (!access?.token) {
      throw new Error(
        `[demo] contracts seed "${this.key}": ${recipientKey} has no link`
      );
    }
    return access.token;
  }

  recipientId(recipientKey: string): string {
    return this.ctx.ids.uuid(`contracts:${this.key}:recipient:${recipientKey}`);
  }

  /** The signer opens the link, agrees and, with `sign`, signs. */
  signerActs(
    party: Party,
    at: Offset,
    options: { browser: number; address: string; sign?: Offset; role?: string }
  ) {
    const id = this.recipientId(party.key);
    this.apply(at, (context) =>
      recordView(
        this.packet,
        this.token(party.key),
        BROWSERS[options.browser] ?? '',
        context
      )
    );
    this.plain(at, (packet) => ({
      ...packet,
      recipients: packet.recipients.map((each) =>
        each.id === id ? { ...each, ipAddress: options.address } : each
      ),
    }));
    this.apply({ ...at, minutes: (at.minutes ?? 0) + 1 }, (context) =>
      acceptDisclosure(this.packet, this.token(party.key), context)
    );
    if (!options.sign) return;
    const values = Object.fromEntries(
      this.packet.fields
        .filter((field) => field.recipientId === id && field.kind === 'text')
        .map((field) => [field.id, options.role ?? ''])
    );
    this.apply(options.sign, (context) =>
      signPacket(
        this.packet,
        this.token(party.key),
        {
          signature: {
            kind: 'typed',
            text: party.name,
            style: party.self ? 'script-2' : 'script-1',
          },
          initials: {
            kind: 'typed',
            text: initialsOf(party.name),
            style: party.self ? 'script-2' : 'script-1',
          },
          values,
        },
        context
      )
    );
  }
}

function initialsOf(name: string): string {
  return name
    .replace(/^(Dr\.|Mag\.)\s+/u, '')
    .split(/\s+/u)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}

/** The signature block one signer fills on a shipped PDF. */
function signatureFields(
  ctx: DemoSeedContext,
  packetKey: string,
  document: PacketDocument,
  kind: Kind,
  recipientId: string,
  column: Column
): PacketField[] {
  const shipped = SHIPPED_PDFS[`${kind}.${ctx.locale}`];
  if (!shipped)
    throw new Error(`[demo] contracts seed: no PDF ${kind}.${ctx.locale}`);
  const boxes: PartyBoxes = shipped.boxes[column];
  const kinds: FieldKind[] = ['signature', 'full_name', 'text', 'date_signed'];
  return kinds.map((fieldKind) => ({
    id: ctx.ids.uuid(
      `contracts:${packetKey}:field:${document.id}:${recipientId}:${fieldKind}`
    ),
    documentId: document.id,
    page: shipped.signaturePage,
    recipientId,
    kind: fieldKind,
    required: true,
    box: { ...boxes[fieldKind as keyof PartyBoxes] },
  }));
}

registerSeed(
  'contracts',
  (world, ctx) => {
    const lena = ctx.people[0];
    if (!lena)
      throw new Error('[demo] contracts seed needs the signed-in person');
    const ownerId = lena.userId;
    const owner = { id: ownerId, name: lena.name };
    const self: Party = {
      key: 'self',
      name: lena.name,
      email: lena.email,
      self: true,
    };

    world.tables[CONTRACTS_TABLES.databases] ??= {};
    const databases = world.tables[CONTRACTS_TABLES.databases];
    world.tables[CONTRACTS_TABLES.documents] ??= {};
    const documents = world.tables[CONTRACTS_TABLES.documents];
    world.tables[CONTRACTS_TABLES.packets] ??= {};
    const packets = world.tables[CONTRACTS_TABLES.packets];

    const databaseId = (key: string) =>
      ctx.ids.uuid(`contracts:database:${key}`);
    DATABASES.forEach((database, position) => {
      const row: ContractDatabaseRow = {
        id: databaseId(database.key),
        name: ctx.text(database.name),
        color: database.color,
        ownerId,
        position,
      };
      databases[row.id] = row;
    });

    const company = (key: string) => {
      const found = ctx.companies.find((each) => each.key === key);
      if (!found) throw new Error(`[demo] contracts seed: no company ${key}`);
      return found;
    };
    const contact = (companyKey: string, contactKey: string): Party => {
      const found = company(companyKey).contacts.find(
        (each) => each.key === contactKey
      );
      if (!found)
        throw new Error(`[demo] contracts seed: no contact ${contactKey}`);
      return { key: contactKey, name: found.name, email: found.email };
    };

    /** A document of the packet, held as a row of the documents table. */
    const document = (
      packetKey: string,
      kind: Kind,
      at: Offset
    ): PacketDocument => {
      const asset = `${kind}.${ctx.locale}`;
      const shipped = SHIPPED_PDFS[asset];
      if (!shipped) throw new Error(`[demo] contracts seed: no PDF ${asset}`);
      const row: ContractDocumentRow = {
        id: ctx.ids.uuid(`contracts:${packetKey}:document:${kind}`),
        name: shipped.title,
        pageCount: shipped.pageCount,
        source: 'drive',
        sha256: shipped.sha256,
        ownerId,
        asset,
        createdAt: ctx.at(at),
      };
      documents[row.id] = row;
      const {
        ownerId: _owner,
        asset: _asset,
        createdAt: _created,
        ...packetDocument
      } = row;
      return packetDocument;
    };

    type Plan = {
      key: string;
      title: DemoText;
      companyKey: string;
      kinds: Kind[];
      /** Signers in order; the customer's column first, Alpenblick's second. */
      signers: [Party, Column][];
      copies?: Party[];
      databases: string[];
      order: 'parallel' | 'sequential';
      created: Offset;
      reminderDays?: number | null;
    };

    /** Draft a packet and place each signer's block on each document. */
    const draft = (plan: Plan): Script => {
      const docs = plan.kinds.map((kind) =>
        document(plan.key, kind, plan.created)
      );
      const recipientId = (party: Party) =>
        ctx.ids.uuid(`contracts:${plan.key}:recipient:${party.key}`);
      const script = new Script(ctx, plan.key, plan.created, {
        title: ctx.text(plan.title),
        owner,
        documents: docs,
        recipients: [
          ...plan.signers.map(([party]) => ({
            id: recipientId(party),
            name: party.name,
            email: party.email,
            role: 'signer' as const,
            isSender: !!party.self,
          })),
          ...(plan.copies ?? []).map((party) => ({
            id: recipientId(party),
            name: party.name,
            email: party.email,
            role: 'copy' as const,
            isSender: false,
          })),
        ],
        signingOrder: plan.order,
        databaseIds: plan.databases.map(databaseId),
        company: company(plan.companyKey).name,
        expirationDays: 30,
        reminderDays: plan.reminderDays ?? null,
      });
      const fields = docs.flatMap((doc, index) =>
        plan.signers.flatMap(([party, column]) =>
          signatureFields(
            ctx,
            plan.key,
            doc,
            plan.kinds[index] ?? 'order-form',
            recipientId(party),
            column
          )
        )
      );
      script.apply(
        { ...plan.created, minutes: (plan.created.minutes ?? 0) + 20 },
        (context) => setFields(script.packet, fields, context)
      );
      return script;
    };

    const scripts: Script[] = [];
    const ceo = { de: 'Geschäftsführerin', en: 'Managing Director' };

    // Lena's turn: the customer signed first, she countersigns.
    {
      const ebner = contact('donautal', 'ebner');
      const script = draft({
        key: 'donautal-order',
        title: {
          de: 'Bestellformular Alpenblick Cloud – Donautal Logistik',
          en: 'Order Form Alpenblick Cloud – Donautal Logistik',
        },
        companyKey: 'donautal',
        kinds: ['order-form'],
        signers: [
          [ebner, 'customer'],
          [self, 'provider'],
        ],
        copies: [contact('donautal', 'reiter')],
        databases: ['customers'],
        order: 'sequential',
        created: { days: -4, hours: -2 },
        reminderDays: 7,
      });
      script.apply({ days: -3, hours: -5 }, (context) =>
        sendPacket(script.packet, context)
      );
      script.signerActs(
        ebner,
        { days: -2, hours: -6 },
        {
          browser: 0,
          address: '192.0.2.41',
          sign: { days: -1, hours: -3 },
          role: ctx.text({
            de: 'Vorstand Operations',
            en: 'Chief Operating Officer',
          }),
        }
      );
      scripts.push(script);
    }

    // Out for signature in parallel; the customer opened it.
    {
      const fink = contact('feldkirch', 'fink');
      const script = draft({
        key: 'feldkirch-msa',
        title: {
          de: 'Rahmenvertrag und AVV – Stadtwerke Feldkirch',
          en: 'MSA and DPA – Stadtwerke Feldkirch',
        },
        companyKey: 'feldkirch',
        kinds: ['msa', 'dpa'],
        signers: [
          [fink, 'customer'],
          [self, 'provider'],
        ],
        copies: [contact('feldkirch', 'moosbrugger')],
        databases: ['customers', 'privacy'],
        order: 'parallel',
        created: { days: -2, hours: -4 },
        reminderDays: 3,
      });
      script.apply({ days: -2, hours: -1 }, (context) =>
        sendPacket(script.packet, context)
      );
      script.signerActs(
        fink,
        { days: -1, hours: -2 },
        { browser: 1, address: '192.0.2.77' }
      );
      scripts.push(script);
    }

    // Completed: both signed.
    {
      const weber = contact('weber', 'weber');
      const script = draft({
        key: 'weber-dpa',
        title: {
          de: 'Auftragsverarbeitungsvertrag – Praxisgemeinschaft Dr. Weber',
          en: 'Data Processing Addendum – Praxisgemeinschaft Dr. Weber',
        },
        companyKey: 'weber',
        kinds: ['dpa'],
        signers: [
          [weber, 'customer'],
          [self, 'provider'],
        ],
        databases: ['privacy'],
        order: 'sequential',
        created: { days: -9, hours: -3 },
      });
      script.apply({ days: -9 }, (context) =>
        sendPacket(script.packet, context)
      );
      script.signerActs(
        weber,
        { days: -8, hours: -4 },
        {
          browser: 2,
          address: '192.0.2.18',
          sign: { days: -8, hours: -3 },
          role: ctx.text({ de: 'Ärztliche Leitung', en: 'Medical Director' }),
        }
      );
      script.signerActs(
        self,
        { days: -7, hours: -6 },
        {
          browser: 0,
          address: '192.0.2.10',
          sign: { days: -7, hours: -5 },
          role: ctx.text(ceo),
        }
      );
      scripts.push(script);
    }

    // A draft with fields placed, not sent yet.
    {
      const script = draft({
        key: 'steinbauer-order',
        title: {
          de: 'Bestellformular – Bäckerei Steinbauer',
          en: 'Order Form – Bäckerei Steinbauer',
        },
        companyKey: 'steinbauer',
        kinds: ['order-form'],
        signers: [
          [contact('steinbauer', 'steinbauer'), 'customer'],
          [self, 'provider'],
        ],
        databases: ['customers'],
        order: 'sequential',
        created: { hours: -5 },
      });
      scripts.push(script);
    }

    // Declined by the customer, with a reason.
    {
      const hofmann = contact('hofmann', 'hofmann');
      const script = draft({
        key: 'hofmann-msa',
        title: {
          de: 'Rahmenvertrag – Hofmann Maschinenbau',
          en: 'Master Services Agreement – Hofmann Maschinenbau',
        },
        companyKey: 'hofmann',
        kinds: ['msa'],
        signers: [
          [hofmann, 'customer'],
          [self, 'provider'],
        ],
        copies: [contact('hofmann', 'schreiber')],
        databases: ['customers'],
        order: 'sequential',
        created: { days: -6 },
      });
      script.apply({ days: -6, hours: 1 }, (context) =>
        sendPacket(script.packet, context)
      );
      script.signerActs(
        hofmann,
        { days: -5, hours: -2 },
        { browser: 0, address: '192.0.2.55' }
      );
      script.apply({ days: -5, hours: -1 }, (context) =>
        declinePacket(
          script.packet,
          script.token('hofmann'),
          ctx.text({
            de: 'Bitte die Haftungsbegrenzung in § 9 an unsere Konzernvorgaben anpassen.',
            en: 'Please align the liability cap in section 9 with our group policy.',
          }),
          context
        )
      );
      scripts.push(script);
    }

    // Voided by Lena, replaced by a new offer.
    {
      const script = draft({
        key: 'kaltenbach-order',
        title: {
          de: 'Bestellformular – Brauerei Kaltenbach',
          en: 'Order Form – Brauerei Kaltenbach',
        },
        companyKey: 'kaltenbach',
        kinds: ['order-form'],
        signers: [
          [contact('kaltenbach', 'kaltenbach'), 'customer'],
          [self, 'provider'],
        ],
        databases: ['customers'],
        order: 'sequential',
        created: { days: -12 },
      });
      script.apply({ days: -12, hours: 1 }, (context) =>
        sendPacket(script.packet, context)
      );
      script.apply({ days: -10 }, (context) =>
        voidPacket(
          script.packet,
          ctx.text({
            de: 'Ersetzt durch neues Angebot',
            en: 'Replaced by a new offer',
          }),
          context
        )
      );
      scripts.push(script);
    }

    // Expired unsigned, after a reminder.
    {
      const script = draft({
        key: 'bergwerk-dpa',
        title: {
          de: 'Auftragsverarbeitungsvertrag – Bergwerk Outdoor',
          en: 'Data Processing Addendum – Bergwerk Outdoor',
        },
        companyKey: 'bergwerk',
        kinds: ['dpa'],
        signers: [
          [contact('bergwerk', 'rainer'), 'customer'],
          [self, 'provider'],
        ],
        databases: ['privacy'],
        order: 'sequential',
        created: { days: -41 },
      });
      script.apply({ days: -40 }, (context) =>
        sendPacket(script.packet, context)
      );
      script.apply({ days: -33 }, (context) =>
        remindPending(script.packet, context)
      );
      script.plain({ days: -10, hours: 1 }, (packet, context) =>
        expireIfDue(packet, context)
      );
      scripts.push(script);
    }

    // Signed on paper and marked as signed.
    {
      const script = draft({
        key: 'rzsued-msa',
        title: {
          de: 'Rahmenvertrag Rechenzentrum – Rechenzentrum Süd',
          en: 'Data Centre MSA – Rechenzentrum Süd',
        },
        companyKey: 'rzsued',
        kinds: ['msa'],
        signers: [
          [contact('rzsued', 'wolf'), 'customer'],
          [self, 'provider'],
        ],
        databases: ['vendors'],
        order: 'parallel',
        created: { days: -21 },
      });
      script.apply({ days: -20 }, (context) =>
        sendPacket(script.packet, context)
      );
      script.apply({ days: -15 }, (context) =>
        markSignedOffline(script.packet, lena.name, context)
      );
      scripts.push(script);
    }

    for (const script of scripts) {
      const row: ContractPacketRow = {
        id: script.packet.id,
        ownerId,
        packet: script.packet,
        updatedAt: script.packet.events.at(-1)?.at ?? script.packet.createdAt,
      };
      packets[row.id] = row;
      for (const doc of script.packet.documents) {
        const held = documents[doc.id] as ContractDocumentRow | undefined;
        if (held) documents[doc.id] = { ...held, packetId: row.id };
      }
    }
  },
  { version: 1 }
);
