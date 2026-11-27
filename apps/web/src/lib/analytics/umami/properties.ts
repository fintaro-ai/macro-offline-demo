/**
 * Which event properties may leave the app for Umami. Everything else is
 * dropped: usage statistics carry no search text, titles, names, content or
 * IDs. Pure; no storage, no network.
 */

import { FRICTION_FIELDS, FRICTION_KINDS } from '../friction';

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
  'count',
  'entry_step',
  'field',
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
  'page',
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
  'target',
  'targetKind',
  'trigger',
  'triggerType',
  'type',
  'viewCount',
  'device',
  'environment',
]);

/**
 * Closed value sets for keys whose values come from user-controlled text, such
 * as a file name. A value outside the set is dropped; spelling never decides.
 */
export const UPLOAD_FILE_TYPES: ReadonlySet<string> = new Set([
  'unknown',
  'zip',
  'pdf',
  'docx',
  'doc',
  'pptx',
  'ppt',
  'xlsx',
  'xls',
  'csv',
  'tsv',
  'txt',
  'md',
  'rtf',
  'json',
  'xml',
  'html',
  'yaml',
  'yml',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'svg',
  'webp',
  'heic',
  'bmp',
  'tiff',
  'psd',
  'psb',
  'fig',
  'canvas',
  'ai',
  'mp4',
  'mov',
  'webm',
  'mkv',
  'avi',
  'wmv',
  'mpg',
  'mpeg',
  'm4v',
  'flv',
  'f4v',
  'threegp',
  'mp3',
  'wav',
  'm4a',
  'ogg',
  'js',
  'ts',
  'tsx',
  'jsx',
  'py',
  'rs',
  'go',
  'java',
  'c',
  'cpp',
  'h',
  'css',
  'sh',
  'sql',
  'toml',
  'eml',
  'ics',
]);

const VALUE_SETS: Readonly<Record<string, ReadonlySet<string>>> = {
  fileType: UPLOAD_FILE_TYPES,
  field: FRICTION_FIELDS,
};

/** Value sets that apply to one event only; other events keep their own `kind`. */
const EVENT_VALUE_SETS: Readonly<
  Record<string, Readonly<Record<string, ReadonlySet<string>>>>
> = {
  friction: { kind: FRICTION_KINDS },
};

/** A route pattern (`/channel/:id`, `/(other)`): static segments, no IDs. */
const SCREEN_ID = /^\/[A-Za-z0-9_:/().*-]{0,79}$/;

/** Whether a string is a screen id from the route table, not a URL with IDs. */
export function isScreenId(value: string): boolean {
  return SCREEN_ID.test(value) && !UUID.test(value) && !OPAQUE_RUN.test(value);
}

/** The upload file type Umami may receive: a known type, else `unknown`. */
export function analyticsFileType(value: string | undefined): string {
  const lower = value?.toLowerCase() ?? '';
  return UPLOAD_FILE_TYPES.has(lower) ? lower : 'unknown';
}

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
  data: Record<string, unknown> | undefined,
  event?: string
): Record<string, string | number | boolean> {
  const kept: Record<string, string | number | boolean> = {};
  if (!data) return kept;
  for (const [key, value] of Object.entries(data)) {
    if (Object.keys(kept).length >= UMAMI_MAX_PROPERTIES) break;
    if (!ALLOWED_PROPERTY_KEYS.has(key)) continue;
    if (key === 'page') {
      if (typeof value === 'string' && isScreenId(value)) kept[key] = value;
      continue;
    }
    const closedSet =
      (event ? EVENT_VALUE_SETS[event]?.[key] : undefined) ?? VALUE_SETS[key];
    if (closedSet && !(typeof value === 'string' && closedSet.has(value))) {
      continue;
    }
    if (isSafeValue(value)) kept[key] = value;
  }
  return kept;
}
