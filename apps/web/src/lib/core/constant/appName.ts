/** Product label for self-hosted builds. Native and agent identities stay stable. */
export const DEFAULT_APP_NAME = 'Macro';
export const APP_NAME =
  import.meta.env?.VITE_APP_NAME?.trim() || DEFAULT_APP_NAME;

export const MACRO_EMAIL_SIGNATURE = `-- Sent with ${APP_NAME}`;
