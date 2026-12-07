/**
 * Answers for the requests a signed-in start makes outside the auth service
 * (the boot allow-list of `tests/native/fixtures/bootstrap.ts`): empty but
 * valid, or read from the shared tables. They are placeholders: a domain's
 * own `defineRoutes` for the same route replaces them silently.
 */

import type { Link } from '@service-email/generated/schemas/link';
import type { CrmMemberAccessResponse } from '@service-storage/generated/schemas/crmMemberAccessResponse';
import { answerFromOpenApi } from '../../runtime/openapi';
import { json, status } from '../../runtime/reply';
import { type DemoCtx, definePlaceholderRoutes } from '../../runtime/router';
import { EMAIL_LINKS_TABLE } from '../../seed/auth';
import {
  type DemoPendingEmailLink,
  PENDING_EMAIL_LINKS_KV,
} from '../auth/integrations';
import { currentUser, memberId, teamMembers, teamOf } from '../auth/model';
import './graphql';

/** Mail providers whose address domain says nothing about a company. */
const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'web.de',
  'gmx.de',
  'gmx.at',
  'gmx.net',
  't-online.de',
  'icloud.com',
  'yahoo.com',
]);

function emailLinks(ctx: Pick<DemoCtx, 'store'>) {
  return ctx.store.table<Link & { id: string }>(EMAIL_LINKS_TABLE);
}

function sample(ctx: DemoCtx): Promise<Response | undefined> {
  return answerFromOpenApi(ctx.service, ctx.method, ctx.path);
}

type OnboardingRow = {
  status: 'active' | 'completed';
  skipped: boolean;
  started_at: string;
  completed_at?: string | null;
};

function onboardingKey(userId: string): string {
  return `cognition:onboarding:${userId}`;
}

// --- auth (other domains' settings surfaces) --------------------------------

definePlaceholderRoutes('auth', (r) => {
  // Macro computers: `auth/computers.ts` serves them (rolled out); these
  // answer only if that module failed to load.
  r.get('/team/computers/rollout', () => ({ enabled: false }));
  r.get('/team/computers', () => []);
  // No other team claims the viewer's email domain, and the team has no
  // nested teams yet (Settings → Team, Teams).
  r.get('/team/domain', () => ({ team: null }));
  r.get('/team/subteams', () => ({ subteams: [] }));
});

// --- email -----------------------------------------------------------------

definePlaceholderRoutes('email', (r) => {
  r.get('/email/links', (ctx) => {
    const user = currentUser(ctx);
    if (!user) return status(401, { error: 'unauthorized' });
    return { links: emailLinks(ctx).list((link) => link.macro_id === user.id) };
  });

  r.post('/email/links/health-check', () => ({}));
  r.get('/email/labels', () => ({ labels: [] }));
  // Nothing waits to be applied at the provider, and opens are not tracked.
  r.get('/email/settings/operations', () => []);
  r.get('/email/threads/:threadId/operations', () => []);
  r.get('/email/threads/:threadId/read-receipts', () => ({ receipts: [] }));

  // Completes an inbox link started with POST /auth/link/gmail|outlook, or the
  // first link of a new account (its own address).
  r.post('/email/init', (ctx) => {
    const user = currentUser(ctx);
    if (!user) return status(401, { error: 'unauthorized' });
    const linkId = ctx.query.get('link_id');
    const pending =
      ctx.store.kv.get<DemoPendingEmailLink[]>(PENDING_EMAIL_LINKS_KV) ?? [];
    const started = pending.find((link) => link.id === linkId);
    const existing = emailLinks(ctx).list((link) => link.macro_id === user.id);

    if (!started && existing.length) {
      return status(400, {
        code: 'ALREADY_INITIALIZED',
        message: 'Already initialized',
      });
    }

    const now = ctx.now().toISOString();
    const id = started?.id ?? ctx.ids.uuid(`email-link:${user.id}`);
    emailLinks(ctx).upsert({
      id,
      macro_id: user.id,
      email_address: started?.email ?? user.email,
      fusionauth_user_id: ctx.ids.uuid(`fusionauth:${user.id}`),
      is_primary: existing.length === 0,
      provider: started?.provider ?? 'GMAIL',
      is_sync_active: true,
      sync_status: 'UP_TO_DATE',
      needs_reauth: false,
      needs_calendar_permission: false,
      calendar_disabled: false,
      has_calendar_data: false,
      photo_url: null,
      settings: { signature: null },
      created_at: now,
      updated_at: now,
    });
    ctx.store.kv.set(
      PENDING_EMAIL_LINKS_KV,
      pending.filter((link) => link.id !== linkId)
    );
    return { link_id: id };
  });
});

// --- calendar & contacts ---------------------------------------------------

definePlaceholderRoutes('calendar', (r) => {
  r.get('/calendars', () => ({ calendars: [] }));
  // No booking settings saved yet.
  r.get('/scheduling/settings', () => status(404, { error: 'not found' }));
});

definePlaceholderRoutes('contacts', (r) => {
  r.get('/contacts', () => ({ contacts: [] }));
});

// --- document storage ------------------------------------------------------

definePlaceholderRoutes('dss', (r) => {
  // Settings pages whose lists start empty: API keys, account managers, a
  // bot's channels, and the team's password vault.
  r.get('/user-api-keys', () => ({ keys: [] }));
  r.get('/account-managers', () => ({ grants: [] }));
  r.get('/bots/:botId/channels', () => []);
  r.get('/passwords/teams/:teamId/items', () => []);
  r.get('/passwords/teams/:teamId/folders', () => []);

  r.get('/calendar-events', () => ({
    hasMore: false,
    items: [],
    syncStatus: 'ready',
  }));
  r.get('/bots', () => []);
  r.get('/agents', () => []);
  r.get('/harnesses', () => []);
  r.get('/harnesses/directory', () => []);
  r.get('/forms/accessible', () => []);
  r.get('/databases', () => []);
  // "Already started or removed": no example database appears.
  r.post('/databases/starter', () => ({
    created: false,
    databaseId: null,
    tableId: null,
    viewId: null,
  }));
  r.get('/documents/system_skills', () => ({ skills: [] }));
  r.get('/properties/definitions', () => []);
  r.get('/properties/tags', () => []);
  r.get('/call/active', () => ({ calls: [] }));
  r.get('/call/meetings/active', () => ({ meetings: [] }));
  // No workspace instructions document yet.
  r.get('/instructions', () => status(404, { error: 'not found' }));
  r.get('/history', () => ({ error: false, data: [] }));
  r.get('/ping', () => ({ error: false, data: { success: true } }));

  // The CRM proof follows the team member's CRM access. Never 403 under
  // /crm/: the app reads that as a revoked proof and checks again.
  r.get('/crm/member-access', (ctx): CrmMemberAccessResponse => {
    const user = currentUser(ctx);
    const team = user ? teamOf(ctx.store, user.id) : undefined;
    if (!user || !team) return { allowed: false, team_id: null };
    const member = teamMembers(ctx.store).get(memberId(team.id, user.id));
    return { allowed: member?.crm_access ?? false, team_id: team.id };
  });
  r.get('/crm/settings', async (ctx) => (await sample(ctx)) ?? json({}));
  r.get('/crm/contacts', () => ({ contacts: [] }));
});

// --- agents, AI and automations --------------------------------------------

definePlaceholderRoutes('agent-harness', (r) => {
  r.post('/agent-models/load', () => ({ models: [], status: 'unsupported' }));
  r.post('/agent-capabilities/discover', () => ({ configOptions: [] }));
  r.post('/agent-sessions/warm', () => ({}));
});

definePlaceholderRoutes('cognition', (r) => {
  // Dialpad is offered in Settings → Integrations and not connected.
  r.get('/integrations/dialpad/connection', () => ({
    state: 'not_connected',
    issue: null,
    lastSyncedAt: null,
  }));

  r.get('/connectors', () => []);
  r.get('/onboarding/prompts', () => ({ dismissed: [] }));
  r.get('/import/state', () => ({ runs: [], entities: [] }));

  // Reading the onboarding state creates the row, as the server does.
  r.get('/onboarding', (ctx) => {
    const user = currentUser(ctx);
    if (!user) return status(401, { error: 'unauthorized' });
    const key = onboardingKey(user.id);
    let row = ctx.store.kv.get<OnboardingRow>(key);
    if (!row) {
      const now = ctx.now().toISOString();
      row = user.tutorialComplete
        ? {
            status: 'completed',
            skipped: false,
            started_at: user.createdAt,
            completed_at: now,
          }
        : {
            status: 'active',
            skipped: false,
            started_at: now,
            completed_at: null,
          };
      ctx.store.kv.set(key, row);
    }
    const domain = user.email.split('@')[1]?.toLowerCase() ?? '';
    return {
      row,
      connected_servers: [],
      suggested_team_domain:
        domain && !PERSONAL_EMAIL_DOMAINS.has(domain) ? domain : null,
    };
  });

  r.post('/onboarding/complete', async (ctx) => {
    const user = currentUser(ctx);
    if (!user) return status(401, { error: 'unauthorized' });
    const body = await ctx.json<{ skipped?: boolean }>();
    const key = onboardingKey(user.id);
    const now = ctx.now().toISOString();
    const row: OnboardingRow = {
      status: 'completed',
      skipped: body?.skipped ?? false,
      started_at: ctx.store.kv.get<OnboardingRow>(key)?.started_at ?? now,
      completed_at: now,
    };
    ctx.store.kv.set(key, row);
    return row;
  });
});

definePlaceholderRoutes('scheduled-action', (r) => {
  r.get('/suggestions', () => ({
    counts: { done: 0, failed: 0, open: 0, running: 0 },
    suggestions: [],
  }));
  r.post('/suggestions/seen', () => ({}));
  r.get('/scheduled-actions', () => []);
  r.get('/scheduled-actions/catalog', () => []);
  r.get('/scheduled-actions/draft-jobs', () => []);
  r.get('/scheduled-actions/suggestions', () => ({
    status: 'none',
    suggestions: [],
  }));
});

// --- notifications ---------------------------------------------------------

definePlaceholderRoutes('notification', (r) => {
  r.get('/user_notifications/preferences', () => ({ disabled_types: [] }));
  r.get('/unsubscribe', () => []);
  r.get('/notification_settings/channels', () => ({ channels: [] }));
  r.get('/notification_settings/sections', () => ({ sections: [] }));
});
