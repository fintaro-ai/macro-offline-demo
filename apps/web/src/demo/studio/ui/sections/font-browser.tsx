import { SettingsSelect } from '@app/features/settings/components/settings-select';
import { t } from '@app/lib/i18n';
import { debounce } from '@core/util/debounce';
import { fireAndForget } from '@core/util/fireAndForget';
import { Button, Input, Tabs } from '@ui';
import { cn } from '@ui/utils/classname';
import {
  createMemo,
  createSignal,
  For,
  type JSX,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { fontFamilyValue } from '../../engine/kit-style';
import type { BrandKit, FontRef, UploadedFont } from '../../engine/types';
import {
  bundledFontRef,
  FONT_FALLBACKS,
  findBundledFont,
  getBundledFont,
} from '../../fonts';
import {
  bundledEntries,
  catalogEntries,
  FONT_CATEGORY_FILTERS,
  type FontCategoryFilter,
  type FontEntry,
  type FontSort,
  queryEntries,
} from '../../fonts/browse';
import type { CatalogFamily } from '../../fonts/catalog';
import type { FontLoader, LoadableFont } from '../../fonts/loader';
import type { FontRole } from '../context';

/** Rows rendered at first and added each time the list nears its end. */
const PAGE = 60;
/** Hover, keyboard and scroll wait this long, so passing rows load nothing. */
const PREVIEW_DELAY_MS = 90;
const SCROLL_PREVIEW_DELAY_MS = 140;
const SAMPLE_DELAY_MS = 60;
const MONO_SAMPLE = 'const offer = { value: 113760 };';

/** One row of the browser: a family from any source, or the system font. */
export type FontBrowserItem = {
  key: string;
  family: string;
  /** Licence, "Online" or "Uploaded". */
  badge?: string;
  /** Absent for faces the page already has (system, uploads). */
  loadable?: LoadableFont;
  /** What the page shows while the row is previewed. */
  previewRef: FontRef;
  entry?: FontEntry;
  uploaded?: UploadedFont;
};

export type FontBrowserProps = {
  /** The kit as committed; the browser marks its font for each role. */
  kit: BrandKit;
  uploaded: readonly UploadedFont[];
  catalog: readonly CatalogFamily[];
  /** Shows the list without previewing or picking anything. */
  disabled?: boolean;
  loader: FontLoader;
  /** Shows `ref` for `role` over the app, or with `undefined` the kit's font again. */
  onPreview(role: FontRole, ref: FontRef | undefined): void;
  /** Puts the item into the kit for `role`. */
  onCommit(role: FontRole, item: FontBrowserItem): void;
  /** Reports the role being edited, for the pairing preview beside the list. */
  onRoleChange?(role: FontRole): void;
  /** The catalog controls under the list. */
  footer?: JSX.Element;
};

const ROLES: readonly FontRole[] = ['heading', 'body', 'mono'];

export function roleLabel(role: FontRole): string {
  if (role === 'heading') return t('brandingStudio.fontHeading');
  if (role === 'body') return t('brandingStudio.fontBody');
  return t('brandingStudio.fontMono');
}

function categoryLabel(category: FontCategoryFilter): string {
  const labels: Record<FontCategoryFilter, () => string> = {
    all: () => t('brandingStudio.fontCategoryAll'),
    'sans-serif': () => t('brandingStudio.fontCategorySans'),
    serif: () => t('brandingStudio.fontCategorySerif'),
    slab: () => t('brandingStudio.fontCategorySlab'),
    monospace: () => t('brandingStudio.fontCategoryMono'),
    display: () => t('brandingStudio.fontCategoryDisplay'),
    handwriting: () => t('brandingStudio.fontCategoryHandwriting'),
  };
  return labels[category]();
}

/** The browser key of the font a kit names for a role. */
export function refKey(ref: FontRef): string {
  if (ref.source === 'system') return 'system';
  if (ref.source === 'uploaded') return `uploaded:${ref.fileIds?.[0] ?? ''}`;
  const font =
    getBundledFont(ref.fileIds?.[0] ?? '') ?? findBundledFont(ref.family);
  return font ? `bundled:${font.id}` : 'system';
}

function systemRef(role: FontRole): FontRef {
  return {
    family: role === 'mono' ? 'ui-monospace' : 'system-ui',
    source: 'system',
    fallback:
      role === 'mono' ? FONT_FALLBACKS.monospace : FONT_FALLBACKS['sans-serif'],
  };
}

function buildEntryItem(entry: FontEntry): FontBrowserItem {
  if (entry.source === 'bundled') {
    return {
      key: entry.key,
      family: entry.family,
      badge: entry.license,
      loadable: entry.loadable,
      previewRef: bundledFontRef(entry.font),
      entry,
    };
  }
  return {
    key: entry.key,
    family: entry.family,
    get badge() {
      return t('brandingStudio.fontSourceOnline');
    },
    loadable: entry.loadable,
    // Registered under its name by the loader; becomes an upload on a pick.
    previewRef: {
      family: entry.family,
      source: 'uploaded',
      fileIds: [],
      fallback: FONT_FALLBACKS[entry.category],
    },
    entry,
  };
}

// Rows are keyed by item identity (`<For>`): an entry keeps its item, so a
// role switch, a new upload or the catalog arriving remounts no other row.
const ENTRY_ITEMS = new WeakMap<FontEntry, FontBrowserItem>();
function entryItem(entry: FontEntry): FontBrowserItem {
  let item = ENTRY_ITEMS.get(entry);
  if (!item) {
    item = buildEntryItem(entry);
    ENTRY_ITEMS.set(entry, item);
  }
  return item;
}

let bundledCache: readonly FontEntry[] | undefined;
function allBundledEntries(): readonly FontEntry[] {
  bundledCache ??= bundledEntries();
  return bundledCache;
}

function fold(text: string): string {
  return text.trim().toLowerCase();
}

/**
 * The searchable font list: role tabs, search, category and sort, then one
 * row per family showing its name and a sample in its own face. Pointing at
 * a row, moving to it with the arrow keys, or scrolling it to the middle of
 * the list previews it over the whole app (`onPreview`); leaving the list or
 * Escape restores the kit's font; a click, Enter or Use commits it. On touch
 * a tap previews and a second tap (or Use) commits.
 */
export function FontBrowser(props: FontBrowserProps) {
  const [role, setRoleSignal] = createSignal<FontRole>('heading');
  const [text, setTextSignal] = createSignal('');
  const [category, setCategorySignal] = createSignal<FontCategoryFilter>('all');
  const [sort, setSortSignal] = createSignal<FontSort>('popular');
  const [activeKey, setActiveKey] = createSignal<string>();
  const [armedKey, setArmedKey] = createSignal<string>();
  const [limit, setLimit] = createSignal(PAGE);
  let listEl: HTMLDivElement | undefined;
  let rootEl: HTMLDivElement | undefined;
  let lastPointer = 'mouse';
  let pointerInList = false;
  let pointerAt: { x: number; y: number } | undefined;
  // Scrolls the code makes (arrow keys, a new search) preview nothing; the
  // person's next wheel, swipe or press on the list clears it.
  let programmaticScroll = false;
  const listId = `font-list-${crypto.randomUUID().slice(0, 8)}`;

  const entries = createMemo(() => [
    ...allBundledEntries(),
    ...catalogEntries(props.catalog),
  ]);
  const uploadItems = new WeakMap<UploadedFont, FontBrowserItem>();
  const uploadItem = (font: UploadedFont): FontBrowserItem => {
    let item = uploadItems.get(font);
    if (!item) {
      item = {
        key: `uploaded:${font.id}`,
        family: font.family,
        get badge() {
          return t('brandingStudio.fontUploaded');
        },
        previewRef: {
          family: font.family,
          source: 'uploaded',
          fileIds: [font.id],
          fallback: FONT_FALLBACKS['sans-serif'],
        },
        uploaded: font,
      };
      uploadItems.set(font, item);
    }
    return item;
  };
  // One object for every role: its name and face follow the locale and role.
  const systemItem: FontBrowserItem = {
    key: 'system',
    get family() {
      return t('brandingStudio.fontSystem');
    },
    get previewRef() {
      return systemRef(role());
    },
  };
  const extraItems = createMemo((): FontBrowserItem[] => {
    const query = fold(text());
    if (category() !== 'all') return [];
    const uploads = props.uploaded
      .filter((font) => !query || fold(font.family).includes(query))
      .map(uploadItem);
    const showSystem = !query || fold(systemItem.family).includes(query);
    return showSystem ? [...uploads, systemItem] : uploads;
  });
  const items = createMemo(() => [
    ...extraItems(),
    ...queryEntries(entries(), {
      text: text(),
      category: category(),
      sort: sort(),
    }).map(entryItem),
  ]);
  const shown = () => items().slice(0, limit());
  const committedKey = () => refKey(props.kit.typography[role()]);
  const uploadedLookup = (id: string) =>
    props.uploaded.find((font) => font.id === id);

  // --- Preview -------------------------------------------------------------

  let previewRun: AbortController | undefined;
  const startPreview = async (item: FontBrowserItem, forRole: FontRole) => {
    previewRun?.abort();
    const run = new AbortController();
    previewRun = run;
    if (item.loadable) {
      const loaded = await props.loader.load(
        item.loadable,
        'preview',
        run.signal
      );
      if (run.signal.aborted || loaded.isErr()) return;
    }
    if (role() !== forRole || activeKey() !== item.key) return;
    props.onPreview(forRole, item.previewRef);
  };
  const schedulePreview = debounce((item: FontBrowserItem) => {
    fireAndForget(startPreview(item, role()), 'branding-font-preview');
  }, PREVIEW_DELAY_MS);

  const show = (item: FontBrowserItem, immediate = false) => {
    if (props.disabled) return;
    if (activeKey() === item.key && !immediate) return;
    setActiveKey(item.key);
    if (immediate) {
      schedulePreview.clear();
      fireAndForget(startPreview(item, role()), 'branding-font-preview');
      return;
    }
    schedulePreview(item);
  };

  /** Back to the kit's own font. */
  const restore = () => {
    schedulePreview.clear();
    scheduleScrollPreview.clear();
    previewRun?.abort();
    previewRun = undefined;
    setArmedKey(undefined);
    if (activeKey() === undefined) return;
    setActiveKey(undefined);
    props.onPreview(role(), undefined);
  };

  const commit = (item: FontBrowserItem) => {
    if (props.disabled) return;
    schedulePreview.clear();
    scheduleScrollPreview.clear();
    previewRun?.abort();
    previewRun = undefined;
    setArmedKey(undefined);
    setActiveKey(undefined);
    props.onCommit(role(), item);
  };

  onCleanup(restore);

  // A touch preview (a tap, or the middle row while scrolling) has no
  // pointer leaving the list: a tap anywhere else ends it.
  const onOutsidePointer = (event: PointerEvent) => {
    if (event.target instanceof Node && rootEl?.contains(event.target)) return;
    restore();
  };
  onMount(() => {
    document.addEventListener('pointerdown', onOutsidePointer, true);
  });
  onCleanup(() =>
    document.removeEventListener('pointerdown', onOutsidePointer, true)
  );

  // --- Controls ------------------------------------------------------------

  const resetList = () => {
    setLimit(PAGE);
    if (listEl && listEl.scrollTop !== 0) programmaticScroll = true;
    listEl?.scrollTo?.({ top: 0 });
  };
  const setText = (value: string) => {
    setTextSignal(value);
    resetList();
  };
  const setCategory = (value: FontCategoryFilter) => {
    setCategorySignal(value);
    resetList();
  };
  const setSort = (value: FontSort) => {
    setSortSignal(value);
    resetList();
  };
  const setRole = (next: FontRole) => {
    if (next === role()) return;
    restore();
    setRoleSignal(next);
    props.onRoleChange?.(next);
    if (next === 'mono') setCategory('monospace');
    else if (category() === 'monospace') setCategory('all');
  };

  // --- Rows ----------------------------------------------------------------

  const rowOf = (element: Element | null): FontBrowserItem | undefined => {
    const key =
      element?.closest<HTMLElement>('[data-font-key]')?.dataset.fontKey;
    return key ? items().find((item) => item.key === key) : undefined;
  };

  const rowElement = (key: string) =>
    document.getElementById(`${listId}-${key}`);

  const growNearEnd = () => {
    if (!listEl) return;
    const { scrollTop, clientHeight, scrollHeight } = listEl;
    if (
      scrollTop + clientHeight > scrollHeight - 600 &&
      limit() < items().length
    ) {
      setLimit((current) => current + PAGE);
    }
  };

  /** While the list scrolls: the row under the pointer, else the middle row. */
  const scheduleScrollPreview = debounce(() => {
    if (!listEl || props.disabled) return;
    const box = listEl.getBoundingClientRect();
    const point =
      pointerInList && pointerAt
        ? pointerAt
        : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const item = rowOf(document.elementFromPoint(point.x, point.y));
    if (item) show(item);
  }, SCROLL_PREVIEW_DELAY_MS);

  const onListScroll = () => {
    growNearEnd();
    if (programmaticScroll) return;
    // Touch scrolling previews the middle row; a mouse previews by hovering.
    if (
      lastPointer === 'touch' ||
      !pointerInList ||
      activeKey() !== undefined
    ) {
      scheduleScrollPreview();
    }
  };

  const move = (step: number) => {
    const list = shown();
    if (list.length === 0) return;
    const index = list.findIndex((item) => item.key === activeKey());
    const next =
      index < 0
        ? step > 0
          ? 0
          : list.length - 1
        : Math.min(list.length - 1, Math.max(0, index + step));
    const item = list[next];
    if (!item) return;
    show(item);
    programmaticScroll = true;
    rowElement(item.key)?.scrollIntoView?.({ block: 'nearest' });
    if (next >= list.length - 5) setLimit((current) => current + PAGE);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Enter') {
      const item = items().find((entry) => entry.key === activeKey());
      if (!item) return;
      event.preventDefault();
      commit(item);
      return;
    }
    if (event.key === 'Escape' && activeKey() !== undefined) {
      event.preventDefault();
      event.stopPropagation();
      restore();
    }
  };

  const onRowClick = (item: FontBrowserItem) => {
    if (props.disabled) return;
    if (lastPointer === 'touch') {
      if (armedKey() === item.key) {
        commit(item);
        return;
      }
      setArmedKey(item.key);
      show(item, true);
      return;
    }
    commit(item);
  };

  // One observer for every row; each row loads its sample while in view.
  const visibility = new WeakMap<Element, (visible: boolean) => void>();
  const observer =
    typeof IntersectionObserver === 'undefined'
      ? undefined
      : new IntersectionObserver(
          (records) => {
            for (const record of records) {
              visibility.get(record.target)?.(record.isIntersecting);
            }
          },
          { rootMargin: '160px 0px' }
        );
  onCleanup(() => observer?.disconnect());
  const observe = (element: Element, onChange: (visible: boolean) => void) => {
    if (!observer) {
      onChange(true);
      return () => undefined;
    }
    visibility.set(element, onChange);
    observer.observe(element);
    return () => {
      observer.unobserve(element);
      visibility.delete(element);
    };
  };

  const categoryOptions = createMemo(() =>
    FONT_CATEGORY_FILTERS.map((entry) => ({
      id: entry,
      name: categoryLabel(entry),
    }))
  );
  const placeholder = () =>
    t('brandingStudio.fontSearchPlaceholder', {
      count: entries().length + props.uploaded.length,
    });
  const activeId = () => {
    const key = activeKey();
    return key ? `${listId}-${key}` : undefined;
  };

  return (
    <div
      ref={rootEl}
      class="flex min-w-0 flex-col gap-3"
      onFocusOut={(event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && rootEl?.contains(next)) return;
        if (!pointerInList) restore();
      }}
    >
      <Tabs
        aria-label={t('brandingStudio.fontRoles')}
        size="sm"
        wrap
        options={ROLES.map((entry) => ({
          value: entry,
          label: t('brandingStudio.fontRoleTab', {
            role: roleLabel(entry),
            family: props.kit.typography[entry].family,
          }),
        }))}
        value={role()}
        onChange={setRole}
      />

      <div class="grid gap-2 @[560px]/studio:grid-cols-[minmax(0,1fr)_auto_auto]">
        <Input
          type="search"
          role="combobox"
          aria-label={t('brandingStudio.fontSearch')}
          aria-controls={listId}
          aria-expanded="true"
          aria-autocomplete="list"
          aria-activedescendant={activeId()}
          placeholder={placeholder()}
          class="w-full min-w-0"
          value={text()}
          onInput={(event) => setText(event.currentTarget.value)}
          onKeyDown={onKeyDown}
        />
        <SettingsSelect
          label={t('brandingStudio.fontCategory')}
          class="min-w-40"
          options={categoryOptions()}
          value={category()}
          onChange={(value) => {
            // The select reports its value again when it re-renders.
            if (value === category()) return;
            const next = FONT_CATEGORY_FILTERS.find((entry) => entry === value);
            if (next) setCategory(next);
          }}
        />
        <Tabs
          aria-label={t('brandingStudio.fontSort')}
          size="sm"
          options={[
            { value: 'popular', label: t('brandingStudio.fontSortPopular') },
            { value: 'name', label: t('brandingStudio.fontSortName') },
          ]}
          value={sort()}
          onChange={(value) => setSort(value === 'name' ? 'name' : 'popular')}
        />
      </div>

      <div
        ref={listEl}
        id={listId}
        role="listbox"
        tabIndex={-1}
        aria-label={t('brandingStudio.fontList', { role: roleLabel(role()) })}
        aria-activedescendant={activeId()}
        class="max-h-[min(60vh,30rem)] min-h-40 overflow-y-auto overscroll-contain rounded-xl border border-edge-muted bg-panel"
        onKeyDown={onKeyDown}
        onScroll={onListScroll}
        onWheel={() => {
          programmaticScroll = false;
        }}
        onTouchMove={() => {
          programmaticScroll = false;
        }}
        onPointerDown={(event) => {
          lastPointer = event.pointerType;
          programmaticScroll = false;
        }}
        onPointerEnter={(event) => {
          lastPointer = event.pointerType;
          if (event.pointerType !== 'touch') pointerInList = true;
        }}
        onPointerMove={(event) => {
          if (event.pointerType === 'touch') return;
          lastPointer = event.pointerType;
          pointerAt = { x: event.clientX, y: event.clientY };
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'touch') return;
          pointerInList = false;
          pointerAt = undefined;
          restore();
        }}
      >
        <Show
          when={shown().length > 0}
          fallback={
            <p class="px-4 py-6 text-sm text-ink-muted">
              {t('brandingStudio.fontNoResults')}
            </p>
          }
        >
          <For each={shown()}>
            {(item) => (
              <FontRow
                item={item}
                id={`${listId}-${item.key}`}
                role={role()}
                active={activeKey() === item.key}
                armed={armedKey() === item.key}
                committed={committedKey() === item.key}
                disabled={props.disabled}
                loader={props.loader}
                family={fontFamilyValue(item.previewRef, uploadedLookup)}
                observe={observe}
                onHover={(event) => {
                  if (event.pointerType === 'touch') return;
                  lastPointer = event.pointerType;
                  show(item);
                }}
                onClick={() => onRowClick(item)}
                onUse={() => commit(item)}
              />
            )}
          </For>
        </Show>
      </div>
      {props.footer}
    </div>
  );
}

type RowState = 'idle' | 'loading' | 'loaded' | 'failed';

function FontRow(props: {
  item: FontBrowserItem;
  id: string;
  role: FontRole;
  active: boolean;
  armed: boolean;
  committed: boolean;
  disabled?: boolean;
  loader: FontLoader;
  family: string;
  observe(element: Element, onChange: (visible: boolean) => void): () => void;
  onHover(event: PointerEvent): void;
  onClick(): void;
  onUse(): void;
}) {
  const loadable = props.item.loadable;
  const [state, setState] = createSignal<RowState>(
    !loadable || props.loader.isLoaded(loadable, 'sample') ? 'loaded' : 'idle'
  );
  let element: HTMLDivElement | undefined;
  let controller: AbortController | undefined;

  const loadSample = async (run: AbortController) => {
    if (!loadable) return;
    const result = await props.loader.load(loadable, 'sample', run.signal);
    if (run.signal.aborted) return;
    setState(result.isOk() ? 'loaded' : 'failed');
  };
  const request = debounce(() => {
    controller?.abort();
    const run = new AbortController();
    controller = run;
    setState('loading');
    fireAndForget(loadSample(run), 'branding-font-sample');
  }, SAMPLE_DELAY_MS);

  const onVisible = (visible: boolean) => {
    // A catalog face evicted while the row was away loads again.
    if (
      visible &&
      state() === 'loaded' &&
      loadable &&
      !props.loader.isLoaded(loadable, 'sample')
    ) {
      setState('idle');
    }
    if (state() === 'loaded' || state() === 'failed') return;
    if (visible) {
      request();
      return;
    }
    // Scrolled past before its face arrived: drop the request.
    request.clear();
    controller?.abort();
    controller = undefined;
    if (state() === 'loading') setState('idle');
  };

  onMount(() => {
    if (!element || !loadable) return;
    const stop = props.observe(element, onVisible);
    onCleanup(stop);
  });
  onCleanup(() => {
    request.clear();
    controller?.abort();
  });

  const loaded = () => state() === 'loaded';
  const sample = () =>
    props.role === 'mono' ? MONO_SAMPLE : t('brandingStudio.fontRowSample');

  return (
    <div
      ref={element}
      id={props.id}
      role="option"
      aria-selected={props.active || props.armed}
      aria-disabled={props.disabled}
      data-font-key={props.item.key}
      data-font-state={state()}
      class={cn(
        'flex items-center gap-3 border-b border-edge-muted px-4 py-2.5 last:border-b-0 touch:min-h-[44px]',
        (props.active || props.armed) && 'bg-ink/5'
      )}
      onPointerEnter={(event) => props.onHover(event)}
      onClick={() => props.onClick()}
    >
      <div class="min-w-0 flex-1">
        <div class="flex min-w-0 items-baseline gap-2">
          <span
            class="truncate text-base text-ink"
            style={loaded() ? { 'font-family': props.family } : undefined}
          >
            {props.item.family}
          </span>
          <Show when={props.item.badge}>
            {(badge) => (
              <span class="shrink-0 text-xs text-ink-extra-muted">
                {badge()}
              </span>
            )}
          </Show>
        </div>
        <Show
          when={loaded()}
          fallback={
            <Show
              when={state() === 'failed'}
              fallback={
                <div
                  aria-hidden="true"
                  class="skeleton-shimmer mt-1.5 h-5 w-3/4 rounded-full bg-skeleton"
                />
              }
            >
              <p class="mt-1 text-xs text-ink-muted">
                {t('brandingStudio.fontLoadFailed')}
              </p>
            </Show>
          }
        >
          <p
            class="mt-0.5 truncate text-lg text-ink-muted"
            style={{ 'font-family': props.family }}
          >
            {sample()}
          </p>
        </Show>
      </div>
      <Show when={props.committed}>
        <span class="shrink-0 text-xs font-medium text-ink-muted">
          {t('brandingStudio.fontInKit')}
        </span>
      </Show>
      <Show
        when={
          !props.committed && !props.disabled && (props.active || props.armed)
        }
      >
        <Button
          size="sm"
          variant="secondary"
          aria-label={t('brandingStudio.fontUseFamily', {
            family: props.item.family,
            role: roleLabel(props.role),
          })}
          onClick={(event: MouseEvent) => {
            event.stopPropagation();
            props.onUse();
          }}
        >
          {t('brandingStudio.fontUse')}
        </Button>
      </Show>
    </div>
  );
}
