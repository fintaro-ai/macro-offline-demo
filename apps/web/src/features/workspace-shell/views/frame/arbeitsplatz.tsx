import { t } from '@app/lib/i18n';
import ColumnsIcon from '@icon/system/regular/columns.svg';
import DotsSixVerticalIcon from '@icon/system/regular/dots-six-vertical.svg';
import SquareIcon from '@icon/system/regular/square.svg';
import StackIcon from '@icon/system/regular/stack.svg';
import XIcon from '@icon/system/regular/x.svg';
import {
  type Component,
  createMemo,
  createSignal,
  ErrorBoundary,
  For,
  type JSX,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { match } from 'ts-pattern';
import { type ScreenId, screenById } from '../../core/nav';
import type { Arbeitsweise } from '../../core/shell-types';
import {
  ANORDNUNG_EVENT,
  type Anordnung,
  type AnordnungEvent,
  announceLayout,
  readSavedLayout,
  type WorkplaceLayout,
  WorkplaceLayoutContext,
  writeSavedLayout,
} from '../../primitives/workplace';
import { WorkspacePage } from '../pages';
import { navLabel } from './labels';

type Layout = WorkplaceLayout;

const MODES: readonly Anordnung[] = ['fokus', 'duo', 'frei'];

/** Without a saved choice: the onboarding's way of working ("both" = duo with chat). */
function defaultLayout(arbeitsweise: Arbeitsweise | undefined): Layout {
  return arbeitsweise === 'beides'
    ? { modus: 'duo', zweiter: 'chat', weitere: [], pos: {} }
    : { modus: 'fokus', weitere: [], pos: {} };
}

/**
 * The workplace's layouts: the shown page alone (focus), beside a second
 * screen (duo), or in a window with up to two more, offset and draggable
 * (free). The buttons for them sit at the right of the team bar
 * (`LayoutButtons`). The layout is the person's saved one on this device,
 * else the default for their way of working; both follow `/me` as it loads.
 * Every workplace of the page (the frame's and the sidebar's) shows the same
 * layout: a save is announced on the window.
 */
export function createWorkplace(props: {
  screens: () => ScreenId[];
  active: () => ScreenId | undefined;
  personaId: () => string | undefined;
  arbeitsweise: () => Arbeitsweise | undefined;
  enabled: () => boolean;
}) {
  // The layout chosen on this page, for whom: it wins over storage, also when storage fails
  const [chosen, setChosen] = createSignal<{
    persona: string;
    layout: Layout;
  }>();
  const saved = createMemo(() => {
    const id = props.personaId();
    return id ? readSavedLayout(id) : null;
  });
  const layout = (): Layout => {
    const id = props.personaId();
    const c = chosen();
    if (c && c.persona === id) return c.layout;
    return saved() ?? defaultLayout(props.arbeitsweise());
  };
  const save = (next: Layout) => {
    const persona = props.personaId();
    if (!persona) return;
    setChosen({ persona, layout: next });
    writeSavedLayout(persona, next);
    announceLayout({ art: 'gesichert', persona, layout: next });
  };

  const [wide, setWide] = createSignal(false);
  onMount(() => {
    const onLayout = (e: Event) => {
      const detail = (e as CustomEvent<AnordnungEvent>).detail;
      match(detail)
        .with({ art: 'gesichert' }, (d) => {
          setChosen({ persona: d.persona, layout: d.layout });
        })
        .with({ art: 'wunsch' }, (d) =>
          save({
            ...layout(),
            modus: d.modus,
            ...(d.zweiter ? { zweiter: d.zweiter } : {}),
          })
        )
        .exhaustive();
    };
    window.addEventListener(ANORDNUNG_EVENT, onLayout);
    const mq = window.matchMedia('(min-width: 1100px)');
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    onCleanup(() => {
      window.removeEventListener(ANORDNUNG_EVENT, onLayout);
      mq.removeEventListener('change', sync);
    });
  });
  const others = () => props.screens().filter((s) => s !== props.active());
  const mode = (): Anordnung =>
    props.enabled() && wide() && others().length ? layout().modus : 'fokus';
  const second = () => {
    const chosenSecond = layout().zweiter;
    return chosenSecond && others().includes(chosenSecond)
      ? chosenSecond
      : others()[0];
  };
  const more = () => {
    const kept = layout()
      .weitere.filter((s) => others().includes(s))
      .slice(0, 2);
    if (!layout().weitere.length)
      for (const s of others())
        if (kept.length < 2 && !kept.includes(s)) kept.push(s);
    return kept;
  };
  /** The screens shown in a window beside the page (duo, free). */
  const windowed = (): ScreenId[] => {
    const m = mode();
    if (m === 'duo') {
      const s = second();
      return s ? [s] : [];
    }
    return m === 'frei' ? more() : [];
  };
  return {
    layout,
    save,
    mode,
    second,
    more,
    others,
    windowed,
    canChoose: () => props.enabled() && wide() && props.screens().length > 1,
  };
}

export type Workplace = ReturnType<typeof createWorkplace>;

const MODE_ICONS: Record<
  Anordnung,
  Component<JSX.SvgSVGAttributes<SVGSVGElement>>
> = { fokus: SquareIcon, duo: ColumnsIcon, frei: StackIcon };

function modeLabel(mode: Anordnung) {
  if (mode === 'fokus') return t('workspaceShell.layoutFocus');
  return mode === 'duo'
    ? t('workspaceShell.layoutDuo')
    : t('workspaceShell.layoutFree');
}

function modeHint(mode: Anordnung) {
  if (mode === 'fokus') return t('workspaceShell.layoutFocusHint');
  return mode === 'duo'
    ? t('workspaceShell.layoutDuoHint')
    : t('workspaceShell.layoutFreeHint');
}

/** Focus · Duo · Free, at the right of the team bar. */
export function LayoutButtons(props: { workplace: Workplace }) {
  return (
    <Show when={props.workplace.canChoose()}>
      <div
        class="flex items-center gap-0.5 rounded-full bg-ws-glass-hi p-0.5"
        role="group"
        aria-label={t('workspaceShell.layout')}
      >
        <For each={MODES}>
          {(id) => (
            <button
              type="button"
              onClick={() =>
                props.workplace.save({ ...props.workplace.layout(), modus: id })
              }
              aria-pressed={props.workplace.mode() === id}
              aria-label={modeLabel(id)}
              title={modeHint(id)}
              class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition"
              classList={{
                'bg-ws-glass-strong text-ws-ink shadow-[0_2px_8px_rgba(31,38,60,.12)]':
                  props.workplace.mode() === id,
                'text-ws-muted hover:text-ws-ink':
                  props.workplace.mode() !== id,
              }}
            >
              <Dynamic
                component={MODE_ICONS[id]}
                class="size-[14px]"
                aria-hidden="true"
              />
              <span class="hidden 2xl:inline">{modeLabel(id)}</span>
            </button>
          )}
        </For>
      </div>
    </Show>
  );
}

/**
 * The workplace's area: the shown page (`children`, the app's split layout)
 * stays in one element whatever the layout, so switching never remounts it;
 * the other windows show their screens' pages beside it.
 */
export function WorkplaceArea(props: {
  workplace: Workplace;
  active: ScreenId | undefined;
  children: JSX.Element;
}) {
  const w = props.workplace;
  const [top, setTop] = createSignal<string>('haupt');
  let area: HTMLDivElement | undefined;
  const title = () =>
    props.active ? navLabel(props.active) : t('workspaceShell.screen');

  const startDrag = (id: string) => (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button,select')) return;
    const el = document.getElementById(`ws-fenster-${id}`);
    const start = w.layout().pos[id] ?? {
      x: el?.offsetLeft ?? 0,
      y: el?.offsetTop ?? 0,
    };
    const rect = area?.getBoundingClientRect();
    if (!rect) return;
    setTop(id);
    // Hold the pointer: over an embedded page no pointerup would arrive and the window would stick
    const grip = e.currentTarget as HTMLElement;
    grip.setPointerCapture(e.pointerId);
    const place = (ev: PointerEvent) => ({
      x: Math.max(
        -20,
        Math.min(rect.width - 220, start.x + (ev.clientX - e.clientX))
      ),
      y: Math.max(
        0,
        Math.min(rect.height - 60, start.y + (ev.clientY - e.clientY))
      ),
    });
    const move = (ev: PointerEvent) => {
      const p = place(ev);
      const target = document.getElementById(`ws-fenster-${id}`);
      if (!target) return;
      target.style.left = `${p.x}px`;
      target.style.top = `${p.y}px`;
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (grip.hasPointerCapture(e.pointerId))
        grip.releasePointerCapture(e.pointerId);
      w.save({ ...w.layout(), pos: { ...w.layout().pos, [id]: place(ev) } });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  return (
    <WorkplaceLayoutContext.Provider value={w.mode}>
      <div
        ref={area}
        data-ws-mode={w.mode()}
        class="relative min-h-0 min-w-0 flex-1"
        classList={{
          'grid grid-cols-2 gap-3 px-3 pt-3 pb-3 md:pr-4': w.mode() === 'duo',
          'mx-3 mt-3 mb-3 md:mr-4': w.mode() === 'frei',
        }}
      >
        <div
          class="min-h-0 min-w-0"
          classList={{
            'size-full': w.mode() === 'fokus',
            'ws-card flex h-full flex-col overflow-hidden !p-0':
              w.mode() !== 'fokus',
            'absolute inset-y-0 left-0 w-[56%]': w.mode() === 'frei',
          }}
          style={{
            'z-index':
              w.mode() === 'frei' ? (top() === 'haupt' ? 5 : 1) : undefined,
            // Like Stage Manager: the large screen shares its mini desktop's name
            'view-transition-name':
              w.mode() === 'fokus' && props.active
                ? `screen-${props.active}`
                : undefined,
            'view-transition-class': 'ws-stage-wechsel',
          }}
          onPointerDown={() => setTop('haupt')}
        >
          <Show when={w.mode() !== 'fokus'}>
            <WindowHead title={title()} active />
          </Show>
          <div
            class="min-h-0 min-w-0"
            classList={{
              'size-full': w.mode() === 'fokus',
              'ws-fenster-inhalt flex-1': w.mode() !== 'fokus',
            }}
          >
            {props.children}
          </div>
        </div>
        <Show when={w.mode() === 'duo' ? w.second() : undefined}>
          {(second) => (
            <Window
              screen={second()}
              choice={{
                options: w.others(),
                set: (s) => w.save({ ...w.layout(), zweiter: s }),
              }}
            />
          )}
        </Show>
        <Show when={w.mode() === 'frei'}>
          <For each={w.more()}>
            {(s, i) => {
              const p = () => w.layout().pos[s];
              return (
                <div
                  id={`ws-fenster-${s}`}
                  class="absolute"
                  style={{
                    // Start right of the main window, so its title and screen picker stay reachable
                    left: p() ? `${p()?.x}px` : `${58 + Math.min(i(), 3) * 2}%`,
                    top: p() ? `${p()?.y}px` : `${3 + i() * 9}%`,
                    width: 'min(40%, 600px)',
                    height: '72%',
                    'z-index': top() === s ? 6 : 2 + i(),
                  }}
                  onPointerDown={() => setTop(s)}
                >
                  <Window
                    screen={s}
                    grip={startDrag(s)}
                    choice={{
                      options: w
                        .others()
                        .filter((x) => x === s || !w.more().includes(x)),
                      set: (n) =>
                        w.save({
                          ...w.layout(),
                          weitere: w.more().map((x) => (x === s ? n : x)),
                        }),
                    }}
                    close={() => {
                      const rest = w.more().filter((x) => x !== s);
                      w.save({
                        ...w.layout(),
                        weitere: rest,
                        modus: rest.length ? 'frei' : 'fokus',
                      });
                    }}
                  />
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </WorkplaceLayoutContext.Provider>
  );
}

function WindowHead(props: {
  title: string;
  active?: boolean;
  choice?: {
    value: ScreenId;
    options: ScreenId[];
    set: (s: ScreenId) => void;
  };
  grip?: (e: PointerEvent) => void;
  close?: () => void;
}) {
  return (
    <header
      class="flex h-10 shrink-0 items-center gap-2 border-b border-ws-line px-3.5"
      classList={{ 'cursor-grab active:cursor-grabbing': !!props.grip }}
      onPointerDown={(e) => props.grip?.(e)}
    >
      <span
        class="h-2.5 w-2.5 rounded-full"
        style={{
          background: props.active ? 'var(--ws-accent)' : 'var(--ws-line)',
        }}
      />
      <Show
        when={props.choice}
        fallback={<span class="text-sm font-semibold">{props.title}</span>}
      >
        {(choice) => (
          <select
            class="rounded-md bg-transparent text-sm font-semibold outline-none"
            value={choice().value}
            onChange={(e) => choice().set(e.currentTarget.value as ScreenId)}
            aria-label={t('workspaceShell.windowScreen')}
          >
            <For each={choice().options}>
              {(o) => <option value={o}>{navLabel(o)}</option>}
            </For>
          </select>
        )}
      </Show>
      <span class="ws-eyebrow !text-[10px]">
        {props.active
          ? t('workspaceShell.windowActive')
          : t('workspaceShell.windowScreenTag')}
      </span>
      <span class="flex-1" />
      <Show when={props.grip}>
        <DotsSixVerticalIcon
          class="size-[15px] rotate-90 text-ws-muted"
          aria-hidden="true"
        />
      </Show>
      <Show when={props.close}>
        <button
          type="button"
          onClick={() => props.close?.()}
          class="rounded-full p-1 text-ws-muted hover:bg-ws-glass-hi hover:text-ws-ink"
          aria-label={t('workspaceShell.closeWindow')}
        >
          <XIcon class="size-[15px]" aria-hidden="true" />
        </button>
      </Show>
    </header>
  );
}

/** A window with another screen's page, beside the shown one. */
function Window(props: {
  screen: ScreenId;
  choice: { options: ScreenId[]; set: (s: ScreenId) => void };
  grip?: (e: PointerEvent) => void;
  close?: () => void;
}) {
  const page = () => screenById(props.screen)?.page ?? '';
  return (
    <section
      class="ws-card flex h-full min-h-0 flex-col overflow-hidden !p-0"
      aria-label={t('workspaceShell.windowLabel', {
        name: navLabel(props.screen),
      })}
    >
      <WindowHead
        title={navLabel(props.screen)}
        choice={{ value: props.screen, ...props.choice }}
        grip={props.grip}
        close={props.close}
      />
      <div
        class="ws-fenster-inhalt @container min-h-0 flex-1 overflow-auto"
        data-workspace-page=""
      >
        <ErrorBoundary
          fallback={
            <p class="p-6 text-sm text-ws-muted">
              {t('workspaceShell.pageFailed')}
            </p>
          }
        >
          <Show when={page()} keyed>
            {(id) => (
              <WorkspacePage
                id={id}
                fallback={() => (
                  <p class="p-6 text-sm text-ws-muted">
                    {t('workspaceShell.pageMissing')}
                  </p>
                )}
              />
            )}
          </Show>
        </ErrorBoundary>
      </div>
    </section>
  );
}
