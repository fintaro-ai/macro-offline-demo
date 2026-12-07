/**
 * The simulated counterpart: a packet sent from this demo world is opened,
 * agreed to and signed by its outside signers on their own, a short while
 * after their link was issued, as a customer would on their own device. It
 * runs on the web module's own lifecycle (view, disclosure, signature), so
 * the log and the certificate read as for any signer. The sender's own
 * signature (a countersignature) always stays with the person in the demo.
 *
 * Only packets sent while the demo runs take part (`markCounterpart`), so
 * the seeded packets keep the states the seed gives them. Browser-local: the
 * due moment is part of the packet (its link's `issuedAt`), so a reload in
 * between signs at the next read.
 */
import {
  acceptDisclosure,
  type LifecycleContext,
  recordView,
  signPacket,
} from '@app/features/contracts/core/lifecycle';
import {
  type Packet,
  type Recipient,
  signers,
} from '@app/features/contracts/core/packet';
import { isInFlight, packetStatus } from '@app/features/contracts/core/status';
import { DEMO_FAST } from '../../runtime/timing';
import type { DemoStore } from '../../store/store';
import { sealPacket } from './model';

/** How long an outside signer takes after their link was issued (none under `?demo-fast`). */
export const COUNTERPART_DELAY_MS = DEMO_FAST ? 0 : 15_000;

/** The browser and address the counterpart signs from, as the log shows it. */
export const COUNTERPART_BROWSER =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
export const COUNTERPART_ADDRESS = '192.0.2.57';

const COUNTERPART_KV = 'contracts:counterpart';

/** The packets sent in this world whose outside signers sign on their own. */
function marked(store: DemoStore): string[] {
  return store.kv.get<string[]>(COUNTERPART_KV) ?? [];
}

export function markCounterpart(store: DemoStore, packetId: string): void {
  const done = marked(store);
  if (!done.includes(packetId)) {
    store.kv.set(COUNTERPART_KV, [...done, packetId]);
  }
}

export function isCounterpartPacket(
  store: DemoStore,
  packetId: string
): boolean {
  return marked(store).includes(packetId);
}

function dueAt(signer: Recipient): number | undefined {
  const issued = signer.access?.issuedAt;
  if (!issued) return undefined;
  return Date.parse(issued) + COUNTERPART_DELAY_MS;
}

/** Outside signers whose turn it is and who have not signed yet. */
function waiting(packet: Packet, now: string): Recipient[] {
  if (!isInFlight(packetStatus(packet, now))) return [];
  return signers(packet).filter(
    (signer) => !signer.isSender && !signer.signedAt && signer.access
  );
}

/** The outside signers due to sign by `now`. */
export function dueCounterparts(packet: Packet, now: string): Recipient[] {
  const at = Date.parse(now);
  return waiting(packet, now).filter((signer) => (dueAt(signer) ?? at) <= at);
}

/** When the next outside signer of the packet signs, if one still waits. */
export function nextCounterpartAt(
  packet: Packet,
  now: string
): number | undefined {
  const moments = waiting(packet, now).flatMap((signer) => {
    const at = dueAt(signer);
    return at === undefined ? [] : [at];
  });
  return moments.length > 0 ? Math.min(...moments) : undefined;
}

function initialsOf(name: string): string {
  return name
    .replace(/^(Dr\.|Mag\.)\s+/u, '')
    .split(/\s+/u)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}

/**
 * The packet after every due outside signer viewed it, agreed and signed,
 * each step sealed as the engine seals it. Signing in turn can invite the
 * next outside signer; that one waits for their own delay. A step the
 * lifecycle refuses leaves the packet as it was before it.
 */
export function counterpartSigns(
  packet: Packet,
  context: LifecycleContext,
  /** What a signer writes into a text field: their role, say. */
  textFor: (signer: Recipient) => string = (signer) => signer.name
): Packet {
  let current = packet;
  for (const signer of dueCounterparts(packet, context.now)) {
    const token = signer.access?.token ?? '';
    const viewed = recordView(current, token, COUNTERPART_BROWSER, context);
    if (viewed.isErr()) continue;
    const located = sealPacket({
      ...viewed.value,
      recipients: viewed.value.recipients.map((each) =>
        each.id === signer.id
          ? { ...each, ipAddress: COUNTERPART_ADDRESS }
          : each
      ),
    });
    const agreed = acceptDisclosure(located, token, context);
    if (agreed.isErr()) continue;
    const sealedAgreement = sealPacket(agreed.value);
    const values = Object.fromEntries(
      sealedAgreement.fields
        .filter((field) => field.recipientId === signer.id)
        .flatMap((field): [string, string | boolean][] => {
          if (field.kind === 'text') return [[field.id, textFor(signer)]];
          if (field.kind === 'checkbox') return [[field.id, true]];
          return [];
        })
    );
    const signed = signPacket(
      sealedAgreement,
      token,
      {
        signature: { kind: 'typed', text: signer.name, style: 'script-1' },
        initials: {
          kind: 'typed',
          text: initialsOf(signer.name),
          style: 'script-1',
        },
        values,
      },
      context
    );
    if (signed.isErr()) continue;
    current = sealPacket(signed.value);
  }
  return current;
}
