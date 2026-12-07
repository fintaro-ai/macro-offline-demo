/**
 * Warmthunder's rail: the app's navigation, taken over from Macro's
 * sidebar. Top to bottom: the brand (collapses the rail), Search and New
 * (Macro's own, inside the live frame), the tabs in their groups (Macro's
 * modules as the frame reports them, then the kit's native views), and the
 * assistant, Settings, History, the command palette and the way out. The
 * modules scroll; the kit's views stay pinned below them.
 *
 * On a tablet the rail shows icons only and its brand lays the full rail
 * over the stage (`overlay`); the shell closes it again on a choice.
 *
 * A tab press is the shell's: a click opens the tab (a second click on the
 * one in front takes a module home), Shift-click opens it beside, and
 * resting the pointer on a module for a moment loads its code in the frame.
 */
import { t } from '@app/lib/i18n';
import PhoneCallIcon from '@icon/system/fill/phone-call-fill.svg';
import { createEffect, For, type JSX, on, onCleanup, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import BrandMark from '../../studio/engine/brand-mark';
import type { VariantNavUnread } from '../frame-messages';
import { Icon } from './icons';
import type { RailMode } from './stage';
import {
  groupLabel,
  tabMeta,
  tabNumber,
  type WtTabGroup,
  type WtTabMeta,
} from './tabs';

/** How long the pointer rests on a module before its code loads. */
export const PRELOAD_DELAY_MS = 120;

/** A tab's glyph: Macro's icon for a module, on Warmthunder's colour disc. */
export function TabGlyph(props: { meta: WtTabMeta; class?: string }) {
  return (
    <span
      class={`wt-tab-glyph ${props.class ?? ''}`}
      style={{ '--swatch': props.meta.color }}
      aria-hidden="true"
    >
      <Show
        when={props.meta.macroIcon}
        fallback={<Icon name={props.meta.icon ?? 'window'} />}
      >
        {(icon) => <Dynamic component={icon()} class="wt-macro-icon" />}
      </Show>
    </span>
  );
}

/**
 * The pill as Macro's sidebar row shows it: the next meeting's time, else a
 * number, a dot (`''`) or nothing. An ongoing call shows instead of all of
 * them (`TabMark`).
 */
export function unreadText(
  unread: VariantNavUnread | undefined
): string | undefined {
  if (unread?.badge) return unread.badge;
  if (!unread?.has) return undefined;
  if (unread.count !== undefined && unread.count > 0)
    return unread.count > 99 ? '99+' : String(unread.count);
  return '';
}

/** What the mark says, for a tab's title (Macro's row descriptions). */
export function markDescription(
  unread: VariantNavUnread | undefined
): string | undefined {
  if (unread?.activeCall) return t('nav.activeCall');
  if (unread?.badge) return t('nav.nextMeeting', { time: unread.badge });
  return undefined;
}

/** A tab's mark: Macro's ongoing-call icon, or the pill. */
export function TabMark(props: { unread: VariantNavUnread | undefined }) {
  const pill = () => unreadText(props.unread);
  return (
    <Show
      when={!props.unread?.activeCall}
      fallback={
        <span class="wt-tab-call" aria-hidden="true">
          <PhoneCallIcon />
        </span>
      }
    >
      <Show when={pill() !== undefined}>
        <span
          class="wt-tab-unread"
          data-dot={pill() === '' ? '' : undefined}
          data-badge={props.unread?.badge ? '' : undefined}
        >
          {pill()}
        </span>
      </Show>
    </Show>
  );
}

export type TabRailProps = {
  groups: readonly WtTabGroup[];
  /** The tabs shown; all when undefined (the introduction brings them in). */
  revealed?: readonly string[];
  active: string;
  split: string | null;
  /** The tab the introduction lights up. */
  spotlight?: string;
  unread: Readonly<Record<string, VariantNavUnread>>;
  mode: RailMode;
  /** An applied brand lends its mark to the brand button. */
  branded: boolean;
  onToggleRail: () => void;
  onTab: (id: string, options: { split: boolean }) => void;
  onPreload: (id: string) => void;
  onSearch: () => void;
  onNew: () => void;
  onPalette: () => void;
  onSettings: () => void;
  onHistory: () => void;
  onExit: () => void;
  /** The assistant's chip (`assistant.tsx`). */
  assistant: JSX.Element;
};

export function TabRail(props: TabRailProps) {
  // The overlay is the full rail, laid over the stage.
  const collapsed = () => props.mode === 'collapsed' || props.mode === 'hidden';
  const shown = (id: string) =>
    props.revealed === undefined || props.revealed.includes(id);

  let preload: ReturnType<typeof setTimeout> | undefined;
  const stopPreload = () => clearTimeout(preload);
  onCleanup(stopPreload);
  const armPreload = (meta: WtTabMeta) => {
    stopPreload();
    if (meta.kind !== 'live' || meta.id === props.active) return;
    preload = setTimeout(() => props.onPreload(meta.id), PRELOAD_DELAY_MS);
  };

  // The kit's own views stay in view below the scrolling modules: on a
  // shorter window the last module groups scroll, never the kit's views.
  const scrolling = () => props.groups.filter((group) => group.id !== 'native');
  const pinned = () => props.groups.find((group) => group.id === 'native');

  const renderTab = (id: string) => {
    const meta = tabMeta(id);
    const number = () => tabNumber(id, props.groups);
    const title = () =>
      [
        meta.label(),
        markDescription(props.unread[id]),
        meta.mood(),
        number() ? `Alt ${number()}` : undefined,
      ]
        .filter(Boolean)
        .join(' · ');
    return (
      <Show when={shown(id)}>
        <button
          type="button"
          class="wt-tab"
          data-wt-tab={id}
          data-kind={meta.kind}
          data-split={props.split === id ? '' : undefined}
          data-spotlight={props.spotlight === id ? '' : undefined}
          aria-current={props.active === id ? 'page' : undefined}
          aria-label={meta.label()}
          title={title()}
          onClick={(event) => props.onTab(id, { split: event.shiftKey })}
          onPointerEnter={() => armPreload(meta)}
          onPointerLeave={stopPreload}
        >
          <TabGlyph meta={meta} />
          <span class="wt-rail-label">{meta.label()}</span>
          <TabMark unread={props.unread[id]} />
        </button>
      </Show>
    );
  };

  const renderGroup = (group: WtTabGroup) => (
    <Show when={group.ids.some(shown)}>
      <section
        class="wt-tab-group"
        data-wt-group={group.id}
        aria-label={groupLabel(group.id) ?? undefined}
      >
        <Show when={groupLabel(group.id)}>
          {(label) => <h2 class="wt-tab-group-label">{label()}</h2>}
        </Show>
        <For each={group.ids}>{(id) => renderTab(id)}</For>
      </section>
    </Show>
  );

  // A tab opened from elsewhere (a key, the palette, the frame) is scrolled
  // into the rail's view, so the one in front is never below the fold.
  let list: HTMLDivElement | undefined;
  createEffect(
    on(
      () => props.active,
      (active) => {
        const button = list?.querySelector<HTMLElement>(
          `[data-wt-tab="${active}"]`
        );
        button?.scrollIntoView?.({ block: 'nearest' });
      }
    )
  );

  const railLabel = () =>
    collapsed()
      ? t('demoVariants.wtRailExpand')
      : t('demoVariants.wtRailCollapse');

  return (
    <nav
      class="wt-rail"
      aria-label={t('demoVariants.wtRail')}
      data-mode={props.mode}
      data-collapsed={collapsed() ? '' : undefined}
    >
      <button
        type="button"
        class="wt-brand"
        aria-label={railLabel()}
        title={railLabel()}
        aria-expanded={!collapsed()}
        onClick={() => props.onToggleRail()}
      >
        <span class="wt-brand-glyph">
          <Show when={props.branded} fallback={<Icon name="brand" />}>
            <BrandMark class="wt-brand-mark" aria-hidden="true" />
          </Show>
        </span>
        <span class="wt-wordmark">
          warm<span>thunder</span>
        </span>
      </button>

      <div class="wt-rail-actions">
        <button
          type="button"
          class="wt-rail-row"
          data-wt-rail-search
          title={t('demoVariants.wtSearch')}
          onClick={() => props.onSearch()}
        >
          <Icon name="search" />
          <span class="wt-rail-label">{t('demoVariants.wtSearch')}</span>
        </button>
        <button
          type="button"
          class="wt-rail-row"
          data-wt-rail-new
          title={t('demoVariants.wtNew')}
          onClick={() => props.onNew()}
        >
          <Icon name="plus" />
          <span class="wt-rail-label">{t('demoVariants.wtNew')}</span>
        </button>
      </div>

      <div class="wt-tab-list" ref={list}>
        <For each={scrolling()}>{(group) => renderGroup(group)}</For>
      </div>
      <Show when={pinned()}>
        {(group) => <div class="wt-tab-pinned">{renderGroup(group())}</div>}
      </Show>

      <div class="wt-rail-bottom">
        {props.assistant}
        <div class="wt-rail-buttons">
          <button
            type="button"
            class="wt-icon-button"
            aria-label={t('demoVariants.wtPaletteOpen')}
            title={`${t('demoVariants.wtPaletteOpen')} · ⌘K`}
            onClick={() => props.onPalette()}
          >
            <Icon name="grid" />
          </button>
          <button
            type="button"
            class="wt-icon-button"
            aria-label={t('demoVariants.wtSettings')}
            title={t('demoVariants.wtSettings')}
            onClick={() => props.onSettings()}
          >
            <Icon name="settings" />
          </button>
          <button
            type="button"
            class="wt-icon-button"
            aria-label={t('demoVariants.wtHistory')}
            title={t('demoVariants.wtHistory')}
            onClick={() => props.onHistory()}
          >
            <Icon name="history" />
          </button>
          <button
            type="button"
            class="wt-icon-button"
            data-wt-exit
            aria-label={t('demoVariants.wtExit')}
            title={t('demoVariants.wtExit')}
            onClick={() => props.onExit()}
          >
            <Icon name="exit" />
          </button>
        </div>
      </div>
    </nav>
  );
}
