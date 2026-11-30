import { beforeAll, expect, it } from 'vitest';
import { executeDemoGraphql } from '../../graphql/executor';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { DemoStore } from '../../store/store';
import { setDemoStore } from '../../store/current';
import './index';
const store = new DemoStore('de');
beforeAll(async () => {
  setDemoStore(store);
  await store.load({ locale: 'de', version: 63812, seed: seedWorld, hooks: [] });
});
const read = (query: string, input: unknown) =>
  executeDemoGraphql({ query, variables: { input } });
const q =
  'query($input:ActivityFeedInput!){user{activity(input:$input){items{id actorId subjectId occurredAt entityType entityId action{__typename}} nextCursor}}}';
const o =
  'query($input:ActivityOverviewInput!){user{activityOverview(input:$input){from to timeZone total days{date count} topEntities{entityType entityId count}}}}';
it('pages real seeded activity and applies subject, teammate and actor scope', async () => {
  const first = await read(q, { scope: 'MINE', limit: 2 });
  expect(first.errors).toBeUndefined();
  const a = (
    first.data as {
      user: {
        activity: { items: { id: string; subjectId: string }[]; nextCursor: string };
      };
    }
  ).user.activity;
  expect(a.items).toHaveLength(2);
  expect(a.items.every((i) => i.subjectId === store.session.userId)).toBe(true);
  expect(a.nextCursor).toBeTruthy();
  const second = await read(q, { scope: 'MINE', cursor: a.nextCursor, limit: 2 });
  expect(second.errors).toBeUndefined();
  expect(JSON.stringify(second.data)).not.toContain(a.items[0]!.id);
  const team = await read(q, { scope: 'TEAM', limit: 2 });
  expect(team.errors).toBeUndefined();
  const hits = (team.data as { user: { activity: { items: { actorId: string }[] } } })
    .user.activity.items;
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.every((i) => i.actorId !== store.session.userId)).toBe(true);
  const scoped = await read(q, { scope: 'TEAM', actorId: hits[0]!.actorId });
  expect(
    (
      scoped.data as { user: { activity: { items: { actorId: string }[] } } }
    ).user.activity.items.every((i) => i.actorId === hits[0]!.actorId)
  ).toBe(true);
  expect(
    (await read(q, { scope: 'MINE', actorId: store.session.userId })).errors
  ).toBeDefined();
});
it('aggregates the 365 local dates and rejects invalid cursor or time zone', async () => {
  const result = await read(o, { timeZone: 'Europe/Vienna' });
  expect(result.errors).toBeUndefined();
  const value = (
    result.data as {
      user: {
        activityOverview: {
          from: string;
          to: string;
          timeZone: string;
          total: number;
          days: { date: string; count: number }[];
          topEntities: { count: number }[];
        };
      };
    }
  ).user.activityOverview;
  expect(value.total).toBeGreaterThan(0);
  expect(Date.parse(value.to) - Date.parse(value.from)).toBe(365 * 86400000);
  expect(value.days.reduce((n, d) => n + d.count, 0)).toBe(value.total);
  expect(value.topEntities.length).toBeLessThanOrEqual(8);
  expect(value.timeZone).toBe('Europe/Vienna');
  expect((await read(o, { timeZone: 'invalid/zone' })).errors).toBeDefined();
  expect((await read(q, { scope: 'MINE', cursor: 'not valid' })).errors).toBeDefined();
});
