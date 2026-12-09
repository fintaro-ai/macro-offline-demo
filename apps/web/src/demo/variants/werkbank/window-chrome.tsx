/**
 * Werkbank's window title bar, drawn inside the floating frame for every
 * window (registered in `../chromes.ts`): three round buttons at the left
 * (Close, Minimize, Zoom, in the kit's own violet, teal and rose), the
 * window's name in the middle. A press on the bar itself (not a button)
 * starts a drag; a double-click zooms or gives the size back. Where the page
 * is a tablet's (`canMaximize` false) the windows fill the desk anyway, so
 * Zoom is shown dimmed and does nothing. The resize zones stay the kit
 * layer's.
 *
 * It keeps the shared `kit-float-title` class (rounded top corners, 44 px
 * hit areas on tablets and coarse pointers) and renders in the frame's
 * document, whose root carries `[data-kit-float][data-kit='werkbank']`: its
 * styles hang under that.
 */
import { t } from '@app/lib/i18n';
import type { FloatChromeProps } from '../kit/float/float-chrome';
import { TITLE_HEIGHT } from '../kit/float/geometry';
import { localWindowTitle } from './desk';
import { DotGlyph } from './icons';
import './werkbank.css';

function fromButton(event: Event): boolean {
  return (event.target as Element).closest('button') !== null;
}

export default function WerkbankWindowChrome(props: FloatChromeProps) {
  const canMaximize = () => props.canMaximize !== false;
  const zoomed = () => props.state === 'max';
  return (
    <div
      class="kit-float-title wb-title"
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
      <span class="wb-dots">
        <button
          type="button"
          class="wb-dot"
          data-dot="close"
          aria-label={t('demoVariants.kitWindowClose')}
          disabled={!props.canClose}
          onClick={() => props.onClose()}
        >
          <DotGlyph kind="close" />
        </button>
        <button
          type="button"
          class="wb-dot"
          data-dot="minimize"
          aria-label={t('demoVariants.kitWindowMinimize')}
          onClick={() => props.onMinimize()}
        >
          <DotGlyph kind="minimize" />
        </button>
        <button
          type="button"
          class="wb-dot"
          data-dot="zoom"
          aria-label={
            zoomed()
              ? t('demoVariants.kitWindowRestore')
              : t('demoVariants.kitWindowMaximize')
          }
          disabled={!canMaximize()}
          onClick={() => props.onToggleMaximize()}
        >
          <DotGlyph kind="zoom" zoomed={zoomed()} />
        </button>
      </span>
      <span class="wb-title-text">{localWindowTitle(props.title)}</span>
      <span class="wb-title-balance" aria-hidden="true" />
    </div>
  );
}
