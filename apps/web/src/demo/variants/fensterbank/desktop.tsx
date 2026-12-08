/**
 * Fensterbank's plain desktop: a wallpaper behind the see-through frame and,
 * while no window shows, a few shortcut tiles for the modules above it. The
 * frame is one element that takes every pointer press over the desk, so the
 * tiles sit above it and go (inert, hidden) the moment a window shows; "show
 * desktop" brings them back. A click selects a tile, a double click, Enter
 * or a tap opens its module.
 */
import { t } from '@app/lib/i18n';
import { createSignal, For } from 'solid-js';
import { moduleMeta } from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';

/** Light through a window onto a wall: the kit's own wallpaper. */
export function Wallpaper() {
  return (
    <svg
      class="fb-wallpaper"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect class="fb-wp-wall" width="1600" height="900" />
      <path class="fb-wp-beam fb-wp-beam-a" d="M860 0h360L760 900H300z" />
      <path class="fb-wp-beam fb-wp-beam-b" d="M1280 0h200L1040 900H840z" />
      <path class="fb-wp-sill" d="M0 780h1600v120H0z" />
      <path class="fb-wp-sill-edge" d="M0 780h1600v10H0z" />
    </svg>
  );
}

type TilesProps = {
  ids: readonly string[];
  /** The desk shows a window: the tiles step aside. */
  hidden: boolean;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
};

export function DesktopTiles(props: TilesProps) {
  const [selected, setSelected] = createSignal<string>();
  /** A tap opens at once where there is no double click. */
  const coarse = () =>
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return (
    <div
      class="fb-tiles-layer"
      data-fb-desktop
      data-away={props.hidden ? '' : undefined}
      inert={props.hidden}
      role="group"
      aria-label={t('demoVariants.fensterbankDesktop')}
    >
      <For each={props.ids}>
        {(id) => (
          <button
            type="button"
            class="fb-shortcut"
            data-fb-shortcut={id}
            aria-pressed={selected() === id}
            onClick={(event) => {
              setSelected(id);
              if (coarse() || event.detail === 0) props.onOpen(id, false);
            }}
            onDblClick={(event) => props.onOpen(id, event.shiftKey)}
            onPointerEnter={() => props.onPreload(id)}
            onBlur={() => setSelected(undefined)}
          >
            <span class="fb-shortcut-icon" aria-hidden="true">
              <MacroIcon id={id} class="fb-glyph" />
            </span>
            <span class="fb-shortcut-label">{moduleMeta(id).label()}</span>
          </button>
        )}
      </For>
    </div>
  );
}
