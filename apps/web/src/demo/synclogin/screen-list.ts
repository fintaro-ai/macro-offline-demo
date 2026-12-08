/**
 * The SyncLogin screens the demo shows on their own, `#/demo-synclogin/<slug>`
 * (demo tools only). No imports: the route and the demo controls read it
 * without loading any screen.
 */
export const SYNCLOGIN_SCREENS = [
  'login-account',
  'login-passkey',
  'login-company',
  'login-consent',
  'settings-apps-access',
  'settings-devices',
  'settings-profile',
  'perm-timed-grant',
  'perm-history',
  'mobile-approval',
  'emergency-stop',
  'agent-activity-log',
  'no-access',
  'connectors',
  'connector-detail',
  'sessions',
  'connect',
  'agent-request',
  'privacy',
] as const;

export type SyncloginScreen = (typeof SYNCLOGIN_SCREENS)[number];

/** Whether a route parameter names one of the screens. */
export function isSyncloginScreen(
  value: string | undefined
): value is SyncloginScreen {
  return SYNCLOGIN_SCREENS.some((screen) => screen === value);
}

/** `#/demo-synclogin/<slug>`, or the index `#/demo-synclogin`. */
export function syncloginScreenHref(screen?: SyncloginScreen): string {
  return screen ? `#/demo-synclogin/${screen}` : '#/demo-synclogin';
}
