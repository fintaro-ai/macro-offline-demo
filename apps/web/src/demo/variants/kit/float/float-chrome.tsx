/**
 * The default title bar of a floating window: the window's name (Macro's
 * own name for what the pane shows) and Minimize, Maximize/Restore and
 * Close. A press on the bar (not a button) starts a drag; a double-click
 * maximizes or restores. Where the page is a tablet's (`canMaximize`
 * false) the windows fill the desk anyway, so Maximize/Restore goes. It draws with Macro's `@ui` buttons and tokens, so
 * a kit without its own chrome still looks like Macro.
 * `FloatResizeHandles` are the window's eight resize zones, kept apart from
 * the title bar so a kit's own chrome keeps them. A kit draws its own title
 * bar through `../../chromes.ts`; `kitChrome` turns its loader into the
 * component a window draws.
 */
import { t } from '@app/lib/i18n';
import { lazy } from '@core/util/lazy';
import { Button } from '@ui';
import { type Component, For, Show, Suspense } from 'solid-js';
import type { WinState } from './float-store';
import { RESIZE_EDGES, type ResizeEdge, TITLE_HEIGHT } from './geometry';

export type FloatChromeProps = {
  title: string;
  state: WinState;
  active: boolean;
  /** Macro keeps its last pane open, so its window cannot close. */
  canClose: boolean;
  /**
   * Whether the window may be maximized or restored by hand (a tablet's
   * windows fill the desk anyway); true when left out.
   */
  canMaximize?: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  /** A press on the bar itself (not on a button): a drag may follow. */
  onTitlePointerDown?: (event: PointerEvent) => void;
};

function MinimizeGlyph() {
  return (
    <svg viewBox="0 0 16 16" class="size-3.5" aria-hidden="true">
      <path d="M3.5 8h9" stroke="currentColor" stroke-width="1.5" />
    </svg>
  );
}

function MaximizeGlyph(props: { maximized: boolean }) {
  return (
    <svg viewBox="0 0 16 16" class="size-3.5" aria-hidden="true" fill="none">
      <Show
        when={props.maximized}
        fallback={
          <rect
            x="3.5"
            y="3.5"
            width="9"
            height="9"
            rx="1.5"
            stroke="currentColor"
            stroke-width="1.5"
          />
        }
      >
        <rect
          x="3"
          y="5.5"
          width="7.5"
          height="7.5"
          rx="1.5"
          stroke="currentColor"
          stroke-width="1.5"
        />
        <path
          d="M5.5 3.5h5.5a1.5 1.5 0 0 1 1.5 1.5v5.5"
          stroke="currentColor"
          stroke-width="1.5"
        />
      </Show>
    </svg>
  );
}

function CloseGlyph() {
  return (
    <svg viewBox="0 0 16 16" class="size-3.5" aria-hidden="true">
      <path
        d="M4.5 4.5l7 7m0-7l-7 7"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
      />
    </svg>
  );
}

export function FloatChrome(props: FloatChromeProps) {
  const maximized = () => props.state === 'max';
  const canMaximize = () => props.canMaximize !== false;
  return (
    <div
      class="kit-float-title flex items-center gap-1 pl-3 pr-1.5"
      style={{ height: `${TITLE_HEIGHT}px` }}
      data-kit-float-title=""
      onPointerDown={(event) => {
        if ((event.target as Element).closest('button')) return;
        props.onTitlePointerDown?.(event);
      }}
      onDblClick={(event) => {
        if ((event.target as Element).closest('button')) return;
        if (canMaximize()) props.onToggleMaximize();
      }}
    >
      <span class="min-w-0 flex-1 truncate text-sm font-medium">
        {props.title}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('demoVariants.kitWindowMinimize')}
        onClick={() => props.onMinimize()}
      >
        <MinimizeGlyph />
      </Button>
      <Show when={canMaximize()}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={
            maximized()
              ? t('demoVariants.kitWindowRestore')
              : t('demoVariants.kitWindowMaximize')
          }
          onClick={() => props.onToggleMaximize()}
        >
          <MaximizeGlyph maximized={maximized()} />
        </Button>
      </Show>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('demoVariants.kitWindowClose')}
        disabled={!props.canClose}
        onClick={() => props.onClose()}
      >
        <CloseGlyph />
      </Button>
    </div>
  );
}

export type FloatResizeHandlesProps = {
  /** A press on an edge or corner zone. */
  onPointerDown: (edge: ResizeEdge, event: PointerEvent) => void;
};

/**
 * The eight resize zones of a window: 6 px along each edge, 14 px squares
 * at the corners, just outside the window's box (`float.css`), each with
 * its own cursor. Pointer targets only, hidden
 * from assistive technology (the window keyboard keys resize by snapping).
 */
export function FloatResizeHandles(props: FloatResizeHandlesProps) {
  return (
    <For each={RESIZE_EDGES}>
      {(edge) => (
        <div
          class="kit-float-resize"
          data-kit-float-resize={edge}
          aria-hidden="true"
          onPointerDown={(event) => props.onPointerDown(edge, event)}
        />
      )}
    </For>
  );
}

/** A kit's window chrome module (`../../chromes.ts`). */
export type KitChromeModule = { default: Component<FloatChromeProps> };

/**
 * The title bar a window draws: the default `FloatChrome`, or the kit's own
 * from `load`, loaded once, with the default drawn until it has, so a
 * window never shows without its controls. The load starts here, when the
 * desk is set up, not at the first window, so the kit's chrome is usually
 * there before any window draws and the default never flashes.
 */
export function kitChrome(
  load: (() => Promise<KitChromeModule>) | undefined
): Component<FloatChromeProps> {
  if (!load) return FloatChrome;
  const Own = lazy(load);
  void Own.preload();
  return (props) => (
    <Suspense fallback={<FloatChrome {...props} />}>
      <Own {...props} />
    </Suspense>
  );
}
