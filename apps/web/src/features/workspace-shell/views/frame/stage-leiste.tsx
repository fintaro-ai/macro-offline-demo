import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import {
  createEffect,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { NavIcon } from '../../components/nav-icon';
import {
  activeItem,
  type NavItem,
  type ScreenId,
  screenById,
} from '../../core/nav';
import { navLabel } from './labels';
import { PagePreview } from './page-preview';
import { stageTransition, stageTransitionDone } from './stage-transition';

/** How large a screen is "thought" before it is scaled down. */
const VIRTUAL = { w: 1280, h: 800 };
const HEAD = 15;

/**
 * The sidebar's mini desktops, after Apple's Stage Manager: the other screens
 * as small, slightly tilted windows with their real content and the app's
 * symbol at the bottom left. A click brings the screen to the front; the
 * current one moves into the bar. All windows lie on ONE tilted plane with a
 * shared vanishing point, and the switch is animated (the mini desktop and
 * the large screen share a view-transition name). The open screen stays
 * mounted (hidden), so it is there when it shrinks back into the bar; so do
 * the screens the workplace shows in a window (duo, free), without content.
 */
export function StageLeiste(props: {
  screens: ScreenId[];
  active: ScreenId | undefined;
  /** Screens the workplace shows in a window (duo, free): left out like the active one. */
  windowed: ScreenId[];
  page: string | undefined;
  modules: NavItem[];
  onOpen: (page: string) => void;
}) {
  let box: HTMLElement | undefined;
  const others = () => props.screens.filter((s) => s !== props.active);
  const listed = () => others().filter((s) => !props.windowed.includes(s));
  const [height, setHeight] = createSignal(96);
  const width = () => Math.min(196, Math.round(height() * 1.6));

  // Fit the windows to the space: all other screens without scrolling
  const measure = () => {
    if (!box) return;
    const n = Math.max(1, listed().length);
    // Space minus padding top/bottom (16) and per window gap + the symbol sticking out (16 + 9)
    const free = box.clientHeight - 16 - n * 25;
    setHeight(Math.round(Math.max(58, Math.min(124, free / n))));
  };
  onMount(() => {
    if (!box) return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    onCleanup(() => observer.disconnect());
  });
  createEffect(on(() => listed().length, measure));

  // The new screen has drawn: take the transition's second snapshot
  createEffect(on(() => props.page, stageTransitionDone, { defer: true }));

  const moduleActive = () => activeItem(props.modules, props.page);

  return (
    <div class="flex min-h-0 flex-1 flex-col">
      <nav
        ref={box}
        class="ws-stage-leiste min-h-0 flex-1 overflow-y-auto pt-1 pr-3 pb-3 pl-5"
        aria-label={t('workspaceShell.screens')}
      >
        <div class="ws-stage-ebene flex flex-col gap-4">
          <For each={props.screens}>
            {(id, i) => (
              <MiniDesktop
                id={id}
                front={id === props.active || props.windowed.includes(id)}
                width={width()}
                height={height()}
                delay={300 + i() * 350}
                variant={i() % 2 ? 'nacht' : 'glut'}
                from={props.page}
                onOpen={props.onOpen}
              />
            )}
          </For>
        </div>
        <Show when={others().length === 0}>
          <p class="text-xs text-ws-muted">{t('workspaceShell.onlyScreen')}</p>
        </Show>
      </nav>
      <Show when={props.modules.length > 0}>
        <div class="border-t border-ws-line px-3 pt-2">
          <div class="ws-eyebrow mb-1 px-1 !text-[10px]">
            {t('workspaceShell.modules')}
          </div>
          <For each={props.modules}>
            {(m) => (
              <button
                type="button"
                onClick={() => props.onOpen(m.page)}
                aria-current={m.page === moduleActive() ? 'page' : undefined}
                class="flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-left text-sm transition"
                classList={{
                  'bg-ws-glass-strong font-semibold text-ws-ink':
                    m.page === moduleActive(),
                  'text-ws-muted hover:bg-ws-glass-hi hover:text-ws-ink':
                    m.page !== moduleActive(),
                }}
              >
                <NavIcon name={m.icon} size={16} />
                {navLabel(m.label)}
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

function MiniDesktop(props: {
  id: ScreenId;
  /** Shown large (the active screen, or in a window): the mini desktop rests, hidden and without content. */
  front: boolean;
  width: number;
  height: number;
  delay: number;
  variant: 'glut' | 'nacht';
  from: string | undefined;
  onOpen: (page: string) => void;
}) {
  const screen = () => screenById(props.id);
  // Staggered, so the actual page finishes first; hidden on touch devices
  const [load, setLoad] = createSignal(false);
  onMount(() => {
    if (isTouchDevice()) return;
    const timer = setTimeout(() => setLoad(true), props.delay);
    onCleanup(() => clearTimeout(timer));
  });
  const open = (event: MouseEvent) => {
    const target = screen()?.page;
    if (!target) return;
    event.preventDefault();
    if (!stageTransition(props.from, target, () => props.onOpen(target)))
      props.onOpen(target);
  };
  return (
    <Show when={screen()}>
      {(s) => (
        <a
          href={`#/workspace/${s().page}`}
          class="ws-stage-desktop group relative shrink-0"
          classList={{ hidden: props.front, block: !props.front }}
          style={{ width: `${props.width}px` }}
          aria-label={t('workspaceShell.bringToFront', {
            name: navLabel(s().id),
          })}
          title={navLabel(s().id)}
          aria-hidden={props.front || undefined}
          tabIndex={props.front ? -1 : undefined}
          onClick={(event) => {
            if (
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey ||
              event.button !== 0
            )
              return;
            open(event);
          }}
        >
          <div
            class="ws-stage-rahmen relative"
            style={{ width: `${props.width}px`, height: `${props.height}px` }}
          >
            {/* Same name as the large screen: the browser morphs one into the other */}
            <div
              class="ws-stage-fenster"
              style={{
                width: `${props.width}px`,
                height: `${props.height}px`,
                'view-transition-name': props.front
                  ? undefined
                  : `screen-${props.id}`,
                'view-transition-class': 'ws-stage-wechsel',
              }}
            >
              <div class="ws-stage-kopf" style={{ height: `${HEAD}px` }}>
                <i />
                <i />
                <i />
                <span>{navLabel(s().id)}</span>
              </div>
              <div
                class="relative overflow-hidden"
                style={{ height: `${props.height - HEAD}px` }}
              >
                <PagePreview
                  page={s().page}
                  screen={s().id}
                  width={props.width}
                  height={props.height - HEAD}
                  virtual={VIRTUAL.w}
                  load={load() && !props.front}
                  variant={props.variant}
                />
              </div>
            </div>
            {/* The app's symbol at the bottom left, as in Stage Manager */}
            <span class={`ws-stage-symbol ${props.variant}`} aria-hidden="true">
              <NavIcon name={s().icon} size={15} />
            </span>
          </div>
        </a>
      )}
    </Show>
  );
}
