/**
 * One hired agent teammate, Nova, with its own Macro computer: a member of
 * the team (the Members row's Agent tag marks it), a ready computer on the
 * team subscription, the computer's harness (which names Nova, so the DM
 * header and the member card offer Screen) and the DM in which the viewer
 * gave it a purchasing task and it linked its screen. Its desktop is drawn
 * by `handlers/ai-agents-routines-search/agents/screen.ts`.
 *
 * Runs after the agents seed (200), which writes the harness table.
 */

import { TABLES } from '../handlers/ai-agents-routines-search/shared/tables';
import type { DemoTeamAgent } from '../handlers/auth/computers-model';
import {
  COMPUTER_OFFERS,
  computerHarness,
  TEAM_AGENTS_TABLE,
} from '../handlers/auth/computers-model';
import {
  AUTH_TABLES,
  type DemoTeamMemberRow,
  type DemoUserRow,
  memberId,
} from '../handlers/auth/model';
import {
  type ChannelRow,
  COMMS_TABLES,
  type MessageRow,
} from '../handlers/channels-calls-notifications/model';
import { macroUserId } from '../store/ids';
import { registerSeed } from './registry';

/** The seeded agent teammate's account. */
export const NOVA_EMAIL = 'nova@agents.demo.invalid';
export const NOVA_USER_ID = macroUserId(NOVA_EMAIL);

/** Ids shared by the seed, the screen and the agent chapter. */
export const NOVA_IDS = {
  agent: 'agent-teammate:nova',
  computer: 'agent-teammate:nova:computer',
  harness: 'agent-teammate:nova:harness',
  dm: 'agent-teammate:nova:dm',
} as const;

/** A world table's rows, created when the table is new. */
function rows(
  world: { tables: Record<string, Record<string, unknown>> },
  name: string
) {
  world.tables[name] ??= {};
  return world.tables[name];
}

registerSeed(
  'agent-teammates',
  (world, ctx) => {
    const viewer = ctx.people[0]!;
    const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
    const offer = COMPUTER_OFFERS[0]!;
    const hiredAt = ctx.at({ days: -12, hours: -3 });
    const computerId = ctx.ids.uuid(NOVA_IDS.computer);
    const harnessId = ctx.ids.uuid(NOVA_IDS.harness);
    const name = 'Nova';

    const user: DemoUserRow = {
      id: NOVA_USER_ID,
      email: NOVA_EMAIL,
      firstName: name,
      lastName: '',
      avatarUrl: null,
      licenseStatus: 'active',
      tutorialComplete: true,
      isAgent: true,
      hasTrialed: false,
      hasChromeExt: false,
      aiDataConsent: false,
      referralCode: '',
      permissions: [],
      language: null,
      group: null,
      createdAt: hiredAt,
    };
    rows(world, AUTH_TABLES.users)[NOVA_USER_ID] = user;

    const member: DemoTeamMemberRow = {
      id: memberId(teamId, NOVA_USER_ID),
      team_id: teamId,
      user_id: NOVA_USER_ID,
      role: 'member',
      plan: 'premium',
      crm_access: false,
    };
    rows(world, AUTH_TABLES.teamMembers)[member.id] = member;

    const id = ctx.ids.uuid(NOVA_IDS.agent);
    const row: DemoTeamAgent = {
      id,
      agent: {
        userId: NOVA_USER_ID,
        teamId,
        name,
        jobDescription: ctx.text({
          de: 'Einkauf: bestellt Bürotechnik und Verbrauchsmaterial bei unseren Lieferanten.',
          en: 'Purchasing: orders office equipment and supplies from our suppliers.',
        }),
        personality: ctx.text({
          de: 'Freundlich, knapp, meldet jeden Schritt.',
          en: 'Friendly, brief, reports every step.',
        }),
        createdBy: viewer.userId,
        computerId,
        status: 'running',
        createdAt: hiredAt,
      },
      computer: {
        id: computerId,
        name,
        size: offer.size,
        status: 'ready',
        vcpus: offer.vcpus,
        memoryGib: offer.memoryGb,
        diskGib: offer.diskGb,
        catalogEntry: offer.quote.priceId,
        createdAt: hiredAt,
        purchasedBy: viewer.userId,
        poweredOn: true,
        canRestore: false,
        canUndoCancel: false,
        agentCount: 1,
        harnessId,
        setupCompletedAt: hiredAt,
      },
    };
    rows(world, TEAM_AGENTS_TABLE)[id] = row;

    rows(world, TABLES.harnesses)[harnessId] = {
      ...computerHarness({
        id: harnessId,
        computerId,
        name,
        ownerId: viewer.userId,
        teamId,
        createdAt: hiredAt,
        agentUserId: NOVA_USER_ID,
      }),
      updated_at: ctx.at({ minutes: -3 }),
      last_connected_at: ctx.at({ minutes: -3 }),
    };

    const channelId = ctx.ids.uuid(NOVA_IDS.dm);
    const screenLink = `[${ctx.text({ de: 'Novas Bildschirm', en: 'Nova’s screen' })}](/app/screen/${harnessId})`;
    const lines: { key: string; from: string; at: string; text: string }[] = [
      {
        key: 'task',
        from: viewer.userId,
        at: ctx.at({ hours: -2, minutes: -14 }),
        text: ctx.text({
          de: 'Nova, bitte bestellen Sie für die zwei neuen Kolleginnen je einen 27-Zoll-Monitor und eine Dockingstation bei Lindental Bürobedarf. Lieferung bitte bis Freitag.',
          en: 'Nova, please order a 27-inch monitor and a docking station for each of our two new colleagues from Lindental Office Supply. Delivery by Friday, please.',
        }),
      },
      {
        key: 'ack',
        from: NOVA_USER_ID,
        at: ctx.at({ hours: -2, minutes: -13 }),
        text: ctx.text({
          de: `Mache ich. Ich lege die Bestellungen im Lieferantenportal an. Sie können live mitschauen und jederzeit übernehmen: ${screenLink}`,
          en: `On it. I’m entering the orders in the supplier portal. You can watch live and take over at any time: ${screenLink}`,
        }),
      },
      {
        key: 'progress',
        from: NOVA_USER_ID,
        at: ctx.at({ minutes: -26 }),
        text: ctx.text({
          de: 'Die Monitore sind bestellt (2 × 27 Zoll, Lieferung Donnerstag). Jetzt folgen die Dockingstations.',
          en: 'The monitors are ordered (2 × 27-inch, arriving Thursday). The docking stations are next.',
        }),
      },
    ];
    const messages = rows(world, COMMS_TABLES.messages);
    for (const line of lines) {
      const messageId = ctx.ids.uuid(`${NOVA_IDS.dm}:message:${line.key}`);
      messages[messageId] = {
        id: messageId,
        parentType: 'channel',
        parentId: channelId,
        threadId: null,
        kind: 'message',
        senderId: line.from,
        content: line.text,
        mentions: [],
        attachments: [],
        reactions: [],
        createdAt: line.at,
        updatedAt: line.at,
        editedAt: null,
        deletedAt: null,
      } satisfies MessageRow;
    }
    const latest = lines.at(-1)!.at;
    const viewedAt = ctx.at({ minutes: -20 });
    rows(world, COMMS_TABLES.channels)[channelId] = {
      id: channelId,
      name: null,
      channelType: 'direct_message',
      ownerId: viewer.userId,
      teamId: null,
      autoJoinTeam: false,
      createdAt: hiredAt,
      updatedAt: latest,
      description: null,
      profilePictureId: null,
      viewedAt: { [viewer.userId]: viewedAt },
      interactedAt: { [viewer.userId]: viewedAt },
      joinCode: channelId.replaceAll('-', '').slice(0, 12),
      participants: [viewer.userId, NOVA_USER_ID].map((userId) => ({
        userId,
        role: userId === viewer.userId ? 'owner' : 'member',
        joinedAt: hiredAt,
        leftAt: null,
      })),
    } satisfies ChannelRow;
  },
  { order: 210, version: 1 }
);
