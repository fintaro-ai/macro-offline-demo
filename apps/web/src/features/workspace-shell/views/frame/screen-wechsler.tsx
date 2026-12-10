import { t } from '@app/lib/i18n';
import CaretLeftIcon from '@icon/system/regular/caret-left.svg';
import CaretRightIcon from '@icon/system/regular/caret-right.svg';
import ColumnsIcon from '@icon/system/regular/columns.svg';
import XIcon from '@icon/system/regular/x.svg';
import {
  createEffect,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { NavIcon } from '../../components/nav-icon';
import { type ScreenId, screenById } from '../../core/nav';
import { navLabel, screenMotto, screenTitle } from './labels';
import { PagePreview } from './page-preview';

/**
 * The screen switcher: a curved 3D carousel with the large title of the card
 * in front, in the app's glass look. The workplace stays blurred behind it;
 * the cards are glass windows with the live content. Opens from the round
 * button in the sidebar's notch (in the team bar on phones) or with ⌘K /
 * Ctrl+K, and shows only the person's screens. ← → / swipe / wheel turn it,
 * Enter or a click on the middle card opens, Esc closes.
 */
export function ScreenWechsler(props: {
  screens: ScreenId[];
  active: ScreenId | undefined;
  touch: boolean;
  onOpen: (page: string) => void;
}) {
  const [open, setOpen] = createSignal(false);
  let sideButton: HTMLButtonElement | undefined;
  // Where focus was before opening: the open switcher owns the keyboard and gives focus back on closing
  let returnFocus: HTMLElement | null = null;
  const withButton = () => props.screens.length >= 2;
  // Into the app root, not <body>: the overview then shares the stacking context of the demo button (z 90 over this z 89), so that stays reachable.
  const overlayMount = () =>
    document.querySelector<HTMLElement>('[data-ws-frame]') ?? document.body;

  const show = () => {
    const before = document.activeElement;
    returnFocus =
      before instanceof HTMLElement && before !== document.body ? before : null;
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    const target = returnFocus?.isConnected ? returnFocus : sideButton;
    returnFocus = null;
    target?.focus();
  };

  onMount(() => {
    // Captured on the window, before the app's own ⌘K (the command menu), but
    // only from the page itself: while typing or in another dialog or menu the
    // app's command menu keeps it. The open switcher closes with it again.
    const onKey = (e: KeyboardEvent) => {
      if (
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== 'k' ||
        !withButton()
      )
        return;
      if (!open() && !shortcutIsOurs()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (open()) close();
      else show();
    };
    window.addEventListener('keydown', onKey, true);
    onCleanup(() => window.removeEventListener('keydown', onKey, true));
  });

  // On desktops the button sits in a notch of the sidebar; the notch is cut only while it exists.
  createEffect(
    on(
      () => withButton() && !props.touch,
      (notch) => {
        const sidebar = document.querySelector('[data-seitenleiste]');
        if (!notch || !sidebar) return;
        sidebar.classList.add('ws-mit-kerbe');
        onCleanup(() => sidebar.classList.remove('ws-mit-kerbe'));
      }
    )
  );

  return (
    <Show when={withButton()}>
      <Show
        when={props.touch}
        fallback={
          // Through a portal into <body>: the glass team bar (backdrop-filter)
          // would otherwise anchor `position: fixed` to itself.
          <Portal>
            <div data-workspace-root>
              <button
                ref={sideButton}
                type="button"
                onClick={show}
                class="ws-screens-seitlich grid"
                classList={{ invisible: open() }}
                aria-haspopup="dialog"
                aria-expanded={open()}
                aria-label={t('workspaceShell.screensShortcut')}
              >
                <ColumnsIcon class="size-[18px]" aria-hidden="true" />
                <span class="ws-screens-seitlich-hinweis" aria-hidden="true">
                  {t('workspaceShell.screens')} <kbd>⌘K</kbd>
                </span>
              </button>
            </div>
          </Portal>
        }
      >
        <button
          type="button"
          onClick={show}
          class="flex shrink-0 items-center gap-1.5 rounded-full bg-ws-glass-hi px-3 py-2 text-xs font-semibold text-ws-ink shadow-[0_2px_8px_rgba(31,38,60,.08)] transition hover:bg-ws-glass-strong"
          aria-haspopup="dialog"
          aria-expanded={open()}
          aria-label={t('workspaceShell.switchScreen')}
        >
          <ColumnsIcon class="size-[15px]" aria-hidden="true" />
          <span class="hidden sm:inline">{t('workspaceShell.screens')}</span>
        </button>
      </Show>
      <Show when={open()}>
        <Portal mount={overlayMount()}>
          <div data-workspace-root>
            <Carousel
              screens={props.screens}
              active={props.active}
              close={close}
              onOpen={props.onOpen}
            />
          </div>
        </Portal>
      </Show>
    </Show>
  );
}

function Carousel(props: {
  screens: ScreenId[];
  active: ScreenId | undefined;
  close: () => void;
  onOpen: (page: string) => void;
}) {
  const n = () => props.screens.length;
  const start = Math.max(0, props.screens.indexOf(props.active as ScreenId));
  // A fraction while swiping, so the cards follow; rounded = the middle card
  const [pos, setPos] = createSignal(start);
  const [dragging, setDragging] = createSignal(false);
  const [vw, setVw] = createSignal(window.innerWidth);
  const [vh, setVh] = createSignal(window.innerHeight);
  const middle = () => ((Math.round(pos()) % n()) + n()) % n();
  const focused = () => props.screens[middle()] as ScreenId;
  let drag: { x: number; pos: number; moved: boolean } | null = null;
  let wheel = 0;
  let dialog: HTMLDivElement | undefined;
  // The front card, found by its index: always the current one, also right after a turn
  const middleCard = () =>
    dialog?.querySelector<HTMLButtonElement>(`[data-karte="${middle()}"]`);
  /** The switcher's own buttons (close, arrows, dots) keep Enter; anywhere else it opens the front card. */
  const keepsEnter = (target: EventTarget | null) =>
    target instanceof HTMLButtonElement &&
    dialog?.contains(target) === true &&
    target.dataset.karte === undefined;

  const openScreen = (id: ScreenId) => {
    props.close();
    const s = screenById(id);
    if (s && id !== props.active) props.onOpen(s.page);
  };

  onMount(() => {
    const resize = () => {
      setVw(window.innerWidth);
      setVh(window.innerHeight);
    };
    window.addEventListener('resize', resize);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Captured on the window while open: the keys are the switcher's, not the
    // page's behind it (a button focused there must not take Enter)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        props.close();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        setPos((p) => Math.round(p) + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        setPos((p) => Math.round(p) - 1);
      } else if (e.key === 'Enter' && !keepsEnter(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        openScreen(focused());
      } else if (e.key === 'Tab' && dialog) {
        // Focus stays in the switcher (a modal dialog)
        const targets = [
          ...dialog.querySelectorAll<HTMLElement>(
            "button:not([tabindex='-1'])"
          ),
        ];
        const i = targets.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        targets[
          (i + (e.shiftKey ? -1 : 1) + targets.length) % targets.length
        ]?.focus();
      } else if (/^[1-9]$/.test(e.key) && Number(e.key) <= n()) {
        setPos(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    onCleanup(() => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = before;
    });
  });

  // Focus moves into the switcher on opening and stays on the middle card
  // (screen readers hear which screen is in front)
  createEffect(on(middle, () => middleCard()?.focus({ preventScroll: true })));

  // Sizes by window: card width, card spacing (angle) and the arc's radius
  const small = () => vw() < 640;
  const head = 34;
  const roomHigh = () => Math.max(240, vh() - 300 - head);
  // Portrait on phones and portrait tablets, otherwise 16:10 like a screen
  const portrait = () => small() || vh() > vw() * 1.15;
  const card = () =>
    portrait()
      ? Math.round(Math.max(180, Math.min(vw() * 0.7, roomHigh() * 0.66)))
      : Math.round(
          Math.max(
            220,
            Math.min(
              vw() < 1100 ? vw() * 0.48 : Math.min(640, vw() * 0.42),
              (vh() - 330) * 1.45
            )
          )
        );
  const contentHeight = () =>
    portrait()
      ? Math.round(Math.min(roomHigh(), card() / 0.56))
      : Math.round(card() * 0.625);
  const cardHeight = () => contentHeight() + head;
  const virtual = () => {
    if (small()) return 390;
    return portrait() ? 768 : 1280;
  };
  // Like Cover Flow: neighbours turn away clearly and move back
  const angle = () => (small() ? 50 : 40);
  const radius = () =>
    Math.round((card() * 1.12) / (2 * Math.tan((angle() * Math.PI) / 360)));
  const visible = () => (small() ? 1.3 : 1.8);

  return (
    <div
      ref={dialog}
      class="ws-wechsler fixed inset-0 z-[89] flex flex-col items-center overflow-hidden text-ws-ink"
      role="dialog"
      aria-modal="true"
      aria-label={t('workspaceShell.switchScreen')}
      onWheel={(e) => {
        wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(wheel) > 60) {
          const step = Math.sign(wheel);
          setPos((p) => Math.round(p) + step);
          wheel = 0;
        }
      }}
    >
      <div class="ws-wechsler-grund" aria-hidden="true" onClick={props.close} />
      <button
        type="button"
        onClick={props.close}
        class="ws-wechsler-knopf absolute top-4 right-4 z-10 p-2"
        aria-label={t('workspaceShell.closeEsc')}
      >
        <XIcon class="size-[18px]" aria-hidden="true" />
      </button>

      <div class="relative z-[1] mt-[5vh] w-[min(1060px,92vw)] text-center sm:mt-[6vh]">
        <div class="ws-eyebrow !text-[11px]">
          {t('workspaceShell.switchScreen')}
        </div>
        <Show when={focused()} keyed>
          {(id) => (
            <>
              <h2
                class="ws-wechsler-titel mt-1 text-[clamp(36px,6.5vw,76px)] leading-[1.04] font-semibold tracking-tight"
                aria-live="polite"
              >
                {screenTitle(id)}
              </h2>
              <p class="ws-wechsler-satz mx-auto mt-1.5 max-w-md px-4 text-sm text-ws-muted sm:text-base">
                {screenMotto(id)}
              </p>
            </>
          )}
        </Show>
      </div>

      {/* The arc: cards stand on the outside of a cylinder, the middle one in front */}
      <div
        class="relative z-[2] flex w-full flex-1 touch-pan-y items-center justify-center select-none"
        style={{
          perspective: `${Math.round(radius() * (small() ? 1.4 : 1.5))}px`,
          'perspective-origin': '50% 50%',
        }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          drag = { x: e.clientX, pos: pos(), moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag;
          if (!d) return;
          const dx = e.clientX - d.x;
          if (!d.moved && Math.abs(dx) < 6) return;
          if (!d.moved) {
            d.moved = true;
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setPos(d.pos - dx / (card() * 0.9));
        }}
        onPointerUp={() => {
          const d = drag;
          drag = null;
          if (d?.moved) {
            setDragging(false);
            setPos((p) => Math.round(p));
          }
        }}
        onPointerCancel={() => {
          drag = null;
          setDragging(false);
          setPos((p) => Math.round(p));
        }}
        on:click={{
          capture: true,
          handleEvent: (e) => {
            // No click after a swipe
            if (dragging()) e.stopPropagation();
          },
        }}
      >
        {/* The stage itself lies in front of the cards; it must not swallow clicks */}
        <div
          class="pointer-events-none relative"
          style={{
            width: `${card()}px`,
            height: `${cardHeight()}px`,
            'transform-style': 'preserve-3d',
            transform: `translateZ(${-radius()}px)`,
          }}
        >
          <For each={props.screens}>
            {(id, i) => {
              // Distance to the middle, around the ring
              const off = () => {
                const raw = i() - pos();
                return ((((raw + n() / 2) % n()) + n()) % n()) - n() / 2;
              };
              const away = () => Math.abs(off());
              const front = () => i() === middle();
              return (
                <button
                  type="button"
                  data-karte={i()}
                  onClick={() =>
                    front()
                      ? openScreen(id)
                      : setPos(Math.round(pos()) + Math.round(off()))
                  }
                  class="ws-wechsler-karte absolute inset-0"
                  classList={{ 'ws-wechsler-weich': !dragging() }}
                  style={{
                    transform: `rotateY(${off() * angle()}deg) translateZ(${radius()}px)`,
                    opacity:
                      away() > visible()
                        ? 0
                        : 1 - Math.max(0, away() - 1) * 0.7,
                    'pointer-events': away() > visible() ? 'none' : 'auto',
                    'z-index': 100 - Math.round(away() * 10),
                    filter:
                      away() > 0.5
                        ? `saturate(${1 - Math.min(0.5, away() * 0.3)})`
                        : undefined,
                  }}
                  tabIndex={front() ? 0 : -1}
                  aria-label={
                    front()
                      ? id === props.active
                        ? t('workspaceShell.openScreenHere', {
                            name: navLabel(id),
                          })
                        : t('workspaceShell.openScreen', { name: navLabel(id) })
                      : t('workspaceShell.turnTo', { name: navLabel(id) })
                  }
                  aria-current={id === props.active ? 'page' : undefined}
                >
                  <Card
                    id={id}
                    front={front()}
                    current={id === props.active}
                    variant={i() % 2 === 0 ? 'glut' : 'nacht'}
                    width={card()}
                    height={contentHeight()}
                    virtual={virtual()}
                    head={head}
                    // Real pages only for the front card and its neighbours; the rest show their sketch
                    load={away() < 1.5}
                  />
                </button>
              );
            }}
          </For>
        </div>
      </div>

      <div class="ws-wechsler-satz relative z-[3] mb-3 flex items-center gap-2 text-sm font-medium">
        <span>
          {focused() === props.active
            ? t('workspaceShell.backToScreen')
            : t('workspaceShell.openScreen', { name: navLabel(focused()) })}
        </span>
        <kbd class="rounded-md bg-ws-glass-hi px-1.5 py-0.5 font-sans text-[11px] text-ws-muted shadow-[inset_0_0_0_1px_var(--ws-line)]">
          Enter
        </kbd>
      </div>

      <div class="relative z-[3] mb-[max(16px,env(safe-area-inset-bottom))] flex items-center gap-3">
        <button
          type="button"
          onClick={() => setPos((p) => Math.round(p) - 1)}
          class="ws-wechsler-knopf p-2.5"
          aria-label={t('workspaceShell.previousScreen')}
        >
          <CaretLeftIcon class="size-[18px]" aria-hidden="true" />
        </button>
        <div
          class="flex items-center gap-1.5"
          role="tablist"
          aria-label={t('workspaceShell.screens')}
        >
          <For each={props.screens}>
            {(id, i) => (
              <button
                type="button"
                role="tab"
                aria-selected={i() === middle()}
                aria-label={navLabel(id)}
                onClick={() => setPos(i())}
                class="h-2 rounded-full transition-all"
                classList={{
                  'w-6 bg-ws-ink': i() === middle(),
                  'w-2 bg-ws-ink/25 hover:bg-ws-ink/50': i() !== middle(),
                }}
              />
            )}
          </For>
        </div>
        <button
          type="button"
          onClick={() => setPos((p) => Math.round(p) + 1)}
          class="ws-wechsler-knopf p-2.5"
          aria-label={t('workspaceShell.nextScreen')}
        >
          <CaretRightIcon class="size-[18px]" aria-hidden="true" />
        </button>
      </div>
      <p class="ws-wechsler-hinweis relative z-[3] mb-4 hidden text-[11px] text-ws-muted sm:block">
        {t('workspaceShell.switcherHint')}
      </p>
    </div>
  );
}

/** Where focus may be for ⌘K to open the switcher: not in a field, nor in an open dialog or menu. */
const KEEPS_SHORTCUT =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

function shortcutIsOurs() {
  const focused = document.activeElement;
  if (focused?.closest(KEEPS_SHORTCUT)) return false;
  // A modal elsewhere (focus may sit on <body> under it) keeps the shortcut too
  return document.querySelector('[aria-modal="true"]') === null;
}

/** A card with the real screen, laid out at `virtual` px and scaled down. */
function Card(props: {
  id: ScreenId;
  front: boolean;
  current: boolean;
  variant: 'glut' | 'nacht';
  width: number;
  height: number;
  virtual: number;
  head: number;
  load: boolean;
}) {
  const screen = () => screenById(props.id);
  return (
    <div
      class="ws-wechsler-flaeche flex h-full flex-col text-left"
      classList={{ 'ist-vorne': props.front }}
    >
      <div class="ws-wechsler-kopf" style={{ height: `${props.head}px` }}>
        <Show when={props.width >= 280}>
          <i />
          <i />
          <i />
        </Show>
        <span class={`ws-wechsler-symbol ${props.variant}`} aria-hidden="true">
          <Show when={screen()}>
            {(s) => <NavIcon name={s().icon} size={12} />}
          </Show>
        </span>
        <span class="min-w-0 flex-1 truncate text-[13px] font-semibold">
          {navLabel(props.id)}
        </span>
        <Show when={props.current}>
          <span class="shrink-0 rounded-full bg-ws-accent-soft px-2 py-0.5 text-[10.5px] font-semibold text-ws-accent-readable">
            {props.width >= 280
              ? t('workspaceShell.youAreHere')
              : t('workspaceShell.here')}
          </span>
        </Show>
      </div>
      <div class="relative min-h-0 flex-1 overflow-hidden">
        <Show when={screen()}>
          {(s) => (
            <PagePreview
              page={s().page}
              screen={props.id}
              width={props.width}
              height={props.height}
              virtual={props.virtual}
              load={props.load}
              variant={props.variant}
              sketchPadding="p-4"
            />
          )}
        </Show>
      </div>
    </div>
  );
}
