/**
 * Fensterbank's start menu: a search field (a typed word narrows the
 * modules, Enter opens the first match, and one row hands the search to
 * Macro's own command menu), the pinned modules as tiles, the recent ones,
 * and every module in the demo's groups with a pin toggle, over a foot with
 * New and the way back to Macro. On a phone it is a sheet above the bottom
 * bar and also carries the quick settings.
 */
import { t } from '@app/lib/i18n';
import {
  createMemo,
  createSignal,
  For,
  type JSX,
  onMount,
  Show,
} from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import {
  groupLabel,
  type KitModuleGroup,
  moduleMeta,
  numberOf,
  orderedIds,
  type WindowMark,
} from '../kit/launcher';
import { MAX_PINNED } from './catalog';
import { Glyph } from './icons';
import { LaunchButton } from './launcher';
import { canPin, filterEntries } from './taskbar-model';

type StartMenuProps = {
  phone: boolean;
  groups: KitModuleGroup[];
  /** The pinned modules the frame lists. */
  pinned: string[];
  recent: string[];
  current: string | undefined;
  nav: VariantNavMessage | undefined;
  marks: Record<string, WindowMark>;
  /** The phone sheet's quick settings. */
  quick?: JSX.Element;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onSearchMacro: () => void;
  onCreate: () => void;
  onExit: () => void;
  onTogglePin: (id: string) => void;
};

export function StartMenu(props: StartMenuProps) {
  const [query, setQuery] = createSignal('');
  let field: HTMLInputElement | undefined;
  onMount(() => {
    // A pointer opens it to type; a phone keeps its keyboard down.
    if (!props.phone) field?.focus();
  });

  const everyId = createMemo(() => orderedIds(props.groups));
  const matches = createMemo(() =>
    filterEntries(everyId(), (id) => moduleMeta(id).label(), query())
  );
  const searching = () => query().trim() !== '';

  const entry = (id: string, look: 'tile' | 'row') => (
    <LaunchButton
      id={id}
      look={look}
      number={numberOf(id, props.groups)}
      current={props.current === id}
      count={props.nav?.unread[id]?.count}
      mark={props.marks[id]}
      onOpen={props.onOpen}
      onPreload={props.onPreload}
    />
  );

  const row = (id: string) => (
    <div
      class="fb-row"
      data-pinned={props.pinned.includes(id) ? '' : undefined}
    >
      {entry(id, 'row')}
      <button
        type="button"
        class="fb-pin"
        aria-pressed={props.pinned.includes(id)}
        aria-label={
          props.pinned.includes(id)
            ? t('demoVariants.fensterbankUnpin', {
                name: moduleMeta(id).label(),
              })
            : t('demoVariants.fensterbankPin', { name: moduleMeta(id).label() })
        }
        disabled={
          !props.pinned.includes(id) && !canPin(props.pinned, MAX_PINNED)
        }
        onClick={() => props.onTogglePin(id)}
      >
        <Glyph name="pin" />
      </button>
    </div>
  );

  const searchRow = () => (
    <button
      type="button"
      class="fb-entry"
      data-look="row"
      data-fb-search-macro
      onClick={() => props.onSearchMacro()}
    >
      <span class="fb-entry-icon" aria-hidden="true">
        <Glyph name="search" />
      </span>
      <span class="fb-entry-label">
        {t('demoVariants.fensterbankSearchMacro')}
      </span>
    </button>
  );

  return (
    <div
      id="fb-start-menu"
      class="fb-start-menu fb-popover"
      data-phone={props.phone ? '' : undefined}
      role="dialog"
      aria-label={t('demoVariants.fensterbankStartMenu')}
    >
      <label class="fb-search">
        <Glyph name="search" />
        <input
          ref={field}
          type="search"
          class="fb-search-input"
          value={query()}
          placeholder={t('demoVariants.fensterbankSearchPlaceholder')}
          aria-label={t('demoVariants.fensterbankSearchPlaceholder')}
          autocomplete="off"
          spellcheck={false}
          onInput={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && searching()) {
              event.stopPropagation();
              setQuery('');
              return;
            }
            if (event.key !== 'Enter') return;
            event.preventDefault();
            const first = matches()[0];
            if (first) props.onOpen(first, event.shiftKey);
            else props.onSearchMacro();
          }}
        />
      </label>
      <div class="fb-start-scroll">
        <Show
          when={!searching()}
          fallback={
            <section class="fb-section" aria-live="polite">
              <For
                each={matches()}
                fallback={
                  <p class="fb-empty">
                    {t('demoVariants.fensterbankNoMatch', { query: query() })}
                  </p>
                }
              >
                {(id) => row(id)}
              </For>
              {searchRow()}
            </section>
          }
        >
          <Show when={props.pinned.length > 0}>
            <section class="fb-section">
              <h2 class="fb-section-label">
                {t('demoVariants.fensterbankPinned')}
              </h2>
              <div class="fb-tiles">
                <For each={props.pinned}>{(id) => entry(id, 'tile')}</For>
              </div>
            </section>
          </Show>
          <Show when={props.recent.length > 0}>
            <section class="fb-section">
              <h2 class="fb-section-label">
                {t('demoVariants.fensterbankRecent')}
              </h2>
              <For each={props.recent}>{(id) => entry(id, 'row')}</For>
            </section>
          </Show>
          <section class="fb-section">
            <h2 class="fb-section-label">
              {t('demoVariants.fensterbankAllModules')}
            </h2>
            <For each={props.groups}>
              {(group) => (
                <div class="fb-group">
                  <Show when={groupLabel(group.id)}>
                    {(label) => <h3 class="fb-group-label">{label()}</h3>}
                  </Show>
                  <For each={group.ids}>{(id) => row(id)}</For>
                </div>
              )}
            </For>
          </section>
        </Show>
      </div>
      <Show when={props.phone}>{props.quick}</Show>
      <div class="fb-start-foot">
        <button
          type="button"
          class="fb-foot-button"
          data-fb-create
          onClick={() => props.onCreate()}
        >
          <Glyph name="plus" />
          <span>{t('demoVariants.fensterbankNew')}</span>
        </button>
        <button
          type="button"
          class="fb-foot-button"
          data-fb-search-command
          onClick={() => props.onSearchMacro()}
        >
          <Glyph name="search" />
          <span>{t('demoVariants.fensterbankSearch')}</span>
        </button>
        <button
          type="button"
          class="fb-foot-button fb-exit"
          onClick={() => props.onExit()}
        >
          <Glyph name="exit" />
          <span>{t('demoVariants.fensterbankExit')}</span>
        </button>
      </div>
    </div>
  );
}
