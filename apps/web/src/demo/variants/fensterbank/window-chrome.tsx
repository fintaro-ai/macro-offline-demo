/**
 * Fensterbank's window title bar, drawn inside the floating frame for every
 * window (registered in `../chromes.ts`): the window's name, then Minimize,
 * Maximize/Restore and Close, at the right. A root window's name is its
 * module's in the interface language (`window-title.ts`). A press on the bar
 * itself (not a button) starts a drag; a double-click maximizes or restores.
 * Where the page is a tablet's (`canMaximize` false) the windows fill the desk
 * anyway, so Maximize/Restore goes. The resize zones stay the kit layer's.
 *
 * The maximize button carries the snap layouts flyout (`snap-flyout.tsx`):
 * it opens after the pointer rests on the button, on a long press on touch
 * and on ArrowDown from the keyboard. A cell asks the page, through a DOM
 * event on the frame element (`page-link.ts`), to snap this window; the page
 * owns the window ops. The bar also forwards Ctrl+Alt+Tab, which the frame
 * would otherwise keep from the page.
 *
 * It keeps the shared `kit-float-title` class (rounded top corners, 44 px
 * hit areas on tablets and coarse pointers) and renders in the frame's
 * document, whose root carries
 * `[data-kit-float][data-kit='fensterbank']`: its styles hang under that.
 */
import { t } from '@app/lib/i18n';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import type { FloatChromeProps } from '../kit/float/float-chrome';
import { type SnapZone, TITLE_HEIGHT } from '../kit/float/geometry';
import { Glyph } from './icons';
import { forwardSwitchKeys, requestPreview, requestSnap } from './page-link';
import { SnapFlyout } from './snap-flyout';
import { localWindowTitle } from './window-title';
import './fensterbank.css';

/** The pointer rests on Maximize this long before the layouts open. */
export const FLYOUT_REST_MS = 350;
/** A touch held on Maximize this long opens the layouts. */
export const FLYOUT_PRESS_MS = 450;
/** The pointer may leave for this long (the gap to the flyout) without closing it. */
export const FLYOUT_LEAVE_MS = 200;

function fromButton(event: Event): boolean {
  return (event.target as Element).closest('button') !== null;
}

export default function FensterbankWindowChrome(props: FloatChromeProps) {
  const canMaximize = () => props.canMaximize !== false;
  const [open, setOpen] = createSignal<'pointer' | 'keyboard'>();
  let bar: HTMLDivElement | undefined;
  let maximize: HTMLButtonElement | undefined;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let leave: ReturnType<typeof setTimeout> | undefined;
  /** The long press opened the layouts: the click it ends is not a maximize. */
  let swallowClick = false;

  const view = () => bar?.ownerDocument.defaultView ?? undefined;
  const pane = () =>
    bar?.closest('[data-split-pane]')?.getAttribute('data-split-pane') ?? '';

  onMount(() => {
    const frame = view();
    if (frame) onCleanup(forwardSwitchKeys(frame));
  });
  onCleanup(() => {
    clearTimeout(rest);
    clearTimeout(leave);
    const frame = view();
    if (frame && open()) requestPreview(frame, undefined);
  });

  const close = (focusButton = false) => {
    clearTimeout(rest);
    clearTimeout(leave);
    setOpen(undefined);
    const frame = view();
    if (frame) requestPreview(frame, undefined);
    if (focusButton) maximize?.focus();
  };
  const show = (how: 'pointer' | 'keyboard') => {
    clearTimeout(leave);
    setOpen(how);
  };
  const snapTo = (zone: SnapZone) => {
    const frame = view();
    const id = pane();
    close();
    if (frame && id) requestSnap(frame, id, zone);
  };

  return (
    <div
      ref={bar}
      class="kit-float-title fb-title"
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
      <span class="fb-title-text">{localWindowTitle(props.title)}</span>
      <button
        type="button"
        class="fb-title-button"
        aria-label={t('demoVariants.kitWindowMinimize')}
        onClick={() => props.onMinimize()}
      >
        <Glyph name="minimize" />
      </button>
      <Show when={canMaximize()}>
        <div
          class="fb-maximize"
          onPointerEnter={(event) => {
            if (event.pointerType === 'touch') return;
            clearTimeout(leave);
            if (open()) return;
            clearTimeout(rest);
            rest = setTimeout(() => show('pointer'), FLYOUT_REST_MS);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'touch') return;
            clearTimeout(rest);
            if (!open()) return;
            clearTimeout(leave);
            leave = setTimeout(() => close(), FLYOUT_LEAVE_MS);
          }}
        >
          <button
            ref={maximize}
            type="button"
            class="fb-title-button"
            data-fb-maximize
            aria-haspopup="menu"
            aria-expanded={open() !== undefined}
            aria-label={
              props.state === 'max'
                ? t('demoVariants.kitWindowRestore')
                : t('demoVariants.kitWindowMaximize')
            }
            onPointerDown={(event) => {
              if (event.pointerType !== 'touch') return;
              clearTimeout(rest);
              rest = setTimeout(() => {
                swallowClick = true;
                show('pointer');
              }, FLYOUT_PRESS_MS);
            }}
            onPointerUp={() => clearTimeout(rest)}
            onPointerCancel={() => clearTimeout(rest)}
            onContextMenu={(event) => {
              // A long press on touch shows the layouts, not a menu.
              if (swallowClick) event.preventDefault();
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                show('keyboard');
              }
            }}
            onClick={() => {
              if (swallowClick) {
                swallowClick = false;
                return;
              }
              close();
              props.onToggleMaximize();
            }}
          >
            <Glyph name={props.state === 'max' ? 'restore' : 'maximize'} />
          </button>
          <Show when={open()}>
            {(how) => (
              <SnapFlyout
                current={props.state === 'max' ? 'max' : 'none'}
                focusFirst={how() === 'keyboard'}
                onSnap={snapTo}
                onPreview={(zone) => {
                  const frame = view();
                  if (frame) requestPreview(frame, zone);
                }}
                onEscape={() => close(true)}
              />
            )}
          </Show>
        </div>
      </Show>
      <button
        type="button"
        class="fb-title-button"
        aria-label={t('demoVariants.kitWindowClose')}
        disabled={!props.canClose}
        onClick={() => props.onClose()}
      >
        <Glyph name="close" />
      </button>
    </div>
  );
}
