import { beforeAll, expect, it } from 'vitest';
import { demoFlagValue } from '../../flags';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(
      failures.filter(({ module }) =>
        /auth|boot|channels-calls-notifications/.test(module)
      )
    ).toEqual([]);
  }
}, 120_000);

it('enables supported product flags with demo tools off', () => {
  expect(demoFlagValue({ key: 'enable-agent-teammates' })).toBe(true);
  // Default demo = production: this one is on only with ?demo-tools.
  expect(demoFlagValue({ key: 'enable-booking-quick-wins' })).toBe(false);
  expect(demoFlagValue({ key: 'sync-via-gateway' })).toBe(false);
});

it('invites a local teammate once, opens the welcome conversation, and removes the roster row', async () => {
  const store = new DemoStore('de');
  const world = seedWorld('de', new Date());
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);

  const request = (
    path: string,
    method = 'GET',
    body?: Record<string, string>
  ) =>
    handleDemoRequest(
      new Request(`https://demo.invalid${path}`, {
        method,
        body: body && JSON.stringify(body),
        headers: body && { 'content-type': 'application/json' },
      })
    );

  const rollout = await request('/auth/team/computers/rollout');
  expect(await rollout.json()).toEqual({ enabled: false });
  const offers = await request('/auth/team/computers/offers');
  expect(await offers.json()).toMatchObject([
    { size: 'standard', quote: { amount: 0 } },
  ]);

  const billing = await request('/auth/user/stripe/plan');
  const before = await billing.json();
  expect(before.billing.humanSeats.quantity).toBeGreaterThan(0);

  const invite = {
    name: 'Demo Agent',
    size: 'standard',
    purchaseKey: 'invite-retry',
  };
  const invited = await request('/auth/team_agents', 'POST', invite);
  expect(invited.status).toBe(201);
  const agent = await invited.json();
  expect(agent).toMatchObject({ name: 'Demo Agent', status: 'running' });
  const retried = await request('/auth/team_agents', 'POST', invite);
  expect(await retried.json()).toEqual(agent);
  const agents = await request('/auth/team_agents');
  expect(await agents.json()).toEqual({ agents: [agent] });

  const team = await request('/auth/team');
  expect((await team.json()).members).toContainEqual(
    expect.objectContaining({ user_id: agent.userId, role: 'member' })
  );

  const after = await request('/auth/user/stripe/plan');
  expect((await after.json()).billing).toEqual(before.billing);

  const conversation = await request('/dss/channels/get_or_create_dm', 'POST', {
    recipient_id: agent.userId,
  });
  const dm = await conversation.json();
  expect(dm).toMatchObject({
    action: 'fetched',
    channel_id: expect.any(String),
  });
  const timeline = await request(
    `/dss/messages/channel/${dm.channel_id}/timeline`
  );
  expect(timeline.status).toBe(200);
  expect(await timeline.text()).toContain('Ich bin dein Demo-Agent');

  const removed = await request(
    `/auth/team_agents/${encodeURIComponent(agent.userId)}`,
    'DELETE'
  );
  expect(removed.status).toBe(204);
  const remaining = await request('/auth/team_agents');
  expect(await remaining.json()).toEqual({ agents: [] });
  const obsolete = await request('/auth/team_agents', 'POST', invite);
  expect(obsolete.status).toBe(409);
});
