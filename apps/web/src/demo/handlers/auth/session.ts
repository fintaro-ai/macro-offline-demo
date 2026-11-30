import { isLanguage } from '@app/lib/i18n/languages';
import { demoAppUrl, toDemoAppUrl } from '../../runtime/app-url';
import { redirect, status } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import { freshNewHireRow } from '../../seed/auth';
import { DEMO_NEW_HIRE, DEMO_VIEWER, findDemoPerson } from '../../seed/world';
import { registerLoadHook } from '../../store/hooks';
import { ids, macroUserId } from '../../store/ids';
import { readDemoMeta, updateDemoMeta } from '../../store/meta';
import type { DemoStore } from '../../store/store';
import {
  currentUser,
  type DemoUserRow,
  legacyPermissions,
  memberId,
  teamInvites,
  teamMembers,
  teams,
  tokensFor,
  users,
} from './model';

/** Any six digits sign in; this one shows the wrong-code message. */
const INVALID_CODE = '000000';

/** Code the passwordless request returns, so dev builds fill it in. */
const DEMO_CODE = '424242';

/** Clara as she is before onboarding: invited, unlicensed, not onboarded. */
function resetNewHire(store: DemoStore): void {
  const createdAt = new Date().toISOString();
  users(store).upsert(freshNewHireRow(createdAt));

  for (const member of teamMembers(store).list(
    (row) => row.user_id === DEMO_NEW_HIRE.userId
  )) {
    teamMembers(store).remove(member.id);
  }

  const team = teams(store).list()[0];
  const invites = teamInvites(store);
  if (
    team &&
    !invites.list((invite) => invite.email === DEMO_NEW_HIRE.email).length
  ) {
    invites.insert({
      id: ids.fresh(),
      team_id: team.id,
      email: DEMO_NEW_HIRE.email,
      invited_by: DEMO_VIEWER.userId,
      team_role: 'member',
      is_agent: false,
      created_at: createdAt,
      last_sent_at: createdAt,
    });
  }

  store.kv.delete(`cognition:onboarding:${DEMO_NEW_HIRE.userId}`);
}

/**
 * Applies `?demo-start=…` (recorded in the meta before the reload) and the
 * language the visitor chose in the other locale's world.
 */
registerLoadHook((store) => {
  const meta = readDemoMeta();

  if (meta.pendingStart === 'onboarding') {
    resetNewHire(store);
    store.setSession({ signedIn: true, userId: DEMO_NEW_HIRE.userId });
  } else if (meta.pendingStart === 'signed-out') {
    store.setSession({ signedIn: false, userId: null });
  } else if (meta.pendingStart === 'signed-in') {
    store.setSession({ signedIn: true, userId: DEMO_VIEWER.userId });
  }
  if (meta.pendingStart) updateDemoMeta({ pendingStart: undefined });

  const userId = store.session.userId;
  if (userId && meta.language !== undefined) {
    const language =
      meta.language === null || isLanguage(meta.language)
        ? meta.language
        : null;
    users(store).update(userId, { language });
  }
});

/** Signs in `email`: a known person, or a new account that onboards first. */
function signIn(store: DemoStore, email: string): DemoUserRow {
  const normalized = email.trim().toLowerCase();
  const person = findDemoPerson(normalized);
  const userId = person?.userId ?? macroUserId(normalized);
  let user = users(store).get(userId);

  if (!user) {
    const [localPart = normalized] = normalized.split('@');
    const [first = localPart, ...rest] = localPart.split(/[._-]/);
    const capitalize = (value: string) =>
      value.charAt(0).toUpperCase() + value.slice(1);
    user = users(store).insert({
      id: userId,
      email: normalized,
      firstName: capitalize(first),
      lastName: rest.map(capitalize).join(' '),
      avatarUrl: null,
      licenseStatus: 'inactive',
      tutorialComplete: false,
      isAgent: false,
      hasTrialed: false,
      hasChromeExt: false,
      aiDataConsent: false,
      referralCode: `DEMO-${userId.length}`,
      permissions: [],
      language: null,
      group: null,
      createdAt: new Date().toISOString(),
    });
  }

  store.setSession({ signedIn: true, userId: user.id });
  return user;
}

defineRoutes(
  'auth',
  (r) => {
    // Cookie refresh before every socket connect and after a 401.
    r.post('/jwt/refresh', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      return tokensFor(user.id, ctx.now());
    });

    r.get('/jwt/macro_api_token', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      return { macro_api_token: tokensFor(user.id, ctx.now()).access_token };
    });

    r.post('/logout', (ctx) => {
      ctx.store.setSession({ signedIn: false, userId: null });
      return {};
    });

    // Where SERVER_HOSTS['auth-logout'] points in demo builds.
    r.get('/logout', () => ({}));

    r.post('/login/passwordless', async (ctx) => {
      const body = await ctx.json<{ email?: string }>();
      if (!body?.email) return status(400, { error: 'email required' });
      return { code: DEMO_CODE };
    });

    r.get('/oauth/passwordless/:code', (ctx) => {
      if (ctx.params.code === INVALID_CODE) {
        return status(401, { error: 'invalid code' });
      }
      const email = ctx.query.get('email') ?? DEMO_VIEWER.email;
      const user = signIn(ctx.store, email);
      return tokensFor(user.id, ctx.now());
    });

    // useSsoLogin returns with `demo-sso-<login|signup>-<provider>`: signing
    // in with Google, Microsoft or Apple signs in the demo user, signing up
    // the new hire, who then onboards.
    r.get('/session/login/:code', (ctx) => {
      const signup = ctx.params.code?.startsWith('demo-sso-signup-') ?? false;
      if (signup) resetNewHire(ctx.store);
      const user = signIn(
        ctx.store,
        signup ? DEMO_NEW_HIRE.email : DEMO_VIEWER.email
      );
      return tokensFor(user.id, ctx.now());
    });

    r.post('/login/password', () => status(401, { error: 'unauthorized' }));

    // The hosted SSO start (`redirectToEmailAuth`, `location.href = …`): the
    // demo follows the redirect in the page. Signed in (linking an inbox),
    // it returns to `original_url`; signed out, it signs in as useSsoLogin does.
    r.get('/login/sso', (ctx) => {
      const original = ctx.query.get('original_url');
      if (currentUser(ctx)) {
        return redirect(original ? toDemoAppUrl(original) : demoAppUrl('/'));
      }
      const idp = ctx.query.get('idp_name') ?? 'google_gmail';
      return redirect(
        demoAppUrl(`/login?token=demo-sso-login-${encodeURIComponent(idp)}`)
      );
    });

    r.get('/user/legacy_user_permissions', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      return legacyPermissions(user);
    });

    r.get('/user/me', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      return { user_id: user.id, permissions: user.permissions };
    });

    r.delete('/user/me', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const team = teams(ctx.store).list()[0];
      if (team) teamMembers(ctx.store).remove(memberId(team.id, user.id));
      ctx.store.setSession({ signedIn: false, userId: null });
      return { success: true };
    });
  },
  'auth/session'
);
