/**
 * One Warmthunder window: a title bar with the window's colour, name and
 * controls over its content. Where it sits comes from the layout
 * (`layout.ts`); the frame only turns a target into CSS, so every change of
 * arrangement is one transition.
 */
import { t } from '@app/lib/i18n';
import { type JSX, Show } from 'solid-js';
import type { WtWindowDef } from './catalog';
import { Icon } from './icons';
import type { Rect, Target } from './layout';
import type { WtMode } from './state';

export type WindowFrameProps = {
  def: WtWindowDef;
  target: Target;
  /** Live geometry while the window is dragged or resized. */
  moving?: Rect;
  mode: WtMode;
  /** `back`: out of focus, softly blurred and dimmed (`intro.ts`, `frameDepth`). */
  depth?: 'back';
  maximized: boolean;
  /** Where a live window is, e.g. `/mail`. */
  location?: string;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMax: () => void;
  onDragStart: (event: PointerEvent) => void;
  onResizeStart: (event: PointerEvent) => void;
  children: JSX.Element;
};

function transformOf(target: Target, moving: Rect | undefined): string {
  if (moving) return `translate3d(${moving.x}px, ${moving.y}px, 0)`;
  return `translate3d(${target.x}px, ${target.y}px, 0) rotateY(${target.ry}deg) rotateZ(${target.rz}deg) scale(${target.scale})`;
}

export function WindowFrame(props: WindowFrameProps) {
  const name = () => t(props.def.nameKey);
  const interactive = () =>
    props.target.type === 'active' || props.target.type === 'free';
  const kind = () =>
    props.def.kind === 'live'
      ? t('demoVariants.wtKindLive')
      : t('demoVariants.wtKindNative');

  return (
    <section
      class="wt-frame"
      data-wt-window={props.def.id}
      data-type={props.target.type}
      data-mode={props.mode}
      data-depth={props.moving ? undefined : props.depth}
      data-moving={props.moving ? '' : undefined}
      aria-label={name()}
      aria-hidden={props.target.type === 'hidden' ? 'true' : undefined}
      inert={props.target.type === 'hidden' ? true : undefined}
      style={{
        '--swatch': props.def.color,
        width: `${props.moving?.w ?? props.target.w}px`,
        height: `${props.moving?.h ?? props.target.h}px`,
        transform: transformOf(props.target, props.moving),
        opacity: props.target.opacity,
        'z-index': props.target.z,
      }}
      onPointerDown={() => {
        if (props.target.type === 'free') props.onFocus();
      }}
      onClick={() => {
        if (!interactive()) props.onFocus();
      }}
    >
      <header
        class="wt-titlebar"
        onPointerDown={(event) => {
          if ((event.target as Element).closest('button')) return;
          props.onDragStart(event);
        }}
        onDblClick={(event) => {
          if ((event.target as Element).closest('button')) return;
          props.onToggleMax();
        }}
      >
        <span class="wt-title-color" />
        <span class="wt-window-name">{name()}</span>
        <span class="wt-window-type">{kind()}</span>
        <Show when={props.location}>
          <span class="wt-window-route">{props.location}</span>
        </Show>
        <div class="wt-window-controls">
          <button
            type="button"
            class="wt-window-button"
            aria-label={t('demoVariants.wtWindowMinimize')}
            title={t('demoVariants.wtWindowMinimize')}
            tabIndex={interactive() ? 0 : -1}
            onClick={() => props.onMinimize()}
          >
            <Icon name="minus" />
          </button>
          <button
            type="button"
            class="wt-window-button"
            aria-label={
              props.maximized
                ? t('demoVariants.wtWindowRestore')
                : t('demoVariants.wtWindowMaximize')
            }
            title={
              props.maximized
                ? t('demoVariants.wtWindowRestore')
                : t('demoVariants.wtWindowMaximize')
            }
            tabIndex={interactive() ? 0 : -1}
            onClick={() => props.onToggleMax()}
          >
            <Icon name={props.maximized ? 'contract' : 'expand'} />
          </button>
          <button
            type="button"
            class="wt-window-button"
            data-close
            aria-label={t('demoVariants.wtWindowClose')}
            title={t('demoVariants.wtWindowClose')}
            tabIndex={interactive() ? 0 : -1}
            onClick={() => props.onClose()}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>
      <div class="wt-surface">{props.children}</div>
      <Show when={props.mode === 'free' && interactive() && !props.maximized}>
        <span
          class="wt-resize"
          role="presentation"
          title={t('demoVariants.wtWindowResize')}
          onPointerDown={(event) => props.onResizeStart(event)}
        />
      </Show>
    </section>
  );
}
