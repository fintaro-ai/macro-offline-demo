/**
 * The presenter's choice of what this demo shows: where it is stored, how a
 * prepared link carries it, and what a page boots with. No app imports and
 * no reactivity: `../flags.ts` and the installer read it before the app runs.
 *
 * Storage (`localStorage`, kept by starts and locale switches):
 * - `macro-demo:settings`: the choice. Cleared by `?demo-reset` and by every
 *   demo reset.
 * - `macro-demo:settings-sets`: the presenter's saved sets. Kept by resets.
 *
 * URL parameters, read before the hash and kept in sync with the choice
 * (`../url-state/`): `?demo-preset=<id>` starts from a preset,
 * `?demo-hide=<id,id>` hides more parts and `?demo-show=<id,id>` shows parts
 * again. Parameters that name the stored parts change nothing.
 */
import { expandSearch } from '../url-state/code';
import { encode, formatPairs, type UrlChoice } from '../url-state/params';
import {
  DEMO_PARTS,
  isDemoPartId,
  partIdOf,
  partNeedsReload,
  partShownIn,
  shownIn,
  withPartShown,
} from './parts';
import {
  DEMO_PRESETS,
  demoPreset,
  normalizeHidden,
  ORIGINAL_PRESET_ID,
  sameHidden,
} from './presets';

export const DEMO_SETTINGS_STORAGE_KEY = 'macro-demo:settings';
export const DEMO_SETTINGS_SETS_KEY = 'macro-demo:settings-sets';

export const DEMO_PRESET_PARAM = 'demo-preset';
export const DEMO_HIDE_PARAM = 'demo-hide';
export const DEMO_SHOW_PARAM = 'demo-show';
/** Owned by `../lifecycle.ts`; a reset also clears the choice. */
const DEMO_RESET_PARAM = 'demo-reset';
/** Owned by `../ui/visibility.ts`: hides the demo controls. */
const DEMO_CLEAN_PARAM = 'demo-clean';

const STORAGE_VERSION = 1;

/**
 * Who made the choice: nobody (`default`), the presenter by hand or through
 * a link (`manual`), or an applied Branding Studio kit (`kit`). A kit never
 * replaces a manual choice.
 */
export type DemoChoiceOrigin = 'default' | 'manual' | 'kit';

export type DemoChoice = {
  /**
   * Part ids switched away from their default: hidden for the parts shown by
   * default, on for the opt-in ones (`partShownIn`).
   */
  hidden: readonly string[];
  /** The preset or saved set applied last, while the choice still equals it. */
  preset?: string;
  origin: DemoChoiceOrigin;
  /** The Branding Studio kit whose own choice was considered last. */
  kit?: string;
};

/** A set the presenter saved under a name. */
export type DemoCustomSet = {
  id: string;
  name: string;
  hidden: readonly string[];
};

export const ORIGINAL_CHOICE: DemoChoice = {
  hidden: [],
  preset: ORIGINAL_PRESET_ID,
  origin: 'default',
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Read inside each `try`: a page without storage throws on the access. */
const browserStorage = (storage?: StorageLike): StorageLike =>
  storage ?? localStorage;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function isOrigin(value: unknown): value is DemoChoiceOrigin {
  return value === 'default' || value === 'manual' || value === 'kit';
}

/** A stored choice, or the original when it is missing or unreadable. */
export function parseChoice(raw: string | null): DemoChoice {
  if (!raw) return ORIGINAL_CHOICE;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.v !== STORAGE_VERSION) return ORIGINAL_CHOICE;
    return {
      hidden: normalizeHidden(stringList(value.hidden)),
      preset: typeof value.preset === 'string' ? value.preset : undefined,
      origin: isOrigin(value.origin) ? value.origin : 'manual',
      kit: typeof value.kit === 'string' ? value.kit : undefined,
    };
  } catch {
    return ORIGINAL_CHOICE;
  }
}

export function readChoice(storage?: StorageLike): DemoChoice {
  try {
    return parseChoice(
      browserStorage(storage).getItem(DEMO_SETTINGS_STORAGE_KEY)
    );
  } catch {
    return ORIGINAL_CHOICE;
  }
}

export function writeChoice(choice: DemoChoice, storage?: StorageLike): void {
  try {
    browserStorage(storage).setItem(
      DEMO_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        v: STORAGE_VERSION,
        hidden: normalizeHidden(choice.hidden),
        preset: choice.preset,
        origin: choice.origin,
        kit: choice.kit,
      })
    );
  } catch {
    // Without storage the choice lasts until the page reloads.
  }
}

export function clearChoice(storage?: StorageLike): void {
  try {
    browserStorage(storage).removeItem(DEMO_SETTINGS_STORAGE_KEY);
  } catch {
    // Nothing stored, nothing to clear.
  }
}

export function parseCustomSets(raw: string | null): DemoCustomSet[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.v !== STORAGE_VERSION) return [];
    if (!Array.isArray(value.sets)) return [];
    return value.sets.flatMap((entry: unknown) => {
      if (!isRecord(entry)) return [];
      const { id, name } = entry;
      if (typeof id !== 'string' || typeof name !== 'string') return [];
      if (!id || !name.trim() || demoPreset(id)) return [];
      return [
        {
          id,
          name: name.trim(),
          hidden: normalizeHidden(stringList(entry.hidden)),
        },
      ];
    });
  } catch {
    return [];
  }
}

export function readCustomSets(storage?: StorageLike): DemoCustomSet[] {
  try {
    return parseCustomSets(
      browserStorage(storage).getItem(DEMO_SETTINGS_SETS_KEY)
    );
  } catch {
    return [];
  }
}

export function writeCustomSets(
  sets: readonly DemoCustomSet[],
  storage?: StorageLike
): void {
  try {
    browserStorage(storage).setItem(
      DEMO_SETTINGS_SETS_KEY,
      JSON.stringify({ v: STORAGE_VERSION, sets })
    );
  } catch {
    // Without storage the sets last until the page reloads.
  }
}

/** What the hidden parts of a preset or a saved set are, by id. */
export function hiddenOf(
  presetId: string,
  sets: readonly DemoCustomSet[]
): readonly string[] | undefined {
  return (
    demoPreset(presetId)?.hidden ??
    sets.find((set) => set.id === presetId)?.hidden
  );
}

/**
 * The preset or saved set a list of hidden parts equals: the remembered one
 * when it still fits, else the first that does.
 */
export function matchingPreset(
  hidden: readonly string[],
  sets: readonly DemoCustomSet[],
  remembered?: string
): string | undefined {
  const fits = (id: string) => {
    const candidate = hiddenOf(id, sets);
    return candidate !== undefined && sameHidden(candidate, hidden);
  };
  if (remembered && fits(remembered)) return remembered;
  return [...DEMO_PRESETS, ...sets].find((entry) => fits(entry.id))?.id;
}

/** A choice the presenter made by hand: `hidden`, named when a preset fits. */
export function manualChoice(
  previous: DemoChoice,
  hidden: readonly string[],
  sets: readonly DemoCustomSet[],
  preset?: string
): DemoChoice {
  const normalized = normalizeHidden(hidden);
  return {
    hidden: normalized,
    preset: matchingPreset(normalized, sets, preset ?? previous.preset),
    origin: 'manual',
    kit: previous.kit,
  };
}

export type ChoiceParams = {
  reset: boolean;
  preset?: string;
  hide: readonly string[];
  show: readonly string[];
};

function idList(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((id) => partIdOf(id.trim()))
    .filter(isDemoPartId);
}

/** The choice a URL's query carries, or undefined when it carries none. */
export function readChoiceParams(search: string): ChoiceParams | undefined {
  const params = new URLSearchParams(search);
  const preset = params.get(DEMO_PRESET_PARAM)?.trim() || undefined;
  const hide = idList(params.get(DEMO_HIDE_PARAM));
  const show = idList(params.get(DEMO_SHOW_PARAM));
  const reset = params.has(DEMO_RESET_PARAM);
  const carries =
    reset ||
    params.has(DEMO_PRESET_PARAM) ||
    params.has(DEMO_HIDE_PARAM) ||
    params.has(DEMO_SHOW_PARAM);
  return carries ? { reset, preset, hide, show } : undefined;
}

/**
 * The stored choice with a link's parameters applied: a reset starts from
 * the original, a known preset replaces the hidden parts, then `hide` adds
 * and `show` removes. An unknown preset is ignored.
 */
export function applyChoiceParams(
  stored: DemoChoice,
  params: ChoiceParams,
  sets: readonly DemoCustomSet[]
): DemoChoice {
  const start = params.reset ? ORIGINAL_CHOICE : stored;
  const fromPreset = params.preset ? hiddenOf(params.preset, sets) : undefined;
  const changes =
    fromPreset !== undefined ||
    params.hide.length > 0 ||
    params.show.length > 0;
  if (!changes) return start;

  let hidden: readonly string[] = fromPreset ?? start.hidden;
  for (const id of params.hide) hidden = withPartShown(hidden, id, false);
  for (const id of params.show) hidden = withPartShown(hidden, id, true);
  return manualChoice(
    start,
    hidden,
    sets,
    fromPreset !== undefined ? params.preset : undefined
  );
}

/**
 * The choice as a link and the address write it: a built-in preset (the
 * remembered one, else one with the same parts, else the original) and, per
 * part, what differs from it. A saved set is local, so it never travels by
 * id: its parts do.
 */
export function choiceParams(choice: DemoChoice): UrlChoice {
  const base =
    (choice.preset ? demoPreset(choice.preset) : undefined) ??
    DEMO_PRESETS.find((preset) => sameHidden(preset.hidden, choice.hidden)) ??
    demoPreset(ORIGINAL_PRESET_ID);
  const baseHidden = base?.hidden ?? [];
  const hidden = normalizeHidden(choice.hidden);
  // Per part, what differs from the base: an opt-in part that is on is
  // written as `show`, like a part the base hides.
  const differs = DEMO_PARTS.filter(
    (part) => partShownIn(hidden, part.id) !== partShownIn(baseHidden, part.id)
  );
  return {
    preset: base?.id ?? ORIGINAL_PRESET_ID,
    hide: normalizeHidden(
      differs
        .filter((part) => !partShownIn(hidden, part.id))
        .map((part) => part.id)
    ),
    show: normalizeHidden(
      differs
        .filter((part) => partShownIn(hidden, part.id))
        .map((part) => part.id)
    ),
  };
}

/**
 * The link that opens this demo with the choice, for a visitor: the page
 * without its hash and other parameters, the choice, and no demo controls.
 * It names a built-in preset and only what differs from it.
 */
export function choiceLink(href: string, choice: DemoChoice): string {
  const url = new URL(href);
  url.hash = '';
  url.search = '';
  const query = [
    formatPairs(encode.choice(choiceParams(choice))),
    DEMO_CLEAN_PARAM,
  ].join('&');
  return `${url.href}?${query}`;
}

/** What a Branding Studio kit says about the demo it dresses (`BrandKit.demo`). */
export type KitDemoChoice = {
  /** A built-in preset id. */
  preset?: string;
  /** Parts the kit hides on top of its preset. */
  hide?: readonly string[];
  /** Parts the kit shows although its preset hides them. */
  show?: readonly string[];
};

/**
 * The choice after a kit was applied. A manual choice stays; a kit with its
 * own choice applies it; a kit without one takes back what a kit applied.
 */
export function kitChoice(
  current: DemoChoice,
  kit: { id: string; demo?: KitDemoChoice },
  sets: readonly DemoCustomSet[]
): DemoChoice {
  if (current.kit === kit.id) return current;
  if (current.origin === 'manual') return { ...current, kit: kit.id };
  if (!kit.demo) {
    return current.origin === 'kit'
      ? { ...ORIGINAL_CHOICE, kit: kit.id }
      : { ...current, kit: kit.id };
  }
  const preset = kit.demo.preset ? demoPreset(kit.demo.preset) : undefined;
  let hidden: readonly string[] = preset?.hidden ?? [];
  for (const id of kit.demo.hide ?? [])
    hidden = withPartShown(hidden, id, false);
  for (const id of kit.demo.show ?? [])
    hidden = withPartShown(hidden, id, true);
  const normalized = normalizeHidden(hidden);
  return {
    hidden: normalized,
    preset: matchingPreset(normalized, sets, preset?.id),
    origin: 'kit',
    kit: kit.id,
  };
}

/**
 * The parts a kit opens with when nobody chose by hand (Original Macro and
 * a kit without its own choice: none hidden). The address leaves out a
 * choice equal to it.
 */
export function kitDefaultHidden(
  kit: { id: string; demo?: KitDemoChoice } | undefined
): readonly string[] {
  if (!kit) return ORIGINAL_CHOICE.hidden;
  return kitChoice({ ...ORIGINAL_CHOICE }, kit, []).hidden;
}

/** What a page with this query and storage boots with. */
export function computeBootChoice(
  search: string,
  storage?: StorageLike
): DemoChoice {
  const stored = readChoice(storage);
  const params = readChoiceParams(search);
  if (!params) return stored;
  const next = applyChoiceParams(stored, params, readCustomSets(storage));
  // The address carries the choice on every load: the same parts keep the
  // stored choice, and with it who made it (a kit's choice stays the kit's).
  if (!params.reset && sameHidden(next.hidden, stored.hidden)) return stored;
  return next;
}

let boot: DemoChoice | undefined;

/**
 * This page's choice at boot: storage plus the URL's parameters. Computed
 * once, by whoever asks first (a feature flag, the installer).
 */
export function bootChoice(): DemoChoice {
  if (boot) return boot;
  try {
    // A feature flag may ask before the installer expands a state code
    // (`?s=`, `../url-state/boot.ts`): read the code's parts too.
    boot = computeBootChoice(expandSearch(location.search).search);
  } catch {
    boot = ORIGINAL_CHOICE;
  }
  return boot;
}

function sameChoice(a: DemoChoice, b: DemoChoice): boolean {
  return (
    sameHidden(a.hidden, b.hidden) &&
    a.preset === b.preset &&
    a.origin === b.origin &&
    a.kit === b.kit
  );
}

/**
 * Stores what the URL asked for, when it differs from what is stored. The
 * parameters stay in the address, which the URL sync keeps equal to the
 * choice (`../url-state/sync.ts`). The installer calls it before the
 * lifecycle removes `?demo-reset`.
 */
export function applySettingsBootParams(): void {
  const params = readChoiceParams(location.search);
  if (!params) return;
  const choice = bootChoice();
  if (sameChoice(choice, readChoice())) return;
  if (choice === ORIGINAL_CHOICE) clearChoice();
  else writeChoice(choice);
}

/** Flags the boot choice's hidden parts turn off, for `../flags.ts`. */
export function bootHidesFlag(name: string | undefined): boolean {
  if (!name) return false;
  return !shownIn(bootChoice().hidden, 'flags', name);
}

/**
 * Whether a part decided once per page shows on this page (the live agent):
 * what the page booted with, not the current choice, which reloads first.
 */
export function bootShows(partId: string): boolean {
  return partShownIn(bootChoice().hidden, partId);
}

/** The hidden parts decided at boot: a change among them needs a reload. */
export function reloadParts(hidden: readonly string[]): string[] {
  return DEMO_PARTS.flatMap((part) =>
    partNeedsReload(part) && hidden.includes(part.id) ? [part.id] : []
  );
}
