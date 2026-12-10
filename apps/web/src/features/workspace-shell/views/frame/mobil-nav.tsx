import { DEMO_MODE } from '@app/demo/mode';
import { t } from '@app/lib/i18n';
import { NavGlyph } from '@components/app/sidebar-next/nav-glyph';
import CaretUpIcon from '@icon/system/regular/caret-up.svg';
import DotsThreeIcon from '@icon/system/regular/dots-three.svg';
import SignOutIcon from '@icon/system/regular/sign-out.svg';
import XIcon from '@icon/system/regular/x.svg';
import {
  createEffect,
  createSignal,
  For,
  type JSX,
  on,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { Avatar } from '../../components/avatar';
import { NavIcon } from '../../components/nav-icon';
import { activeItem, type NavItem } from '../../core/nav';
import { navLabel, navShort } from './labels';
import { useMoreAreas } from './more-areas';
import { PersonSwitchDialog } from './person-switch';
import { ThemeToggle } from './theme-toggle';

/** How many places the tab bar has before "More" takes the last one. */
const PLACES = 5;

/**
 * Navigation on phones and tablets: a tab bar at the bottom within thumb's
 * reach; the rest in the "More" sheet (the app's other areas are in the person menu).
 */
export function MobilLeiste(props: {
  items: NavItem[];
  page: string | undefined;
  onOpen: (page: string) => void;
}) {
  const [more, setMore] = createSignal(false);
  const active = () => activeItem(props.items, props.page);
  const front = () =>
    props.items.length <= PLACES
      ? props.items
      : props.items.slice(0, PLACES - 1);
  const rest = () =>
    props.items.length <= PLACES ? [] : props.items.slice(PLACES - 1);
  const activeInRest = () => rest().find((i) => i.page === active());
  // Close the sheet when the page changes
  createEffect(
    on(
      () => props.page,
      () => setMore(false),
      { defer: true }
    )
  );

  return (
    <>
      <nav
        id="ws-mobil-leiste"
        data-workspace-root
        data-mobile-dock-island
        class="ws-mobil-leiste ws-glass pointer-events-auto mx-2 mb-2 flex items-stretch justify-around px-1 py-1"
        aria-label={t('workspaceShell.mainNavigation')}
      >
        <For each={front()}>
          {(item) => (
            <button
              type="button"
              onClick={() => props.onOpen(item.page)}
              aria-label={navLabel(item.label)}
              aria-current={item.page === active() ? 'page' : undefined}
              class="ws-mobil-tab"
              classList={{ an: item.page === active() }}
            >
              <NavIcon name={item.icon} size={20} />
              <span>{navShort(item.label)}</span>
            </button>
          )}
        </For>
        <Show when={rest().length > 0}>
          <button
            type="button"
            onClick={() => setMore(true)}
            class="ws-mobil-tab"
            classList={{ an: !!activeInRest() }}
            aria-haspopup="dialog"
            aria-expanded={more()}
            aria-label={t('workspaceShell.moreAreas')}
          >
            <Show
              when={activeInRest()}
              fallback={
                <>
                  <DotsThreeIcon class="size-5" aria-hidden="true" />
                  <span>{t('workspaceShell.more')}</span>
                </>
              }
            >
              {(item) => (
                <>
                  <NavIcon name={item().icon} size={20} />
                  <span class="flex items-center gap-0.5">
                    {navShort(item().label)}
                    <CaretUpIcon class="size-[11px]" aria-hidden="true" />
                  </span>
                </>
              )}
            </Show>
          </button>
        </Show>
      </nav>
      <Show when={more()}>
        <Sheet
          title={t('workspaceShell.allAreas')}
          close={() => setMore(false)}
        >
          <div class="grid grid-cols-2 gap-2">
            <For each={props.items}>
              {(item) => (
                <div class="contents">
                  <Show when={item.section}>
                    <div class="ws-eyebrow col-span-2 mt-2 px-1">
                      {t('workspaceShell.sectionMyWorkplace')}
                    </div>
                  </Show>
                  <button
                    type="button"
                    onClick={() => {
                      setMore(false);
                      props.onOpen(item.page);
                    }}
                    aria-current={item.page === active() ? 'page' : undefined}
                    class="flex min-h-12 items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm"
                    classList={{
                      'bg-ws-glass-strong font-semibold shadow-[0_2px_10px_rgba(31,38,60,.10)]':
                        item.page === active(),
                      'bg-ws-glass-hi': item.page !== active(),
                    }}
                  >
                    <NavIcon name={item.icon} size={18} />
                    <span class="min-w-0 leading-tight">
                      {navLabel(item.label)}
                    </span>
                  </button>
                </div>
              )}
            </For>
          </div>
        </Sheet>
      </Show>
    </>
  );
}

/** The person menu at the top right on phones: who am I, switch person, light/dark. */
export function MobilMenue(props: {
  name: string;
  titel?: string;
  farbe?: string;
}) {
  const [open, setOpen] = createSignal(false);
  const [switching, setSwitching] = createSignal(false);
  const areas = useMoreAreas();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        class="grid h-10 w-10 place-items-center rounded-full"
        aria-label={t('workspaceShell.menuOf', { name: props.name })}
        aria-haspopup="dialog"
        aria-expanded={open()}
      >
        <Avatar name={props.name} farbe={props.farbe} size={34} />
      </button>
      <Show when={open()}>
        <Sheet
          title={t('workspaceShell.signedIn')}
          close={() => setOpen(false)}
        >
          <div class="flex items-center gap-3">
            <Avatar name={props.name} farbe={props.farbe} size={44} />
            <div class="min-w-0">
              <div class="truncate font-semibold">{props.name}</div>
              <Show when={props.titel}>
                <div class="truncate text-sm text-ws-muted">{props.titel}</div>
              </Show>
            </div>
          </div>
          <div class="mt-4 flex items-center justify-between gap-2">
            {/* Switching person is the demo's sign-in */}
            <Show when={DEMO_MODE} fallback={<span />}>
              <button
                type="button"
                class="ws-btn ws-btn-ghost min-h-11 !px-3"
                onClick={() => {
                  setOpen(false);
                  setSwitching(true);
                }}
              >
                <SignOutIcon class="size-4" aria-hidden="true" />{' '}
                {t('workspaceShell.switchPerson')}
              </button>
            </Show>
            <ThemeToggle />
          </div>
          <div class="mt-4 grid grid-cols-2 gap-2">
            <Show when={areas.items().length > 0}>
              <div class="ws-eyebrow col-span-2 mt-1 px-1">
                {t('workspaceShell.moreAreas')}
              </div>
              <For each={areas.items()}>
                {(item) => (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      areas.open(item);
                    }}
                    class="flex min-h-12 items-center gap-2.5 rounded-2xl bg-ws-glass-hi px-3 py-2.5 text-left text-sm"
                  >
                    <NavGlyph icon={item.icon} class="size-[18px]" />
                    <span class="min-w-0 leading-tight">{item.label}</span>
                  </button>
                )}
              </For>
            </Show>
          </div>
        </Sheet>
      </Show>
      <Show when={DEMO_MODE}>
        <PersonSwitchDialog open={switching()} onOpenChange={setSwitching} />
      </Show>
    </>
  );
}

/** A sheet that slides in from below; Esc or a tap beside it closes it. */
function Sheet(props: {
  title: string;
  close: () => void;
  children: JSX.Element;
}) {
  let box: HTMLDivElement | undefined;
  onMount(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.close();
    };
    window.addEventListener('keydown', esc);
    box?.focus();
    onCleanup(() => window.removeEventListener('keydown', esc));
  });
  // Through a portal into <body>: glass (backdrop-filter) would anchor `fixed` to itself
  return (
    <Portal>
      <div
        data-workspace-root
        class="fixed inset-0 z-[60] text-ws-ink"
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
      >
        <div
          class="absolute inset-0 bg-[rgba(0,0,0,0.3)] backdrop-blur-[3px]"
          onClick={() => props.close()}
          aria-hidden="true"
        />
        <div
          ref={box}
          tabIndex={-1}
          class="ws-mobil-blatt ws-glass absolute inset-x-2 bottom-2 max-h-[80dvh] overflow-y-auto p-4 outline-none"
        >
          <div class="mb-3 flex items-center justify-between">
            <div class="ws-eyebrow">{props.title}</div>
            <button
              type="button"
              onClick={() => props.close()}
              class="grid h-10 w-10 place-items-center rounded-full text-ws-muted hover:bg-ws-glass-hi"
              aria-label={t('workspaceShell.close')}
            >
              <XIcon class="size-[18px]" aria-hidden="true" />
            </button>
          </div>
          {props.children}
        </div>
      </div>
    </Portal>
  );
}
