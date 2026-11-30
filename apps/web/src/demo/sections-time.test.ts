import { beforeAll, beforeEach, expect, it } from 'vitest';
import { executeDemoGraphql } from './graphql/executor';
import { loadDemoDomains } from './handlers';
import { handleDemoRequest } from './runtime/router';
import { loadDemoSeeds, seedWorld } from './seed';
import { DEMO_PEOPLE } from './seed/world';
import { setDemoStore } from './store/current';
import { ids } from './store/ids';
import { DemoStore } from './store/store';
let store: DemoStore;
const viewer = DEMO_PEOPLE[0]!.userId;
const task = ids.uuid('tpd:task:r43-offline');
const gql = (query: string, variables: Record<string, unknown> = {}) =>
  executeDemoGraphql({ query, variables });
async function req(path: string, method = 'GET', body?: unknown) {
  return handleDemoRequest(
    new Request('https://demo.invalid/dss/channel-sections' + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );
}
beforeAll(async () => {
  await Promise.all([loadDemoSeeds(), loadDemoDomains()]);
}, 120000);
beforeEach(async () => {
  store = new DemoStore('de');
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 99091,
    seed: seedWorld,
    hooks: [],
  });
  store.setSession({ signedIn: true, userId: viewer });
});
it('opens authored personal sections and a real shared section, moves and previews only eligible channels', async () => {
  const list = await (await req('?scope=personal')).json();
  expect(
    list.labels.find((s: any) => s.name === 'Projekte')?.channelIds
  ).toEqual([ids.uuid('channel:release-43'), ids.uuid('channel:iso-27001')]);
  const shared = await (await req('')).json(),
    [, sales] = shared.labels[0].channelIds;
  expect(shared.labels[0]).toMatchObject({
    name: 'Abteilungen',
    channelCount: 3,
  });
  const created = await (
    await req('', 'POST', { name: 'Test', channelIds: [sales] })
  ).json();
  expect(created.explicitChannelIds).toEqual([sales]);
  expect((await (await req('')).json()).labels[0].channelIds).not.toContain(
    sales
  );
  const renamed = await (
    await req('/' + created.id, 'PATCH', {
      name: 'Vertriebsauswahl',
      rule: { attribute: 'name', contains: 'vertrieb' },
    })
  ).json();
  expect(renamed.channelIds).toEqual([sales]);
  expect(renamed.explicitChannelIds).toEqual([]);
  expect(
    (
      await (
        await req('/preview', 'POST', {
          attribute: 'name',
          contains: 'vertrieb',
        })
      ).json()
    ).totalCount
  ).toBe(1);
  expect(
    (await req('/channels/' + sales, 'PUT', { labelId: created.id })).status
  ).toBe(400);
  expect((await req('/' + created.id, 'DELETE')).status).toBe(204);
  const privateID = list.labels[0].id;
  store.setSession({ signedIn: true, userId: DEMO_PEOPLE[1]!.userId });
  expect(
    (await req('/' + privateID + '?scope=personal', 'DELETE')).status
  ).toBe(404);
});
it('aggregates seeded task and team time, immediately reflects a replayed manual write, and isolates the author', async () => {
  const id = ids.fresh(),
    day = new Date().toISOString().slice(0, 10);
  const report =
    'query($input:TimeSummaryInput!){user{timeSummary(input:$input){totalMinutes taskCount groups{minutes key{by userId} rows{minutes key{task{id}}}}}}}';
  const input = {
    scope: 'MINE',
    groupBy: 'PERSON',
    thenBy: 'TASK',
    from: day,
    to: day,
  };
  const initial = await gql(report, { input });
  expect(initial.errors).toBeUndefined();
  const base = (initial.data as any).user.timeSummary.totalMinutes;
  expect(base).toBeGreaterThan(0);
  const log =
    'mutation($input:LogTimeInput!){logTime(input:$input){entry{id minutes canEdit} task{id timeEntries(limit:50){entries{id} nextCursor}}}}';
  const data = { id, taskId: task, date: day, minutes: 28, note: 'Prüfung' };
  for (let i = 0; i < 2; i++) {
    const saved = await gql(log, { input: data });
    expect(saved.errors).toBeUndefined();
    expect((saved.data as any).logTime.task.timeEntries.entries).toContainEqual(
      { id }
    );
  }
  expect(
    ((await gql(report, { input })).data as any).user.timeSummary.totalMinutes
  ).toBe(base + 28);
  const update =
    'mutation($input:UpdateTimeEntryInput!){updateTimeEntry(input:$input){entry{minutes}}}';
  expect(
    ((await gql(update, { input: { id, minutes: 17 } })).data as any)
      .updateTimeEntry.entry.minutes
  ).toBe(17);
  store.setSession({ signedIn: true, userId: DEMO_PEOPLE[1]!.userId });
  expect(
    (await gql(update, { input: { id, minutes: 60 } })).errors
  ).toBeTruthy();
  store.setSession({ signedIn: true, userId: viewer });
  expect(
    (
      await gql(
        'mutation($input:DeleteTimeEntryInput!){deleteTimeEntry(input:$input){deletedEntryId}}',
        { input: { id, taskId: task } }
      )
    ).errors
  ).toBeUndefined();
  expect(
    ((await gql(report, { input })).data as any).user.timeSummary.totalMinutes
  ).toBe(base);
  const team = await gql(report, { input: { ...input, scope: 'TEAM' } });
  expect((team.data as any).user.timeSummary.groups.length).toBeGreaterThan(2);
});
it('starts, replays, and stops a viewer timer without a duplicate entry or exposure to the next signed-in viewer', async () => {
  const id = ids.fresh();
  const start =
    'mutation($input:StartTimerInput!){startTimer(input:$input){timeTracking{runningTimer{id task{id}}} stoppedEntry{id}}}';
  for (let i = 0; i < 2; i++)
    expect(
      ((await gql(start, { input: { id, taskId: task } })).data as any)
        .startTimer.timeTracking.runningTimer.id
    ).toBe(id);
  store.setSession({ signedIn: true, userId: DEMO_PEOPLE[1]!.userId });
  expect(
    ((await gql('{user{timeTracking{runningTimer{id}}}}')).data as any).user
      .timeTracking.runningTimer
  ).toBeNull();
  store.setSession({ signedIn: true, userId: viewer });
  const stop =
    'mutation($input:StopTimerInput!){stopTimer(input:$input){timeTracking{runningTimer{id}} entry{id minutes source}}}';
  for (let i = 0; i < 2; i++) {
    const result = await gql(stop, {
      input: { timerId: id, timeZone: 'Europe/Vienna' },
    });
    expect(result.errors).toBeUndefined();
    expect((result.data as any).stopTimer.entry).toEqual({
      id,
      minutes: 1,
      source: 'TIMER',
    });
  }
});
