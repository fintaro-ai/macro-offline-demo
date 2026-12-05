import { MAX_AGENT_NAME_CHARS } from '@app/features/settings/core/team-agent-draft';
import type {
  ComputerStatus,
  CreateTeamAgent,
  SizeOffer,
  TeamAgent,
} from '@service-auth/generated/schemas';
import { json, noContent, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { macroUserId } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { createChannel } from '../channels-calls-notifications/channels';
import { postMessage } from '../channels-calls-notifications/messages';
import { currentUser, memberId, teamMembers, teamOf, users } from './model';

const OFFER: SizeOffer = {
  size: 'standard',
  vcpus: 4,
  memoryGb: 8,
  diskGb: 100,
  soldOut: false,
  quote: {
    size: 'standard',
    amount: 0,
    currency: 'usd',
    interval: 'month',
    priceId: 'offline-demo-standard',
  },
};

type DemoTeamAgent = {
  id: string;
  agent: TeamAgent;
  computer: ComputerStatus;
  removed?: boolean;
};

function teamAgents(store: DemoStore) {
  return store.table<DemoTeamAgent>('auth_team_agents');
}

function membership(ctx: DemoCtx) {
  const viewer = currentUser(ctx);
  if (!viewer) return;
  const team = teamOf(ctx.store, viewer.id);
  if (!team) return;
  const member = teamMembers(ctx.store).get(memberId(team.id, viewer.id));
  return {
    team,
    viewer,
    canManage: member?.role === 'admin' || team.owner_id === viewer.id,
  };
}

function activeAgents(ctx: DemoCtx) {
  const team = membership(ctx)?.team;
  if (!team) return [];
  return teamAgents(ctx.store).list(
    (row) => row.agent.teamId === team.id && !row.removed
  );
}

defineRoutes(
  'auth',
  (r) => {
    r.get('/team/computers/offers', (ctx) =>
      membership(ctx)?.canManage ? [OFFER] : status(403)
    );
    r.get('/team/computers', (ctx) =>
      activeAgents(ctx).map(({ computer }) => computer)
    );
    r.get('/team_agents', (ctx) => ({
      agents: activeAgents(ctx).map(({ agent }) => agent),
    }));

    r.post('/team_agents', async (ctx) => {
      const body = await ctx.json<CreateTeamAgent>();
      const member = membership(ctx);
      if (!member?.canManage) return status(403);

      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (
        !name ||
        Array.from(name).length > MAX_AGENT_NAME_CHARS ||
        typeof body.purchaseKey !== 'string' ||
        !body.purchaseKey ||
        body.size !== OFFER.size
      ) {
        return status(400, { message: 'Choose a name and a demo computer.' });
      }

      const { team, viewer } = member;
      const table = teamAgents(ctx.store);
      const id = ctx.ids.uuid(`team-agent:${team.id}:${body.purchaseKey}`);
      const previous = table.get(id);
      if (previous?.removed) return status(409);
      if (previous) return json(previous.agent, 201);

      const email = `${id}@agents.demo.invalid`;
      const userId = macroUserId(email);
      const computerId = ctx.ids.uuid(`team-agent-computer:${id}`);
      const createdAt = new Date().toISOString();
      const agent: TeamAgent = {
        userId,
        teamId: team.id,
        name,
        jobDescription:
          typeof body.jobDescription === 'string' ? body.jobDescription : '',
        personality:
          typeof body.personality === 'string' ? body.personality : '',
        createdBy: viewer.id,
        computerId,
        status: 'running',
        createdAt,
      };

      users(ctx.store).insert({
        id: userId,
        email,
        firstName: name,
        lastName: '',
        avatarUrl: body.avatarUrl ?? null,
        licenseStatus: 'active',
        tutorialComplete: true,
        isAgent: true,
        hasTrialed: false,
        hasChromeExt: false,
        aiDataConsent: false,
        referralCode: '',
        permissions: [],
        language: null,
        group: viewer.group,
        createdAt,
      });
      teamMembers(ctx.store).insert({
        id: memberId(team.id, userId),
        team_id: team.id,
        user_id: userId,
        role: 'member',
        plan: 'premium',
        crm_access: false,
      });
      table.insert({
        id,
        agent,
        computer: {
          id: computerId,
          name,
          size: OFFER.size,
          status: 'ready',
          vcpus: OFFER.vcpus,
          memoryGib: OFFER.memoryGb,
          diskGib: OFFER.diskGb,
          catalogEntry: OFFER.quote.priceId,
          createdAt,
          purchasedBy: viewer.id,
          poweredOn: true,
          canRestore: false,
          canUndoCancel: false,
          agentCount: 1,
          setupCompletedAt: createdAt,
        },
      });
      const conversation = createChannel(ctx.store, {
        ownerId: viewer.id,
        channelType: 'direct_message',
        participants: [userId],
      });
      postMessage(ctx.store, {
        parent: { type: 'channel', id: conversation.id },
        senderId: userId,
        content:
          ctx.store.locale === 'de'
            ? 'Hallo! Ich bin dein Demo-Agent. Welche Aufgabe soll ich übernehmen?'
            : 'Hi! I’m your demo agent. What would you like me to work on?',
        notificationPolicy: 'Silent',
        createdAt,
      });

      return json(agent, 201);
    });

    r.delete('/team_agents/:userId', (ctx) => {
      const member = membership(ctx);
      if (!member?.canManage) return status(403);
      const row = activeAgents(ctx).find(
        ({ agent }) => agent.userId === ctx.params.userId
      );
      if (!row) return noContent();

      teamAgents(ctx.store).update(row.id, { removed: true });
      teamMembers(ctx.store).remove(memberId(member.team.id, row.agent.userId));
      // Keep the mock identity so existing conversations still show its name.
      return noContent();
    });
  },
  'auth/team-agents'
);
