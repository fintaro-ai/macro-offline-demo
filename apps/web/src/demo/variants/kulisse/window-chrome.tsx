/**
 * Kulisse's window title bar, drawn inside the floating frame for every
 * window (registered in `../chromes.ts`). Over the free desk it has the name,
 * Minimize, Maximize/Restore and Close, a press on the bar starts a drag and
 * a double-click maximizes. With the stage on (the page root carries
 * `ku-stage`, which the frame reads through its frame element and hears of
 * through `PAGE_LOOK_EVENT`) the page places every window, so the bar has
 * the name, "Aside" (to the strip) and Close, and starts no drag. Where the
 * page is a tablet's (`canMaximize` false) Maximize/Restore goes as well.
 * The resize zones stay the kit layer's.
 *
 * It keeps the shared `kit-float-title` class (rounded top corners, 44 px
 * hit areas on tablets and coarse pointers) and renders in the frame's
 * document, whose root carries `[data-kit-float][data-kit='kulisse']`: its
 * styles hang under that.
 */
import { t } from '@app/lib/i18n';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import type { FloatChromeProps } from '../kit/float/float-chrome';
import { PAGE_LOOK_EVENT } from '../kit/float/frame-surface';
import { TITLE_HEIGHT } from '../kit/float/geometry';
import { Glyph } from './icons';
import { localWindowTitle } from './stage';
import './kulisse.css';

function fromButton(event: Event): boolean {
  return (event.target as Element).closest('button') !== null;
}

/** Whether the page around this frame has the stage on. */
function pageHasStage(): boolean {
  try {
    return window.frameElement?.closest('.ku-stage') != null;
  } catch {
    // A frame element of another origin is not ours to read.
    return false;
  }
}

export default function KulisseWindowChrome(props: FloatChromeProps) {
  const [stage, setStage] = createSignal(pageHasStage());
  onMount(() => {
    const read = () => setStage(pageHasStage());
    document.addEventListener(PAGE_LOOK_EVENT, read);
    onCleanup(() => document.removeEventListener(PAGE_LOOK_EVENT, read));
  });
  const canMaximize = () => !stage() && props.canMaximize !== false;
  return (
    <div
      class="kit-float-title ku-title"
      style={{ height: `${TITLE_HEIGHT}px` }}
      data-kit-float-title=""
      data-active={props.active ? '' : undefined}
      data-stage={stage() ? '' : undefined}
      onPointerDown={(event) => {
        if (!stage() && !fromButton(event)) props.onTitlePointerDown?.(event);
      }}
      onDblClick={(event) => {
        if (!fromButton(event) && canMaximize()) props.onToggleMaximize();
      }}
    >
      <span class="ku-title-text">{localWindowTitle(props.title)}</span>
      <button
        type="button"
        class="ku-title-button"
        aria-label={
          stage()
            ? t('demoVariants.kulisseAside')
            : t('demoVariants.kitWindowMinimize')
        }
        onClick={() => props.onMinimize()}
      >
        <Glyph name={stage() ? 'aside' : 'minimize'} />
      </button>
      <Show when={canMaximize()}>
        <button
          type="button"
          class="ku-title-button"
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
        class="ku-title-button"
        aria-label={t('demoVariants.kitWindowClose')}
        disabled={!props.canClose}
        onClick={() => props.onClose()}
      >
        <Glyph name="close" />
      </button>
    </div>
  );
}
