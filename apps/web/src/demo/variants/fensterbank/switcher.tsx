/**
 * Fensterbank's window switcher: the overlay Alt+` or Ctrl+Alt+Tab shows
 * while Alt is held, windows in most recently used order with the one it
 * points at marked. Nothing moves in the frame until Alt is let go.
 */
import { t } from '@app/lib/i18n';
import { For, Show } from 'solid-js';
import { moduleMeta } from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';

/** One card of the switcher. */
export type SwitcherItem = { pane: string; id?: string; title: string };

export function Switcher(props: {
  items: readonly SwitcherItem[];
  index: number;
  /** A press on a card brings that window forward at once. */
  onPick: (pane: string) => void;
}) {
  return (
    <div
      class="fb-switcher"
      data-fb-switcher
      role="listbox"
      aria-label={t('demoVariants.fensterbankSwitcher')}
    >
      <div class="fb-switcher-cards">
        <For each={props.items}>
          {(item, position) => (
            <div
              class="fb-switcher-card"
              role="option"
              tabindex="-1"
              aria-selected={position() === props.index}
              data-fb-switcher-pane={item.pane}
              onPointerDown={(event) => {
                event.preventDefault();
                props.onPick(item.pane);
              }}
            >
              <Show when={item.id}>
                {(id) => (
                  <span class="fb-switcher-icon" aria-hidden="true">
                    <MacroIcon id={id()} class="fb-glyph" />
                  </span>
                )}
              </Show>
              <span class="fb-switcher-title">
                {item.title || (item.id ? moduleMeta(item.id).label() : '')}
              </span>
            </div>
          )}
        </For>
      </div>
      <p class="fb-switcher-hint">
        {t('demoVariants.fensterbankSwitcherHint')}
      </p>
    </div>
  );
}
