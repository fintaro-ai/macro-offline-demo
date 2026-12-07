/**
 * The simulated counterpart: a packet sent from the demo is opened, agreed
 * to and signed by its outside signer once their delay has passed, on the
 * web module's own lifecycle; the sender's countersignature stays open, and
 * seeded packets keep their states.
 *
 *   bunx vitest run --project demo src/demo/handlers/contracts/counterpart
 */
import { isInFlight, packetStatus } from '@app/features/contracts/core/status';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import '../../seed/world';
import '../../seed/auth';
import '../../seed/contracts';
import { handleDemoRequest } from '../../runtime/router';
import { seedWorld } from '../../seed/index';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { COUNTERPART_DELAY_MS, dueCounterparts } from './counterpart';
import './index';
import { packetsTable, recordIsIntact } from './model';

type Scheduled = { delayMs: number; run: () => void | Promise<void> };
const scheduled: Scheduled[] = [];

vi.mock('../../runtime/timing', async (actual) => ({
  ...(await actual<typeof import('../../runtime/timing')>()),
  delay: () => Promise.resolve(),
  scheduleDemoEvent: (delayMs: number, run: Scheduled['run']) => {
    scheduled.push({ delayMs, run });
    return () => {};
  },
}));

const refreshed = vi.hoisted(() => ({ count: 0 }));
vi.mock('./refresh', () => ({
  refreshContractViews: () => {
    refreshed.count += 1;
  },
}));

const START = new Date('2026-12-07T09:00:00Z');
let store: DemoStore;

async function call(method: string, path: string) {
  const response = await handleDemoRequest(
    new Request(`https://demo.invalid/dss/contracts${path}`, { method })
  );
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : {}) as Record<string, unknown>,
  };
}

function rowTitled(fragment: string) {
  const row = packetsTable(store)
    .list()
    .find((each) => each.packet.title.includes(fragment));
  if (!row) throw new Error(`no packet titled ${fragment}`);
  return row;
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  store = new DemoStore('de');
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
  setDemoStore(store);
}, 120_000);

afterAll(() => {
  vi.useRealTimers();
});

describe('the simulated counterpart', () => {
  it('signs a sent packet for the customer after its delay, not before', async () => {
    const draft = rowTitled('Steinbauer');
    expect(packetStatus(draft.packet, START.toISOString())).toBe('draft');

    const sent = await call('POST', `/packets/${draft.id}/send`);
    expect(sent.status).toBe(200);
    // The workspace is woken when the customer is due.
    const wake = scheduled.at(-1);
    expect(wake?.delayMs).toBeGreaterThanOrEqual(COUNTERPART_DELAY_MS);

    // Before the delay nothing happens.
    vi.setSystemTime(START.getTime() + COUNTERPART_DELAY_MS - 1000);
    await call('GET', '/workspace');
    let packet = rowTitled('Steinbauer').packet;
    const customer = packet.recipients.find(
      (each) => each.role === 'signer' && !each.isSender
    );
    expect(customer?.signedAt).toBeUndefined();

    // Once due, the scheduled wake signs and asks the workspace to read again.
    vi.setSystemTime(START.getTime() + COUNTERPART_DELAY_MS + 1000);
    await wake?.run();
    expect(refreshed.count).toBe(1);
    packet = rowTitled('Steinbauer').packet;
    const signedCustomer = packet.recipients.find(
      (each) => each.id === customer?.id
    );
    expect(signedCustomer?.viewedAt).toBeDefined();
    expect(signedCustomer?.disclosureAcceptedAt).toBeDefined();
    expect(signedCustomer?.signedAt).toBeDefined();
    expect(signedCustomer?.signature).toMatchObject({
      kind: 'typed',
      text: 'Monika Steinbauer',
    });
    // Her text field holds her role from the CRM.
    const text = packet.fields.find(
      (field) => field.recipientId === customer?.id && field.kind === 'text'
    );
    expect(text?.value).toBe('Inhaberin');
    expect(packet.events.map((event) => event.type)).toEqual(
      expect.arrayContaining([
        'contract.viewed',
        'audit.disclosure_accepted',
        'contract.signed_by_recipient',
      ])
    );
    expect(recordIsIntact(packet)).toBe(true);

    // The countersignature stays with the sender: the packet waits for her.
    const self = packet.recipients.find((each) => each.isSender);
    expect(self?.signedAt).toBeUndefined();
    const now = new Date().toISOString();
    expect(isInFlight(packetStatus(packet, now))).toBe(true);
    expect(dueCounterparts(packet, now)).toEqual([]);
  });

  it('leaves the seeded packets out there in their states', async () => {
    vi.setSystemTime(START.getTime() + 10 * COUNTERPART_DELAY_MS);
    const before = rowTitled('Feldkirch').packet;
    await call('GET', '/workspace');
    const after = rowTitled('Feldkirch').packet;
    expect(after.recipients.map((each) => each.signedAt)).toEqual(
      before.recipients.map((each) => each.signedAt)
    );
  });
});
