/**
 * Warmthunder on a phone: a tab bar at the foot of the screen in place of
 * the rail, and a More sheet with everything else.
 *
 * The bar holds the first four of Home, Mail, Chat, Tasks and Calendar the
 * frame lists (`phoneTabs`), then More. The sheet lists every tab in its
 * group, Search and New (Macro's own, in the frame: on a phone Search is
 * Macro's mobile search), the assistant, Settings, History and the way out.
 * Every target is at least 44 px high; the bar sits above the bottom safe
 * area. Phones get no split, no Focus and no swipe between tabs.
 */
import { t } from '@app/lib/i18n';
import { For, type JSX, Show } from 'solid-js';
import type { VariantNavUnread } from '../frame-messages';
import { WtDialog } from './dialogs';
import { Icon, type IconName } from './icons';
import { TabGlyph, unreadText } from './tab-rail';
import { groupLabel, tabMeta, type WtTabGroup } from './tabs';

type Unread = Readonly<Record<string, VariantNavUnread>>;

function UnreadPill(props: { unread: VariantNavUnread | undefined }) {
  const pill = () => unreadText(props.unread);
  return (
    <Show when={pill() !== undefined}>
      <span class="wt-tab-unread" data-dot={pill() === '' ? '' : undefined}>
        {pill()}
      </span>
    </Show>
  );
}

export type TabBarProps = {
  /** The bar's tabs, in order (`phoneTabs`). */
  tabs: readonly string[];
  active: string;
  /** The tab the introduction lights up. */
  spotlight?: string;
  unread: Unread;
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
              data-spotlight={props.spotlight === id ? '' : undefined}
              aria-current={props.active === id ? 'page' : undefined}
              aria-label={meta.label()}
              onClick={() => props.onTab(id)}
            >
              <span class="wt-tabbar-glyph">
                <TabGlyph meta={meta} />
                <UnreadPill unread={props.unread[id]} />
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
        onClick={() => props.onMore()}
      >
        <span class="wt-tabbar-glyph">
          <span class="wt-tab-glyph wt-more-glyph" aria-hidden="true">
            <Icon name="more" />
          </span>
        </span>
        <span class="wt-tabbar-label">{t('demoVariants.wtMore')}</span>
      </button>
    </nav>
  );
}

export type MoreListProps = {
  groups: readonly WtTabGroup[];
  active: string;
  unread: Unread;
  /** The assistant's name as its chip shows it. */
  assistant: string;
  onTab: (id: string) => void;
  onSearch: () => void;
  onNew: () => void;
  onAssistant: () => void;
  onSettings: () => void;
  onHistory: () => void;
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

/** The More sheet's content: Search and New, every tab, then the system. */
export function MoreList(props: MoreListProps) {
  return (
    <div class="wt-more-list">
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
                    <UnreadPill unread={props.unread[id]} />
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

/**
 * The sheet itself: a modal dialog at the foot of the screen with a handle,
 * closed by a tap on the backdrop, Escape (Android's Back) or a choice.
 */
export function MoreSheet(
  props: MoreListProps & { open: boolean; onClose: () => void }
): JSX.Element {
  return (
    <WtDialog
      open={props.open}
      onClose={props.onClose}
      class="wt-more-sheet"
      label={t('demoVariants.wtMore')}
    >
      <div class="wt-more-handle" aria-hidden="true" />
      <MoreList {...props} />
    </WtDialog>
  );
}
