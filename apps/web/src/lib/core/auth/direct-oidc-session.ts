/** The test gateway opts a browser into the parallel direct-OIDC routes. */
const DIRECT_OIDC_TEST_ORIGIN = 'https://macro-test.servas.ai';
const DIRECT_OIDC_COOKIE = 'macro-auth-next';

export const DIRECT_OIDC_BROWSER_MESSAGE =
  'This sign-in requires a browser with Web Locks support. Update your browser and try again.';

/** This readable hint selects routing only; it never establishes a session. */
export function usesDirectOidcSession(
  origin = globalThis.location?.origin,
  cookies = globalThis.document?.cookie ?? ''
): boolean {
  if (origin !== DIRECT_OIDC_TEST_ORIGIN) return false;
  const markers = cookies
    .split(';')
    .map((cookie) => cookie.trim().split('='))
    .filter(([name]) => name === DIRECT_OIDC_COOKIE);
  return (
    markers.length === 1 && markers[0]?.length === 2 && markers[0][1] === '1'
  );
}

export function directOidcLogoutUrl(): string | undefined {
  if (!usesDirectOidcSession()) return undefined;
  return new URL('/auth/logout', globalThis.location.origin).toString();
}

export function canCoordinateSessionRefresh(): boolean {
  return typeof globalThis.navigator?.locks?.request === 'function';
}

/** Non-secret browser metadata; neither field grants application access. */
export function directOidcSessionState(
  cookies = globalThis.document?.cookie ?? ''
) {
  const entries = cookies.split(';').map((cookie) => cookie.trim().split('='));
  const epochs = entries.filter(
    ([name]) => name === '__Host-macro_session_epoch'
  );
  const value =
    epochs.length === 1 && epochs[0]?.length === 2 ? epochs[0][1] : undefined;
  const epoch =
    value && /^[A-Za-z0-9_-]{16,128}$/.test(value) ? value : undefined;
  const ending = entries.some(
    ([name]) => name === '__Host-macro_session_ending'
  );
  return { epoch, ending };
}

/** Called only after the refresh lock drains; the server clears ending on login. */
export function markDirectOidcSessionEnding() {
  const suffix = '; path=/; Secure; SameSite=Lax; max-age=2592000';
  document.cookie = `__Host-macro_session_epoch=${crypto.randomUUID()}${suffix}`;
  document.cookie = `__Host-macro_session_ending=1${suffix}`;
}
