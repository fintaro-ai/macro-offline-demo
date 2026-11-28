/** Public legal pages supplied by the operator at build time. */
export const TERMS_URL =
  import.meta.env.VITE_TERMS_URL?.trim() || 'https://macro.com/terms';
export const PRIVACY_URL =
  import.meta.env.VITE_PRIVACY_URL?.trim() || 'https://macro.com/privacy/';

export const PRIVACY_CONTACT_EMAIL =
  import.meta.env.VITE_PRIVACY_CONTACT_EMAIL?.trim();
