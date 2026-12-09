/**
 * Zweiklang's launcher: the menu behind the pane's "+" button, which lists
 * every Macro module the live frame reports (grouped as the demo groups
 * them, Macro's own names and icons) and then the kit's own views. Each
 * entry opens as a tab of the right pane. Every entry, here and in the tab
 * strip, carries `data-kit-launch` (and `data-kind`) for `kit-check.ts`.
 *
 * Gestures: a click opens the tab and shows it (a click on the tab in front
 * takes its module home); Shift-click or a middle click opens it in the
 * background; resting the pointer for `PRELOAD_REST_MS` loads the module's
 * code; Alt+1…9 select tabs by number (the shell's keys).
 */
import { t } from '@app/lib/i18n';
import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import { groupLabel, type KitModuleGroup } from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';
import { entryLabel, isLive, nativeView } from './catalog';
import { Glyph } from './icons';
import { hasTab, type TabEntry } from './tabs';

/** How long a pointer rests on an entry before its module's code loads. */
export const PRELOAD_REST_MS = 120;

/**
 * What opens a tab: `background` keeps the tab in front where it is. It
 * answers whether the tab opened; a menu or sheet that stays open shows why
 * it did not (the pane is full).
 */
export type OpenEntry = (id: string, background: boolean) => boolean;

export type EntryGestures = {
  onClick: (event: MouseEvent) => void;
  onAuxClick: (event: MouseEvent) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

/**
 * The gestures of a launcher entry for `id`: click (Shift: background),
 * middle click (`onMiddle`, else background) and the 120 ms preload rest.
 */
export function createEntryGestures(
  id: () => string,
  handlers: {
    onOpen: (id: string, background: boolean) => unknown;
    onPreload: (id: string) => void;
    onMiddle?: (id: string) => void;
  }
): EntryGestures {
  let rest: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rest));
  return {
    onClick: (event) => handlers.onOpen(id(), event.shiftKey),
    onAuxClick: (event) => {
      if (event.button !== 1) return;
      event.preventDefault();
      if (handlers.onMiddle) handlers.onMiddle(id());
      else handlers.onOpen(id(), true);
    },
    onPointerEnter: () => {
      clearTimeout(rest);
      rest = setTimeout(() => handlers.onPreload(id()), PRELOAD_REST_MS);
    },
    onPointerLeave: () => clearTimeout(rest),
  };
}

/** The icon of an entry: its own glyph, else Macro's icon of the module. */
export function EntryIcon(props: { id: string }) {
  return (
    <Show
      when={nativeView(props.id)}
      fallback={<MacroIcon id={props.id} class="zk-glyph" />}
    >
      {(view) => <Glyph name={view().icon} />}
    </Show>
  );
}

type ItemProps = {
  id: string;
  open: boolean;
  active: boolean;
  count?: number;
  onOpen: OpenEntry;
  onPreload: (id: string) => void;
};

function MenuItem(props: ItemProps) {
  const gestures = createEntryGestures(() => props.id, props);
  return (
    <button
      type="button"
      role="menuitem"
      class="zk-menu-item"
      data-kit-launch={props.id}
      data-kind={isLive(props.id) ? 'macro' : 'native'}
      data-open={props.open ? '' : undefined}
      aria-current={props.active ? 'page' : undefined}
      {...gestures}
    >
      <span class="zk-entry-icon" aria-hidden="true">
        <EntryIcon id={props.id} />
      </span>
      <span class="zk-entry-label">{entryLabel(props.id)}</span>
      <Show when={props.count}>
        {(count) => <span class="zk-count">{count()}</span>}
      </Show>
      <Show when={props.open}>
        <span class="zk-menu-open">{t('demoVariants.zweiklangMenuOpen')}</span>
      </Show>
    </button>
  );
}

export type ViewsListProps = {
  groups: KitModuleGroup[];
  tabs: readonly TabEntry[];
  active: string;
  nav: VariantNavMessage | undefined;
  onOpen: OpenEntry;
  onPreload: (id: string) => void;
  /** Says why a view could not open (the pane is full). */
  notice?: string;
};

/** Every module and own view of the menu, grouped; the body of menu and sheet. */
export function ViewsList(props: ViewsListProps) {
  return (
    <>
      <Show when={props.notice}>
        {(notice) => (
          <p class="zk-menu-note" role="status">
            {notice()}
          </p>
        )}
      </Show>
      <For each={props.groups}>
        {(group) => (
          <section class="zk-group">
            <Show
              when={groupLabel(group.id, () =>
                t('demoVariants.zweiklangViews')
              )}
            >
              {(label) => <h2 class="zk-group-label">{label()}</h2>}
            </Show>
            <For each={group.ids}>
              {(id) => (
                <MenuItem
                  id={id}
                  open={hasTab(props.tabs, id)}
                  active={props.active === id}
                  count={props.nav?.unread[id]?.count}
                  onOpen={props.onOpen}
                  onPreload={props.onPreload}
                />
              )}
            </For>
          </section>
        )}
      </For>
      <p class="zk-menu-hint">{t('demoVariants.zweiklangMenuHint')}</p>
    </>
  );
}

/** The menu items in `root`, in order. */
function menuItems(root: HTMLElement | undefined): HTMLElement[] {
  return root
    ? [...root.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    : [];
}

/** The "+" button and the menu it opens; closes on Escape or an outside press. */
export function AddMenu(props: ViewsListProps & { class?: string }) {
  const [shown, setShown] = createSignal(false);
  let button: HTMLButtonElement | undefined;
  let menu: HTMLDivElement | undefined;

  const close = (refocus: boolean) => {
    setShown(false);
    if (refocus) button?.focus();
  };

  onMount(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!shown()) return;
      const target = event.target;
      if (
        target instanceof Node &&
        (menu?.contains(target) || button?.contains(target))
      )
        return;
      close(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    onCleanup(() => document.removeEventListener('pointerdown', onPointerDown));
  });

  const toggle = () => {
    const next = !shown();
    setShown(next);
    // The menu mounts with the signal; focus its first entry once it has.
    if (next) queueMicrotask(() => menuItems(menu)[0]?.focus());
  };

  const onMenuKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const items = menuItems(menu);
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items.at(-1)?.focus();
    }
  };

  const open: OpenEntry = (id, background) => {
    // A full pane keeps the menu open, so its notice shows.
    const opened = props.onOpen(id, background);
    if (opened && !background) close(false);
    return opened;
  };

  return (
    <div class={props.class ?? 'zk-add'}>
      <button
        ref={button}
        type="button"
        class="zk-icon-button zk-add-button"
        aria-haspopup="menu"
        aria-expanded={shown()}
        aria-label={t('demoVariants.zweiklangAddTab')}
        title={t('demoVariants.zweiklangAddTab')}
        onClick={toggle}
      >
        <Glyph name="plus" />
      </button>
      <Show when={shown()}>
        <div
          ref={menu}
          class="zk-menu"
          role="menu"
          aria-label={t('demoVariants.zweiklangAddTab')}
          onKeyDown={onMenuKey}
        >
          <ViewsList {...props} onOpen={open} />
        </div>
      </Show>
    </div>
  );
}
