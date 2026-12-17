/**
 * Availability over the wire: the seeded statuses are reported, and anyone
 * sitting in a running room is left out of the list.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { handleDemoRequest } from '../../runtime/router';
import { demoPerson } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import './index';
import { commsTables } from './model';

type StatusesReply = {
  statuses: {
    userId: string;
    kind: string;
    until: string | null;
    note: string | null;
  }[];
};

/** The seeded person who sits in the open room, to show rule 3. */
const IN_ROOM_PERSON = 'tobias';

/** The seeded person whose status ran out an hour ago, to show rule 1. */
const EXPIRED_PERSON = 'lukas';

describe('availability', () => {
  const store = new DemoStore('de');

  beforeAll(async () => {
    setDemoStore(store);
    await store.load({
      locale: 'de',
      version: 41_209,
      seed: seedWorld,
      hooks: [],
    });
  }, 120_000);

  const statuses = async (): Promise<StatusesReply['statuses']> => {
    const response = await handleDemoRequest(
      new Request('https://demo.invalid/dss/availability')
    );
    expect(response.status).toBe(200);
    return ((await response.json()) as StatusesReply).statuses;
  };

  const userId = (key: string): string => {
    const person = demoPerson(key);
    expect(person, `the seed has no person "${key}"`).toBeTruthy();
    return person?.userId ?? '';
  };

  it('reports the seeded statuses, each with a kind the client knows', async () => {
    const list = await statuses();

    expect(list.length).toBeGreaterThan(0);
    for (const status of list)
      expect(['focus', 'break', 'dnd']).toContain(status.kind);
  });

  it('leaves out the person sitting in the open room', async () => {
    const stored = commsTables(store).availability;
    // Their status is stored, so it comes back the moment they leave.
    expect(stored.get(userId(IN_ROOM_PERSON))?.kind).toBe('dnd');

    const listed = (await statuses()).map((status) => status.userId);

    expect(listed).not.toContain(userId(IN_ROOM_PERSON));
  });

  it('reports everyone else who set one, expired or not', async () => {
    const stored = commsTables(store)
      .availability.list((row) => row.id !== userId(IN_ROOM_PERSON))
      .map((row) => row.id)
      .sort();

    const listed = (await statuses()).map((status) => status.userId).sort();

    expect(listed).toEqual(stored);
    // Rule 1 is the reader's, not the server's: the status that ran out an
    // hour ago is still reported, and the client is what drops it.
    expect(listed).toContain(userId(EXPIRED_PERSON));
  });

  it('carries the end time and the note each status was set with', async () => {
    const withNote = (await statuses()).filter((status) => status.note);

    expect(withNote.length).toBeGreaterThan(0);
    for (const status of withNote) {
      expect(status.note?.length).toBeGreaterThan(0);
      expect(Number.isFinite(Date.parse(status.until ?? ''))).toBe(true);
    }
  });
});
