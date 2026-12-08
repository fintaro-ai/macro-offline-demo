/**
 * A stage pane's bar: the tab's glyph and name, whether it is live Macro or
 * the kit's own view, the route the live frame shows, and the pane's
 * actions: open a tab beside it (the split menu offers only pairs the stage
 * can show: a live tab with a native one, or two native ones), Focus, and
 * closing the split. The pane's content (the one live frame or a native
 * view) is the shell's, placed in the grid area beneath the bar.
 */
import { t } from '@app/lib/i18n';
import { createSignal, For, onCleanup, Show } from 'solid-js';
import { Icon } from './icons';
import { TabGlyph } from './launcher';
import type { PaneArea } from './stage';
import { tabMeta } from './tabs';

export type PaneBarProps = {
  area: PaneArea;
  tab: string;
  /** The live frame's route, for the live pane. */
  route?: string;
  /** The stage shows two panes. */
  split: boolean;
  /** The pane in focus, when two show. */
  focused: boolean;
  /** Tabs that may open beside this one, in rail order. */
  candidates: readonly string[];
  focus: boolean;
  onSplit: (id: string) => void;
  onCloseSplit: () => void;
  onToggleFocus: () => void;
  onFocusPane: () => void;
};

export function PaneBar(props: PaneBarProps) {
  const meta = () => tabMeta(props.tab);
  const [menu, setMenu] = createSignal(false);
  let root: HTMLDivElement | undefined;

  // The open menu closes on a press outside it: the document is the outside
  // system here, listened to only while the menu is open.
  let stopOutside: (() => void) | undefined;
  const closeMenu = () => {
    stopOutside?.();
    stopOutside = undefined;
    setMenu(false);
  };
  const openMenu = () => {
    setMenu(true);
    const onDown = (event: PointerEvent) => {
      if (root && !root.contains(event.target as Node)) closeMenu();
    };
    document.addEventListener('pointerdown', onDown, true);
    stopOutside = () =>
      document.removeEventListener('pointerdown', onDown, true);
  };
  onCleanup(() => stopOutside?.());

  const pick = (id: string) => {
    closeMenu();
    props.onSplit(id);
  };

  return (
    <div
      ref={root}
      class="wt-pane-bar"
      style={{ 'grid-area': `bar-${props.area}`, '--swatch': meta().color }}
      data-wt-pane-bar={props.area}
      data-focused={props.split && props.focused ? '' : undefined}
      onPointerDown={() => props.onFocusPane()}
    >
      <TabGlyph meta={meta()} class="wt-pane-glyph" />
      <span class="wt-pane-label">{meta().label()}</span>
      <span class="wt-tag" data-kind={meta().kind}>
        {meta().kind === 'live'
          ? t('demoVariants.wtKindLive')
          : t('demoVariants.wtKindNative')}
      </span>
      <Show when={props.route}>
        {(route) => (
          <span class="wt-pane-route" data-wt-route>
            {route()}
          </span>
        )}
      </Show>
      <span class="wt-pane-spacer" />
      <div class="wt-pane-actions">
        <Show
          when={props.split}
          fallback={
            <Show when={props.candidates.length > 0}>
              <div class="wt-split-anchor">
                <button
                  type="button"
                  class="wt-icon-button"
                  aria-label={t('demoVariants.wtSplitOpen')}
                  title={`${t('demoVariants.wtSplitOpen')} · ${t('demoVariants.wtKeyShiftClick')}`}
                  aria-haspopup="menu"
                  aria-expanded={menu()}
                  onClick={() => (menu() ? closeMenu() : openMenu())}
                >
                  <Icon name="split" />
                </button>
                <Show when={menu()}>
                  <div
                    class="wt-split-menu"
                    role="menu"
                    aria-label={t('demoVariants.wtSplitOpen')}
                    onKeyDown={(event) => {
                      if (event.key !== 'Escape') return;
                      event.stopPropagation();
                      closeMenu();
                    }}
                  >
                    <For each={props.candidates}>
                      {(id) => {
                        const entry = tabMeta(id);
                        return (
                          <button
                            type="button"
                            role="menuitem"
                            class="wt-split-item"
                            data-wt-split-option={id}
                            onClick={() => pick(id)}
                          >
                            <TabGlyph meta={entry} />
                            <span>{entry.label()}</span>
                          </button>
                        );
                      }}
                    </For>
                  </div>
                </Show>
              </div>
            </Show>
          }
        >
          <Show when={props.area === 'b'}>
            <button
              type="button"
              class="wt-icon-button"
              aria-label={t('demoVariants.wtSplitClose')}
              title={t('demoVariants.wtSplitClose')}
              data-wt-split-close
              onClick={() => props.onCloseSplit()}
            >
              <Icon name="close" />
            </button>
          </Show>
        </Show>
        <Show when={props.area === 'a'}>
          <button
            type="button"
            class="wt-icon-button"
            aria-label={
              props.focus
                ? t('demoVariants.wtFocusOff')
                : t('demoVariants.wtFocusOn')
            }
            title={`${
              props.focus
                ? t('demoVariants.wtFocusOff')
                : t('demoVariants.wtFocusOn')
            } · Alt F`}
            aria-pressed={props.focus}
            data-wt-focus
            onClick={() => props.onToggleFocus()}
          >
            <Icon name={props.focus ? 'contract' : 'expand'} />
          </button>
        </Show>
      </div>
    </div>
  );
}

export type StageBarsProps = {
  /** The tab in front, in pane a. */
  primary: string;
  /** The tab beside it, in pane b, when the stage is split. */
  secondary?: string;
  /** The route a tab's bar shows (the live frame's, for a live tab). */
  routeOf: (id: string) => string | undefined;
  /** Tabs that may open beside `id`, in rail order. */
  candidatesOf: (id: string) => readonly string[];
  focusedPane: PaneArea;
  focus: boolean;
  onSplit: (id: string) => void;
  onCloseSplit: () => void;
  onToggleFocus: () => void;
  onFocusPane: (area: PaneArea) => void;
};

/**
 * Both panes' bars. Each bar mounts once and reads its tab where it renders,
 * so a swap of the tabs (the one beside clicked in the rail), a split
 * replaced by another or an undo relabels the bar in place, and an open
 * split menu survives a resize.
 */
export function StageBars(props: StageBarsProps) {
  const split = () => props.secondary !== undefined;
  const bar = (area: PaneArea, tab: () => string) => (
    <PaneBar
      area={area}
      tab={tab()}
      route={props.routeOf(tab())}
      split={split()}
      focused={props.focusedPane === area}
      candidates={area === 'a' ? props.candidatesOf(tab()) : []}
      focus={props.focus}
      onSplit={props.onSplit}
      onCloseSplit={props.onCloseSplit}
      onToggleFocus={props.onToggleFocus}
      onFocusPane={() => props.onFocusPane(area)}
    />
  );
  return (
    <>
      {bar('a', () => props.primary)}
      <Show when={props.secondary}>{(id) => bar('b', id)}</Show>
    </>
  );
}
