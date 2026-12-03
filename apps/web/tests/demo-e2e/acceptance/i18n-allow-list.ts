/**
 * English text that may show on German pages, one entry per case with the
 * reason it stays. `match` is the whole text (after whitespace is collapsed)
 * or a pattern for it. Keep it short: a new entry needs a reason that would
 * convince a German-speaking visitor.
 */
export type AllowListEntry = { match: string | RegExp; reason: string };

export const I18N_ALLOW_LIST: AllowListEntry[] = [];
