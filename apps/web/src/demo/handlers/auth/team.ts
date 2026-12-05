import { isLanguage } from '@app/lib/i18n/languages';
import type { SeatPlan } from '@service-auth/generated/schemas/seatPlan';
import type { TeamRole } from '@service-auth/generated/schemas/teamRole';
import type { TeamWithMembers } from '@service-auth/generated/schemas/teamWithMembers';
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import {
  AUTH_KV,
  currentUser,
  type DemoTeamRow,
  memberId,
  teamInvites,
  teamMembers,
  teamOf,
  teams,
  users,
} from './model';
import { followInterfaceLanguage } from './user';

type TeamPatch = {
  name?: string;
  slug?: string;
  language?: unknown;
  default_link_share?: DemoTeamRow['default_link_share'];
  prevent_completing_blocked_tasks?: boolean | null;
  member_crm_access?: Record<string, boolean>;
  user_role_updates?: { user_id: string; role: TeamRole }[];
};

function teamWithMembers(ctx: DemoCtx, team: DemoTeamRow): TeamWithMembers {
  const members = teamMembers(ctx.store).list(
    (member) => member.team_id === team.id
  );
  return {
    team,
    members: members.map(({ team_id, user_id, role, plan }) => ({
      team_id,
      user_id,
      role,
      plan,
    })),
    crm_member_access: Object.fromEntries(
      members.map((member) => [member.user_id, member.crm_access])
    ),
    scheduled_seat_plans: {},
  };
}

function viewerTeam(ctx: DemoCtx): DemoTeamRow | undefined {
  const user = currentUser(ctx);
  return user ? teamOf(ctx.store, user.id) : undefined;
}

defineRoutes(
  'auth',
  (r) => {
    // No team answers 204, which the client reads as `null`.
    r.get('/team', (ctx) => {
      const team = viewerTeam(ctx);
      return team ? teamWithMembers(ctx, team) : status(204);
    });

    r.get('/team/user', (ctx) => {
      const team = viewerTeam(ctx);
      return team ? [team] : [];
    });

    r.get('/team/user/invites', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      return {
        invites: teamInvites(ctx.store).list(
          (invite) => invite.email === user.email
        ),
      };
    });

    r.get('/team/invites', (ctx) => {
      const team = viewerTeam(ctx);
      return {
        invites: team
          ? teamInvites(ctx.store).list((invite) => invite.team_id === team.id)
          : [],
      };
    });

    r.post('/team', async (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{
        name?: string;
        allow_domain_join?: boolean;
      }>();
      const team: DemoTeamRow = {
        id: ctx.ids.fresh(),
        name: body?.name?.trim() || 'Team',
        slug: (body?.name ?? 'TEAM').toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
        owner_id: user.id,
        allow_non_admin_invites: true,
        auto_join_domain: body?.allow_domain_join
          ? user.email.split('@')[1]
          : null,
        crm_enabled: true,
        enterprise: false,
        default_link_share: null,
        language: null,
        prevent_completing_blocked_tasks: false,
      };
      teams(ctx.store).insert(team);
      teamMembers(ctx.store).insert({
        id: memberId(team.id, user.id),
        team_id: team.id,
        user_id: user.id,
        role: 'owner',
        plan: 'business',
        crm_access: true,
      });
      return team;
    });

    r.patch('/team', async (ctx) => {
      const user = currentUser(ctx);
      const team = viewerTeam(ctx);
      if (!user || !team) return status(404, { error: 'no team' });
      const body = (await ctx.json<TeamPatch>()) ?? {};

      teams(ctx.store).update(team.id, {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.slug !== undefined ? { slug: body.slug } : {}),
        ...(body.default_link_share !== undefined
          ? { default_link_share: body.default_link_share }
          : {}),
        ...(body.language !== undefined
          ? { language: isLanguage(body.language) ? body.language : null }
          : {}),
        // Omitted or null leaves the preference as it is, like the server's COALESCE.
        ...(typeof body.prevent_completing_blocked_tasks === 'boolean'
          ? {
              prevent_completing_blocked_tasks:
                body.prevent_completing_blocked_tasks,
            }
          : {}),
      });

      for (const [userId, allowed] of Object.entries(
        body.member_crm_access ?? {}
      )) {
        teamMembers(ctx.store).update(memberId(team.id, userId), {
          crm_access: allowed,
        });
      }
      for (const update of body.user_role_updates ?? []) {
        teamMembers(ctx.store).update(memberId(team.id, update.user_id), {
          role: update.role,
        });
      }

      if (body.language !== undefined) followInterfaceLanguage(ctx.store, user);
      return {};
    });

    r.delete('/team', (ctx) => {
      const team = viewerTeam(ctx);
      if (!team) return status(404, { error: 'no team' });
      for (const member of teamMembers(ctx.store).list(
        (row) => row.team_id === team.id
      )) {
        teamMembers(ctx.store).remove(member.id);
      }
      teams(ctx.store).remove(team.id);
      return {};
    });

    r.post('/team/invite', async (ctx) => {
      const user = currentUser(ctx);
      const team = viewerTeam(ctx);
      if (!user || !team) return status(404, { error: 'no team' });
      const body = await ctx.json<{
        invites?: { email: string; team_role?: TeamRole }[];
        is_agent?: boolean;
        team_id?: string;
      }>();
      if (body?.team_id && body.team_id !== team.id) {
        return status(409, { error: 'not your team' });
      }
      const now = ctx.now().toISOString();
      for (const invite of body?.invites ?? []) {
        teamInvites(ctx.store).insert({
          id: ctx.ids.fresh(),
          team_id: team.id,
          email: invite.email.trim().toLowerCase(),
          invited_by: user.id,
          team_role: invite.team_role ?? 'member',
          is_agent: body?.is_agent ?? false,
          created_at: now,
          last_sent_at: now,
        });
      }
      return {};
    });

    r.delete('/team/invite/:inviteId', (ctx) => {
      teamInvites(ctx.store).remove(ctx.params.inviteId ?? '');
      return {};
    });

    // Accepting an invite joins its team.
    r.get('/team/join/:inviteId', (ctx) => {
      const user = currentUser(ctx);
      const invite = teamInvites(ctx.store).get(ctx.params.inviteId ?? '');
      if (!user || !invite) return status(404, { error: 'invite not found' });
      teamMembers(ctx.store).upsert({
        id: memberId(invite.team_id, user.id),
        team_id: invite.team_id,
        user_id: user.id,
        role: invite.team_role,
        plan: 'business',
        crm_access: true,
      });
      teamInvites(ctx.store).remove(invite.id);
      return {};
    });

    r.delete('/team/join/:inviteId', (ctx) => {
      teamInvites(ctx.store).remove(ctx.params.inviteId ?? '');
      return {};
    });

    r.post('/team/domain-notice', () => ({ sent: 0 }));

    r.post('/team/auto-join-domain/toggle', (ctx) => {
      const user = currentUser(ctx);
      const team = viewerTeam(ctx);
      if (!user || !team) return status(404, { error: 'no team' });
      const domain = team.auto_join_domain ? null : user.email.split('@')[1];
      teams(ctx.store).update(team.id, { auto_join_domain: domain });
      return { auto_join_domain: domain };
    });

    r.post('/team/non-admin-invites/toggle', (ctx) => {
      const team = viewerTeam(ctx);
      if (!team) return status(404, { error: 'no team' });
      const allowed = !team.allow_non_admin_invites;
      teams(ctx.store).update(team.id, { allow_non_admin_invites: allowed });
      return { allow_non_admin_invites: allowed };
    });

    r.get('/team/invite-link', (ctx) => ({
      token: ctx.store.kv.get<string>(AUTH_KV.inviteLink) ?? null,
    }));

    r.post('/team/invite-link', (ctx) => {
      const token = ctx.ids.fresh();
      ctx.store.kv.set(AUTH_KV.inviteLink, token);
      return { token };
    });

    r.delete('/team/invite-link', (ctx) => {
      ctx.store.kv.delete(AUTH_KV.inviteLink);
      return {};
    });

    r.post('/team/invite-link/team', (ctx) => {
      const team = teams(ctx.store).list()[0];
      return team
        ? { team_id: team.id, team_name: team.name }
        : status(404, { error: 'link not found' });
    });

    r.post('/team/invite-link/join', (ctx) => {
      const user = currentUser(ctx);
      const team = teams(ctx.store).list()[0];
      if (!user || !team) return status(404, { error: 'link not found' });
      teamMembers(ctx.store).upsert({
        id: memberId(team.id, user.id),
        team_id: team.id,
        user_id: user.id,
        role: 'member',
        plan: 'business',
        crm_access: true,
      });
      return { team_id: team.id };
    });

    r.patch('/team/members/:userId/plan', async (ctx) => {
      const team = viewerTeam(ctx);
      if (!team) return status(404, { error: 'no team' });
      const body = await ctx.json<{ plan?: SeatPlan }>();
      const userId = ctx.params.userId ?? '';
      const updated = teamMembers(ctx.store).update(memberId(team.id, userId), {
        plan: body?.plan ?? 'business',
      });
      return updated
        ? { user_id: userId, plan: updated.plan }
        : status(404, { error: 'member not found' });
    });

    r.delete('/team/remove/:userId', (ctx) => {
      const team = viewerTeam(ctx);
      if (!team) return status(404, { error: 'no team' });
      teamMembers(ctx.store).remove(memberId(team.id, ctx.params.userId ?? ''));
      return {};
    });

    // Agent teammates (AI members with their own account and computer): the
    // demo team has none, so lists and pickers that offer them stay empty.
    r.get('/team_agents', () => ({ agents: [] }));
  },
  'auth/team'
);

/** Everyone on the viewer's team, for other domains (mentions, assignees). */
export function teamUserIds(ctx: Pick<DemoCtx, 'store'>): string[] {
  const user = currentUser(ctx);
  const team = user ? teamOf(ctx.store, user.id) : undefined;
  if (!team) return [];
  const known = users(ctx.store);
  return teamMembers(ctx.store)
    .list((member) => member.team_id === team.id)
    .map((member) => member.user_id)
    .filter((userId) => known.get(userId));
}
