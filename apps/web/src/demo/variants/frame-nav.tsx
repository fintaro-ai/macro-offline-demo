/**
 * The app's navigation, minus its drawing, inside a chromeless variant frame
 * (`?demo-chrome=none`, `demoFrameChromeless`). `Layout.tsx` mounts it where
 * the single sidebar sits, so it has the same contexts; the page around the
 * frame draws the modules from what it reports and drives them through it:
 *
 * - `VARIANT_NAV` (frame → page): the modules the single sidebar would list
 *   (its pins, filtered by what the account may see, or the rail's list
 *   while the single sidebar is off), the one shown now, and their unread
 *   state with the marks the sidebar's rows add (Chat's ongoing call,
 *   Calendar's next meeting; their sources mount only while those modules
 *   are listed, as the rows do). Sent on every change, once per task, only when it differs. The
 *   first one says the bridge is alive.
 * - `VARIANT_VIEW` (page → frame): presses a module as its sidebar row would
 *   (`useListNavAction`: cancels a pending open, Shift opens a split,
 *   preloads), or opens its home route when it is shown already: a row's
 *   own press does nothing there. With several splits only the active one
 *   goes home; the others stay.
 * - `VARIANT_COMMAND` (page → frame): Search and New, as the sidebar's rows
 *   (desktop: the command menu; touch: the dock's search).
 * - `VARIANT_KEY` (frame → page): Alt+1…9 and Alt+F (by key position, since
 *   Alt+digit types other characters on a Mac) and Escape while no dialog or
 *   menu is open, so the page's own keys work with focus in the frame; in a
 *   floating frame (`demoFrameFloating`) also the window keys
 *   (`windowKeyOf` in `kit/keys.ts`, the page's own table): Alt+` and
 *   Alt+Shift+` (cycle), Alt+arrows (snap), Alt+M, Alt+W, Alt+O, Alt+D, and
 *   `cycle-end` when Alt is let go, which commits the page's cycle. The
 *   Alt keys are the page's here, except while typing in a field or editor,
 *   where Option+digit types characters (`[`, `|`, `{` on a German Mac);
 *   ⌘K, the g-keys, `/` and `c` stay the app's.
 * - `VARIANT_ROUTE` (page → frame), floating frames only: opens the route
 *   in the window in front, the other windows stay (`frame-runtime.ts`
 *   opens it over the whole address elsewhere).
 *
 * Page messages count only from the page around the frame, same origin.
 */

import { useCalendarPreferences } from '@app/features/calendar/utils/preferences';
import { useHasActiveChannelsCall } from '@app/features/channels-view/use-has-active-call';
import { setCreateMenuOpen } from '@app/features/command/Launcher';
import { SearchState } from '@app/features/command/mobile/mobileSearchState';
import { CommandState } from '@app/features/command/state';
import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { useSplitRouter } from '@app/lib/split-router';
import { globalSplitManager } from '@app/signal/splitLayout';
import { navigateToSidebarView } from '@components/app/app-sidebar/sidebar';
import { useMobileNavNavigate } from '@components/app/mobile/use-mobile-nav';
import { useListNavAction } from '@components/app/sidebar-next/list-nav';
import {
  isNavItemAvailable,
  SIDEBAR_NEXT_NAV_ITEMS,
  type SidebarNextNavItem,
  visibleNavItems,
} from '@components/app/sidebar-next/nav-items';
import { useNextMeetingBadge } from '@components/app/sidebar-next/queries/use-next-meeting-badge';
import { useSingleSidebarPins } from '@components/app/sidebar-next/single-sidebar-pins';
import { useNavItemGates } from '@components/app/sidebar-next/use-nav-item-gates';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { paneOf } from '@components/app/split-layout/split-ids';
import { useNavigationUnread } from '@components/app/use-navigation-unread';
import { enableSingleSidebar } from '@core/constant/featureFlags';
import { triggerFocusInput } from '@core/directive/focusInput';
import { setActiveScope } from '@core/hotkey/state';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import { isEditableInput } from '@core/util/isEditableInput';
import {
  createEffect,
  createMemo,
  createSignal,
  mapArray,
  onCleanup,
  onMount,
  Show,
  Suspense,
  untrack,
} from 'solid-js';
import { openRouteInPlace } from '../booking/frame-path';
import { ownOrigin } from '../booking/frame-ready';
import { demoDriveSearch } from '../drive-types';
import { demoFrameFloating } from '../mode';
import {
  asCommandMessage,
  asViewMessage,
  VARIANT_KEY,
  VARIANT_NAV,
  VARIANT_ROUTE,
  type VariantCommand,
  type VariantDemoKey,
  type VariantKey,
  type VariantNavMessage,
  type VariantNavUnread,
  type VariantViewMessage,
} from './frame-messages';
import { sameOrigin } from './frame-runtime';
import { gestureActive } from './kit/float/pointer';
import { altReleased, windowKeyOf } from './kit/keys';

type NavHandle = {
  item: SidebarNextNavItem;
  isActive: () => boolean;
  preload: () => void;
  onClick: (event: MouseEvent) => void;
};

/** What the bridge needs to know about unread state. */
type UnreadSource = {
  has: (id: string) => boolean;
  count: (id: string) => number | undefined;
};

/**
 * A module's home route: its nav address, plus the filter a Drive type
 * entry opens with (`demoDriveSearch`), in the router's query form.
 */
export function navHref(item: Pick<SidebarNextNavItem, 'id' | 'href'>): string {
  const search = demoDriveSearch(item.id);
  const query = new URLSearchParams();
  for (const [segment, fields] of Object.entries(search ?? {})) {
    for (const [field, values] of Object.entries(fields)) {
      for (const value of values) query.append(`s0.${segment}.${field}`, value);
    }
  }
  const text = query.toString();
  return text ? `${item.href}?${text}` : item.href;
}

/** The modules in pin order, each pin the account may see, once. */
export function pinnedNavItems(
  pins: readonly string[],
  available: (item: SidebarNextNavItem) => boolean
): SidebarNextNavItem[] {
  const byId = new Map<string, SidebarNextNavItem>(
    SIDEBAR_NEXT_NAV_ITEMS.filter(available).map((item) => [item.id, item])
  );
  return [...new Set(pins)]
    .map((id) => byId.get(id))
    .filter((item): item is SidebarNextNavItem => item !== undefined);
}

/** The marks the single sidebar's rows show beyond unread. */
export type NavMarks = { activeCall: boolean; badge?: string };

/** The `VARIANT_NAV` message for `items`, the shown one and their unread. */
export function navPayload(
  items: readonly Pick<SidebarNextNavItem, 'id' | 'href'>[],
  active: string | undefined,
  unread: UnreadSource,
  marks: NavMarks = { activeCall: false }
): VariantNavMessage {
  const states: Record<string, VariantNavUnread> = {};
  for (const item of items) {
    const count = unread.count(item.id);
    const state: VariantNavUnread =
      count === undefined
        ? { has: unread.has(item.id) }
        : { has: unread.has(item.id), count };
    if (item.id === 'channels' && marks.activeCall) state.activeCall = true;
    if (item.id === 'calendar' && marks.badge) state.badge = marks.badge;
    states[item.id] = state;
  }
  return {
    type: VARIANT_NAV,
    items: items.map((item) => ({ id: item.id, href: navHref(item) })),
    active,
    unread: states,
  };
}

/**
 * The page key a key press in the frame stands for, if any; with `windows`
 * (a floating frame) the window keys too.
 */
export function frameKeyOf(
  event: Pick<
    KeyboardEvent,
    'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'
  >,
  options: { windows?: boolean } = {}
): VariantKey | VariantDemoKey | undefined {
  if (event.ctrlKey || event.metaKey) return undefined;
  // Alt+Shift+D opens the demo gallery on the page, by key position (Option+D
  // types another character on a Mac), in every frame and with a field focused.
  if (event.altKey && event.shiftKey && event.code === 'KeyD')
    return { key: 'demo' };
  // In a floating frame Escape counts with Alt (and Shift) held too: it
  // cancels the page's window cycle (Alt+` / Alt+Shift+`), which runs while
  // Alt is down, before the Alt release would commit it.
  if (options.windows && event.key === 'Escape') return { key: 'escape' };
  if (event.altKey && options.windows) {
    const key = windowKeyOf(event);
    if (key) return key;
  }
  if (event.altKey && !event.shiftKey) {
    const digit = /^Digit([1-9])$/.exec(event.code);
    if (digit) return { key: 'tab', n: Number(digit[1]) };
    if (event.code === 'KeyF') return { key: 'focus' };
    return undefined;
  }
  if (!event.altKey && !event.shiftKey && event.key === 'Escape')
    return { key: 'escape' };
  return undefined;
}

/**
 * Whether a key press goes to a text field or editor, where Option+digit
 * and Option+F type characters. Read from the composed path, so a field in
 * a shadow root counts.
 */
export function typingTarget(event: Event): boolean {
  const [first] = event.composedPath();
  const target = first instanceof Element ? first : event.target;
  return target instanceof Element && isEditableInput(target) === true;
}

/** Whether a dialog or menu is open, which takes Escape for itself. */
function overlayOpen(doc: Document): boolean {
  return (
    doc.querySelector(
      '[role="dialog"], [role="alertdialog"], [role="menu"]'
    ) !== null
  );
}

function post(message: object): void {
  window.parent.postMessage(message, ownOrigin());
}

/** Posts `payload` at the end of this task, unless it is what went last. */
function createNavReporter() {
  let last = '';
  let pending: VariantNavMessage | undefined;
  return (payload: VariantNavMessage) => {
    const scheduled = pending !== undefined;
    pending = payload;
    if (scheduled) return;
    queueMicrotask(() => {
      const next = pending;
      pending = undefined;
      if (!next) return;
      const text = JSON.stringify(next);
      if (text === last) return;
      last = text;
      post(next);
    });
  };
}

/** Chat's row mark: an ongoing call, as `ChannelsPinnedRow` reads it. */
function ChannelsCallMark(props: { onChange: (active: boolean) => void }) {
  const hasActiveCall = useHasActiveChannelsCall();
  createEffect(() => props.onChange(hasActiveCall()));
  onCleanup(() => props.onChange(false));
  return null;
}

/** Calendar's row mark: the next meeting, as `CalendarPinnedRow` reads it. */
function CalendarBadgeMark(props: {
  onChange: (badge: string | undefined) => void;
}) {
  const badge = useNextMeetingBadge();
  createEffect(() => props.onChange(badge()?.label));
  onCleanup(() => props.onChange(undefined));
  return null;
}

export function FrameNavBridge() {
  const gates = useNavItemGates();
  const pins = useSingleSidebarPins();
  const unread = useNavigationUnread();
  const singleSidebarFlag = useFeatureFlag(enableSingleSidebar);
  const navigateMobile = useMobileNavNavigate();
  const layout = useSplitLayout();
  const router = useSplitRouter();

  // What the sidebar the app would draw lists: the single sidebar's pins,
  // or the rail's buttons while that flag is off.
  const items = createMemo(() =>
    singleSidebarFlag().enabled === false
      ? visibleNavItems(gates())
      : pinnedNavItems(pins.pins(), (item) => isNavItemAvailable(item, gates()))
  );
  const handles = createMemo(
    mapArray(items, (item): NavHandle => {
      const nav = useListNavAction(() => item);
      return {
        item,
        isActive: nav.isActive,
        preload: nav.preload,
        onClick: nav.onClick,
      };
    })
  );
  // A route no module owns (a document, a thread) keeps the last one.
  const active = createMemo<string | undefined>(
    (previous) =>
      handles().find((handle) => handle.isActive())?.item.id ?? previous
  );

  // The row marks come from their own sources, mounted below while their
  // module is listed (and, for Calendar, while its badge is on).
  const [activeCall, setActiveCall] = createSignal(false);
  const [badge, setBadge] = createSignal<string>();
  const [calendarPreferences] = useCalendarPreferences();
  const lists = (id: string) => items().some((item) => item.id === id);

  const report = createNavReporter();
  createEffect(() =>
    report(
      navPayload(items(), active(), unread, {
        activeCall: activeCall(),
        badge: badge(),
      })
    )
  );

  // The shown module's home: the whole address while it is the only pane,
  // else only the active split, so a split beside it stays. A search (even
  // an empty one) opens the module's own address, not where it was left.
  const goHome = (item: SidebarNextNavItem) => {
    if (router.panes().length <= 1) {
      openRouteInPlace(navHref(item));
      return;
    }
    navigateToSidebarView({
      viewId: item.id,
      params: item.params,
      search: demoDriveSearch(item.id) ?? {},
      shiftKey: false,
      openWithSplit: layout.openWithSplit,
      referredFrom: 'sidebar',
    });
  };

  // A floating frame's route: into the active window, so one `show` never
  // folds every window into one (the whole address names them all).
  const openInFront = (path: string) => {
    const active = globalSplitManager()?.activeSplitId();
    if (router.panes().length <= 1 || active === undefined) {
      openRouteInPlace(path);
      return;
    }
    fireAndForget(
      router.open(path, { pane: paneOf(active) }),
      'demo.frame_nav.route'
    );
  };

  const press = (message: VariantViewMessage) => {
    const handle = untrack(handles).find(
      (each) => each.item.id === message.viewId
    );
    if (!handle) return;
    if (message.preload) {
      handle.preload();
      return;
    }
    if (!message.split && untrack(handle.isActive)) {
      goHome(handle.item);
      return;
    }
    handle.onClick(
      new MouseEvent('click', {
        button: 0,
        detail: 0,
        shiftKey: message.split === true,
      })
    );
  };

  const run = (command: VariantCommand) => {
    window.focus();
    if (command === 'create') {
      setCreateMenuOpen(true);
      return;
    }
    if (isTouchDevice()) {
      // As the dock's Search button: the input first, then its focus.
      SearchState.open();
      triggerFocusInput(() => document.getElementById('mobile-search-input'));
      navigateMobile('search');
      return;
    }
    setActiveScope('global');
    CommandState.open();
  };

  onMount(() => {
    const windows = demoFrameFloating();
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || !sameOrigin(event.origin)) return;
      const view = asViewMessage(event.data);
      if (view) {
        press(view);
        return;
      }
      const command = asCommandMessage(event.data);
      if (command) {
        run(command.command);
        return;
      }
      const route = event.data as { type?: unknown; path?: unknown } | null;
      if (
        windows &&
        route?.type === VARIANT_ROUTE &&
        typeof route.path === 'string' &&
        route.path.startsWith('/')
      )
        openInFront(route.path);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      const key = frameKeyOf(event, { windows });
      if (!key) return;
      if (key.key !== 'escape' && key.key !== 'demo' && typingTarget(event))
        return;
      if (key.key === 'escape') {
        // A window drag or resize takes this Escape for itself (pointer.ts
        // listens after this bridge, so it cannot stop it reaching here).
        if (overlayOpen(document) || gestureActive()) return;
        // Alt+Escape is the page's (it cancels the window cycle), not the
        // view's.
        if (event.altKey) {
          event.preventDefault();
          event.stopPropagation();
        }
        post({ type: VARIANT_KEY, ...key });
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      post({ type: VARIANT_KEY, ...key });
    };
    // Letting go of Alt commits the page's window cycle (Alt+`), which
    // shows its strip only while Alt is held.
    const onKeyUp = (event: KeyboardEvent) => {
      if (windows && altReleased(event))
        post({ type: VARIANT_KEY, key: 'cycle-end' });
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('keyup', onKeyUp, { capture: true });
    onCleanup(() => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
    });
  });

  return (
    <>
      <Show when={lists('channels')}>
        <Suspense>
          <ChannelsCallMark onChange={setActiveCall} />
        </Suspense>
      </Show>
      <Show
        when={lists('calendar') && calendarPreferences.showNextMeetingBadge}
      >
        <Suspense>
          <CalendarBadgeMark onChange={setBadge} />
        </Suspense>
      </Show>
    </>
  );
}
