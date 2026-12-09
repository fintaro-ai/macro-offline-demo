/**
 * Warmthunder on a phone: a tab bar at the foot of the screen in place of
 * the rail, and a Windows sheet with everything else.
 *
 * The bar holds the first four of Home, Mail, Chat, Tasks and Calendar the
 * frame lists (`phoneTabs`), then Windows with how many are open. The sheet
 * shows the open windows as cards (the modules and kit views opened on
 * this phone, the one showing first; a tap shows one, its × closes it),
 * then every tab in its group, Search and New (Macro's own, in the frame:
 * on a phone Search is Macro's mobile search), the assistant, Settings,
 * History and the way out.
 * Every target is at least 44 px high; the bar sits above the bottom safe
 * area. Phones get no split, no Focus and no swipe between tabs.
 */
import { t } from '@app/lib/i18n';
import { createSignal, For, type JSX, Show } from 'solid-js';
import type { VariantNavUnread } from '../frame-messages';
import { WtDialog } from './dialogs';
import { Icon, type IconName } from './icons';
import { TabGlyph, TabMark } from './launcher';
import { groupLabel, tabMeta, type WtTabGroup } from './tabs';

type Unread = Readonly<Record<string, VariantNavUnread>>;

export type TabBarProps = {
  /** The bar's tabs, in order (`phoneTabs`). */
  tabs: readonly string[];
  active: string;
  /** The tab the introduction lights up. */
  spotlight?: string;
  unread: Unread;
  /** How many windows the Windows sheet holds. */
  windowCount: number;
  moreOpen: boolean;
  onTab: (id: string) => void;
  onMore: () => void;
};

export function TabBar(props: TabBarProps) {
  const inBar = () => props.tabs.includes(props.active);
  return (
    <nav class="wt-tabbar" aria-label={t('demoVariants.wtRail')}>
      <For each={props.tabs}>
        {(id) => {
          const meta = tabMeta(id);
          return (
            <button
              type="button"
              class="wt-tabbar-item"
              data-wt-tab={id}
              data-kit-launch={id}
              data-kind={meta.kind}
              data-spotlight={props.spotlight === id ? '' : undefined}
              aria-current={props.active === id ? 'page' : undefined}
              aria-label={meta.label()}
              onClick={() => props.onTab(id)}
            >
              <span class="wt-tabbar-glyph">
                <TabGlyph meta={meta} />
                <TabMark unread={props.unread[id]} />
              </span>
              <span class="wt-tabbar-label">{meta.label()}</span>
            </button>
          );
        }}
      </For>
      <button
        type="button"
        class="wt-tabbar-item"
        data-wt-more
        data-active={inBar() ? undefined : ''}
        aria-haspopup="dialog"
        aria-expanded={props.moreOpen}
        aria-label={t('demoVariants.wtWindowsButton', {
          count: props.windowCount,
        })}
        onClick={() => props.onMore()}
      >
        <span class="wt-tabbar-glyph">
          <span class="wt-tab-glyph wt-more-glyph" aria-hidden="true">
            <Icon name="layers" />
          </span>
          <span class="wt-windows-count" aria-hidden="true">
            {props.windowCount}
          </span>
        </span>
        <span class="wt-tabbar-label">{t('demoVariants.wtWindows')}</span>
      </button>
    </nav>
  );
}

export type MoreListProps = {
  groups: readonly WtTabGroup[];
  active: string;
  unread: Unread;
  /** The open windows, the one showing first (none: no cards). */
  windows?: readonly string[];
  onCloseWindow?: (id: string) => void;
  /** The assistant's name as its chip shows it. */
  assistant: string;
  onTab: (id: string) => void;
  onSearch: () => void;
  onNew: () => void;
  onAssistant: () => void;
  onSettings: () => void;
  onHistory: () => void;
  /** Opens the demo gallery; left out where the demo's controls are not on. */
  onDemo?: () => void;
  onExit: () => void;
};

function MoreRow(props: {
  icon: IconName;
  label: string;
  onClick: () => void;
  data?: string;
}) {
  return (
    <button
      type="button"
      class="wt-more-row"
      data-wt-more-action={props.data}
      onClick={() => props.onClick()}
    >
      <Icon name={props.icon} />
      <span class="wt-more-label">{props.label}</span>
    </button>
  );
}

/** The open windows as cards: a tap shows one, its × closes it. */
function WindowCards(props: {
  windows: readonly string[];
  active: string;
  unread: Unread;
  onTab: (id: string) => void;
  onClose?: (id: string) => void;
}) {
  return (
    <section
      class="wt-windows"
      aria-label={t('demoVariants.wtOpenWindowsTitle')}
      data-wt-windows
    >
      <h2 class="wt-tab-group-label">{t('demoVariants.wtOpenWindowsTitle')}</h2>
      <ul class="wt-window-cards">
        <For each={props.windows}>
          {(id) => {
            const meta = tabMeta(id);
            const showing = () => props.active === id;
            return (
              <li class="wt-window-card" data-wt-window-card={id}>
                <button
                  type="button"
                  class="wt-window-card-open"
                  aria-current={showing() ? 'page' : undefined}
                  onClick={() => props.onTab(id)}
                >
                  <TabGlyph meta={meta} />
                  <span class="wt-window-card-text">
                    <span class="wt-more-label">{meta.label()}</span>
                    <Show when={showing()}>
                      <small>{t('demoVariants.wtWindowsShowing')}</small>
                    </Show>
                  </span>
                  <TabMark unread={props.unread[id]} />
                </button>
                <Show when={props.onClose}>
                  {(close) => (
                    <button
                      type="button"
                      class="wt-icon-button wt-window-card-close"
                      aria-label={t('demoVariants.wtWindowsClose', {
                        name: meta.label(),
                      })}
                      onClick={() => close()(id)}
                    >
                      <Icon name="close" />
                    </button>
                  )}
                </Show>
              </li>
            );
          }}
        </For>
      </ul>
    </section>
  );
}

/**
 * The Windows sheet's content: the open windows, Search and New, every tab,
 * then the system.
 */
export function MoreList(props: MoreListProps) {
  return (
    <div class="wt-more-list">
      <Show when={props.windows?.length}>
        <WindowCards
          windows={props.windows ?? []}
          active={props.active}
          unread={props.unread}
          onTab={props.onTab}
          onClose={props.onCloseWindow}
        />
      </Show>
      <div class="wt-more-actions">
        <MoreRow
          icon="search"
          data="search"
          label={t('demoVariants.wtSearch')}
          onClick={props.onSearch}
        />
        <MoreRow
          icon="plus"
          data="new"
          label={t('demoVariants.wtNew')}
          onClick={props.onNew}
        />
      </div>
      <For each={props.groups}>
        {(group) => (
          <section
            class="wt-more-group"
            data-wt-group={group.id}
            aria-label={groupLabel(group.id) ?? undefined}
          >
            <Show when={groupLabel(group.id)}>
              {(label) => <h2 class="wt-tab-group-label">{label()}</h2>}
            </Show>
            <For each={group.ids}>
              {(id) => {
                const meta = tabMeta(id);
                return (
                  <button
                    type="button"
                    class="wt-more-row"
                    data-wt-tab={id}
                    aria-current={props.active === id ? 'page' : undefined}
                    aria-label={meta.label()}
                    onClick={() => props.onTab(id)}
                  >
                    <TabGlyph meta={meta} />
                    <span class="wt-more-label">{meta.label()}</span>
                    <TabMark unread={props.unread[id]} />
                  </button>
                );
              }}
            </For>
          </section>
        )}
      </For>
      <div class="wt-more-system">
        <MoreRow
          icon="chat"
          data="assistant"
          label={props.assistant}
          onClick={props.onAssistant}
        />
        <MoreRow
          icon="settings"
          data="settings"
          label={t('demoVariants.wtSettings')}
          onClick={props.onSettings}
        />
        <MoreRow
          icon="history"
          data="history"
          label={t('demoVariants.wtHistory')}
          onClick={props.onHistory}
        />
        <Show when={props.onDemo}>
          {(demo) => (
            <MoreRow
              icon="grid"
              data="demo"
              label={t('demo.shellMenuItem')}
              onClick={demo()}
            />
          )}
        </Show>
        <MoreRow
          icon="exit"
          data="exit"
          label={t('demoVariants.wtExit')}
          onClick={props.onExit}
        />
      </div>
    </div>
  );
}

/** A drag down the handle past this many pixels closes the sheet. */
export const SHEET_DISMISS_PX = 96;
/** A flick at least this far down, at least this fast, closes it too. */
const SHEET_FLICK_PX = 24;
const SHEET_FLICK_PX_PER_MS = 0.6;

/** Whether a drag that ends `dy` px down at `speed` px/ms closes the sheet. */
export function sheetDragCloses(dy: number, speed: number): boolean {
  if (dy >= SHEET_DISMISS_PX) return true;
  return dy >= SHEET_FLICK_PX && speed >= SHEET_FLICK_PX_PER_MS;
}

type SheetPointer = PointerEvent & { currentTarget: HTMLDivElement };

/**
 * The sheet itself: a modal dialog at the foot of the screen with a handle,
 * closed by dragging the handle down, a tap on the backdrop, Escape
 * (Android's Back) or a choice. A short drag snaps back.
 */
export function MoreSheet(
  props: MoreListProps & { open: boolean; onClose: () => void }
): JSX.Element {
  const [offset, setOffset] = createSignal(0);
  const [dragging, setDragging] = createSignal(false);
  let drag: { id: number; from: number; y: number; at: number } | undefined;
  let speed = 0;

  const onDown = (event: SheetPointer) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {
      id: event.pointerId,
      from: event.clientY,
      y: event.clientY,
      at: event.timeStamp,
    };
    speed = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const onMove = (event: SheetPointer) => {
    if (!drag || event.pointerId !== drag.id) return;
    const elapsed = event.timeStamp - drag.at;
    if (elapsed > 0) speed = (event.clientY - drag.y) / elapsed;
    drag.y = event.clientY;
    drag.at = event.timeStamp;
    setOffset(Math.max(0, event.clientY - drag.from));
  };
  const onEnd = (event: SheetPointer, cancelled: boolean) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag = undefined;
    const close = !cancelled && sheetDragCloses(offset(), speed);
    // Back to rest: a kept sheet slides home, a closed one opens there next.
    setDragging(false);
    setOffset(0);
    if (close) props.onClose();
  };

  return (
    <WtDialog
      open={props.open}
      onClose={props.onClose}
      class="wt-more-sheet"
      label={t('demoVariants.wtWindows')}
      style={
        dragging()
          ? { transform: `translateY(${offset()}px)`, transition: 'none' }
          : undefined
      }
    >
      <div
        class="wt-more-grab"
        aria-hidden="true"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(event) => onEnd(event, false)}
        onPointerCancel={(event) => onEnd(event, true)}
      >
        <div class="wt-more-handle" />
      </div>
      <MoreList {...props} />
    </WtDialog>
  );
}
