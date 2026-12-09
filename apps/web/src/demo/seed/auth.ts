/**
 * Accounts, the team and billing: the first person of the active cast signed
 * in as the owner of its team on the Business plan, eleven colleagues, two
 * pending invites (one for the new hire who onboards with
 * `?demo-start=onboarding`), and a linked work inbox.
 */
import type { StatusUpdate } from '@service-auth/generated/schemas/statusUpdate';
import type { Link } from '@service-email/generated/schemas/link';
import {
  AUTH_KV,
  AUTH_TABLES,
  type DemoBilling,
  type DemoTeamInviteRow,
  type DemoTeamMemberRow,
  type DemoTeamRow,
  type DemoUserRow,
  memberId,
} from '../handlers/auth/model';
import { registerSeed } from './registry';
import { DEMO_NEW_HIRE, DEMO_PACK, DEMO_TEAM, type DemoPerson } from './world';

/** Email links (`GET /email/email/links`); the email domain owns this table. */
export const EMAIL_LINKS_TABLE = 'email_links';

/**
 * The person's part of the referral code: the seed key, which is the first
 * name in the default cast; a pack with its own cast uses the first name,
 * because its seed keys are the default cast's.
 */
function referralName(person: DemoPerson): string {
  return DEMO_PACK.rewrite ? person.firstName : person.key;
}

function userRow(
  person: DemoPerson,
  teamKey: string,
  createdAt: string,
  overrides: Partial<DemoUserRow> = {}
): DemoUserRow {
  return {
    id: person.userId,
    email: person.email,
    firstName: person.firstName,
    lastName: person.lastName,
    avatarUrl: person.avatarUrl,
    licenseStatus: 'active',
    tutorialComplete: true,
    isAgent: false,
    hasTrialed: true,
    hasChromeExt: false,
    aiDataConsent: true,
    referralCode: `${teamKey.toUpperCase()}-${referralName(person).toUpperCase()}`,
    permissions: [],
    language: null,
    group: null,
    createdAt,
    ...overrides,
  };
}

/** The new hire before onboarding: no license, tutorial not done. */
export function freshNewHireRow(createdAt: string): DemoUserRow {
  return userRow(DEMO_NEW_HIRE, DEMO_TEAM.key, createdAt, {
    licenseStatus: 'inactive',
    tutorialComplete: false,
    hasTrialed: false,
    aiDataConsent: false,
  });
}

function startOfMonth(now: Date, offset: number): string {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)
  ).toISOString();
}

registerSeed(
  'auth',
  (world, ctx) => {
    const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
    const viewer = ctx.people[0]!;

    const users: Record<string, DemoUserRow> = {};
    for (const person of ctx.people) {
      users[person.userId] = userRow(
        person,
        ctx.team.key,
        ctx.at({ days: -person.joinedDaysAgo })
      );
    }
    users[DEMO_NEW_HIRE.userId] = freshNewHireRow(ctx.at({ days: -1 }));
    world.tables[AUTH_TABLES.users] = users;

    const team: DemoTeamRow = {
      id: teamId,
      name: ctx.team.name,
      slug: ctx.team.slug,
      owner_id: viewer.userId,
      allow_non_admin_invites: true,
      auto_join_domain: ctx.team.domain,
      crm_enabled: true,
      enterprise: false,
      default_link_share: null,
      // Each world's team speaks its language, so "automatic" stays in it.
      language: ctx.locale,
      prevent_completing_blocked_tasks: false,
    };
    world.tables[AUTH_TABLES.teams] = { [teamId]: team };

    const members: Record<string, DemoTeamMemberRow> = {};
    for (const person of ctx.people) {
      const id = memberId(teamId, person.userId);
      members[id] = {
        id,
        team_id: teamId,
        user_id: person.userId,
        role: person.teamRole,
        plan: person.seatPlan,
        // The working student has no CRM access, to show the setting.
        crm_access: !ctx.pack.noCrmAccess.includes(person.key),
      };
    }
    world.tables[AUTH_TABLES.teamMembers] = members;

    const miriam = ctx.person('miriam') ?? viewer;
    const invites: DemoTeamInviteRow[] = [
      {
        id: ctx.ids.uuid('invite:clara'),
        team_id: teamId,
        email: DEMO_NEW_HIRE.email,
        invited_by: miriam.userId,
        team_role: 'member',
        is_agent: false,
        created_at: ctx.at({ days: -2, hours: -3 }),
        last_sent_at: ctx.at({ days: -2, hours: -3 }),
      },
      {
        id: ctx.ids.uuid('invite:paul'),
        team_id: teamId,
        email: ctx.pack.pendingInvite,
        invited_by: viewer.userId,
        team_role: 'member',
        is_agent: false,
        created_at: ctx.at({ days: -5 }),
        last_sent_at: ctx.at({ days: -1, hours: -2 }),
      },
    ];
    world.tables[AUTH_TABLES.teamInvites] = Object.fromEntries(
      invites.map((invite) => [invite.id, invite])
    );

    const seats = ctx.people.length;
    const billing: DemoBilling = {
      tier: 'business',
      unlimited: false,
      payer: viewer.userId,
      can_manage_billing: true,
      seats,
      period_start: startOfMonth(ctx.now, 0),
      period_end: startOfMonth(ctx.now, 1),
      included_cents: seats * 6000,
      used_cents: 27_840,
      credits_consumed_cents: 0,
      credit_balance_cents: 2_500,
      credits_shared_with_team: true,
      overage_enabled: true,
      overage_limit_cents: 10_000,
      overage_charged_cents: 0,
      overage_suspended: false,
      auto_reload: {
        minimum_balance_cents: 1_000,
        target_balance_cents: 5_000,
        monthly_spend_limit_cents: 20_000,
        suspended: false,
        active: false,
      },
      uncovered_cents: 0,
      remaining_cents: seats * 6000 - 27_840,
    };
    world.kv[AUTH_KV.billing] = billing;
    world.kv[AUTH_KV.systemStatus] = { status: 'operational' };
    world.kv[AUTH_KV.systemStatusHistory] = [
      {
        id: ctx.ids.uuid('status:search-lag-resolved'),
        status: 'operational',
        createdAt: ctx.at({ days: -12, hours: -2 }),
        userId: viewer.userId,
      },
      {
        id: ctx.ids.uuid('status:search-lag'),
        status: 'degraded',
        message: ctx.text({
          de: 'Die Suche aktualisiert sich verzögert.',
          en: 'Search is slow to update.',
        }),
        createdAt: ctx.at({ days: -12, hours: -4 }),
        userId: viewer.userId,
      },
    ] satisfies StatusUpdate[];
    world.kv[AUTH_KV.inviteLink] = ctx.ids.uuid(`invite-link:${ctx.team.key}`);

    const inbox: Link = {
      id: ctx.ids.uuid(`email-link:${viewer.key}`),
      macro_id: viewer.userId,
      email_address: viewer.email,
      fusionauth_user_id: ctx.ids.uuid(`fusionauth:${viewer.key}`),
      is_primary: true,
      provider: 'GMAIL',
      is_sync_active: true,
      sync_status: 'UP_TO_DATE',
      needs_reauth: false,
      needs_calendar_permission: false,
      calendar_disabled: false,
      has_calendar_data: false,
      photo_url: null,
      settings: { signature: null },
      created_at: ctx.at({ days: -400 }),
      updated_at: ctx.at({ hours: -1 }),
    };
    world.tables[EMAIL_LINKS_TABLE] = { [inbox.id]: inbox };
  },
  { order: 10 }
);
