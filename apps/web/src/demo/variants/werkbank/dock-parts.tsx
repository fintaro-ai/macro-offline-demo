/**
 * The dock's other slots: a window put away (it flew in from the desk and
 * waits here), the stack that shows every window at once, and the button of
 * the tray that holds the modules which do not fit on the shelf.
 */
import { t } from '@app/lib/i18n';
import { Show } from 'solid-js';
import type { VariantWindowInfo } from '../frame-messages';
import { MacroIcon } from '../kit/macro-icon';
import { windowEntry, windowName } from './desk';
import { Glyph } from './icons';

export function PutAwayTile(props: {
  win: VariantWindowInfo;
  onRestore: (win: VariantWindowInfo, from: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      class="wb-entry wb-away"
      data-wb-slot=""
      data-wb-away={props.win.pane}
      aria-label={t('demoVariants.werkbankRestoreWindow', {
        title: windowName(props.win),
      })}
      onClick={(event) => props.onRestore(props.win, event.currentTarget)}
    >
      <span class="wb-tile" aria-hidden="true">
        <span class="wb-away-bar" />
        <Show when={windowEntry(props.win)}>
          {(id) => <MacroIcon id={id()} class="wb-glyph" />}
        </Show>
      </span>
      <span class="wb-tip" role="presentation">
        {windowName(props.win)}
      </span>
    </button>
  );
}

export function StackButton(props: {
  count: number;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      class="wb-entry wb-stack"
      data-wb-slot=""
      data-wb-stack=""
      aria-pressed={props.on}
      aria-label={t('demoVariants.werkbankOverview')}
      onClick={() => props.onPress()}
    >
      <span class="wb-tile" aria-hidden="true">
        <Glyph name="stack" />
      </span>
      <span class="wb-tip" role="presentation">
        {t('demoVariants.werkbankOverview')}
      </span>
      <Show when={props.count > 0}>
        <span class="wb-count">{props.count}</span>
      </Show>
    </button>
  );
}

export function TrayButton(props: { open: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      class="wb-entry wb-tray-button"
      data-wb-slot=""
      aria-haspopup="true"
      aria-expanded={props.open}
      aria-label={t('demoVariants.werkbankDockMore')}
      onClick={() => props.onPress()}
    >
      <span class="wb-tile" aria-hidden="true">
        <Glyph name="more" />
      </span>
      <span class="wb-tip" role="presentation">
        {t('demoVariants.werkbankDockMore')}
      </span>
    </button>
  );
}
