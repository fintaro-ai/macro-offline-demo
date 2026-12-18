import { deepEqual } from '@core/util/compareUtils';
import { debounce } from '@core/util/debounce';
import { fireAndForget } from '@core/util/fireAndForget';
import { err, ok, type Result, ResultAsync } from 'neverthrow';
import {
  createComponent,
  createContext,
  createMemo,
  createSignal,
  type JSX,
  onCleanup,
  onMount,
  useContext,
} from 'solid-js';
import { createStore, produce, unwrap } from 'solid-js/store';
import { sameKitContent, takeCarriedKit } from '../../url-state/carry';
import { isOriginalKit } from './app-theme';
import {
  applyBrandKit,
  registerKitThemes,
  syncBrandThemes,
  unregisterKitThemes,
} from './apply';
import { takeBrandRequest } from './brand-request';
import { frameKit, STUDIO_DRAFTS_KEY } from './draft';
import { brandJson } from './export';
import { followPickedKitAppearance } from './kit-appearance';
import { offerPickedKitLanguage } from './kit-language';
import { ORIGINAL_KIT_ID, originalMacroKit } from './original';
import {
  BOOT_SNAPSHOT_KEY,
  type BrandStorage,
  openBrandStorage,
  readBootSnapshot,
} from './persistence';
import { type KitParseError, parseKitJson, readKit } from './schema';
import type { BrandKit, UploadedFont } from './types';

export type BrandStudioState = {
  /** `ready` once the bundled presets and the saved state have loaded. */
  status: 'loading' | 'ready';
  /** Where the state is saved; `memory` lasts only this page. */
  storage: BrandStorage['kind'] | 'none';
  activeKitId: string;
  /** Custom kits and edited presets, by id. */
  custom: Record<string, BrandKit>;
  fonts: Record<string, UploadedFont>;
};

export type FontUploadError =
  | { kind: 'too-large'; maxBytes: number }
  | { kind: 'unsupported-format' }
  | { kind: 'invalid-font' };

export type BrandStudio = {
  readonly state: BrandStudioState;
  /** Bundled kits as bundled, Original Macro first. */
  presets(): readonly BrandKit[];
  /** Every kit: presets (with their edits) in bundle order, then custom kits by creation. */
  kits(): readonly BrandKit[];
  kit(id: string): BrandKit | undefined;
  /** The applied kit; while loading, the one boot applied. */
  activeKit(): BrandKit;
  isPreset(id: string): boolean;
  /** A preset someone changed; `reset` brings back the bundled version. */
  isEdited(id: string): boolean;
  /** Makes `id` the active kit and applies it live. */
  activate(id: string): void;
  /** Changes a kit (a preset gets an edited copy under its id); live when active. */
  update(id: string, change: (kit: BrandKit) => BrandKit): void;
  /** A new custom kit: a copy of `from` (default: the active kit) named `name`. */
  create(options?: { from?: string; name?: string }): BrandKit;
  /** Adds a finished kit (import, website, generator) as custom; a taken id gets a new one. */
  add(kit: BrandKit): BrandKit;
  duplicate(id: string): BrandKit | undefined;
  /** Deletes a custom kit; for a preset, drops its edits. */
  remove(id: string): void;
  reset(id: string): void;
  /** Adds the kits of a brand.json; the first becomes active when `activate` is set. */
  importJson(
    text: string,
    options?: { activate?: boolean }
  ): Result<BrandKit[], KitParseError>;
  exportJson(id: string): string | undefined;
  /** Activates Original Macro. */
  restoreOriginal(): void;
  fonts(): readonly UploadedFont[];
  addFont(
    file: File,
    options?: {
      family?: string;
      weight?: string;
      style?: UploadedFont['style'];
    }
  ): Promise<Result<UploadedFont, FontUploadError>>;
  removeFont(id: string): void;
};

const BrandStudioContext = createContext<BrandStudio>();

const SAVE_DELAY_MS = 300;
const MAX_FONT_BYTES = 5 * 1024 * 1024;

const FONT_FORMATS: Readonly<Record<string, UploadedFont['format']>> = {
  woff2: 'woff2',
  woff: 'woff',
  ttf: 'truetype',
  otf: 'opentype',
};

const COMBINING_MARKS = /[̀-ͯ]/g;

function now(): string {
  return new Date().toISOString();
}

function newKitId(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${slug || 'kit'}-${crypto.randomUUID().slice(0, 8)}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function familyFromFileName(fileName: string): string {
  return (
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Uploaded font'
  );
}

function withOriginal(presets: readonly BrandKit[]): readonly BrandKit[] {
  return presets.some(isOriginalKit)
    ? presets
    : [originalMacroKit(), ...presets];
}

/**
 * Owns the studio's kits: the bundled presets, custom kits and edits, uploaded
 * fonts and the active kit. Loads the presets and the saved state, applies the
 * active kit to the app and keeps every kit's theme pair registered. Mount one
 * provider above every surface that lists or switches kits (the studio and the
 * demo shell), never one per surface: two would save over each other.
 */
export function BrandStudioProvider(props: {
  /** Bundled kits, or a loader for them (presets load on demand). Original Macro is added first. */
  presets: readonly BrandKit[] | (() => Promise<readonly BrandKit[]>);
  /** The kit a fresh demo starts with; Original Macro when absent (the demo's case). */
  defaultKit?: BrandKit;
  children: JSX.Element;
}) {
  const source = props.presets;
  const defaultKit = props.defaultKit ?? originalMacroKit();
  const [presets, setPresets] = createSignal<readonly BrandKit[]>(
    withOriginal(typeof source === 'function' ? [defaultKit] : source)
  );
  const presetIds = createMemo(() => new Set(presets().map((kit) => kit.id)));

  // Boot applied this kit before the app ran; it stays the active kit while
  // the presets and the saved state load, so nothing flips meanwhile.
  const snapshot = readBootSnapshot();
  const bootKit =
    snapshot?.kind === 'kit'
      ? snapshot.kit
      : snapshot?.kind === 'original'
        ? originalMacroKit()
        : defaultKit;

  const [state, setState] = createStore<BrandStudioState>({
    status: 'loading',
    storage: 'none',
    activeKitId: bootKit.id,
    custom: {},
    fonts: {},
  });

  let storage: BrandStorage | undefined;

  const savedState = () => {
    const raw = unwrap(state);
    return {
      activeKitId: raw.activeKitId,
      kits: structuredClone(raw.custom),
      fonts: structuredClone(raw.fonts),
    };
  };

  const saveNow = async () => {
    // A studio frame shows a version and never saves (draft.ts).
    if (!storage || frameKit()) return;
    await storage.save(savedState());
  };
  const scheduleSave = debounce(() => {
    fireAndForget(saveNow(), 'branding-save');
  }, SAVE_DELAY_MS);
  onCleanup(() => {
    scheduleSave.clear();
    fireAndForget(saveNow(), 'branding-save');
  });

  const kits = createMemo<readonly BrandKit[]>(() => {
    const custom = state.custom;
    const ids = presetIds();
    const fromPresets = presets().map((preset) => custom[preset.id] ?? preset);
    const own = Object.values(custom)
      .filter((kit) => !ids.has(kit.id))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return [...fromPresets, ...own];
  });

  const kit = (id: string) => kits().find((candidate) => candidate.id === id);
  const fallbackKit = () => kit(defaultKit.id) ?? presets()[0] ?? defaultKit;
  const activeKit = () => {
    const found = kit(state.activeKitId);
    if (found) return found;
    if (state.status === 'loading' && bootKit.id === state.activeKitId) {
      return bootKit;
    }
    return fallbackKit();
  };
  const fonts = () => Object.values(state.fonts);
  const isPreset = (id: string) => presetIds().has(id);

  // A load applies the kit it booted with: a theme the person picked for a
  // mode stays (the address may name it, `url-state/`).
  const applyActive = () => {
    applyBrandKit(activeKit(), { fonts: fonts(), keepPickedThemes: true });
  };

  const activate = (id: string, keepPickedThemes = false) => {
    const target = kit(id);
    if (!target) return;
    setState('activeKitId', target.id);
    applyBrandKit(target, { fonts: fonts(), keepPickedThemes });
    scheduleSave();
  };

  // Someone picked a kit (not a link or another tab applying one): a branded
  // kit opens light unless a mode was chosen, and German is offered to a
  // visitor without a chosen language (`brand-defaults.ts`).
  const pick = (id: string) => {
    activate(id);
    const picked = kit(id);
    if (picked && state.activeKitId === picked.id) {
      followPickedKitAppearance(picked);
      fireAndForget(
        offerPickedKitLanguage(picked, async () => {
          scheduleSave.clear();
          await saveNow();
        }),
        'branding-language-offer'
      );
    }
  };

  const update = (id: string, change: (current: BrandKit) => BrandKit) => {
    const current = kit(id);
    if (!current) return;
    const next = {
      ...change(structuredClone(unwrap(current))),
      id,
      updatedAt: now(),
    };
    setState('custom', id, next);
    if (state.activeKitId === id) applyBrandKit(next, { fonts: fonts() });
    else registerKitThemes(next);
    scheduleSave();
  };

  const add = (incoming: BrandKit): BrandKit => {
    const taken = kit(incoming.id) !== undefined;
    const stamp = now();
    const added: BrandKit = {
      ...structuredClone(incoming),
      id: taken ? newKitId(incoming.name) : incoming.id,
      status: isOriginalKit(incoming) ? 'custom' : incoming.status,
      createdAt: incoming.createdAt || stamp,
      updatedAt: stamp,
    };
    setState('custom', added.id, added);
    registerKitThemes(added);
    scheduleSave();
    return added;
  };

  const create = (options: { from?: string; name?: string } = {}) => {
    const from = (options.from ? kit(options.from) : undefined) ?? activeKit();
    const name = options.name ?? `${from.name} (2)`;
    const stamp = now();
    return add({
      ...structuredClone(unwrap(from)),
      id: newKitId(name),
      name,
      status: 'custom',
      source: { kind: 'manual' },
      createdAt: stamp,
      updatedAt: stamp,
    });
  };

  const remove = (id: string) => {
    if (!(id in state.custom)) return;
    setState(
      'custom',
      produce((custom) => {
        delete custom[id];
      })
    );
    const preset = isPreset(id) ? kit(id) : undefined;
    if (preset) registerKitThemes(preset);
    else unregisterKitThemes(id);

    if (state.activeKitId === id) {
      if (!preset) setState('activeKitId', fallbackKit().id);
      applyActive();
    }
    scheduleSave();
  };

  const studio: BrandStudio = {
    state,
    presets,
    kits,
    kit,
    activeKit,
    isPreset,
    isEdited: (id) => isPreset(id) && id in state.custom,
    activate: pick,
    update,
    create,
    add,
    duplicate: (id) => {
      const from = kit(id);
      return from ? create({ from: id, name: `${from.name} (2)` }) : undefined;
    },
    remove,
    reset: (id) => {
      if (isPreset(id)) remove(id);
    },
    importJson: (text, options = {}) => {
      const parsed = parseKitJson(text);
      if (parsed.isErr()) return err(parsed.error);
      const added = parsed.value.map(add);
      const first = added[0];
      if (options.activate && first) pick(first.id);
      return ok(added);
    },
    exportJson: (id) => {
      const target = kit(id);
      return target ? JSON.stringify(unwrap(target), null, 2) : undefined;
    },
    restoreOriginal: () =>
      pick(presets().find(isOriginalKit)?.id ?? ORIGINAL_KIT_ID),
    fonts,
    addFont: async (file, options = {}) => {
      if (file.size > MAX_FONT_BYTES) {
        return err({ kind: 'too-large', maxBytes: MAX_FONT_BYTES });
      }
      const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
      const format = FONT_FORMATS[extension];
      if (!format) return err({ kind: 'unsupported-format' });

      const bytes = new Uint8Array(await file.arrayBuffer());
      const family = options.family?.trim() || familyFromFileName(file.name);
      const weight = options.weight ?? '400';
      const style = options.style ?? 'normal';
      // Only a file the browser can load as a face is kept.
      const loaded = await ResultAsync.fromPromise(
        new FontFace(family, bytes, { weight, style }).load(),
        () => ({ kind: 'invalid-font' }) as const
      );
      if (loaded.isErr()) return err(loaded.error);

      const font: UploadedFont = {
        id: `font-${crypto.randomUUID()}`,
        family,
        fileName: file.name,
        format,
        weight,
        style,
        base64: bytesToBase64(bytes),
        size: file.size,
        createdAt: now(),
      };
      setState('fonts', font.id, font);
      scheduleSave();
      return ok(font);
    },
    removeFont: (id) => {
      setState(
        'fonts',
        produce((all) => {
          delete all[id];
        })
      );
      scheduleSave();
    },
  };

  async function loadPresets(): Promise<void> {
    if (typeof source !== 'function') return;
    const loaded = await ResultAsync.fromPromise(source(), (error) => error);
    if (loaded.isErr()) {
      console.warn('[branding] presets could not be loaded', loaded.error);
      return;
    }
    setPresets(withOriginal(loaded.value));
  }

  async function loadSaved(): Promise<void> {
    const opened = await ResultAsync.fromPromise(
      openBrandStorage(),
      (error) => error
    );
    if (opened.isErr()) {
      console.warn(
        '[branding] no storage; changes last this page',
        opened.error
      );
      return;
    }
    storage = opened.value;

    const saved = await ResultAsync.fromPromise(
      opened.value.load(),
      (error) => error
    );
    if (saved.isErr()) {
      console.warn('[branding] saved kits could not be read', saved.error);
    }
    const kept = saved.isOk() ? saved.value : undefined;
    setState({
      storage: opened.value.kind,
      ...(kept && {
        activeKitId: kept.activeKitId,
        custom: kept.kits,
        fonts: kept.fonts,
      }),
    });
  }

  async function load(): Promise<void> {
    await Promise.all([loadPresets(), loadSaved()]);
    // A custom kit boot applied that the saved state lacks stays available.
    const bootStillActive = bootKit.id === state.activeKitId;
    if (bootStillActive && !kit(bootKit.id) && !isOriginalKit(bootKit)) {
      setState('custom', bootKit.id, bootKit);
    }
    setState('status', 'ready');
    syncBrandThemes(kits());
    // A studio frame shows the version it names, saved or draft (draft.ts).
    if (frameKit()) {
      applyFrameKit();
      return;
    }
    // A link's `?demo-brand=` (brand-request.ts) wins over the saved kit,
    // and a kit its state code carried (`url-state/carry.ts`) is imported
    // like a brand.json and applied in its place.
    const requested = adoptCarriedKit() ?? takeBrandRequest();
    if (requested && kit(requested) && requested !== state.activeKitId) {
      // A link's kit, like the load: the link's per-mode themes stay.
      activate(requested, true);
    } else {
      applyActive();
    }
  }

  // The kit a link's state code carried: the kit it already equals, else
  // imported through the brand.json path. Its id, or undefined for none.
  function adoptCarriedKit(): string | undefined {
    const carried = readKit(takeCarriedKit());
    if (!carried) return undefined;
    takeBrandRequest();
    const known = kits().find((candidate) =>
      sameKitContent(unwrap(candidate), carried)
    );
    if (known) return known.id;
    const parsed = parseKitJson(brandJson(carried));
    if (parsed.isErr()) return undefined;
    const [first] = parsed.value;
    return first ? add(first).id : undefined;
  }

  // In a studio frame: the page's kit, or its draft, without saving anything.
  function applyFrameKit(): void {
    const shown = readBootSnapshot();
    if (!shown) return;
    if (shown.kind === 'original') {
      setState('activeKitId', shown.kitId);
      applyBrandKit(kit(shown.kitId) ?? originalMacroKit(), {
        fonts: fonts(),
      });
      return;
    }
    setState('activeKitId', shown.kit.id);
    applyBrandKit(shown.kit, { fonts: fonts() });
  }

  // Another document (a second tab, the studio's phone frame) applied a kit:
  // show the same one. Applying it here writes the same snapshot, which fires
  // no further storage event, so documents never echo each other.
  const followOtherDocument = (event: StorageEvent) => {
    if (state.status !== 'ready') return;
    if (frameKit()) {
      if (event.key === BOOT_SNAPSHOT_KEY || event.key === STUDIO_DRAFTS_KEY) {
        applyFrameKit();
      }
      return;
    }
    if (event.key !== BOOT_SNAPSHOT_KEY) return;
    const next = readBootSnapshot();
    if (!next) return;
    if (next.kind === 'original') {
      if (state.activeKitId !== next.kitId) activate(next.kitId);
      return;
    }
    const known = kit(next.kit.id);
    if (!known || !deepEqual(unwrap(known), next.kit)) {
      setState('custom', next.kit.id, next.kit);
    }
    setState('activeKitId', next.kit.id);
    applyBrandKit(next.kit, { fonts: fonts() });
  };

  onMount(() => {
    fireAndForget(load(), 'branding-load');
    window.addEventListener('storage', followOtherDocument);
    onCleanup(() => window.removeEventListener('storage', followOtherDocument));
  });

  return createComponent(BrandStudioContext.Provider, {
    value: studio,
    get children() {
      return props.children;
    },
  });
}

/** The studio's kits and actions; throws outside `BrandStudioProvider`. */
export function useBrandStudio(): BrandStudio {
  const studio = useContext(BrandStudioContext);
  if (!studio) {
    throw new Error('useBrandStudio needs a BrandStudioProvider above it');
  }
  return studio;
}
