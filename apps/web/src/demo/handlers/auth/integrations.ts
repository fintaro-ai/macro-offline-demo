/**
 * Account links and connected tools on the auth service: email providers,
 * GitHub, Cursor, Codex, GTM invites. OAuth never leaves the page: an
 * `authorization_url` is the app's own return URL. An inbox link goes
 * through the simulated provider sign-in (`booking/connections`) and is
 * completed by `POST /email/init` (`handlers/calendar-connections`).
 */
import type { CursorApiKeyStatus } from '@service-auth/generated/schemas/cursorApiKeyStatus';
import type { EmailConnectionProviders } from '@service-auth/generated/schemas/emailConnectionProviders';
import type { GithubLinkStatusResponse } from '@service-auth/generated/schemas/githubLinkStatusResponse';
import { DEMO_SIGN_IN_PATH } from '../../booking/connections/paths';
import { demoAppUrl, toDemoAppUrl } from '../../runtime/app-url';
import { noContent, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { EMAIL_LINKS_TABLE } from '../../seed/auth';
import { DEMO_TEAM } from '../../seed/world';
import { AUTH_KV, currentUser } from './model';

/** Inbox links started with `POST /link/gmail|outlook`, awaiting `/email/init`. */
export type DemoPendingEmailLink = {
  id: string;
  provider: 'GMAIL' | 'OUTLOOK';
  userId: string;
  email: string;
  /** The consent asked for calendar access (`scopes=…calendar`). */
  calendar?: boolean;
  /** An existing inbox being reconnected (its address is fixed). */
  reconnect?: boolean;
};

export const PENDING_EMAIL_LINKS_KV = 'auth:pending-email-links';

/** The app encodes `original_url` twice; take off what is left. */
function originalUrl(ctx: DemoCtx): string | undefined {
  const raw = ctx.query.get('original_url');
  if (!raw) return undefined;
  try {
    return raw.includes('%') ? decodeURIComponent(raw) : raw;
  } catch {
    return raw;
  }
}

async function startInboxLink(
  ctx: DemoCtx,
  provider: DemoPendingEmailLink['provider']
) {
  const user = currentUser(ctx);
  if (!user) return status(401, { error: 'unauthorized' });
  const reconnectId = ctx.query.get('reconnect_link_id');
  const linkId = reconnectId ?? ctx.ids.fresh();
  const reconnecting = reconnectId
    ? ctx.store
        .table<{ id: string; email_address: string }>(EMAIL_LINKS_TABLE)
        .get(reconnectId)
    : undefined;
  const pending =
    ctx.store.kv.get<DemoPendingEmailLink[]>(PENDING_EMAIL_LINKS_KV) ?? [];
  ctx.store.kv.set(PENDING_EMAIL_LINKS_KV, [
    ...pending.filter((link) => link.id !== linkId),
    {
      id: linkId,
      provider,
      userId: user.id,
      email: reconnecting?.email_address ?? user.email,
      calendar: (ctx.query.get('scopes') ?? '').includes('calendar'),
      reconnect: !!reconnecting,
    },
  ]);
  // The app adds the account's address to the sign-in address when it
  // connects one again, which loads the page anew: save the link first.
  await ctx.store.flush();
  return {
    authorization_url: demoAppUrl(
      `${DEMO_SIGN_IN_PATH}?link_id=${encodeURIComponent(linkId)}`
    ),
    link_id: linkId,
  };
}

defineRoutes(
  'auth',
  (r) => {
    r.get(
      '/link/email/providers',
      (): EmailConnectionProviders => ({
        gmail: true,
        outlook: true,
        // The demo has no IMAP enrollment, so the selector does not offer it.
        imap: false,
      })
    );

    r.post('/link/gmail', (ctx) => startInboxLink(ctx, 'GMAIL'));
    r.post('/link/outlook', (ctx) => startInboxLink(ctx, 'OUTLOOK'));

    // Not linked answers 404, as the server does.
    r.get('/link/github/status', (ctx) => {
      const link = ctx.store.kv.get<GithubLinkStatusResponse>(
        AUTH_KV.githubLink
      );
      return link ?? status(404, { error: 'github not linked' });
    });

    r.post('/link/github', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const link: GithubLinkStatusResponse = {
        github_user_id: ctx.ids.uuid(`github:${user.id}`),
        github_username:
          user.email.split('@')[0]?.replace(/\./g, '-') ?? DEMO_TEAM.key,
        reauthentication_required: false,
      };
      ctx.store.kv.set(AUTH_KV.githubLink, link);
      return {
        authorization_url: toDemoAppUrl(
          originalUrl(ctx) ?? demoAppUrl('/settings/connections')
        ),
        link_id: ctx.ids.fresh(),
      };
    });

    r.delete('/link/github', (ctx) => {
      ctx.store.kv.delete(AUTH_KV.githubLink);
      return {};
    });

    r.get('/link/gmail/status', () => ({ reauthentication_required: false }));

    r.get(
      '/cursor-api-key',
      (ctx): CursorApiKeyStatus =>
        ctx.store.kv.get<CursorApiKeyStatus>(AUTH_KV.cursorKey) ?? {
          registered: false,
        }
    );

    r.put('/cursor-api-key', (ctx) => {
      const next: CursorApiKeyStatus = {
        ...(ctx.store.kv.get<CursorApiKeyStatus>(AUTH_KV.cursorKey) ?? {}),
        registered: true,
        updatedAt: ctx.now().toISOString(),
      };
      ctx.store.kv.set(AUTH_KV.cursorKey, next);
      return next;
    });

    r.delete('/cursor-api-key', (ctx) => {
      ctx.store.kv.delete(AUTH_KV.cursorKey);
      return noContent();
    });

    r.get('/cursor-api-key/models', () => ({ models: [] }));

    r.put('/cursor-api-key/default-model', async (ctx) => {
      const body = await ctx.json<{
        modelId?: string | null;
        effort?: string | null;
      }>();
      const next: CursorApiKeyStatus = {
        ...(ctx.store.kv.get<CursorApiKeyStatus>(AUTH_KV.cursorKey) ?? {
          registered: false,
        }),
        defaultModelId: body?.modelId ?? null,
        defaultEffort: body?.effort ?? null,
      };
      ctx.store.kv.set(AUTH_KV.cursorKey, next);
      return next;
    });

    r.get('/codex', () => ({ connected: false }));
    r.get('/codex/environments', () => []);

    r.get('/gtm-invite/offer', () => ({ offer: null }));
    r.get('/gtm-invite/links', () => ({ links: [] }));
  },
  'auth/integrations'
);
