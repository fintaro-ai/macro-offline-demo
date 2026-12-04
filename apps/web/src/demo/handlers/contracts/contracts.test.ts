/**
 * The Contracts domain over a seeded in-memory world (no browser): the
 * seeded packets in both languages, the log sealed as the web module seals
 * it, and a packet from upload to completion through the engine's routes,
 * as the sender and as the holder of a signing link.
 *
 *   bunx vitest run --project demo src/demo/handlers/contracts
 */
import { sealEvents } from '@app/features/contracts/core/audit';
import type { Packet } from '@app/features/contracts/core/packet';
import { packetStatus } from '@app/features/contracts/core/status';
import { describe, expect, it } from 'vitest';
import '../../seed/world';
import '../../seed/auth';
import '../../seed/contracts';
import { handleDemoRequest } from '../../runtime/router';
import { seedWorld } from '../../seed/index';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import './index';
import {
  digestText,
  packetsTable,
  rechain,
  recordIsIntact,
  sealPacket,
} from './model';

const LENA_EMAIL = 'lena.hofer@alpenblick.example';
const PDF_BYTES = new TextEncoder().encode(
  '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'
);

async function load(locale: 'de' | 'en') {
  const store = new DemoStore(locale);
  await store.load({ locale, version: 1, seed: seedWorld, hooks: [] });
  setDemoStore(store);
  return store;
}

async function call(
  method: string,
  path: string,
  options: {
    body?: unknown;
    headers?: Record<string, string>;
    raw?: BodyInit;
  } = {}
) {
  const response = await handleDemoRequest(
    new Request(`https://demo.invalid/dss/contracts${path}`, {
      method,
      headers: {
        ...(options.body !== undefined
          ? { 'content-type': 'application/json' }
          : {}),
        ...options.headers,
      },
      body:
        options.raw ??
        (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    })
  );
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : {}) as Record<string, unknown>,
  };
}

const signing = (link: string) => ({ 'x-macro-signing-link': link });

describe('contracts seed', () => {
  for (const locale of ['de', 'en'] as const) {
    it(`seeds a packet in every state, sealed, in ${locale}`, async () => {
      const store = await load(locale);
      const now = new Date().toISOString();
      const packets = packetsTable(store)
        .list()
        .map((row) => row.packet);
      expect(packets).toHaveLength(8);
      expect(packets.map((packet) => packetStatus(packet, now)).sort()).toEqual(
        [
          'declined',
          'draft',
          'expired',
          'partially_signed',
          'sent',
          'signed',
          'signed',
          'voided',
        ]
      );
      for (const packet of packets) expect(recordIsIntact(packet)).toBe(true);

      const workspace = await call('GET', '/workspace');
      expect(workspace.status).toBe(200);
      expect(workspace.body.databases).toHaveLength(4);
      const names = (workspace.body.databases as { name: string }[]).map(
        (each) => each.name
      );
      expect(names).toContain(
        locale === 'de' ? 'Kundenverträge' : 'Customer Agreements'
      );
      expect(workspace.body.packets).toHaveLength(8);
      // No secret leaves the engine.
      expect(JSON.stringify(workspace.body)).not.toMatch(/"token"/);
    });
  }
});

describe('contracts log', () => {
  it('seals as the web module seals', async () => {
    const store = await load('en');
    const packet = packetsTable(store).list()[0]!.packet;
    const unsealed: Packet = {
      ...packet,
      events: packet.events.map(
        ({ hash: _hash, stateHash: _state, ...event }) => event
      ),
    };
    const digest = async (text: string) => digestText(text);
    const theirs = await sealEvents(unsealed, digest);
    expect(sealPacket(unsealed).events).toEqual(theirs.events);
  });

  it('chains again a log whose times moved', async () => {
    const store = await load('en');
    const packet = packetsTable(store).list()[0]!.packet;
    const moved = {
      ...packet,
      events: packet.events.map((event) => ({
        ...event,
        at: new Date(Date.parse(event.at) + 3_600_000).toISOString(),
      })),
    };
    expect(recordIsIntact(moved)).toBe(false);
    expect(recordIsIntact(rechain(moved))).toBe(true);
  });
});

describe('contracts routes', { timeout: 30_000 }, () => {
  it('takes a packet from upload to completed, as sender and signer', async () => {
    await load('de');
    const workspace = await call('GET', '/workspace');
    const databaseId = (workspace.body.databases as { id: string }[])[0]!.id;

    const refused = await call('POST', '/documents?pageCount=1', {
      raw: new TextEncoder().encode('not a pdf'),
      headers: { 'x-macro-document-name': 'x' },
    });
    expect(refused.status).toBe(415);
    expect(refused.body.code).toBe('not_pdf');

    const document = await call('POST', '/documents?pageCount=1&source=drive', {
      raw: PDF_BYTES,
      headers: { 'x-macro-document-name': encodeURIComponent('Angebot Größe') },
    });
    expect(document.status).toBe(200);
    expect(document.body).toMatchObject({
      name: 'Angebot Größe',
      pageCount: 1,
      source: 'drive',
    });
    expect(document.body.sha256).toMatch(/^[0-9a-f]{64}$/);
    const documentId = document.body.id as string;

    const created = await call('POST', '/packets', {
      body: {
        title: 'Testpaket',
        documents: [documentId],
        recipients: [
          {
            id: 'r-customer',
            name: 'Markus Ebner',
            email: 'markus.ebner@donautal.example',
            role: 'signer',
          },
          {
            id: 'r-self',
            name: 'Lena Hofer',
            email: LENA_EMAIL,
            role: 'signer',
          },
        ],
        signingOrder: 'sequential',
        databaseIds: [databaseId],
        expirationDays: 30,
        reminderDays: null,
      },
    });
    expect(created.status).toBe(200);
    const packetId = created.body.id as string;
    const self = (
      created.body.recipients as { id: string; isSender: boolean }[]
    ).find((each) => each.id === 'r-self');
    expect(self?.isSender).toBe(true);

    // Sending without a signature field is refused.
    expect((await call('POST', `/packets/${packetId}/send`)).body.code).toBe(
      'cannot_send'
    );

    const box = { xPct: 0.1, yPct: 0.5, widthPct: 0.3, heightPct: 0.05 };
    const fields = ['r-customer', 'r-self'].flatMap((recipientId) => [
      {
        id: `${recipientId}-sig`,
        documentId,
        page: 0,
        recipientId,
        kind: 'signature',
        required: true,
        box,
      },
      {
        id: `${recipientId}-text`,
        documentId,
        page: 0,
        recipientId,
        kind: 'text',
        required: true,
        box,
      },
    ]);
    expect(
      (await call('PUT', `/packets/${packetId}/fields`, { body: { fields } }))
        .status
    ).toBe(200);
    const sent = await call('POST', `/packets/${packetId}/send`);
    expect(sent.status).toBe(200);
    expect(sent.body.sentAt).toBeTruthy();

    // Not the sender's turn yet.
    const early = await call(
      'POST',
      `/packets/${packetId}/recipients/r-self/signing-link`
    );
    expect(early.body.code).toBe('not_your_turn');

    const link = await call(
      'POST',
      `/packets/${packetId}/recipients/r-customer/signing-link`
    );
    expect(link.status).toBe(200);
    const token = link.body.token as string;
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const session = await call('GET', '/signing/session', {
      headers: signing(token),
    });
    expect(session.body).toMatchObject({
      mode: 'sign',
      recipientId: 'r-customer',
    });
    const shown = session.body.packet as Packet;
    expect(shown.events).toEqual([]);
    expect(shown.recipients.find((each) => each.id === 'r-self')?.email).toBe(
      ''
    );

    const bytes = await handleDemoRequest(
      new Request(
        `https://demo.invalid/dss/contracts/signing/documents/${documentId}`,
        {
          headers: signing(token),
        }
      )
    );
    expect(bytes.status).toBe(200);
    expect(bytes.headers.get('content-type')).toBe('application/pdf');

    expect(
      (await call('POST', '/signing/view', { headers: signing(token) })).status
    ).toBe(204);
    const noConsent = await call('POST', '/signing/sign', {
      headers: signing(token),
      body: {
        signature: { kind: 'typed', text: 'Markus Ebner', style: 'script-1' },
        initials: { kind: 'typed', text: 'ME', style: 'script-1' },
        values: {},
      },
    });
    expect(noConsent.body.code).toBe('disclosure_required');
    expect(
      (await call('POST', '/signing/disclosure', { headers: signing(token) }))
        .status
    ).toBe(204);

    const missing = await call('POST', '/signing/sign', {
      headers: signing(token),
      body: {
        signature: { kind: 'typed', text: 'Markus Ebner', style: 'script-1' },
        initials: { kind: 'typed', text: 'ME', style: 'script-1' },
        values: {},
      },
    });
    expect(missing.status).toBe(400);
    expect(missing.body).toMatchObject({
      code: 'fields_incomplete',
      fieldIds: ['r-customer-text'],
    });

    const signed = await call('POST', '/signing/sign', {
      headers: signing(token),
      body: {
        signature: { kind: 'typed', text: 'Markus Ebner', style: 'script-1' },
        initials: { kind: 'typed', text: 'ME', style: 'script-1' },
        values: { 'r-customer-text': 'Vorstand' },
      },
    });
    expect(signed.status).toBe(200);
    // The link stops working once it has signed.
    expect(
      (await call('GET', '/signing/session', { headers: signing(token) })).body
        ?.code
    ).toBe('link_unavailable');

    const own = await call(
      'POST',
      `/packets/${packetId}/recipients/r-self/signing-link`
    );
    const ownToken = own.body.token as string;
    await call('POST', '/signing/view', { headers: signing(ownToken) });
    await call('POST', '/signing/disclosure', { headers: signing(ownToken) });
    const done = await call('POST', '/signing/sign', {
      headers: signing(ownToken),
      body: {
        signature: {
          kind: 'drawn',
          dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        },
        initials: { kind: 'typed', text: 'LH', style: 'script-2' },
        values: { 'r-self-text': 'Geschäftsführerin' },
      },
    });
    expect(done.status).toBe(200);

    const whole = await call('GET', `/packets/${packetId}`);
    const packet = whole.body as unknown as Packet & { marksElided: boolean };
    expect(packetStatus(packet, new Date().toISOString())).toBe('signed');
    expect(packet.marksElided).toBe(false);
    expect(packet.events.map((event) => event.type)).toEqual(
      expect.arrayContaining([
        'audit.link_issued',
        'contract.signed_by_recipient',
        'contract.completed',
      ])
    );
    const customer = packet.recipients.find((each) => each.id === 'r-customer');
    expect(customer?.ipAddress).toBe('192.0.2.24');

    // In a list, the drawn mark is left out and said to be.
    const listed = (await call('GET', '/workspace')).body
      ?.packets as (Packet & {
      marksElided: boolean;
    })[];
    const inList = listed.find((each) => each.id === packetId);
    expect(inList?.marksElided).toBe(true);

    expect(
      (await call('GET', `/packets/${packetId}/audit-check`)).body
    ).toEqual({ intact: true });
    const changes = await call(
      'GET',
      `/packets/changes?since=${encodeURIComponent(new Date(0).toISOString())}`
    );
    expect(
      (changes.body.packets as Packet[]).some((each) => each.id === packetId)
    ).toBe(true);
    expect((await call('DELETE', `/packets/${packetId}`)).body.code).toBe(
      'not_draft'
    );
  });

  it('declines and voids', async () => {
    const store = await load('en');
    const rows = packetsTable(store).list();
    const now = new Date().toISOString();
    const parallel = rows.find(
      (row) => packetStatus(row.packet, now) === 'sent'
    )!;
    const customer = parallel.packet.recipients.find(
      (each) => each.role === 'signer' && !each.isSender
    )!;
    const link = await call(
      'POST',
      `/packets/${parallel.id}/recipients/${customer.id}/signing-link`
    );
    const token = link.body.token as string;
    expect(
      (
        await call('POST', '/signing/decline', {
          headers: signing(token),
          body: { reason: 'Not now' },
        })
      ).status
    ).toBe(204);
    const declined = (await call('GET', `/packets/${parallel.id}`))
      .body as unknown as Packet;
    expect(packetStatus(declined, now)).toBe('declined');
    expect(
      declined.recipients.find((each) => each.id === customer.id)?.declineReason
    ).toBe('Not now');

    const waiting = rows.find(
      (row) => packetStatus(row.packet, now) === 'partially_signed'
    )!;
    const voided = await call('POST', `/packets/${waiting.id}/void`, {
      body: { reason: 'Replaced' },
    });
    expect(voided.status).toBe(200);
    expect(voided.body.voidReason).toBe('Replaced');
    expect(
      (
        await call('POST', `/packets/${waiting.id}/void`, {
          body: { reason: 'Again' },
        })
      ).body.code
    ).toBe('not_in_flight');

    const draft = rows.find(
      (row) => packetStatus(row.packet, now) === 'draft'
    )!;
    expect((await call('DELETE', `/packets/${draft.id}`)).status).toBe(204);
    expect((await call('GET', `/packets/${draft.id}`)).status).toBe(404);
  });
});
