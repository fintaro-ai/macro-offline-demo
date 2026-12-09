/**
 * Kulisse's launcher: a dock at the bottom of the desk on desktop and
 * tablet, a bottom bar on a phone. Macro's modules as the live frame reports
 * them, grouped as the demo groups them, then Search and New. Every entry
 * carries `data-kit-launch` (and `data-kind`) for `kit-check.ts`.
 *
 * Gestures: a click opens (or raises) the module; a click on the one in
 * front takes it home; Shift-click or a middle click opens a new window;
 * resting the pointer for `PRELOAD_REST_MS` loads the module's code;
 * Alt+1…9 open the entries by number (the shell's keys). The dock can slide
 * away while the pointer is elsewhere (`hideDock`) and comes back when the
 * pointer reaches the bottom edge or focus enters it.
 */
import { t } from '@app/lib/i18n';
import { createSignal, For, onCleanup, Show } from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import { DemoEntry } from '../kit/demo-entry';
import {
  type KitModuleGroup,
  moduleMeta,
  numberOf,
  type WindowMark,
} from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';
import { isLive, nativeView } from './catalog';
import { Glyph } from './icons';
import { type TipInfo, tipFor } from './tip';

/** How long a pointer rests on an entry before its module's code loads. */
export const PRELOAD_REST_MS = 120;

/** How long a dock that auto-hides waits after the pointer left. */
export const DOCK_HIDE_MS = 600;

export type LauncherProps = {
  groups: KitModuleGroup[];
  /** The entry in front: the module shown or the kit view open. */
  active: string | undefined;
  nav: VariantNavMessage | undefined;
  /** Each module's windows on a window desktop. */
  marks: Record<string, WindowMark>;
  phone: boolean;
  /** The dock slides away while the pointer is elsewhere. */
  hideDock: boolean;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onSearch: () => void;
  onCreate: () => void;
  onExit: () => void;
  onTip: (tip: TipInfo | undefined) => void;
};

type EntryProps = {
  id: string;
  number: number;
  active: boolean;
  count?: number;
  mark?: WindowMark;
  phone: boolean;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onTip: (tip: TipInfo | undefined) => void;
};

function entryLabel(id: string): string {
  const view = nativeView(id);
  return view ? t(view.nameKey) : moduleMeta(id).label();
}

function Entry(props: EntryProps) {
  let rest: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rest));
  const showTip = (element: Element) => {
    if (props.phone) return;
    const hint = props.number > 0 ? `Alt+${props.number}` : undefined;
    props.onTip(tipFor(element, entryLabel(props.id), 'top', hint));
  };
  return (
    <button
      type="button"
      class="ku-entry"
      data-kit-launch={props.id}
      data-kind={isLive(props.id) ? 'macro' : 'native'}
      data-mark={props.mark?.state}
      aria-label={entryLabel(props.id)}
      aria-current={props.active ? 'page' : undefined}
      aria-keyshortcuts={props.number > 0 ? `Alt+${props.number}` : undefined}
      onClick={(event) => props.onOpen(props.id, event.shiftKey)}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        props.onOpen(props.id, true);
      }}
      onPointerEnter={(event) => {
        showTip(event.currentTarget);
        clearTimeout(rest);
        rest = setTimeout(() => props.onPreload(props.id), PRELOAD_REST_MS);
      }}
      onPointerLeave={() => {
        props.onTip(undefined);
        clearTimeout(rest);
      }}
      onFocus={(event) => showTip(event.currentTarget)}
      onBlur={() => props.onTip(undefined)}
    >
      <span class="ku-entry-icon" aria-hidden="true">
        <Show
          when={nativeView(props.id)}
          fallback={<MacroIcon id={props.id} class="ku-glyph" />}
        >
          {(view) => <Glyph name={view().icon} />}
        </Show>
      </span>
      <Show when={props.count}>
        {(count) => <span class="ku-count">{count()}</span>}
      </Show>
    </button>
  );
}

/** A dock button that is not a module: Search, New, and on a phone the exit. */
function Command(props: {
  glyph: 'search' | 'plus' | 'exit';
  label: string;
  phone: boolean;
  class?: string;
  onClick: () => void;
  onTip: (tip: TipInfo | undefined) => void;
}) {
  return (
    <button
      type="button"
      class={`ku-command ${props.class ?? ''}`}
      aria-label={props.label}
      onClick={() => props.onClick()}
      onPointerEnter={(event) => {
        if (!props.phone)
          props.onTip(tipFor(event.currentTarget, props.label, 'top'));
      }}
      onPointerLeave={() => props.onTip(undefined)}
    >
      <Glyph name={props.glyph} />
    </button>
  );
}

export function Launcher(props: LauncherProps) {
  const [peek, setPeek] = createSignal(false);
  let leave: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(leave));
  const reveal = () => {
    clearTimeout(leave);
    setPeek(true);
  };
  const settle = () => {
    clearTimeout(leave);
    leave = setTimeout(() => setPeek(false), DOCK_HIDE_MS);
  };
  const hidden = () => !props.phone && props.hideDock && !peek();
  return (
    <>
      <Show when={!props.phone && props.hideDock}>
        <div class="ku-dock-zone" aria-hidden="true">
          <div
            class="ku-dock-handle"
            onPointerEnter={reveal}
            onPointerDown={reveal}
            onPointerLeave={settle}
          />
        </div>
      </Show>
      <nav
        class="ku-launcher"
        data-phone={props.phone ? '' : undefined}
        data-hidden={hidden() ? '' : undefined}
        aria-label={t('demoVariants.kulisseLauncher')}
        onPointerEnter={reveal}
        onPointerLeave={settle}
        onFocusIn={reveal}
        onFocusOut={settle}
      >
        <div class="ku-dock">
          <For each={props.groups}>
            {(group, index) => (
              <>
                <Show when={index() > 0}>
                  <span class="ku-sep" aria-hidden="true" />
                </Show>
                <section class="ku-group">
                  <For each={group.ids}>
                    {(id) => (
                      <Entry
                        id={id}
                        number={numberOf(id, props.groups)}
                        active={props.active === id}
                        count={props.nav?.unread[id]?.count}
                        mark={props.marks[id]}
                        phone={props.phone}
                        onOpen={props.onOpen}
                        onPreload={props.onPreload}
                        onTip={props.onTip}
                      />
                    )}
                  </For>
                </section>
              </>
            )}
          </For>
          <span class="ku-sep" aria-hidden="true" />
          <Command
            glyph="search"
            label={t('demoVariants.kulisseSearch')}
            phone={props.phone}
            onClick={props.onSearch}
            onTip={props.onTip}
          />
          <Command
            glyph="plus"
            label={t('demoVariants.kulisseNew')}
            phone={props.phone}
            onClick={props.onCreate}
            onTip={props.onTip}
          />
          <Show when={props.phone}>
            <DemoEntry compact class="ku-command ku-demo-command" />
            <Command
              glyph="exit"
              class="ku-exit"
              label={t('demoVariants.kulisseExit')}
              phone={props.phone}
              onClick={props.onExit}
              onTip={props.onTip}
            />
          </Show>
        </div>
      </nav>
    </>
  );
}
