/**
 * Availability over the wire: the list leaves out anyone sitting in a running
 * room, and the viewer's own setting is written, replaced and cleared.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { handleDemoRequest } from '../../runtime/router';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import './index';
import { commsTables, viewerId } from './model';

type StatusesReply = {
  statuses: {
    userId: string;
    kind: string;
    until: string | null;
    note: string | null;
  }[];
};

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

  const call = async (path: string, init?: RequestInit): Promise<Response> =>
    handleDemoRequest(new Request(`https://demo.invalid${path}`, init));

  const statuses = async (): Promise<StatusesReply['statuses']> => {
    const response = await call('/dss/availability');
    expect(response.status).toBe(200);
    return ((await response.json()) as StatusesReply).statuses;
  };

  const put = (body: unknown) =>
    call('/dss/availability', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  const inRoom = () => {
    const ids = new Set<string>();
    for (const row of commsTables(store).calls.list((c) => c.isActive)) {
      for (const participant of row.participants)
        if (!participant.leftAt) ids.add(participant.userId);
      for (const userId of row.liveColleagues ?? []) ids.add(userId);
    }
    return ids;
  };

  it('reports the seeded statuses, each with a kind the client knows', async () => {
    const list = await statuses();

    expect(list.length).toBeGreaterThan(0);
    for (const status of list)
      expect(['focus', 'break', 'dnd']).toContain(status.kind);
  });

  it('leaves out anyone sitting in a running room', async () => {
    const stored = commsTables(store).availability.list(() => true);
    const hidden = stored.filter((row) => inRoom().has(row.id));
    const listed = new Set((await statuses()).map((status) => status.userId));

    // The seed puts one person with a status in a room, to show the rule.
    expect(hidden.length).toBeGreaterThan(0);
    for (const row of hidden) expect(listed.has(row.id)).toBe(false);
    for (const row of stored)
      if (!inRoom().has(row.id)) expect(listed.has(row.id)).toBe(true);
  });

  it("writes, replaces and clears the viewer's own status", async () => {
    const viewer = viewerId(store);
    const until = new Date(Date.now() + 45 * 60_000).toISOString();

    const saved = await put({ kind: 'focus', until, note: 'Release' });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({
      userId: viewer,
      kind: 'focus',
      until,
      note: 'Release',
    });
    expect(
      (await statuses()).find((status) => status.userId === viewer)
    ).toMatchObject({ kind: 'focus', note: 'Release' });

    const replaced = await put({ kind: 'break' });
    expect(replaced.status).toBe(200);
    expect(
      (await statuses()).find((status) => status.userId === viewer)
    ).toMatchObject({ kind: 'break', until: null, note: null });

    const cleared = await put({ kind: 'free' });
    expect(cleared.status).toBe(204);
    expect((await statuses()).some((status) => status.userId === viewer)).toBe(
      false
    );
  });

  it('refuses a kind it does not know', async () => {
    const response = await put({ kind: 'lunch' });

    expect(response.status).toBe(400);
    expect(
      commsTables(store).availability.get(viewerId(store))
    ).toBeUndefined();
  });
});
