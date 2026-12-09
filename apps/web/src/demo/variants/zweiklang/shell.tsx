/**
 * Zweiklang: a UI kit over Macro (see README.md), laid out like an agent app:
 * the chats and the prompt on the left, the views as tabs on the right. The
 * right pane holds the one live frame of the real Macro app (driven by
 * `createFrameEngine`), which shows the Macro module in front, and the kit's
 * own views, drawn on the page above the frame (`createKitBackend`). The
 * conversation is demo-scripted over Macro's real counts; an answer may open
 * a view on the right, so the pane follows the chat. Phones get one panel at
 * a time and a bottom navigation.
 */
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { Telemetry } from '@macro-inc/observability';
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';
import { createStore, unwrap } from 'solid-js/store';
import { getDemoStore } from '../../store/current';
import { themeRequest } from '../../studio/engine/theme-request';
import { startVariantBridge } from '../frame-env';
import {
  VARIANT_ROUTE,
  VARIANT_VIEW,
  type VariantKey,
  type VariantNavMessage,
} from '../frame-messages';
import { kitBrandTokens, useKitBrand } from '../kit/brand';
import { createKitBackend } from '../kit/data/kit-backend';
import { createFrameEngine } from '../kit/frame-engine';
import { altDigit, typingIn } from '../kit/keys';
import {
  createSystemDark,
  KIT_PHONE_MAX_WIDTH,
  KitRoot,
  type KitShellProps,
  kitViewport,
} from '../kit/kit-root';
import {
  liveModules,
  moduleGroups,
  moduleMeta,
  navItemOf,
} from '../kit/launcher';
import { LiveFrame } from '../kit/live-frame';
import { browserStorage } from '../kit/persist';
import { takeUiKitTheme } from '../ui-request';
import { entryLabel, isLive, NATIVE_VIEWS, OWN_LOOK } from './catalog';
import {
  answerTo,
  assistantMessage,
  CHATS_KEEP,
  type Chat,
  type Counts,
  filterChats,
  newChat,
  say,
  transcriptOf,
} from './chat';
import { ChatList, chatSearchText, Prompt, Transcript } from './chat-column';
import { Glyph } from './icons';
import { NativeView } from './native-views';
import { PaneHeader } from './pane-header';
import { PhoneNav, ViewsSheet } from './phone';
import {
  clampLeft,
  kitStore,
  LEFT_MAX,
  LEFT_MIN,
  type ThemeChoice,
} from './state';
import { TabStrip } from './tab-strip';
import {
  closeTab,
  hasTab,
  MAX_TABS,
  moveTab,
  openTab,
  pruneTabs,
  replaceTab,
  tabIdAt,
  togglePin,
} from './tabs';
import './zweiklang.css';

/** How long the assistant "thinks" before it answers (a demo script). */
export const REPLY_DELAY_MS = 450;

/** How long the "pane is full" notice stays in the menu. */
const NOTICE_MS = 4000;

/** A Macro module's own route. */
function moduleRoute(id: string): string {
  return navItemOf(id)?.href ?? `/${id}`;
}

const THEME_ORDER: readonly ThemeChoice[] = ['dark', 'light', 'system'];

function nextTheme(theme: ThemeChoice): ThemeChoice {
  return THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];
}

function themeName(theme: ThemeChoice): string {
  if (theme === 'dark') return t('demoVariants.zweiklangThemeDark');
  if (theme === 'light') return t('demoVariants.zweiklangThemeLight');
  return t('demoVariants.zweiklangThemeSystem');
}

function dayStart(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function ZweiklangShell(props: KitShellProps) {
  const storage = browserStorage();
  const [state, setState] = createStore(kitStore.load(storage));
  const linkedTheme = themeRequest(takeUiKitTheme());
  if (linkedTheme) setState('theme', linkedTheme);

  const [width, setWidth] = createSignal(window.innerWidth);
  const viewport = () => kitViewport(width());
  const phone = () => width() <= KIT_PHONE_MAX_WIDTH;
  const tablet = () => viewport() === 'tablet';
  const [revision, setRevision] = createSignal(0);
  const backend = createKitBackend();
  const systemDark = createSystemDark();
  const theme = () => {
    if (state.theme === 'system') return systemDark() ? 'dark' : 'light';
    return state.theme;
  };
  const brand = useKitBrand({ follow: () => state.followBrand, theme });
  const persona = () => brand.assistant();

  const startAt = isLive(state.active) ? state.active : 'home';
  const engine = createFrameEngine({
    spanPrefix: 'zweiklang',
    startAt,
    route: moduleRoute(startAt),
    phone: untrack(phone),
    isLive,
    kindOf: (id) => (isLive(id) ? 'macro' : 'native'),
    liveIds: () => live().map((item) => item.id),
  });
  const live = () => liveModules(engine.state.nav, isLive);
  const nativeIds = NATIVE_VIEWS.map((view) => view.id);
  const groups = createMemo(() => moduleGroups(live(), nativeIds));

  // What the shell keeps beside the saved state.
  const [overlay, setOverlay] = createSignal(false);
  const [sheet, setSheet] = createSignal(false);
  const [full, setFull] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const [thinking, setThinking] = createSignal<string>();
  const [dragWidth, setDragWidth] = createSignal<number>();
  const [tasksOpen, setTasksOpen] = createSignal(0);
  const [eventsToday, setEventsToday] = createSignal(0);
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let replyTimer: ReturnType<typeof setTimeout> | undefined;
  let pruned = false;

  // The saved state follows every change; the page is the outside system.
  createEffect(
    on(
      () => JSON.stringify(state),
      () => kitStore.save(storage, unwrap(state)),
      { defer: true }
    )
  );

  const unreadMail = () => engine.state.nav?.unread.mail?.count ?? 0;
  const counts = (): Counts => ({
    tasks: tasksOpen(),
    mail: unreadMail(),
    events: eventsToday(),
  });

  // The real numbers the assistant speaks of, read again when Macro's data changes.
  let readSequence = 0;
  const readCounts = async () => {
    const mine = ++readSequence;
    const from = dayStart(new Date());
    const to = new Date(from.getTime() + 86_400_000);
    try {
      const [tasks, agenda] = await Promise.all([
        backend.listTasks(),
        backend.listAgenda(from, to),
      ]);
      if (mine !== readSequence) return;
      setTasksOpen(tasks.filter((task) => !task.done).length);
      setEventsToday(agenda.length);
    } catch (error) {
      console.error('[demo] Zweiklang counts read failed', error);
    }
  };
  createEffect(
    on(revision, () => fireAndForget(readCounts(), 'zweiklang.counts'))
  );

  const shownView = () => (isLive(state.active) ? undefined : state.active);
  const macroInFront = () => isLive(state.active);

  /** Shows tab `id` (already open): the frame for a module, the page for a view. */
  const show = (id: string, route?: string) => {
    const fromView = !isLive(state.active);
    setState('active', id);
    if (!isLive(id)) {
      engine.instant(id, engine.at());
      return;
    }
    if (route) {
      if (!engine.show(id, route))
        engine.send({ type: VARIANT_ROUTE, path: route });
      return;
    }
    // Back from a kit view, the frame shows the module as it was; a press
    // on the module in front takes it home, as its sidebar row would.
    if (engine.show(id) || fromView) return;
    engine.send({ type: VARIANT_VIEW, viewId: id });
  };

  const warnFull = () => {
    setFull(true);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => setFull(false), NOTICE_MS);
  };

  /**
   * Opens `id` as a tab; `background` leaves the tab in front where it is.
   * False when the pane is full, with its notice showing.
   */
  const open = (id: string, background: boolean, route?: string): boolean => {
    const tabs = openTab(state.tabs, id);
    if (!tabs) {
      warnFull();
      return false;
    }
    setState('tabs', tabs);
    if (background) {
      engine.preload(id);
      return true;
    }
    show(id, route);
    return true;
  };

  const select = (id: string) => {
    if (hasTab(state.tabs, id)) show(id);
  };

  const close = (id: string) => {
    const closed = closeTab(state.tabs, state.active, id);
    if (closed.tabs.length === state.tabs.length) return;
    setState('tabs', closed.tabs);
    if (closed.active !== state.active) show(closed.active);
  };

  const pinActive = () => setState('tabs', togglePin(state.tabs, state.active));

  /** Opens a Macro module from a view or the chat; on a phone, the views panel. */
  const openFromView = (id: string, route?: string) => {
    open(id, false, route);
    if (phone()) setState('phonePanel', 'views');
  };

  const onNav = (nav: VariantNavMessage) => {
    engine.nav(nav);
    if (!pruned) {
      // The frame's first report says which modules this account shows.
      pruned = true;
      const listed = new Set(nav.items.map((item) => item.id));
      const result = pruneTabs(
        state.tabs,
        state.active,
        (id) => !isLive(id) || listed.has(id)
      );
      if (result.tabs.length !== state.tabs.length) {
        setState('tabs', result.tabs);
        if (result.active !== state.active) show(result.active);
      }
    }
    const shown = nav.active;
    if (!shown || !isLive(shown) || !isLive(state.active)) return;
    if (shown !== engine.at() && engine.settled()) {
      // The frame moved by itself (Macro's command menu, a link): the pane follows.
      // A full pane gives the page's tab in front (else the last unpinned one)
      // to the new module, so the header and the strip never show a stale tab.
      const tabs = openTab(state.tabs, shown);
      const next = tabs
        ? undefined
        : replaceTab(state.tabs, state.active, shown);
      if (tabs) {
        engine.follow(shown);
        setState('tabs', tabs);
        setState('active', shown);
      } else if (next) {
        engine.follow(shown);
        setState('tabs', next.tabs);
        setState('active', next.active);
      } else {
        // Every tab is pinned and none can go: the frame goes back to the tab in front.
        warnFull();
        engine.send({ type: VARIANT_VIEW, viewId: state.active });
      }
    }
  };

  const onFrameKey = (key: VariantKey) => {
    if (key.key !== 'tab') return;
    const id = tabIdAt(state.tabs, key.n);
    if (id) show(id);
  };
  const onReload = () => {
    engine.reload();
    if (isLive(state.active)) engine.show(state.active);
  };

  // ---- the conversation ----------------------------------------------------

  const chat = (): Chat | undefined =>
    state.chats.find((each) => each.id === state.chat) ?? state.chats[0];
  const chatsShown = createMemo(() =>
    filterChats(state.chats, query(), chatSearchText)
  );
  const messages = createMemo(() => {
    const current = chat();
    return current ? transcriptOf(current, counts()) : [];
  });
  const replying = () => thinking() !== undefined && thinking() === chat()?.id;
  // One answer is due at a time, in whichever chat asked: the others wait,
  // and what is typed there stays in the box.
  const waiting = () => thinking() !== undefined;

  const patchChat = (id: string, change: (each: Chat) => Chat) =>
    setState('chats', (chats) =>
      chats.map((each) => (each.id === id ? change(each) : each))
    );

  /** Whether the message went: false while an answer is still due, so the draft stays. */
  const send = (text: string): boolean => {
    const current = chat();
    if (!current || thinking() !== undefined) return false;
    const answer = answerTo(text);
    const asked = counts();
    const span = Telemetry.span('zweiklang.chat_reply');
    span.setAttr('chat.id', current.id);
    span.setAttr('chat.reply', answer.reply);
    span.setAttr('chat.question_length', text.length);
    patchChat(current.id, (each) =>
      say(each, { id: crypto.randomUUID(), role: 'user', text }, Date.now())
    );
    setThinking(current.id);
    replyTimer = setTimeout(() => {
      setThinking(undefined);
      // The chat may have gone while the assistant was thinking.
      if (state.chats.some((each) => each.id === current.id)) {
        patchChat(current.id, (each) =>
          say(
            each,
            assistantMessage(crypto.randomUUID(), answer, asked),
            Date.now()
          )
        );
        // The pane follows the chat.
        if (answer.open) open(answer.open.id, false, answer.open.route);
      }
      span.setAttr('chat.opened', answer.open?.id ?? 'none');
      span.setAttr('chat.steps', answer.steps.length);
      span.end();
    }, REPLY_DELAY_MS);
    return true;
  };

  const startChat = () => {
    const fresh = newChat(crypto.randomUUID(), Date.now());
    setState('chats', (chats) => [fresh, ...chats].slice(0, CHATS_KEEP));
    setState('chat', fresh.id);
    setQuery('');
  };
  const deleteChat = (id: string) => {
    const rest = state.chats.filter((each) => each.id !== id);
    if (rest.length === 0) {
      startChat();
      setState('chats', (chats) => chats.filter((each) => each.id !== id));
      return;
    }
    setState('chats', rest);
    if (state.chat === id) setState('chat', rest[0].id);
  };

  // ---- the column and the page ---------------------------------------------

  const chatShown = () => {
    if (phone()) return state.phonePanel === 'chat';
    if (tablet()) return overlay();
    return !state.leftHidden;
  };
  let overlayOpener: Element | null = null;
  const closeOverlay = () => {
    setOverlay(false);
    // The column goes inert: focus returns to what opened it.
    if (overlayOpener instanceof HTMLElement && overlayOpener.isConnected)
      overlayOpener.focus();
    overlayOpener = null;
  };
  const toggleChat = () => {
    if (!tablet()) {
      setState('leftHidden', !state.leftHidden);
      return;
    }
    if (overlay()) {
      closeOverlay();
      return;
    }
    overlayOpener = document.activeElement;
    setOverlay(true);
  };
  const cycleTheme = () => setState('theme', nextTheme(state.theme));
  const leftWidth = () => dragWidth() ?? state.leftWidth;

  const startResize = (event: PointerEvent) => {
    const gutter = event.currentTarget as HTMLElement;
    gutter.setPointerCapture?.(event.pointerId);
    const from = event.clientX;
    const base = state.leftWidth;
    const move = (next: PointerEvent) =>
      setDragWidth(clampLeft(base + next.clientX - from));
    const stop = () => {
      gutter.removeEventListener('pointermove', move);
      gutter.removeEventListener('pointerup', stop);
      gutter.removeEventListener('pointercancel', stop);
      const final = dragWidth();
      if (final !== undefined) setState('leftWidth', final);
      setDragWidth(undefined);
    };
    gutter.addEventListener('pointermove', move);
    gutter.addEventListener('pointerup', stop);
    gutter.addEventListener('pointercancel', stop);
  };
  const resizeKey = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 32 : 16;
    if (event.key === 'ArrowLeft')
      setState('leftWidth', clampLeft(state.leftWidth - step));
    else if (event.key === 'ArrowRight')
      setState('leftWidth', clampLeft(state.leftWidth + step));
    else if (event.key === 'Home') setState('leftWidth', LEFT_MIN);
    else if (event.key === 'End') setState('leftWidth', LEFT_MAX);
    else return;
    event.preventDefault();
  };

  onMount(() => {
    // The page's writes reach the frame, and the frame's reach the page.
    const bridge = startVariantBridge(getDemoStore());
    onCleanup(() => bridge.stop());
    onCleanup(bridge.onApplied(() => setRevision((value) => value + 1)));
    const onResize = () => {
      const wasPhone = phone();
      setWidth(window.innerWidth);
      if (phone() === wasPhone) return;
      // Once per crossing: a new frame in the other layout.
      const tab = isLive(state.active) ? state.active : engine.at();
      engine.restart(phone(), tab, moduleRoute(tab));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // Escape closes the tablet's chat overlay, from the prompt box too.
      if (event.key === 'Escape' && tablet() && overlay()) {
        if (event.defaultPrevented) return;
        event.preventDefault();
        closeOverlay();
        return;
      }
      if (typingIn(event)) return;
      const alt = altDigit(event);
      const ctrlDigit =
        event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        !event.shiftKey &&
        /^Digit[1-9]$/.test(event.code)
          ? Number(event.code.slice(5))
          : undefined;
      const n = alt ?? ctrlDigit;
      if (n !== undefined) {
        const id = tabIdAt(state.tabs, n);
        if (!id) return;
        event.preventDefault();
        show(id);
        return;
      }
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      if (event.code === 'KeyW') {
        event.preventDefault();
        close(state.active);
      } else if (event.code === 'KeyC') {
        event.preventDefault();
        toggleChat();
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      engine.dispose();
      clearTimeout(noticeTimer);
      clearTimeout(replyTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  const paneDetail = () => {
    if (!isLive(state.active)) return t('demoVariants.zweiklangOwnView');
    return engine.state.location.replace(/^\/?/, '/');
  };
  const pinned = () =>
    state.tabs.find((tab) => tab.id === state.active)?.pinned === true;

  return (
    <KitRoot
      variant={props.variant}
      kit={props.kit}
      layout={props.layout}
      width={width()}
      theme={theme()}
      class="zk-root"
      data-demo-trigger-hidden=""
      data-chat={chatShown() ? 'shown' : 'hidden'}
      data-panel={phone() ? state.phonePanel : undefined}
      style={{
        ...kitBrandTokens(brand.brand(), OWN_LOOK),
        '--zk-left': `${leftWidth()}px`,
      }}
    >
      <aside
        class="zk-left"
        aria-label={t('demoVariants.zweiklangChatPane')}
        inert={!chatShown()}
      >
        <header class="zk-left-head">
          <span class="zk-brand">{brand.name() ?? 'Zweiklang'}</span>
          <div class="zk-left-actions">
            <button
              type="button"
              class="zk-icon-button"
              data-zk-theme=""
              aria-label={t('demoVariants.zweiklangTheme', {
                mode: themeName(state.theme),
              })}
              title={t('demoVariants.zweiklangTheme', {
                mode: themeName(state.theme),
              })}
              onClick={cycleTheme}
            >
              <Glyph
                name={
                  state.theme === 'dark'
                    ? 'moon'
                    : state.theme === 'light'
                      ? 'sun'
                      : 'auto'
                }
              />
            </button>
            <button
              type="button"
              class="zk-icon-button zk-left-close"
              aria-label={
                tablet()
                  ? t('demoVariants.zweiklangCloseChat')
                  : t('demoVariants.zweiklangHideChat')
              }
              title={
                tablet()
                  ? t('demoVariants.zweiklangCloseChat')
                  : t('demoVariants.zweiklangHideChat')
              }
              onClick={toggleChat}
            >
              <Glyph name="column" />
            </button>
          </div>
        </header>
        <ChatList
          chats={chatsShown()}
          active={chat()?.id ?? ''}
          query={query()}
          onQuery={setQuery}
          onSelect={(id) => setState('chat', id)}
          onDelete={deleteChat}
          onNew={startChat}
        />
        <Transcript
          messages={messages()}
          persona={persona()}
          thinking={replying()}
          onShow={openFromView}
        />
        <Prompt persona={persona()} disabled={waiting()} onSend={send} />
      </aside>
      <Show when={tablet() && overlay()}>
        <button
          type="button"
          class="zk-scrim zk-left-scrim"
          tabIndex={-1}
          aria-label={t('demoVariants.zweiklangCloseChat')}
          onClick={closeOverlay}
        />
      </Show>
      <div
        class="zk-gutter"
        role="separator"
        aria-orientation="vertical"
        aria-label={t('demoVariants.zweiklangResize')}
        aria-valuemin={LEFT_MIN}
        aria-valuemax={LEFT_MAX}
        aria-valuenow={leftWidth()}
        tabIndex={0}
        onPointerDown={startResize}
        onKeyDown={resizeKey}
      />
      <section
        class="zk-right"
        aria-label={t('demoVariants.zweiklangWorkspace')}
      >
        <TabStrip
          tabs={state.tabs}
          active={state.active}
          groups={groups()}
          nav={engine.state.nav}
          notice={
            full()
              ? t('demoVariants.zweiklangTabLimit', { max: MAX_TABS })
              : undefined
          }
          onSelect={select}
          onClose={close}
          onMove={(id, to) => setState('tabs', moveTab(state.tabs, id, to))}
          onOpen={(id, background) => open(id, background)}
          onPreload={engine.preload}
        />
        <PaneHeader
          title={entryLabel(state.active)}
          detail={paneDetail()}
          pinned={pinned()}
          chatShown={chatShown()}
          onPin={pinActive}
          onSearch={() => engine.command('search')}
          onCreate={() => engine.command('create')}
          onToggleChat={toggleChat}
          onExit={() => props.onExit()}
        />
        <main class="zk-main" aria-label={entryLabel(state.active)}>
          <div class="zk-frame-host" inert={shownView() !== undefined}>
            {/* A new start (the phone width crossed) loads a new frame here. */}
            <Show when={engine.start()} keyed>
              {(start) => (
                <LiveFrame
                  kit={props.kit}
                  spanPrefix="zweiklang"
                  class="zk-frame"
                  name={t('demoVariants.zweiklangWorkspace')}
                  route={start.route}
                  phone={start.phone}
                  cause={start.cause}
                  ready={engine.state.ready}
                  onPainted={engine.painted}
                  onReady={engine.ready}
                  onReload={onReload}
                  onLocation={engine.location}
                  onNav={onNav}
                  onKey={onFrameKey}
                  connect={engine.connect}
                />
              )}
            </Show>
          </div>
          <Show when={!engine.state.painted}>
            <div class="zk-poster" role="status">
              {t('demoVariants.zweiklangLoading', {
                name: moduleMeta(engine.at()).label(),
              })}
            </div>
          </Show>
          <Show when={shownView()}>
            {(id) => (
              <section class="zk-view" data-kit-view={id()}>
                <NativeView
                  id={id()}
                  backend={backend}
                  revision={revision}
                  changed={() => setRevision((value) => value + 1)}
                  unreadMail={unreadMail}
                  open={openFromView}
                />
              </section>
            )}
          </Show>
        </main>
      </section>
      <Show when={phone()}>
        <PhoneNav
          panel={state.phonePanel}
          macroInFront={macroInFront()}
          tabCount={state.tabs.length}
          onChats={() => setState('phonePanel', 'chat')}
          onViews={() => {
            if (state.phonePanel === 'views') setSheet(true);
            else setState('phonePanel', 'views');
          }}
          onMacro={() => {
            setState('phonePanel', 'views');
            const lastLive = isLive(state.active)
              ? state.active
              : state.tabs.find((tab) => isLive(tab.id))?.id;
            if (lastLive) show(lastLive);
            else open('home', false);
          }}
        />
        <Show when={sheet()}>
          <ViewsSheet
            groups={groups()}
            tabs={state.tabs}
            active={state.active}
            nav={engine.state.nav}
            notice={
              full()
                ? t('demoVariants.zweiklangTabLimit', { max: MAX_TABS })
                : undefined
            }
            onOpen={(id, background) => {
              const opened = open(id, background);
              // A full pane keeps the sheet open, so its notice shows.
              if (opened && !background) setSheet(false);
              return opened;
            }}
            onPreload={engine.preload}
            onClose={() => setSheet(false)}
            onSearch={() => engine.command('search')}
            onCreate={() => engine.command('create')}
            onExit={() => props.onExit()}
          />
        </Show>
      </Show>
    </KitRoot>
  );
}
