import type { AppEventNames, AppEvents } from '@app/lib/analytics/app-events';
import { frontendInstanceId } from '@app/observability/frontend-instance';
import {
  DEV_MODE_ENV,
  LOCAL_ONLY,
  PROD_MODE_ENV,
} from '@core/constant/featureFlags';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { getPlatform, isTauri } from '@core/util/platform';
import {
  redactLinkTokenProperties,
  redactLinkTokens,
  redactPrivatePageTokens,
} from '@core/util/telemetryUrl';
import { getWebOrigin } from '@core/util/webOrigin';
import type { Language } from '@service-auth/generated/schemas/language';
import type { Team } from '@service-auth/generated/schemas/team';
import { type CaptureOptions, PostHog } from 'posthog-js';
import { match } from 'ts-pattern';
import { CONSENT_REQUIRED } from './consent/config';
import type { AnalyticsConsent } from './consent/policy';
import { isIgnorableException, rewriteNativeFrameUrls } from './exceptionList';
import { FRICTION_BUILT, startFriction } from './friction';
import { normalizeAnalyticsEmail } from './mobileCaptureIdentity';
import { getPlanAnalyticsProperties } from './planProperties';
import {
  clearMobileEmailAttribution,
  mobileEmailPersonProperties,
} from './signupAttribution';
import { createUmamiProvider } from './umami/provider';
import { currentRoutePattern } from './umami/route-pattern';

/**
 * Resolves the user's device context for analytics enrichment.
 *
 * `getPlatform()` runtime-detects via `isTauri()` + `@tauri-apps/plugin-os`:
 *   - Tauri iOS/Android → 'ios' | 'android' → 'mobile-app'
 *   - Tauri desktop OS → 'desktop' → 'desktop-app'
 *   - Plain browser → 'web'
 *
 * On web, `isTouchDevice()` (checks `pointer: coarse` media query) distinguishes
 * a phone/tablet browser ('mobile-web') from a desktop browser ('desktop-web').
 */
const DEVICE_PROPERTY = 'macro_device' as const;
const ENVIRONMENT_PROPERTY = 'macro_environment' as const;
const PLAN_TIER_AT_EVENT_PROPERTY = 'plan_tier_at_event' as const;
const HAS_PAID_ACCESS_AT_EVENT_PROPERTY = 'has_paid_access_at_event' as const;
/**
 * The interface language being shown, as a BCP 47 tag (`en`, `zh-Hans`):
 * the person's choice, else the team's, else the browser's, else English.
 * A person property, so a breakdown uses the current language.
 */
const INTERFACE_LANGUAGE_PROPERTY = 'interface_language' as const;
/**
 * Person property every flag evaluation carries, so a flag can target one
 * deployment: dev and prod share user IDs. Backend loads send the same key.
 */
const FLAG_ENVIRONMENT_PROPERTY = 'environment' as const;
/** PostHog group type for team analytics; server events send the same key. */
const TEAM_GROUP_TYPE = 'team' as const;

function getEnvironment(): 'dev' | 'prod' | 'unknown' {
  if (PROD_MODE_ENV) return 'prod';
  if (DEV_MODE_ENV) return 'dev';
  return 'unknown';
}

function getDeviceType():
  | 'desktop-app'
  | 'desktop-web'
  | 'mobile-web'
  | 'mobile-app' {
  const platform = getPlatform();
  if (platform === 'ios' || platform === 'android') return 'mobile-app';
  if (platform === 'desktop') return 'desktop-app';
  return isTouchDevice() ? 'mobile-web' : 'desktop-web';
}

export type AnalyticsProvider = 'posthog' | 'umami';

const DEFAULT_ANALYTICS_PROVIDERS: AnalyticsProvider[] = ['posthog', 'umami'];

type EventName = AppEventNames | (string & {});

type TrackOptions = {
  posthog?: CaptureOptions;
};

type TrackFn = <E extends EventName>(
  event: E,
  data?: E extends keyof AppEvents ? AppEvents[E] : Record<string, unknown>,
  providersToSendTo?: AnalyticsProvider[],
  options?: TrackOptions
) => void;

type TeamGroupInfo = Pick<Team, 'id' | 'name' | 'enterprise'>;

interface UserIdentifyInfo {
  email: string;
  os: string;
  /** Person properties applied once (`$set_once`), not on the event. */
  setOnce: Record<string, string>;
}

const MERGED_EMAIL_KEY = 'macro_ph_merged_email:';

const readMergedEmail = (userId: string): string | null => {
  try {
    return localStorage.getItem(MERGED_EMAIL_KEY + userId);
  } catch {
    return null;
  }
};

const rememberMergedEmail = (userId: string, email: string) => {
  try {
    localStorage.setItem(MERGED_EMAIL_KEY + userId, email);
  } catch {
    // The merge was still sent. A repeat is safe; PostHog no-ops an id that
    // already belongs to this person.
  }
};

interface PageViewOptions {
  /** Override the page path (defaults to window.location.pathname) */
  path?: string;
  /** Override the page location/URL (defaults to window.location.href) */
  location?: string;
}

// Privacy filter lists block the upstream filename; the proxy maps this opaque alias back.
const POSTHOG_RECORDER_SCRIPT_NAME = 'posthog-recorder.js';
const POSTHOG_RECORDER_PROXY_SCRIPT_NAME = 'runtime.js';

function isPrivateCallPage() {
  const path = window.location.pathname + window.location.hash;
  return redactPrivatePageTokens(path) !== path;
}

// `reset()` clears flag person properties, so reapply after it.
function setFlagEnvironment(
  instance: Pick<PostHog, 'setPersonPropertiesForFlags'>
) {
  instance.setPersonPropertiesForFlags(
    // Local stack bundles say `local`, as local backends do.
    { [FLAG_ENVIRONMENT_PROPERTY]: LOCAL_ONLY ? 'local' : getEnvironment() },
    false
  );
}

const initializePosthog = (
  instance: PostHog,
  key: string,
  host: string,
  consent: AnalyticsConsent
) => {
  instance.init(key, {
    api_host: host,
    ui_host: host,
    defaults: '2026-01-30',
    // Scroll depth listens to every scroll in the app (capture phase) and
    // reads window geometry, forcing a layout per scroll. The app shell never
    // scrolls the window, so the depth it reports is always zero.
    disable_scroll_properties: true,
    // PostHog captures utm_* and click ids on its own. `signup_flow` is added
    // on the mobile-email desktop link so that path is its own campaign field.
    custom_campaign_params: ['signup_flow'],
    // With consent required, heatmaps follow their own yes and nothing is recorded.
    ...(CONSENT_REQUIRED
      ? { capture_heatmaps: consent.heatmaps, disable_session_recording: true }
      : {}),
    // Runs before the first `/flags` request.
    loaded: setFlagEnvironment,
    prepare_external_dependency_script: (script) => {
      const url = new URL(script.src);

      if (url.pathname === `/i/ph/static/${POSTHOG_RECORDER_SCRIPT_NAME}`) {
        url.pathname = `/i/ph/static/${POSTHOG_RECORDER_PROXY_SCRIPT_NAME}`;
        script.src = url.toString();
      }

      return script;
    },
    before_send: (cr) => {
      // Call URLs are bearer capabilities and meeting content must not replay.
      if (isPrivateCallPage()) return null;
      if (cr) {
        cr.properties = redactLinkTokenProperties(cr.properties);
        cr.properties.frontend_instance_id = frontendInstanceId;
        // `track` adds these; PostHog's own events ($exception, $autocapture,
        // $web_vitals, ...) skip it, so device filters would miss them.
        cr.properties[DEVICE_PROPERTY] ??= getDeviceType();
        cr.properties[ENVIRONMENT_PROPERTY] ??= getEnvironment();
        if (cr.$set) cr.$set = redactLinkTokenProperties(cr.$set);
        if (cr.$set_once) {
          cr.$set_once = redactLinkTokenProperties(cr.$set_once);
        }
        cr.properties.env = DEV_MODE_ENV
          ? 'DEV'
          : PROD_MODE_ENV
            ? 'PROD'
            : 'LOCAL';
      }

      if (cr?.event !== '$exception') return cr;

      if (isIgnorableException(cr.properties.$exception_list)) return null;

      if (isTauri()) {
        rewriteNativeFrameUrls(cr.properties.$exception_list, getWebOrigin());
      }

      return cr;
    },
  });
};

const tryInitialize = (callback: VoidFunction) => {
  try {
    callback();
  } catch (e) {
    console.error('[Analytics] Failed to initialize providers:', e);
  }
};

const createAnalytics = () => {
  const posthog = new PostHog();
  // Umami runs only with consent and the pseudonymous id; see `identify`.
  const umami = createUmamiProvider();
  let umamiId: string | undefined;
  let pendingAnalyticsId: string | undefined;
  /** Removes the friction listeners; set only while consent and the id hold. */
  let stopFriction: (() => void) | undefined;
  const endFriction = () => {
    stopFriction?.();
    stopFriction = undefined;
  };

  // Self-hosted static builds can preserve DEV for local backend routing.
  const disabled =
    import.meta.env.__VITE_COMMAND__ === 'serve' ||
    (import.meta.env.DEV === true && !CONSENT_REQUIRED);
  const posthogKey = import.meta.env.VITE_POSTHOG_API_KEY;
  const posthogHost = import.meta.env.VITE_POSTHOG_HOST?.trim();

  let consent: AnalyticsConsent = {
    statistik: !CONSENT_REQUIRED,
    heatmaps: false,
  };
  // Whether this page ever initialized PostHog, so a later yes opts back in
  // instead of initializing twice.
  let posthogInitialized = false;
  let providersRunning = false;

  /** No provider call of any kind while this is true. */
  const blocked = () => disabled || !consent.statistik;

  const initializeProviders = () => {
    if (blocked() || providersRunning) return;
    providersRunning = true;

    if (posthogInitialized) {
      tryInitialize(() => posthog.opt_in_capturing());
    } else if (posthogKey && posthogHost) {
      tryInitialize(() => {
        initializePosthog(posthog, posthogKey, posthogHost, consent);
        posthogInitialized = true;
      });
    }
    if (CONSENT_REQUIRED) {
      umami.arm();
      tryInitialize(() => umami.setHeatmaps(consent.heatmaps));

      // The identity effect can run before the consent effect. Only the
      // pseudonymous id is retained across that gap.
      const id = pendingAnalyticsId;
      pendingAnalyticsId = undefined;
      if (id !== undefined) identify(id, {});
    }
  };

  const stopProviders = () => {
    pendingAnalyticsId = undefined;
    if (!providersRunning) return;
    providersRunning = false;
    umamiId = undefined;
    endFriction();
    tryInitialize(() => umami.disarm());
    tryInitialize(() => {
      if (posthogInitialized) {
        posthog.opt_out_capturing();
        posthog.reset();
      }
    });
  };

  /**
   * Applies the person's consent. A no stops collection and resets analytics
   * identity; a yes starts collection. Without `VITE_ANALYTICS_CONSENT=required`
   * this does nothing.
   */
  const setConsent = (next: AnalyticsConsent) => {
    if (!CONSENT_REQUIRED) return;
    const previous = consent;
    consent = next;
    if (!next.statistik) {
      stopProviders();
      return;
    }
    if (!previous.statistik && next.statistik) {
      initializeProviders();
    } else if (previous.heatmaps !== next.heatmaps) {
      tryInitialize(() => umami.setHeatmaps(next.heatmaps));
    }
    if (previous.heatmaps !== next.heatmaps && posthogInitialized) {
      tryInitialize(() =>
        posthog.set_config({ capture_heatmaps: next.heatmaps })
      );
    }
  };

  const sendEvent = (
    provider: AnalyticsProvider,
    event: EventName,
    data?: Record<string, unknown>,
    options?: TrackOptions
  ) => {
    if (blocked() || isPrivateCallPage()) return;

    const enriched = {
      ...data,
      [DEVICE_PROPERTY]: getDeviceType(),
      [ENVIRONMENT_PROPERTY]: getEnvironment(),
    };

    try {
      match(provider)
        .with('posthog', () => {
          if (posthogInitialized) {
            posthog.capture(event, enriched, options?.posthog);
          }
        })
        .with('umami', () => {
          umami.track(event, enriched);
        })
        .exhaustive();
    } catch (e) {
      console.error(`[Analytics] Failed to send event to ${provider}:`, e);
    }
  };

  const track: TrackFn = (
    event: EventName,
    data?: Record<string, unknown>,
    providersToSendTo: AnalyticsProvider[] = DEFAULT_ANALYTICS_PROVIDERS,
    options?: TrackOptions
  ) => {
    for (const provider of providersToSendTo) {
      sendEvent(provider, event, data, options);
    }
  };

  /**
   * Mobile capture identifies PostHog as the normalized email. This app and
   * the create-user webhook use `macro|{email}`. `identify` only merges an
   * anonymous id into an identified one, and `alias` refuses an id that was
   * already passed to `identify`, so those two persons stay split.
   * `$merge_dangerously` is the merge PostHog applies; the event's distinct
   * id is the person that survives.
   *
   * The account id is preferred, matching server `sign_up`. When this browser
   * is already identified as the email (in-app capture), `identify(accountId)`
   * is dropped, so the account id is merged into that email person instead.
   */
  const linkMobileCapturePerson = (
    userId: string,
    email: string | null | undefined
  ) => {
    if (blocked() || !posthogInitialized) return;
    const normalized = normalizeAnalyticsEmail(email);
    if (!normalized || normalized === userId) return;
    if (readMergedEmail(userId) === normalized) return;

    try {
      const current = posthog.get_distinct_id();
      if (current === userId) {
        posthog.capture('$merge_dangerously', { alias: normalized });
        rememberMergedEmail(userId, normalized);
        return;
      }
      if (current === normalized) {
        posthog.capture('$merge_dangerously', { alias: userId });
        rememberMergedEmail(userId, normalized);
      }
    } catch (e) {
      console.error('[Analytics] Failed to link mobile capture:', e);
    }
  };

  const identify = (userID: string, info: Partial<UserIdentifyInfo>) => {
    // With consent required only the pseudonymous analytics id may identify
    // a person. An account id (`macro|<email>`) or an email would reach
    // Umami and PostHog in clear text, so refuse it.
    if (CONSENT_REQUIRED && /[@|]/.test(userID)) return;

    if (blocked()) {
      if (CONSENT_REQUIRED && !disabled) pendingAnalyticsId = userID;
      return;
    }

    // With consent required, `userID` is the pseudonymous analytics id.
    if (CONSENT_REQUIRED && umamiId !== userID) {
      if (umamiId !== undefined) tryInitialize(() => umami.disarm());
      endFriction();
      umamiId = userID;
      tryInitialize(() => {
        umami.arm();
        umami.start(userID);
        // Behaviour signals go to Umami only, never to PostHog.
        if (FRICTION_BUILT && umami.active()) {
          stopFriction = startFriction({
            emit: (data) => track('friction', data, ['umami']),
            page: currentRoutePattern,
            isPrivate: isPrivateCallPage,
          });
        }
      });
    }

    if (!posthogInitialized) return;

    const { setOnce, email: rawEmail, ...rest } = info;
    const email = normalizeAnalyticsEmail(rawEmail);
    const properties = {
      ...rest,
      ...(email ? { email } : {}),
    };

    try {
      if (setOnce && Object.keys(setOnce).length > 0) {
        posthog.identify(userID, properties, setOnce);
      } else {
        posthog.identify(userID, properties);
      }
      linkMobileCapturePerson(userID, email);
      // The desktop link's parameters are cookied before the identity-provider
      // redirect strips the query string. Apply them only after this identify
      // succeeds, then drop the cookie so a later account on this browser
      // cannot inherit the campaign.
      const attribution = mobileEmailPersonProperties();
      if (attribution) {
        posthog.setPersonProperties(attribution.set, attribution.once);
        clearMobileEmailAttribution();
      }
    } catch (e) {
      console.error('[Analytics] Failed to identify user:', e);
    }
  };

  const setPlanProperties = (licenseStatus: string | undefined) => {
    if (blocked() || !posthogInitialized) return;

    try {
      const properties = getPlanAnalyticsProperties(licenseStatus);

      posthog.setPersonProperties(properties.person);
      posthog.register(properties.event);
    } catch (e) {
      console.error('[Analytics] Failed to set plan properties:', e);
    }
  };

  // Person properties are per PostHog identity. Forget the last value on
  // reset so the next account is recorded even when the tag matches.
  let reportedInterfaceLanguage: Language | undefined;

  const setInterfaceLanguage = (language: Language) => {
    if (
      blocked() ||
      !posthogInitialized ||
      reportedInterfaceLanguage === language
    )
      return;

    try {
      posthog.setPersonProperties({ [INTERFACE_LANGUAGE_PROPERTY]: language });
      reportedInterfaceLanguage = language;
    } catch (e) {
      console.error('[Analytics] Failed to set interface language:', e);
    }
  };

  // `group` with properties captures a `$groupidentify` event, so only send
  // it when the team or its properties change, not on every team refetch.
  let syncedTeamGroupKey: string | undefined;

  const setTeamGroup = (team: TeamGroupInfo) => {
    if (blocked() || !posthogInitialized) return;

    const key = `${team.id}:${team.name}:${team.enterprise}`;
    if (syncedTeamGroupKey === key) return;

    try {
      posthog.group(TEAM_GROUP_TYPE, team.id, {
        name: team.name,
        enterprise: team.enterprise,
      });
      syncedTeamGroupKey = key;
    } catch (e) {
      console.error('[Analytics] Failed to set team group:', e);
    }
  };

  const clearTeamGroup = () => {
    if (blocked() || !posthogInitialized) return;

    syncedTeamGroupKey = undefined;
    try {
      // The group persists across reloads; clear it only when one is set,
      // since `resetGroups` also reloads feature flags.
      if (posthog.getGroups()[TEAM_GROUP_TYPE] === undefined) return;
      posthog.resetGroups();
    } catch (e) {
      console.error('[Analytics] Failed to clear team group:', e);
    }
  };

  const reset = () => {
    pendingAnalyticsId = undefined;
    if (blocked()) return;

    umamiId = undefined;
    endFriction();
    tryInitialize(() => umami.disarm());
    if (!posthogInitialized) return;

    try {
      // `posthog.reset()` clears the persisted groups.
      syncedTeamGroupKey = undefined;

      posthog.unregister(PLAN_TIER_AT_EVENT_PROPERTY);
      posthog.unregister(HAS_PAID_ACCESS_AT_EVENT_PROPERTY);
      reportedInterfaceLanguage = undefined;
      posthog.reset();
      setFlagEnvironment(posthog);
    } catch (e) {
      console.error('[Analytics] Failed to reset:', e);
    }
  };

  const pageView = (pageTitle: string, opts?: PageViewOptions) => {
    if (blocked()) return;

    if (isPrivateCallPage()) return;
    const pagePath = redactLinkTokens(opts?.path ?? window.location.pathname);
    const pageLocation = redactLinkTokens(
      opts?.location ?? window.location.href
    );
    const deviceType = getDeviceType();
    const environment = getEnvironment();

    try {
      umami.pageView();
      if (!posthogInitialized) return;

      posthog.capture('$pageview', {
        [DEVICE_PROPERTY]: deviceType,
        [ENVIRONMENT_PROPERTY]: environment,
        $current_url: pageLocation,
        $pathname: pagePath,
        $title: pageTitle,
      });
    } catch (e) {
      console.error('[Analytics] Failed to send page_view:', e);
    }
  };

  initializeProviders();

  return {
    posthog,
    initializeProviders,
    setConsent,
    track,
    identify,
    linkMobileCapturePerson,
    setPlanProperties,
    setInterfaceLanguage,
    setTeamGroup,
    clearTeamGroup,
    reset,
    pageView,
  };
};

export type AnalyticsInterface = {
  posthog: PostHog;
  /** Applies the person's analytics consent; see `VITE_ANALYTICS_CONSENT`. */
  setConsent: (consent: AnalyticsConsent) => void;
  track: TrackFn;
  identify: (userID: string, info: Partial<UserIdentifyInfo>) => void;
  linkMobileCapturePerson: (
    userId: string,
    email: string | null | undefined
  ) => void;
  setPlanProperties: (licenseStatus: string | undefined) => void;
  /** Records the interface language currently shown, for usage breakdowns. */
  setInterfaceLanguage: (language: Language) => void;
  /** Associates this user's events with their team (PostHog group analytics). */
  setTeamGroup: (team: TeamGroupInfo) => void;
  /** Detaches events from any team, e.g. after leaving it. */
  clearTeamGroup: () => void;
  reset: () => void;
  pageView: (pageTitle: string, opts?: PageViewOptions) => void;
};

/**
 * Singleton analytics instance for use in utility functions that cannot use hooks.
 *
 * @deprecated **Do not use in components.** Use `useAnalytics()` hook from
 * `@app/lib/analytics/analytics-context` instead. This singleton exists only for
 * standalone utility functions (e.g., upload.ts) that run outside Solid context.
 */
export const analytics = createAnalytics();
