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
  expect(
    demoFlagValue({
      key: 'enable-upstream-preview-ports',
      env: 'ENABLE_UPSTREAM_PREVIEW_PORTS',
    })
  ).toBe(false);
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
  expect(await rollout.json()).toEqual({ enabled: true });
  const offers = await request('/auth/team/computers/offers');
  expect(await offers.json()).toMatchObject([
    { size: 'standard', quote: { amount: 4900, currency: 'eur' } },
    { size: 'large', quote: { amount: 8900, currency: 'eur' } },
  ]);
  // The seeded agent teammate is already on the roster.
  const seeded = (await (await request('/auth/team_agents')).json()).agents;
  expect(seeded).toEqual([
    expect.objectContaining({ name: 'Nova', status: 'running' }),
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
  expect(await agents.json()).toEqual({ agents: [...seeded, agent] });

  // Its computer has a harness that names the agent, so Screen shows.
  const harnesses = await (await request('/dss/harnesses')).json();
  expect(harnesses).toContainEqual(
    expect.objectContaining({
      team_agent_user_id: agent.userId,
      computer_id: agent.computerId,
      access: 'owner',
    })
  );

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
  const text = await timeline.text();
  expect(text).toContain('Ich bin dein Demo-Agent');
  expect(text).toMatch(/\/app\/screen\/[0-9a-f-]{36}/);

  const removed = await request(
    `/auth/team_agents/${encodeURIComponent(agent.userId)}`,
    'DELETE'
  );
  expect(removed.status).toBe(204);
  const remaining = await request('/auth/team_agents');
  expect(await remaining.json()).toEqual({ agents: seeded });
  const obsolete = await request('/auth/team_agents', 'POST', invite);
  expect(obsolete.status).toBe(409);
});

it('buys a computer, reports its usage and powers it off and on', async () => {
  const store = new DemoStore('en');
  const world = seedWorld('en', new Date());
  await store.load({
    locale: 'en',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
  const request = (path: string, method = 'GET', body?: object) =>
    handleDemoRequest(
      new Request(`https://demo.invalid${path}`, {
        method,
        body: body && JSON.stringify(body),
        headers: body && { 'content-type': 'application/json' },
      })
    );

  // Nova's computer is seeded on the team subscription.
  const listed = await (await request('/auth/team/computers')).json();
  expect(listed).toEqual([
    expect.objectContaining({ name: 'Nova', status: 'ready', agentCount: 1 }),
  ]);

  const purchase = { size: 'large', purchaseKey: 'buy-1', name: 'Build box' };
  const bought = await request('/auth/team/computers', 'POST', purchase);
  const { computerId } = await bought.json();
  expect(computerId).toEqual(expect.any(String));
  // A retried purchase with the same key buys nothing more.
  expect(
    await (await request('/auth/team/computers', 'POST', purchase)).json()
  ).toEqual({ computerId, state: 'ready' });
  const computers = await (await request('/auth/team/computers')).json();
  expect(computers).toHaveLength(2);
  const computer = computers.find(
    (row: { id: string }) => row.id === computerId
  );
  expect(computer).toMatchObject({
    name: 'Build box',
    size: 'large',
    status: 'ready',
    poweredOn: true,
    harnessId: expect.any(String),
  });
  expect(
    await (
      await request('/auth/team/computers', 'POST', {
        size: 'huge',
        purchaseKey: 'x',
      })
    ).json()
  ).toMatchObject({ message: expect.any(String) });

  const usage = await (await request('/auth/team/computers/usage')).json();
  expect(usage).toHaveLength(2);
  expect(usage[0].points).toHaveLength(96);
  expect(usage[0].latest).toMatchObject({ cpuPercent: expect.any(Number) });

  const off = await request(
    `/auth/team/computers/${computerId}/power`,
    'POST',
    { on: false }
  );
  expect(await off.json()).toMatchObject({
    poweredOn: false,
    status: 'stopped',
  });
  const on = await request(`/auth/team/computers/${computerId}/power`, 'POST', {
    on: true,
  });
  expect(await on.json()).toMatchObject({ poweredOn: true, status: 'ready' });
});
