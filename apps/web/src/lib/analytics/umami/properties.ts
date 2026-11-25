/**
 * Which event properties may leave the app for Umami. Everything else is
 * dropped: usage statistics carry no search text, titles, names, content or
 * IDs. Pure; no storage, no network.
 */

/** Longest event name Umami keeps. */
export const UMAMI_MAX_EVENT_NAME = 50;
/** Most properties Umami accepts on one event. */
export const UMAMI_MAX_PROPERTIES = 50;

/** Property keys that carry a choice from a closed set, a count or a flag. */
const ALLOWED_PROPERTY_KEYS: ReadonlySet<string> = new Set([
  'action',
  'activeMode',
  'allow_domain_join',
  'attendees',
  'catalogKey',
  'conference',
  'connector',
  'connectors_connected',
  'destination',
  'download',
  'edited',
  'enabled',
  'entityType',
  'entry_step',
  'fallback',
  'fileType',
  'from',
  'index',
  'kind',
  'linkShare',
  'macroCall',
  'matchType',
  'method',
  'notificationType',
  'outcome',
  'placement',
  'plan',
  'position',
  'preferredMode',
  'reason',
  'recordType',
  'recurring',
  'resultCount',
  'rows',
  'scope',
  'shareMethod',
  'signup_method',
  'slot',
  'sort',
  'source',
  'state',
  'status',
  'step',
  'surface',
  'targetKind',
  'trigger',
  'triggerType',
  'type',
  'viewCount',
  'device',
  'environment',
]);

/** A short lowercase token: `md`, `mobile_dock`, `sign-up`, `ai.chat`. */
const TOKEN = /^[a-z][a-z0-9_.:-]{0,39}$/i;
/** Values: lowercase-first, so capitalized words (names, titles) never pass. */
const VALUE_TOKEN = /^[a-z][A-Za-z0-9_.:-]{0,39}$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** Long hex, base32 or base64 runs: ULIDs, hashes, tokens, short ids. */
const OPAQUE_RUN = /[0-9a-z]{16,}/i;
const HAS_DIGIT_RUN = /\d{5,}/;

/** Whether a string looks like a label from a closed set, not free text or an ID. */
export function isSafeToken(value: string): boolean {
  if (!TOKEN.test(value)) return false;
  if (value.includes('@')) return false;
  if (UUID.test(value) || OPAQUE_RUN.test(value) || HAS_DIGIT_RUN.test(value)) {
    return false;
  }
  return true;
}

function isSafeValue(value: unknown): value is string | number | boolean {
  if (typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  return (
    typeof value === 'string' && VALUE_TOKEN.test(value) && isSafeToken(value)
  );
}

/** The event name Umami receives: a safe token, cut to Umami's limit. */
export function umamiEventName(event: string): string | undefined {
  return isSafeToken(event) ? event.slice(0, UMAMI_MAX_EVENT_NAME) : undefined;
}

/** Keeps only allowlisted keys with token, number or boolean values. */
export function allowedProperties(
  data: Record<string, unknown> | undefined
): Record<string, string | number | boolean> {
  const kept: Record<string, string | number | boolean> = {};
  if (!data) return kept;
  for (const [key, value] of Object.entries(data)) {
    if (Object.keys(kept).length >= UMAMI_MAX_PROPERTIES) break;
    if (!ALLOWED_PROPERTY_KEYS.has(key)) continue;
    if (isSafeValue(value)) kept[key] = value;
  }
  return kept;
}
