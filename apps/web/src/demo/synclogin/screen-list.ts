/**
 * The SyncLogin screens the demo shows on their own, `#/demo-synclogin/<slug>`
 * (demo tools only). No imports: the route and the demo controls read it
 * without loading any screen.
 */
export const SYNCLOGIN_SCREENS = [
  'requests',
  'approve',
  'login-account',
  'login-passkey',
  'login-company',
  'login-consent',
  'settings-apps-access',
  'settings-devices',
  'settings-profile',
  'perm-timed-grant',
  'perm-history',
  'emergency-stop',
  'agent-activity-log',
  'no-access',
  'connectors',
  'connector-detail',
  'sessions',
  'connect',
  'agent-request',
  'privacy',
  'connectors-loading',
  'connectors-error',
  'connectors-empty',
  'connectors-search-empty',
  'connectors-menu',
  'connector-add-custom',
  'connector-rename',
  'connector-disabled',
  'connector-reauth',
  'connector-disconnect',
  'connector-settings',
  'connector-org-setup',
  'connect-start',
  'connect-browser',
  'connect-browser-failed',
  'connect-waiting',
  'connect-success',
  'connect-failed',
  'connect-cancelled',
  'connect-timeout',
  'connect-from-chat',
  'import',
  'import-running',
  'import-done',
  'import-failed',
  'import-in-chat',
  'import-card',
  'session-detail',
  'session-ended',
  'agent-request-granted',
  'agent-request-denied',
  'agent-request-expired',
  'privacy-export',
  'privacy-processor',
  'privacy-protocol',
  'privacy-delete-entry',
  'integrations-sync',
  'connectors-no-access',
] as const;

export type SyncloginScreen = (typeof SYNCLOGIN_SCREENS)[number];

/** Whether a route parameter names one of the screens. */
export function isSyncloginScreen(
  value: string | undefined
): value is SyncloginScreen {
  return SYNCLOGIN_SCREENS.some((screen) => screen === value);
}

/** One request's page, `#/demo-synclogin/approve/<id>`. */
export function syncloginRequestHref(requestId: string): string {
  return `${syncloginScreenHref('approve')}/${requestId}`;
}

/** `#/demo-synclogin/<slug>`, or the index `#/demo-synclogin`. */
export function syncloginScreenHref(screen?: SyncloginScreen): string {
  return screen ? `#/demo-synclogin/${screen}` : '#/demo-synclogin';
}
