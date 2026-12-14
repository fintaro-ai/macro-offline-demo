/**
 * The bars over the overview's and the gallery's cards. Two parts: the sticky
 * bar (a search over card names and one chip per section that jumps to it and
 * follows the section in view, one short row on a wide surface) and the view
 * controls (the thumbnail size or the list, Reset view, Fold all, a separate,
 * confirmed Reset demo data, and the count), which scroll away with the page
 * so the cards keep their room. On a phone sheet the search and controls
 * scroll away too and only the chips stick. On touch every control is 44px
 * high.
 */
import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import MagnifyingGlassIcon from '@icon/system/regular/magnifying-glass.svg';
import { Badge, Button, cn, Input, type TabOption, Tabs } from '@ui';
import { createSignal, type JSX, Show } from 'solid-js';
import { VIEW_SIZES, type ViewSize } from './view-state';

export type ViewChip = { id: string; label: string; count: number };

const SIZE_LABELS: Record<ViewSize, Parameters<typeof t>[0]> = {
  small: 'demoOverview.sizeSmall',
  medium: 'demoOverview.sizeMedium',
  large: 'demoOverview.sizeLarge',
  list: 'demoOverview.sizeList',
};

/** The Button size of the view's controls: a 44px target on touch. */
export function viewButtonSize(): 'sheet' | 'sm' {
  return isTouchDevice() ? 'sheet' : 'sm';
}

/** The Tabs size of the view's controls: a 44px target on touch. */
export function viewTabsSize(): 'lg' | 'sm' {
  return isTouchDevice() ? 'lg' : 'sm';
}

/**
 * One choice among a few options, in the view's own look: coloured choice
 * chips on a mouse device, and on touch the app's touch tabs at their 44px
 * height, in a row that scrolls sideways when the options do not fit.
 */
export function ViewTabs<T extends string>(props: {
  label: string;
  options: TabOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  /** Let the chips flow onto more lines on a mouse device. */
  wrap?: boolean;
}) {
  return (
    <Show
      when={isTouchDevice()}
      fallback={
        <Tabs
          aria-label={props.label}
          options={props.options}
          value={props.value}
          onChange={props.onChange}
          variant="choices"
          wrap={props.wrap}
        />
      }
    >
      <div class="-mx-1 max-w-full overflow-x-auto px-1">
        <Tabs
          aria-label={props.label}
          options={props.options}
          value={props.value}
          onChange={props.onChange}
          size="lg"
        />
      </div>
    </Show>
  );
}

export function ViewToolbar(props: {
  /** Names the view for specs: `overview` or `gallery`. */
  view: string;
  /** The phone sheet: only the section chips stay on screen. */
  compact: boolean;
  query: string;
  onQuery: (query: string) => void;
  searchLabel: string;
  size: ViewSize;
  onSize: (size: ViewSize) => void;
  /** The cards shown, for the count beside the controls. */
  countText: string;
  chips: readonly ViewChip[];
  active: string | undefined;
  onJump: (id: string) => void;
  onResetView: () => void;
  /** Asks to reset the demo's data; the owner confirms first. None hides it. */
  onResetDemo?: () => void;
  /** Whether every section is folded, for the fold-all control. */
  allCollapsed: boolean;
  onToggleAll: () => void;
  /**
   * The gallery's filter groups. They scroll with the page above the bar; a
   * phone sheet folds them behind a Filter button.
   */
  filters?: JSX.Element;
  /** How many filters are set, shown on the phone's Filter button. */
  activeFilters?: number;
  /**
   * Where the sticky bar sits in its page: how far it bleeds over the page's
   * padding, and the `top` that keeps it on the scroller's edge (a scroller
   * with padding sticks its bars that far inside).
   */
  class?: string;
  ref?: (element: HTMLElement) => void;
}) {
  const [filtersOpen, setFiltersOpen] = createSignal(false);
  const sizeOptions = (): TabOption<ViewSize>[] =>
    VIEW_SIZES.map((size) => ({
      value: size,
      label: t(SIZE_LABELS[size]),
    }));
  const chipOptions = (): TabOption<string>[] =>
    props.chips.map((chip) => ({
      value: chip.id,
      label: chip.label,
      count: chip.count,
    }));

  /**
   * The chips are one radio group, so a click on the chip that is already
   * active changes nothing and raises no event: a jump chip scrolls to its
   * section every time, so that click jumps on its own.
   */
  const jumpAgain = (event: MouseEvent) => {
    const target = event.target;
    // The label's click also reaches the radio it names; take it once.
    if (!(target instanceof Element) || target instanceof HTMLInputElement) {
      return;
    }
    const input = target
      .closest('[role="group"]')
      ?.querySelector<HTMLInputElement>('input[type="radio"]');
    if (input && input.value === props.active) props.onJump(input.value);
  };

  const search = () => (
    <div class="relative w-full sm:w-60 sm:shrink-0">
      <MagnifyingGlassIcon class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
      <Input
        type="search"
        size={isTouchDevice() ? 'xl' : 'md'}
        class="w-full pl-8"
        value={props.query}
        placeholder={props.searchLabel}
        aria-label={props.searchLabel}
        onInput={(event) => props.onQuery(event.currentTarget.value)}
      />
    </div>
  );

  const controls = () => (
    <div data-view-controls class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <ViewTabs
        label={t('demoOverview.viewSize')}
        options={sizeOptions()}
        value={props.size}
        onChange={props.onSize}
      />
      <Button
        variant="ghost"
        size={viewButtonSize()}
        data-view-reset
        aria-label={t('demoOverview.viewResetHint')}
        onClick={props.onResetView}
      >
        <ArrowCounterClockwiseIcon class="size-3.5" />
        {t('demoOverview.viewReset')}
      </Button>
      <Button
        variant="ghost"
        size={viewButtonSize()}
        data-view-toggle-all
        onClick={props.onToggleAll}
      >
        {props.allCollapsed
          ? t('demoOverview.expandAll')
          : t('demoOverview.collapseAll')}
      </Button>
      <Show when={props.onResetDemo}>
        {(reset) => (
          <>
            <span
              aria-hidden="true"
              class="h-5 w-px shrink-0 bg-edge-divider"
            />
            <Button
              variant="danger-ghost"
              size={viewButtonSize()}
              data-view-reset-demo
              aria-label={t('demoOverview.demoResetHint')}
              onClick={() => reset()()}
            >
              {t('demoOverview.demoReset')}
            </Button>
          </>
        )}
      </Show>
      <span data-view-count class="text-xs text-ink-subtle">
        {props.countText}
      </span>
    </div>
  );

  const filtersToggle = () => (
    <Button
      variant="secondary"
      size={viewButtonSize()}
      data-view-filters-toggle
      aria-expanded={filtersOpen()}
      onClick={() => setFiltersOpen(!filtersOpen())}
    >
      {t('demoOverview.filters')}
      <Show when={(props.activeFilters ?? 0) > 0}>
        <Badge variant="accent" size="xs">
          {props.activeFilters}
        </Badge>
      </Show>
    </Button>
  );

  const bar = () => (
    <div
      ref={(element) => props.ref?.(element)}
      data-view-bar={props.view}
      class={cn(
        'sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-(--color-brand-accent,var(--color-edge-divider)) bg-panel pb-2',
        props.class
      )}
    >
      <Show when={!props.compact}>{search()}</Show>
      <Show when={props.chips.length > 0}>
        <div
          data-view-chips
          class="-mx-1 min-w-0 flex-[1_1_22rem] overflow-x-auto px-1"
          onClick={jumpAgain}
        >
          <ViewTabs
            label={t('demoOverview.sectionsLabel')}
            options={chipOptions()}
            value={props.active}
            onChange={props.onJump}
          />
        </div>
      </Show>
    </div>
  );

  return (
    <Show
      when={props.compact}
      fallback={
        <>
          {props.filters}
          {bar()}
          {controls()}
        </>
      }
    >
      <div class="flex flex-col gap-3" data-view-phone-controls>
        {search()}
        {controls()}
        <Show when={props.filters}>
          <div>{filtersToggle()}</div>
          <Show when={filtersOpen()}>{props.filters}</Show>
        </Show>
      </div>
      {bar()}
    </Show>
  );
}
