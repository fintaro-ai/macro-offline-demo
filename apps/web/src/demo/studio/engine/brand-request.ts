/**
 * `?demo-brand=<kit id>` in a link: the Branding Studio kit the demo opens
 * in, e.g. `kira`, `fintaro-workspace`, or `macro` for Original Macro. The
 * installer reads it after the boot wipe; the studio's store applies it once
 * its kits have loaded (`takeBrandRequest`) and keeps it like a kit picked by
 * hand. The parameter stays: the address names the applied kit
 * (`../../url-state/`), and the kit already applied is not applied again.
 * An unknown id changes nothing.
 */
import { DEMO_STORAGE_PREFIX } from '../../store/meta';
import { notifyUrlState } from '../../url-state/notify';
import { ORIGINAL_BRAND_WORDS } from '../../url-state/params';
import { ORIGINAL_KIT_ID } from './original';
import { readBootSnapshot, writeBootSnapshot } from './persistence';

export const DEMO_BRAND_PARAM = 'demo-brand';

const REQUEST_KEY = `${DEMO_STORAGE_PREFIX}brand-request`;

/** Short names a link may use for Original Macro. */
const ORIGINAL_ALIASES = new Set(ORIGINAL_BRAND_WORDS);

/** The kit id a link's value names, or undefined for an unusable value. */
export function brandRequestId(value: string | null): string | undefined {
  const id = value?.trim().toLowerCase();
  if (!id || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) return undefined;
  return ORIGINAL_ALIASES.has(id) ? ORIGINAL_KIT_ID : id;
}

/**
 * Records the link's kit. Original Macro also goes into the boot snapshot at
 * once, so this very boot paints no other brand.
 */
export function applyBrandBootParam(): void {
  const params = new URLSearchParams(location.search);
  if (!params.has(DEMO_BRAND_PARAM)) return;
  const id = brandRequestId(params.get(DEMO_BRAND_PARAM));
  if (!id) return;
  try {
    localStorage.setItem(REQUEST_KEY, id);
    if (id === ORIGINAL_KIT_ID && readBootSnapshot()?.kind !== 'original') {
      writeBootSnapshot({ kind: 'original', kitId: ORIGINAL_KIT_ID });
    }
  } catch {
    // Without storage the demo keeps the kit it had.
  }
}

/**
 * The kit a link asked for and the studio has not applied yet, without
 * forgetting it: what this boot opens with before the studio's store loads.
 */
export function peekBrandRequest(): string | undefined {
  try {
    return localStorage.getItem(REQUEST_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Reads and forgets the kit a link asked for. */
export function takeBrandRequest(): string | undefined {
  try {
    const id = localStorage.getItem(REQUEST_KEY) ?? undefined;
    localStorage.removeItem(REQUEST_KEY);
    if (id !== undefined) notifyUrlState();
    return id;
  } catch {
    return undefined;
  }
}
