/**
 * The request pages follow the clock: a request that runs out while its page
 * is open reads as expired, without anything changing in the store.
 *
 *   bunx vitest run --project demo src/demo/synclogin/requests/live.test.ts
 */
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  commsTables,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { approvalLists, createApprovalRows } from './live';

let store: DemoStore;

beforeEach(async () => {
  store = new DemoStore('de');
  setDemoStore(store);
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

it('moves a request to the decided ones the moment it runs out', () => {
  createRoot((dispose) => {
    const rows = createApprovalRows();
    const waiting = () => approvalLists(rows()).waiting;
    const first = waiting()[0]!;
    expect(first.addressedTo).toContain(viewerId(store));

    vi.advanceTimersByTime(Date.parse(first.expiresAt) - Date.now() + 1);
    expect(waiting().map((row) => row.id)).not.toContain(first.id);
    expect(approvalLists(rows()).decided.map((row) => row.id)).toContain(
      first.id
    );
    expect(commsTables(store).agentApprovals.get(first.id)?.status).toBe(
      'open'
    );

    dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});
