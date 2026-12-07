import { beforeAll, describe, expect, it } from 'vitest';
import { executeDemoGraphql } from './graphql/executor';
import { loadDemoDomains } from './handlers';
import { channelEntity } from './handlers/channels-calls-notifications/entities';
import {
  type ChannelRow,
  COMMS_TABLES,
  type MessageRow,
} from './handlers/channels-calls-notifications/model';
import { DOCS_TABLES } from './handlers/documents-editors/model';
import { SYS, TPD } from './handlers/tasks-projects-databases/model';
import {
  type PropsRow,
  referenceIds,
} from './handlers/tasks-projects-databases/properties';
import type { TaskRow } from './handlers/tasks-projects-databases/tasks';
import { handleDemoRequest, listDemoRoutes } from './runtime/router';
import { loadDemoSeeds, seedWorld } from './seed';
import { NOVA_IDS } from './seed/agent-teammates';
import { SEED_CHANNELS } from './seed/channels-calls-notifications/channels';
import { SLACK_DEMO_CHANNELS } from './seed/channels-calls-notifications/slack';
import { PROJECTS, TASKS } from './seed/tasks-projects-databases/work';
import { setDemoStore } from './store/current';
import { ids } from './store/ids';
import { DemoStore } from './store/store';

describe('channel and task domain registration', () => {
  beforeAll(async () => {
    for (const failures of await Promise.all([
      loadDemoSeeds(),
      loadDemoDomains(),
    ])) {
      const own = failures.filter((f) =>
        /channels-calls-notifications|tasks-projects-databases/.test(f.module)
      );
      expect(own.map((f) => [f.module, String(f.error)])).toEqual([]);
    }
  }, 120_000);

  it('installs both route owners through the normal registry', () => {
    const owners = new Set(listDemoRoutes().map((route) => route.owner));
    expect(owners.has('channels-calls-notifications')).toBe(true);
    expect(owners.has('tasks-projects-databases')).toBe(true);
  });

  it.each(['de', 'en'] as const)(
    'opens populated WhatsApp and Slack demo conversations in %s',
    async (locale) => {
      const store = new DemoStore(locale);
      const world = seedWorld(locale, new Date('2026-11-29T12:30:00Z'));
      await store.load({
        locale,
        version: world.version,
        seed: () => world,
        hooks: [],
      });
      setDemoStore(store);

      const get = (path: string) =>
        handleDemoRequest(new Request(`https://demo.invalid/dss${path}`));
      const list = await get('/external-chats');
      expect(list.status).toBe(200);
      const chats = await list.json();
      expect(chats).toHaveLength(8);
      const chatId = ids.uuid('external-chat:vor-ort-uebergabe');
      expect(chats).toContainEqual(
        expect.objectContaining({
          id: chatId,
          provider: 'whatsapp',
          unreadCount: 2,
        })
      );

      const linked = await get('/whatsapp/chats');
      expect(linked.status).toBe(200);
      expect((await linked.json()).chats).toContainEqual(
        expect.objectContaining({ added: { id: chatId } })
      );

      const chat = await get(`/external-chats/${chatId}`);
      expect(chat.status).toBe(200);
      expect(await chat.json()).toMatchObject({
        sendingIdentity: expect.stringMatching(/@s\.whatsapp\.net$/),
        members: { participants: expect.any(Array) },
      });

      const history = await get(`/external-chats/${chatId}/messages`);
      expect(history.status).toBe(200);
      expect((await history.json()).messages[0]).toMatchObject({
        body: expect.stringContaining(
          locale === 'de' ? 'Abholungen' : 'pickups'
        ),
      });

      const slackId = ids.uuid('channel:slack-release-koordination');
      const slack = await get(`/channels/${slackId}`);
      expect(slack.status).toBe(200);
      const messages = store.table<MessageRow>(COMMS_TABLES.messages);
      const reply = messages.get(
        ids.uuid('channel:slack-release-koordination:message:release-reply')
      );
      expect(reply?.content).toContain(
        locale === 'de' ? 'mobile Ansicht' : 'check mobile'
      );
      expect(reply?.threadId).toBe(
        ids.uuid('channel:slack-release-koordination:message:release-check')
      );
    }
  );

  it('projects an unnamed DM with the names of its actual participants', async () => {
    const store = new DemoStore('de');
    const now = new Date('2026-11-29T12:30:00Z');
    const world = seedWorld('de', now);
    await store.load({
      locale: 'de',
      version: world.version,
      seed: () => world,
      hooks: [],
    });
    const viewer = world.session.userId!;
    const channel = (
      Object.values(world.tables[COMMS_TABLES.channels]!) as ChannelRow[]
    ).find(
      (row) =>
        row.name === null &&
        row.channelType === 'direct_message' &&
        row.participants.some((p) => p.userId === viewer)
    )!;
    const entity = channelEntity(store, channel, viewer);
    const recipient = channel.participants.find((p) => p.userId !== viewer)!;
    const people = world.tables.people as Record<string, { name: string }>;
    expect(entity.name).toContain(people[recipient.userId]!.name);
    expect(entity.name).toEqual(entity.displayName);
  });

  it('opens the existing project description and preserves the surface on retry', async () => {
    const store = new DemoStore('en');
    const world = seedWorld('en', new Date('2026-11-29T12:30:00Z'));
    await store.load({
      locale: 'en',
      version: world.version,
      seed: () => world,
      hooks: [],
    });
    setDemoStore(store);
    const id = ids.uuid('tpd:project:r43');
    const query =
      'mutation($id:ID!){ensureInitiativeDescriptionSurface(initiativeId:$id)}';
    const ensure = () => executeDemoGraphql({ query, variables: { id } });
    expect((await ensure()).data?.ensureInitiativeDescriptionSurface).toBe(id);
    const surfaces = store.table<{ id: string; initialMarkdown: string }>(
      DOCS_TABLES.surfaces
    );
    expect(surfaces.get(id)?.initialMarkdown).toBe(PROJECTS[0]!.description.en);
    surfaces.update(id, { initialMarkdown: 'edited' });
    expect((await ensure()).errors).toBeUndefined();
    expect(surfaces.get(id)?.initialMarkdown).toBe('edited');
    const tokenResult = await handleDemoRequest(
      new Request('https://demo.invalid/dss/collab_surfaces/' + id + '/token', {
        method: 'POST',
      })
    );
    expect(tokenResult.status).toBe(200);
    expect((await tokenResult.json()).token).toEqual(expect.any(String));
    const unknown = await handleDemoRequest(
      new Request('https://demo.invalid/dss/collab_surfaces/absent/token', {
        method: 'POST',
      })
    );
    expect(unknown.status).toBe(404);
  });
  it.each(['de', 'en'] as const)(
    'seeds localized channels, threads, projects and task relations in %s',
    (locale) => {
      const world = seedWorld(locale, new Date('2026-11-29T12:30:00Z'));
      const channels = world.tables[COMMS_TABLES.channels] as Record<
        string,
        ChannelRow
      >;
      const messages = Object.values(
        world.tables[COMMS_TABLES.messages]!
      ) as MessageRow[];
      // The seeded channels, the Slack demo ones and the agent teammate's DM.
      expect(Object.keys(channels)).toHaveLength(
        SEED_CHANNELS.length + SLACK_DEMO_CHANNELS.length + 1
      );
      expect(channels[ids.uuid(NOVA_IDS.dm)]).toBeDefined();
      const first = SEED_CHANNELS[0]!;
      expect(channels[ids.uuid(`channel:${first.key}`)]?.name).toBe(
        first.name![locale]
      );
      const parents = new Set(messages.map((row) => row.id));
      const replies = messages.filter((row) => row.threadId);
      expect(replies.length).toBeGreaterThan(0);
      expect(replies.every((row) => parents.has(row.threadId!))).toBe(true);
      expect(messages.some((row) => row.reactions.length > 0)).toBe(true);
      const notifications = Object.values(
        world.tables[COMMS_TABLES.notifications]!
      ) as { messageId: string; entityId: string }[];
      expect(notifications.length).toBeGreaterThan(0);
      expect(
        notifications.every(
          (note) => parents.has(note.messageId) && channels[note.entityId]
        )
      ).toBe(true);
      expect(Object.values(world.tables[TPD.initiatives]!)).toHaveLength(
        PROJECTS.length
      );
      const tasks = world.tables[TPD.tasks] as Record<string, TaskRow>;
      expect(Object.keys(tasks)).toHaveLength(TASKS.length);
      const child = TASKS.find((row) => row.parent)!;
      const childId = ids.uuid(`tpd:task:${child.key}`);
      const parentId = ids.uuid(`tpd:task:${child.parent}`);
      expect(tasks[childId]?.name).toBe(child.t[locale]);
      const props = world.tables[TPD.props] as Record<string, PropsRow>;
      expect(
        referenceIds(props[childId]!.values[SYS.PARENT_TASK]!.value)
      ).toEqual([parentId]);
      expect(
        referenceIds(props[parentId]!.values[SYS.SUBTASKS]!.value)
      ).toContain(childId);
    }
  );
});
