/**
 * Lotse's window title bar, drawn inside the floating frame for every
 * window (registered in `../chromes.ts`): the window's name, then Minimize,
 * Maximize/Restore and Close. A press on the bar itself (not a button)
 * starts a drag; a double-click maximizes or restores. Where the page is a
 * tablet's (`canMaximize` false) the windows fill the desk anyway, so
 * Maximize/Restore goes. The resize zones stay the kit layer's.
 *
 * It keeps the shared `kit-float-title` class (rounded top corners, 44 px
 * hit areas on tablets and coarse pointers) and renders in the frame's
 * document, whose root carries
 * `[data-kit-float][data-kit='lotse']`: its styles hang under that.
 */
import { t } from '@app/lib/i18n';
import { Show } from 'solid-js';
import type { FloatChromeProps } from '../kit/float/float-chrome';
import { TITLE_HEIGHT } from '../kit/float/geometry';
import { localWindowTitle } from '../kit/window-title';
import { Glyph } from './icons';
import './lotse.css';

function fromButton(event: Event): boolean {
  return (event.target as Element).closest('button') !== null;
}

export default function LotseWindowChrome(props: FloatChromeProps) {
  const canMaximize = () => props.canMaximize !== false;
  return (
    <div
      class="kit-float-title lo-title"
      style={{ height: `${TITLE_HEIGHT}px` }}
      data-kit-float-title=""
      data-active={props.active ? '' : undefined}
      onPointerDown={(event) => {
        if (!fromButton(event)) props.onTitlePointerDown?.(event);
      }}
      onDblClick={(event) => {
        if (!fromButton(event) && canMaximize()) props.onToggleMaximize();
      }}
    >
      <span class="lo-title-text">{localWindowTitle(props.title)}</span>
      <button
        type="button"
        class="lo-title-button"
        aria-label={t('demoVariants.kitWindowMinimize')}
        onClick={() => props.onMinimize()}
      >
        <Glyph name="minimize" />
      </button>
      <Show when={canMaximize()}>
        <button
          type="button"
          class="lo-title-button"
          aria-label={
            props.state === 'max'
              ? t('demoVariants.kitWindowRestore')
              : t('demoVariants.kitWindowMaximize')
          }
          onClick={() => props.onToggleMaximize()}
        >
          <Glyph name={props.state === 'max' ? 'restore' : 'maximize'} />
        </button>
      </Show>
      <button
        type="button"
        class="lo-title-button"
        aria-label={t('demoVariants.kitWindowClose')}
        disabled={!props.canClose}
        onClick={() => props.onClose()}
      >
        <Glyph name="close" />
      </button>
    </div>
  );
}
