/**
 * Fensterbank's launcher: Macro's modules as the live frame reports them,
 * grouped as the demo groups them, then the kit's own views. A side bar on
 * desktop and tablet, a bottom bar on a phone. Every entry carries
 * `data-kit-launch` (and `data-kind`) for `kit-check.ts`.
 *
 * Gestures: a click opens (or raises) the module; a click on the one in
 * front takes it home; Shift-click or a middle click opens a new window;
 * resting the pointer for `PRELOAD_REST_MS` loads the module's code;
 * Alt+1…9 open the entries by number (the shell's keys).
 */
import { t } from '@app/lib/i18n';
import { For, onCleanup, Show } from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import {
  groupLabel,
  type KitModuleGroup,
  moduleMeta,
  numberOf,
  type WindowMark,
} from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';
import { isLive, nativeView } from './catalog';
import { Glyph } from './icons';

/** How long a pointer rests on an entry before its module's code loads. */
export const PRELOAD_REST_MS = 120;

export type LauncherProps = {
  groups: KitModuleGroup[];
  /** The entry in front: the module shown or the kit view open. */
  active: string | undefined;
  nav: VariantNavMessage | undefined;
  /** Each module's windows on a window desktop. */
  marks: Record<string, WindowMark>;
  phone: boolean;
  /** The applied brand's name, else the kit's. */
  brandName: string;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
  onSearch: () => void;
  onCreate: () => void;
  onExit: () => void;
};

type EntryProps = {
  id: string;
  number: number;
  active: boolean;
  count?: number;
  mark?: WindowMark;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
};

function entryLabel(id: string): string {
  const view = nativeView(id);
  return view ? t(view.nameKey) : moduleMeta(id).label();
}

function Entry(props: EntryProps) {
  let rest: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rest));
  return (
    <button
      type="button"
      class="fb-entry"
      data-kit-launch={props.id}
      data-kind={isLive(props.id) ? 'macro' : 'native'}
      data-mark={props.mark?.state}
      aria-current={props.active ? 'page' : undefined}
      aria-keyshortcuts={props.number > 0 ? `Alt+${props.number}` : undefined}
      onClick={(event) => props.onOpen(props.id, event.shiftKey)}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        props.onOpen(props.id, true);
      }}
      onPointerEnter={() => {
        clearTimeout(rest);
        rest = setTimeout(() => props.onPreload(props.id), PRELOAD_REST_MS);
      }}
      onPointerLeave={() => clearTimeout(rest)}
    >
      <span class="fb-entry-icon" aria-hidden="true">
        <Show
          when={nativeView(props.id)}
          fallback={<MacroIcon id={props.id} class="fb-glyph" />}
        >
          {(view) => <Glyph name={view().icon} />}
        </Show>
      </span>
      <span class="fb-entry-label">{entryLabel(props.id)}</span>
      <Show when={props.count}>
        {(count) => <span class="fb-count">{count()}</span>}
      </Show>
    </button>
  );
}

export function Launcher(props: LauncherProps) {
  return (
    <nav
      class="fb-launcher"
      data-phone={props.phone ? '' : undefined}
      aria-label={t('demoVariants.fensterbankLauncher')}
    >
      <Show when={!props.phone}>
        <div class="fb-brand">{props.brandName}</div>
        <div class="fb-commands">
          <button
            type="button"
            class="fb-command"
            onClick={() => props.onSearch()}
          >
            <Glyph name="search" />
            <span>{t('demoVariants.fensterbankSearch')}</span>
          </button>
          <button
            type="button"
            class="fb-command"
            onClick={() => props.onCreate()}
          >
            <Glyph name="plus" />
            <span>{t('demoVariants.fensterbankNew')}</span>
          </button>
        </div>
      </Show>
      <div class="fb-groups">
        <For each={props.groups}>
          {(group) => (
            <section class="fb-group">
              <Show
                when={
                  !props.phone &&
                  groupLabel(group.id, () => t('demoVariants.fensterbankViews'))
                }
              >
                {(label) => <h2 class="fb-group-label">{label()}</h2>}
              </Show>
              <For each={group.ids}>
                {(id) => (
                  <Entry
                    id={id}
                    number={numberOf(id, props.groups)}
                    active={props.active === id}
                    count={props.nav?.unread[id]?.count}
                    mark={props.marks[id]}
                    onOpen={props.onOpen}
                    onPreload={props.onPreload}
                  />
                )}
              </For>
            </section>
          )}
        </For>
      </div>
      <Show when={props.phone}>
        <button
          type="button"
          class="fb-command"
          aria-label={t('demoVariants.fensterbankSearch')}
          onClick={() => props.onSearch()}
        >
          <Glyph name="search" />
        </button>
      </Show>
      <button
        type="button"
        class="fb-command fb-exit"
        aria-label={t('demoVariants.fensterbankExit')}
        onClick={() => props.onExit()}
      >
        <Glyph name="exit" />
        <Show when={!props.phone}>
          <span>{t('demoVariants.fensterbankExit')}</span>
        </Show>
      </button>
    </nav>
  );
}
