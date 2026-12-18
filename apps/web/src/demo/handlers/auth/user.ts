import {
  browserLanguage,
  isLanguage,
  type Language,
  resolveInterfaceLanguage,
} from '@app/lib/i18n/languages';
import type { UserHotkeyProfiles } from '@service-auth/generated/schemas/userHotkeyProfiles';
import type { UserName } from '@service-auth/generated/schemas/userName';
import type { UserProfilePicture } from '@service-auth/generated/schemas/userProfilePicture';
import { switchDemoLocale } from '../../lifecycle';
import { noContent, status } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import { scheduleDemoEvent } from '../../runtime/timing';
import { emitGateway } from '../../runtime/ws/gateway';
import { readDemoMeta, updateDemoMeta } from '../../store/meta';
import type { DemoStore } from '../../store/store';
import { demoLocaleFor } from '../../store/types';
import { currentUser, type DemoUserRow, teamOf, users } from './model';

/** How long the app gets to show the new language before the reload. */
const LOCALE_SWITCH_DELAY_MS = 400;

function nameOf(user: DemoUserRow): UserName {
  return {
    id: user.id,
    first_name: user.firstName || null,
    last_name: user.lastName || null,
    is_agent: user.isAgent,
  };
}

/** The interface language the app will show, and so the content locale. */
function effectiveLanguage(store: DemoStore, user: DemoUserRow): Language {
  const team = teamOf(store, user.id);
  const browser = browserLanguage(navigator.languages ?? [navigator.language]);
  return resolveInterfaceLanguage(user.language, team?.language, browser);
}

/**
 * Follows a language change with the content: German shows the German
 * world, every other language the English one.
 */
export function followInterfaceLanguage(
  store: DemoStore,
  user: DemoUserRow
): void {
  const language = effectiveLanguage(store, user);
  const locale = demoLocaleFor(language);
  if (locale === store.locale) {
    // Same world: a chosen language still follows, so the address names it
    // (`../../url-state/`); an automatic one (unset) stays automatic.
    const chosen = readDemoMeta().language;
    if (typeof chosen === 'string' && chosen !== language)
      updateDemoMeta({ language });
    return;
  }
  scheduleDemoEvent(LOCALE_SWITCH_DELAY_MS, () =>
    switchDemoLocale(locale, language)
  );
}

/** The shortcut layouts a person picked (Settings → Shortcuts), per user. */
function hotkeyProfilesKey(userId: string): string {
  return `auth:hotkey-profiles:${userId}`;
}

const MACRO_HOTKEYS: UserHotkeyProfiles = { email: null, tasks: null };

async function readIds(
  read: () => Promise<{ user_ids?: string[]; user_id_list?: string[] }>
) {
  const body = await read();
  return body?.user_ids ?? body?.user_id_list ?? [];
}

defineRoutes(
  'auth',
  (r) => {
    r.get('/user/name', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      return nameOf(user);
    });

    r.put('/user/name', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const firstName = ctx.query.get('first_name') ?? user.firstName;
      const lastName = ctx.query.get('last_name') ?? user.lastName;
      const updated =
        users(ctx.store).update(user.id, { firstName, lastName }) ?? user;
      return nameOf(updated);
    });

    const names = async (ctx: Parameters<Parameters<typeof r.post>[1]>[0]) => {
      const ids = await readIds(() => ctx.json());
      const table = users(ctx.store);
      return {
        names: ids.flatMap((id) => {
          const user = table.get(id);
          return user ? [nameOf(user)] : [];
        }),
      };
    };
    r.post('/user/get_names', names);
    r.post('/user/get_names_with_email', names);

    r.post('/user/profile_pictures', async (ctx) => {
      const ids = await readIds(() => ctx.json());
      const table = users(ctx.store);
      const pictures: UserProfilePicture[] = ids.flatMap((id) => {
        const url = table.get(id)?.avatarUrl;
        return url ? [{ id, url }] : [];
      });
      return { pictures };
    });

    r.put('/user/profile_picture', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const url = ctx.query.get('url') ?? '';
      users(ctx.store).update(user.id, { avatarUrl: url || null });
      emitGateway({ type: 'user_picture_changed', data: { user_id: user.id } });
      return {};
    });

    r.get('/user/language', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      return { language: user.language };
    });

    r.put('/user/language', async (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{ language?: unknown }>();
      const language = isLanguage(body?.language) ? body.language : null;
      const updated = users(ctx.store).update(user.id, { language }) ?? user;
      updateDemoMeta({ language });
      followInterfaceLanguage(ctx.store, updated);
      return noContent();
    });

    r.patch('/user/tutorial', async (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{ tutorialComplete?: boolean }>();
      users(ctx.store).update(user.id, {
        tutorialComplete: body?.tutorialComplete ?? true,
      });
      return {};
    });

    r.patch('/user/ai_consent', async (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<{ aiDataConsent?: boolean }>();
      users(ctx.store).update(user.id, {
        aiDataConsent: body?.aiDataConsent ?? true,
      });
      return {};
    });

    r.get('/user/hotkey-profiles', (ctx): UserHotkeyProfiles => {
      const user = currentUser(ctx);
      const saved = user
        ? ctx.store.kv.get<UserHotkeyProfiles>(hotkeyProfilesKey(user.id))
        : undefined;
      return saved ?? MACRO_HOTKEYS;
    });

    r.put('/user/hotkey-profiles', async (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<Partial<UserHotkeyProfiles>>();
      const profiles: UserHotkeyProfiles = {
        email: body?.email === 'superhuman' ? 'superhuman' : null,
        tasks: body?.tasks === 'linear' ? 'linear' : null,
      };
      ctx.store.kv.set(hotkeyProfilesKey(user.id), profiles);
      return profiles;
    });

    r.get('/user/organization', () => noContent());
    r.patch('/user/onboarding', () => ({}));
    r.patch('/user/group', () => ({}));
    r.post('/referral/send', () => ({}));
  },
  'auth/user'
);
