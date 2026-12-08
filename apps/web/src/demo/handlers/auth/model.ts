import type { Language } from '@app/lib/i18n/languages';
import type { AiUsageSnapshot } from '@service-auth/ai-billing-types';
import type { ComputerStatus } from '@service-auth/generated/schemas/computerStatus';
import type { GetLegacyUserPermissionsResponse } from '@service-auth/generated/schemas/getLegacyUserPermissionsResponse';
import type { SeatPlan } from '@service-auth/generated/schemas/seatPlan';
import type { Team } from '@service-auth/generated/schemas/team';
import type { TeamAgent } from '@service-auth/generated/schemas/teamAgent';
import type { TeamInviteDetails } from '@service-auth/generated/schemas/teamInviteDetails';
import type { TeamRole } from '@service-auth/generated/schemas/teamRole';
import type { DemoCtx } from '../../runtime/router';
import type { DemoStore } from '../../store/store';

/**
 * The auth domain's tables. Other domains read people through `users`
 * (and `people` for roles and groups) and the team through `teams` /
 * `team_members`.
 */
export const AUTH_TABLES = {
  users: 'users',
  teams: 'teams',
  teamMembers: 'team_members',
  teamInvites: 'team_invites',
  teamAgents: 'auth_team_agents',
} as const;

export const AUTH_KV = {
  billing: 'auth:billing',
  systemStatus: 'auth:system-status',
  systemStatusHistory: 'auth:system-status-history',
  inviteLink: 'auth:invite-link',
  githubLink: 'auth:github-link',
  cursorKey: 'auth:cursor-key',
} as const;

export type DemoLicenseStatus = 'active' | 'trialing' | 'inactive' | 'canceled';

export type DemoUserRow = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** A `data:` URL (or blob URL) or `null` for no picture. */
  avatarUrl: string | null;
  licenseStatus: DemoLicenseStatus;
  tutorialComplete: boolean;
  isAgent: boolean;
  hasTrialed: boolean;
  hasChromeExt: boolean;
  aiDataConsent: boolean;
  referralCode: string;
  permissions: string[];
  /** The person's own interface language; `null` follows the team. */
  language: Language | null;
  group: GetLegacyUserPermissionsResponse['group'];
  createdAt: string;
};

export type DemoTeamRow = Team;

export type DemoTeamMemberRow = {
  /** `<team_id>:<user_id>` */
  id: string;
  team_id: string;
  user_id: string;
  role: TeamRole;
  plan: SeatPlan;
  crm_access: boolean;
};

export type DemoTeamInviteRow = TeamInviteDetails;

export type DemoBilling = AiUsageSnapshot;

/** A team agent as `POST /team_agents` stores it. */
export type DemoTeamAgent = {
  id: string;
  agent: TeamAgent;
  computer: ComputerStatus;
  removed?: boolean;
};

export function users(store: DemoStore) {
  return store.table<DemoUserRow>(AUTH_TABLES.users);
}

export function teams(store: DemoStore) {
  return store.table<DemoTeamRow>(AUTH_TABLES.teams);
}

export function teamMembers(store: DemoStore) {
  return store.table<DemoTeamMemberRow>(AUTH_TABLES.teamMembers);
}

export function teamInvites(store: DemoStore) {
  return store.table<DemoTeamInviteRow>(AUTH_TABLES.teamInvites);
}

export function teamAgents(store: DemoStore) {
  return store.table<DemoTeamAgent>(AUTH_TABLES.teamAgents);
}

export function memberId(teamId: string, userId: string): string {
  return `${teamId}:${userId}`;
}

/** The signed-in user's row, or undefined when signed out. */
export function currentUser(
  ctx: Pick<DemoCtx, 'store'>
): DemoUserRow | undefined {
  const { signedIn, userId } = ctx.store.session;
  if (!signedIn || !userId) return undefined;
  return users(ctx.store).get(userId);
}

/** The team the user belongs to (the demo has one team per user at most). */
export function teamOf(
  store: DemoStore,
  userId: string
): DemoTeamRow | undefined {
  const membership = teamMembers(store).list(
    (member) => member.user_id === userId
  )[0];
  return membership ? teams(store).get(membership.team_id) : undefined;
}

export function displayName(user: DemoUserRow): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

/** `GET /user/legacy_user_permissions`. */
export function legacyPermissions(
  user: DemoUserRow
): GetLegacyUserPermissionsResponse {
  return {
    userId: user.id,
    email: user.email,
    name: displayName(user),
    permissions: user.permissions,
    licenseStatus: user.licenseStatus,
    tutorialComplete: user.tutorialComplete,
    isAgent: user.isAgent,
    group: user.group,
    hasChromeExt: user.hasChromeExt,
    hasTrialed: user.hasTrialed,
    aiDataConsent: user.aiDataConsent,
    referralCode: user.referralCode,
    createdAt: user.createdAt,
  };
}

// Plain base64, not base64url: the app decodes the payload with `atob`.
function base64(value: string): string {
  return btoa(value);
}

/** An unsigned JWT the app can decode (`exp` decides when it refreshes). */
export function demoAccessToken(userId: string, now: Date): string {
  const header = base64(JSON.stringify({ alg: 'none', typ: 'JWT' }));
  const expiresAt = Math.floor(now.getTime() / 1000) + 365 * 24 * 60 * 60;
  const payload = base64(
    JSON.stringify({
      sub: userId,
      iat: Math.floor(now.getTime() / 1000),
      exp: expiresAt,
      iss: 'macro-demo',
    })
  );
  return `${header}.${payload}.demo`;
}

export function tokensFor(userId: string, now: Date) {
  return {
    access_token: demoAccessToken(userId, now),
    refresh_token: `demo-refresh-${userId}`,
  };
}
