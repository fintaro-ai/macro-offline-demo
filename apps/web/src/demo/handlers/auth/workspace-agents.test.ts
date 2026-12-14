import { beforeAll, expect, it } from 'vitest';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { macroUserId } from '../../store/ids';
import { memoryPersistence } from '../../store/persistence';
import { DemoStore } from '../../store/store';
import { loadDemoDomains } from '..';
import { postMessage } from '../channels-calls-notifications/messages';
import { commsTables } from '../channels-calls-notifications/model';
import { direktRaum } from '../workspace/lib/chat/raeume';
import { teamMembers, users } from './model';
import { syncWorkspaceAgents } from './workspace-agents';

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(failures.filter(({ module }) => /auth/.test(module))).toEqual([]);
  }
}, 120_000);

async function loadedStore(persistence = memoryPersistence()) {
  const store = new DemoStore('de');
  const world = seedWorld('de', new Date());
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    // A fresh world per test: the shared test localStorage would carry saves over
    persistence,
    hooks: [],
  });
  setDemoStore(store);
  return store;
}

async function agentNames(): Promise<string[]> {
  const response = await handleDemoRequest(
    new Request('https://demo.invalid/auth/team_agents')
  );
  const body: { agents: { name: string }[] } = await response.json();
  return body.agents.map((agent) => agent.name);
}

it('adds the digital team while the shell is on and takes it out while it is off', async () => {
  const store = await loadedStore();
  const usersBefore = users(store).count();
  const membersBefore = teamMembers(store).count();
  // The world's own agent teammates stay whatever the shell does.
  const own = await agentNames();

  syncWorkspaceAgents(store, true);
  expect(await agentNames()).toEqual([
    ...own,
    'CEO-Agent',
    'Vertriebs-Agent',
    'Buchhaltungs-Agent',
    'Recherche-Agent',
  ]);
  expect(users(store).count()).toBe(usersBefore + 4);
  expect(teamMembers(store).count()).toBe(membersBefore + 4);

  // Every load writes the same rows once.
  syncWorkspaceAgents(store, true);
  expect(await agentNames()).toHaveLength(own.length + 4);

  syncWorkspaceAgents(store, false);
  expect(await agentNames()).toEqual(own);
  expect(users(store).count()).toBe(usersBefore);
  expect(teamMembers(store).count()).toBe(membersBefore);
});

it('leaves a world without the shell as it is', async () => {
  const store = await loadedStore();
  const before = JSON.stringify(store.world.tables);
  syncWorkspaceAgents(store, false);
  expect(JSON.stringify(store.world.tables)).toBe(before);
});

function chatRows(store: DemoStore): string {
  const comms = commsTables(store);
  return JSON.stringify({
    channels: comms.channels.list(),
    messages: comms.messages.list(),
    activities: comms.activities.list(),
    notifications: comms.notifications.list(),
  });
}

it('hides agent DMs while off and restores both sides after a reload', async () => {
  const persistence = memoryPersistence();
  const store = await loadedStore(persistence);
  const viewer = store.session.userId;
  expect(viewer).toBeTruthy();
  if (!viewer) return;
  const before = chatRows(store);

  syncWorkspaceAgents(store, true);
  const agent = macroUserId('ceo@agents.demo.invalid');
  // As the workspace's chat does: a direct message with the agent, both writing
  const room = direktRaum(viewer, agent);
  postMessage(store, {
    parent: { type: 'channel', id: room },
    senderId: viewer,
    content: 'Bitte die Angebote prüfen',
  });
  postMessage(store, {
    parent: { type: 'channel', id: room },
    senderId: agent,
    content: 'Erledigt',
  });
  const withChat = chatRows(store);
  expect(withChat).not.toBe(before);

  syncWorkspaceAgents(store, false);
  expect(chatRows(store)).toBe(before);
  await store.flush();

  const reloaded = await loadedStore(persistence);
  syncWorkspaceAgents(reloaded, false);
  expect(chatRows(reloaded)).toBe(before);
  syncWorkspaceAgents(reloaded, true);
  syncWorkspaceAgents(reloaded, true);
  expect(direktRaum(viewer, agent)).toBe(room);
  expect(chatRows(reloaded)).toBe(withChat);

  // A later switch must keep new posts on both sides of the switch.
  const followUp = postMessage(reloaded, {
    parent: { type: 'channel', id: room },
    senderId: viewer,
    content: 'Danke!',
  });
  syncWorkspaceAgents(reloaded, false);
  const nativeRoom = direktRaum(viewer, macroUserId('anna@demo.invalid'));
  const other = postMessage(reloaded, {
    parent: { type: 'channel', id: nativeRoom },
    senderId: viewer,
    content: 'Die Angebote sind geprüft.',
  });
  syncWorkspaceAgents(reloaded, true);
  const { messages } = commsTables(reloaded);
  expect(messages.get(followUp.id)).toEqual(followUp);
  expect(messages.get(other.id)).toEqual(other);
});
