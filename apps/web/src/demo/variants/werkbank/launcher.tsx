/**
 * Werkbank's launcher: Macro's modules as the live frame reports them,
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
      class="wb-entry"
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
      <span class="wb-entry-icon" aria-hidden="true">
        <Show
          when={nativeView(props.id)}
          fallback={<MacroIcon id={props.id} class="wb-glyph" />}
        >
          {(view) => <Glyph name={view().icon} />}
        </Show>
      </span>
      <span class="wb-entry-label">{entryLabel(props.id)}</span>
      <Show when={props.count}>
        {(count) => <span class="wb-count">{count()}</span>}
      </Show>
    </button>
  );
}

export function Launcher(props: LauncherProps) {
  return (
    <nav
      class="wb-launcher"
      data-phone={props.phone ? '' : undefined}
      aria-label={t('demoVariants.werkbankLauncher')}
    >
      <Show when={!props.phone}>
        <div class="wb-brand">{props.brandName}</div>
        <div class="wb-commands">
          <button
            type="button"
            class="wb-command"
            onClick={() => props.onSearch()}
          >
            <Glyph name="search" />
            <span>{t('demoVariants.werkbankSearch')}</span>
          </button>
          <button
            type="button"
            class="wb-command"
            onClick={() => props.onCreate()}
          >
            <Glyph name="plus" />
            <span>{t('demoVariants.werkbankNew')}</span>
          </button>
        </div>
      </Show>
      <div class="wb-groups">
        <For each={props.groups}>
          {(group) => (
            <section class="wb-group">
              <Show
                when={
                  !props.phone &&
                  groupLabel(group.id, () => t('demoVariants.werkbankViews'))
                }
              >
                {(label) => <h2 class="wb-group-label">{label()}</h2>}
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
          class="wb-command"
          aria-label={t('demoVariants.werkbankSearch')}
          onClick={() => props.onSearch()}
        >
          <Glyph name="search" />
        </button>
      </Show>
      <button
        type="button"
        class="wb-command wb-exit"
        aria-label={t('demoVariants.werkbankExit')}
        onClick={() => props.onExit()}
      >
        <Glyph name="exit" />
        <Show when={!props.phone}>
          <span>{t('demoVariants.werkbankExit')}</span>
        </Show>
      </button>
    </nav>
  );
}
