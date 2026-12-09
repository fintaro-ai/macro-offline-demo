/**
 * The right pane's tab strip: a scrollable row of tabs (Macro modules and
 * the kit's own views), then the "+" menu. A click shows a tab, the close
 * button (or a middle click) closes it, a drag (or Ctrl+Shift+arrows)
 * reorders it, pinned tabs show their icon alone and stay first. Tab
 * entries carry `data-kit-launch` and `data-kind`; the tab in front is
 * `aria-current="page"`.
 */
import { t } from '@app/lib/i18n';
import { createEffect, createSignal, For, on, Show } from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import type { KitModuleGroup } from '../kit/launcher';
import { entryLabel, isLive } from './catalog';
import { Glyph } from './icons';
import {
  AddMenu,
  createEntryGestures,
  EntryIcon,
  type OpenEntry,
} from './launcher';
import { stepTab, type TabEntry, tabNumber } from './tabs';

export type TabStripProps = {
  tabs: readonly TabEntry[];
  active: string;
  groups: KitModuleGroup[];
  nav: VariantNavMessage | undefined;
  /** Shows a tab (a press on the one in front takes its module home). */
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  /** Moves a tab to index `to` of the others. */
  onMove: (id: string, to: number) => void;
  onOpen: OpenEntry;
  onPreload: (id: string) => void;
  /** Why a view could not open, shown in the menu. */
  notice?: string;
};

type TabProps = {
  tab: TabEntry;
  tabs: readonly TabEntry[];
  active: boolean;
  count?: number;
  dragging: boolean;
  dropOn: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onPreload: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragOver: (id: string) => void;
  onDrop: (id: string) => void;
  onDragEnd: () => void;
  onKey: (event: KeyboardEvent, id: string) => void;
};

function Tab(props: TabProps) {
  const id = () => props.tab.id;
  const gestures = createEntryGestures(id, {
    onOpen: () => props.onSelect(id()),
    onPreload: props.onPreload,
    // A middle click closes a tab, as tab strips do.
    onMiddle: (each) => props.onClose(each),
  });
  const label = () => entryLabel(id());
  const number = () => tabNumber(props.tabs, id());

  return (
    <div
      class="zk-tab"
      data-active={props.active ? '' : undefined}
      data-pinned={props.tab.pinned ? '' : undefined}
      data-dragging={props.dragging ? '' : undefined}
      data-drop={props.dropOn ? '' : undefined}
      role="presentation"
      draggable={true}
      onDragStart={(event) => {
        event.dataTransfer?.setData('text/plain', id());
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        props.onDragStart(id());
      }}
      onDragOver={(event) => {
        event.preventDefault();
        props.onDragOver(id());
      }}
      onDrop={(event) => {
        event.preventDefault();
        props.onDrop(id());
      }}
      onDragEnd={() => props.onDragEnd()}
    >
      <button
        type="button"
        role="tab"
        class="zk-tab-button"
        data-kit-launch={id()}
        data-kind={isLive(id()) ? 'macro' : 'native'}
        data-tab={id()}
        aria-selected={props.active}
        aria-current={props.active ? 'page' : undefined}
        aria-label={props.tab.pinned ? label() : undefined}
        aria-keyshortcuts={number() > 0 ? `Alt+${number()}` : undefined}
        title={label()}
        tabIndex={props.active ? 0 : -1}
        onKeyDown={(event) => props.onKey(event, id())}
        {...gestures}
      >
        <span class="zk-entry-icon" aria-hidden="true">
          <EntryIcon id={id()} />
        </span>
        <Show when={!props.tab.pinned}>
          <span class="zk-entry-label">{label()}</span>
        </Show>
        <Show when={props.count}>
          {(count) => <span class="zk-count">{count()}</span>}
        </Show>
      </button>
      <Show when={!props.tab.pinned && props.tabs.length > 1}>
        <button
          type="button"
          class="zk-tab-close"
          aria-label={t('demoVariants.zweiklangCloseTab', { name: label() })}
          title={t('demoVariants.zweiklangCloseTab', { name: label() })}
          tabIndex={-1}
          onClick={() => props.onClose(id())}
        >
          <Glyph name="close" />
        </button>
      </Show>
    </div>
  );
}

/** Which way an arrow key moves along the strip. */
function arrowStep(key: string): 1 | -1 | 0 {
  if (key === 'ArrowRight') return 1;
  if (key === 'ArrowLeft') return -1;
  return 0;
}

export function TabStrip(props: TabStripProps) {
  let list: HTMLDivElement | undefined;
  const [dragId, setDragId] = createSignal<string>();
  const [overId, setOverId] = createSignal<string>();

  // The tab in front scrolls into view in a strip that overflows.
  createEffect(
    on(
      () => props.active,
      (id) => {
        const tab = list?.querySelector<HTMLElement>(`[data-tab="${id}"]`);
        tab?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    )
  );

  const focusTab = (id: string | undefined) => {
    if (!id) return;
    list?.querySelector<HTMLElement>(`[data-tab="${id}"]`)?.focus();
  };

  const onKey = (event: KeyboardEvent, id: string) => {
    const step = arrowStep(event.key);
    if (step !== 0 && event.ctrlKey && event.shiftKey) {
      // Reorder from the keyboard: Ctrl+Shift+arrow moves the tab one place.
      event.preventDefault();
      const index = props.tabs.findIndex((tab) => tab.id === id);
      props.onMove(id, index + step);
      queueMicrotask(() => focusTab(id));
    } else if (step !== 0) {
      event.preventDefault();
      focusTab(stepTab(props.tabs, id, step));
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(props.tabs[0]?.id);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(props.tabs.at(-1)?.id);
    } else if (event.key === 'Delete') {
      event.preventDefault();
      props.onClose(id);
    }
  };

  const drop = (target: string) => {
    const moving = dragId();
    setOverId(undefined);
    setDragId(undefined);
    if (!moving || moving === target) return;
    const to = props.tabs.findIndex((tab) => tab.id === target);
    if (to >= 0) props.onMove(moving, to);
  };

  return (
    <div class="zk-strip">
      <div
        ref={list}
        class="zk-tabs"
        role="tablist"
        aria-label={t('demoVariants.zweiklangTabs')}
      >
        <For each={props.tabs}>
          {(tab) => (
            <Tab
              tab={tab}
              tabs={props.tabs}
              active={props.active === tab.id}
              count={props.nav?.unread[tab.id]?.count}
              dragging={dragId() === tab.id}
              dropOn={overId() === tab.id && dragId() !== tab.id}
              onSelect={props.onSelect}
              onClose={props.onClose}
              onPreload={props.onPreload}
              onDragStart={setDragId}
              onDragOver={setOverId}
              onDrop={drop}
              onDragEnd={() => {
                setDragId(undefined);
                setOverId(undefined);
              }}
              onKey={onKey}
            />
          )}
        </For>
      </div>
      <AddMenu
        groups={props.groups}
        tabs={props.tabs}
        active={props.active}
        nav={props.nav}
        notice={props.notice}
        onOpen={props.onOpen}
        onPreload={props.onPreload}
      />
    </div>
  );
}
