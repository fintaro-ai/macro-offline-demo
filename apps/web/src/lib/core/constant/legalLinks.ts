/** Public legal pages supplied by the operator at build time. */
export const TERMS_URL =
  import.meta.env.VITE_TERMS_URL?.trim() || 'https://macro.com/terms';
export const PRIVACY_URL =
  import.meta.env.VITE_PRIVACY_URL?.trim() || 'https://macro.com/privacy/';
/** Legal notice (Impressum). Upstream has none, so without a value no link shows. */
export const IMPRINT_URL: string | undefined =
  import.meta.env.VITE_IMPRINT_URL?.trim() || undefined;

export const PRIVACY_CONTACT_EMAIL =
  import.meta.env.VITE_PRIVACY_CONTACT_EMAIL?.trim();
