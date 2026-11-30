/**
 * A self-hosted build signs everyone in through one identity provider
 * (`VITE_SSO_IDP_NAME`). Its sign-in screen then offers only that provider:
 * the Google, Apple and email options do not exist on such a deployment.
 *
 * Returns the button label, or undefined for the hosted multi-provider build.
 */
export function selfHostedSsoLabel(
  env: {
    VITE_SSO_IDP_NAME?: string;
    VITE_SSO_LOGIN_LABEL?: string;
  } = import.meta.env
): string | undefined {
  const idp = env.VITE_SSO_IDP_NAME?.trim();
  if (!idp) return undefined;
  return env.VITE_SSO_LOGIN_LABEL?.trim() || `Continue with ${idp}`;
}
