import { DEMO_ORIGIN, DEMO_WS_ORIGIN } from './mode';

/**
 * Every service the app calls, on the demo origin with the gateway prefixes
 * the native fixture uses (`/auth`, `/dss`, …). `servers.ts` returns these in
 * demo builds; the in-page router dispatches on the first path segment.
 */
export const DEMO_SERVER_HOSTS = {
  'auth-service': `${DEMO_ORIGIN}/auth`,
  // Sign-out never navigates here in demo builds (logout.ts stays in the
  // app); the request it sends is answered by the auth handlers.
  'auth-logout': `${DEMO_ORIGIN}/auth/logout`,
  'pdf-service': `${DEMO_ORIGIN}/pdf-service`,
  'document-storage-service': `${DEMO_ORIGIN}/dss`,
  'websocket-service': `${DEMO_WS_ORIGIN}/websocket-service`,
  'cognition-service': `${DEMO_ORIGIN}/cognition`,
  'connection-gateway': `${DEMO_WS_ORIGIN}/connection-gateway`,
  'notification-service': `${DEMO_ORIGIN}/notification`,
  'static-file': `${DEMO_ORIGIN}/static-file`,
  'unfurl-service': `${DEMO_ORIGIN}/unfurl`,
  contacts: `${DEMO_ORIGIN}/contacts`,
  'email-service': `${DEMO_ORIGIN}/email`,
  'calendar-service': `${DEMO_ORIGIN}/calendar`,
  'image-proxy-service': `${DEMO_ORIGIN}/image-proxy`,
  'scheduled-action': `${DEMO_ORIGIN}/scheduled-action`,
  'agent-harness': `${DEMO_ORIGIN}/agent-harness`,
  preview: `${DEMO_ORIGIN}/preview`,
  'agent-git': `${DEMO_ORIGIN}/agent-git`,
  // The workspace shell's routes are answered by the DSS handlers
  // (`handlers/workspace`), so they keep the `/dss` prefix here.
  'workspace-gateway': `${DEMO_ORIGIN}/dss/workspace`,
} as const;

/** The sync service (document collaboration) on the demo origin. */
export const DEMO_SYNC_SERVICE_HOSTS = {
  worker: `${DEMO_ORIGIN}/sync`,
  ws: `${DEMO_WS_ORIGIN}/sync`,
} as const;
