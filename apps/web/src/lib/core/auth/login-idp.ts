/**
 * Marker for the self-hosted sign-in identity provider. The SSO request names
 * it by FusionAuth id (`idp_id`), not by name.
 */
export const LOGIN_IDP = 'login-idp';
/** FusionAuth id of the self-hosted sign-in identity provider, if configured. */
export const LOGIN_IDP_ID: string | undefined =
  import.meta.env.VITE_LOGIN_IDP_ID || undefined;
/** Button label for that provider; undefined when none is configured. */
export const LOGIN_IDP_LABEL: string | undefined = LOGIN_IDP_ID
  ? import.meta.env.VITE_LOGIN_IDP_LABEL || 'Continue with SSO'
  : undefined;
