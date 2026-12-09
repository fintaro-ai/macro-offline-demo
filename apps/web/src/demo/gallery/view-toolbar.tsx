/**
 * The bar over the overview's and the gallery's cards: a search over card
 * names, the thumbnail size, Reset view and a separate, confirmed Reset demo
 * data, and below them one chip per section that jumps to it and follows the
 * section in view. It sticks to the top of the scrolling area; on a phone
 * sheet only the search and the chips stick and the rest scrolls with the
 * page, so the bar leaves the cards their room.
 */
import { t } from '@app/lib/i18n';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import MagnifyingGlassIcon from '@icon/system/regular/magnifying-glass.svg';
import { Badge, Button, cn, Input, type TabOption, Tabs } from '@ui';
import { createSignal, type JSX, Show } from 'solid-js';
import { THUMB_SIZES, type ThumbSize } from './view-state';

export type ViewChip = { id: string; label: string; count: number };

const SIZE_LABELS: Record<ThumbSize, Parameters<typeof t>[0]> = {
  small: 'demoOverview.sizeSmall',
  medium: 'demoOverview.sizeMedium',
  large: 'demoOverview.sizeLarge',
};

export function ViewToolbar(props: {
  /** Names the view for specs: `overview` or `gallery`. */
  view: string;
  /** The phone sheet: only the search and the chips stay on screen. */
  compact: boolean;
  query: string;
  onQuery: (query: string) => void;
  searchLabel: string;
  size: ThumbSize;
  onSize: (size: ThumbSize) => void;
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
  /** Where the bar sits in its page: how far it bleeds over the page's padding. */
  class?: string;
  ref?: (element: HTMLElement) => void;
}) {
  const [filtersOpen, setFiltersOpen] = createSignal(false);
  const sizeOptions = (): TabOption<ThumbSize>[] =>
    THUMB_SIZES.map((size) => ({
      value: size,
      label: t(SIZE_LABELS[size]),
    }));
  const chipOptions = (): TabOption<string>[] =>
    props.chips.map((chip) => ({
      value: chip.id,
      label: chip.label,
      count: chip.count,
    }));

  const controls = () => (
    <div data-view-controls class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Tabs
        aria-label={t('demoOverview.viewSize')}
        options={sizeOptions()}
        value={props.size}
        onChange={props.onSize}
        size="sm"
      />
      <Button
        variant="ghost"
        size="sm"
        data-view-reset
        aria-label={t('demoOverview.viewResetHint')}
        onClick={props.onResetView}
      >
        <ArrowCounterClockwiseIcon class="size-3.5" />
        {t('demoOverview.viewReset')}
      </Button>
      <Button
        variant="ghost"
        size="sm"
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
              size="sm"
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
      size="sm"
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

  return (
    <>
      <Show when={props.compact}>
        <div class="flex flex-col gap-3" data-view-phone-controls>
          {controls()}
          <Show when={props.filters}>
            <div>{filtersToggle()}</div>
            <Show when={filtersOpen()}>{props.filters}</Show>
          </Show>
        </div>
      </Show>
      <Show when={!props.compact && props.filters}>{props.filters}</Show>
      <div
        ref={(element) => props.ref?.(element)}
        data-view-bar={props.view}
        class={cn(
          'sticky top-0 z-10 flex flex-col gap-3 bg-panel pb-3 shadow-[0_1px_0_0_var(--color-edge-divider)]',
          props.class
        )}
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="relative w-full sm:w-72">
            <MagnifyingGlassIcon class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
            <Input
              type="search"
              class="w-full pl-8"
              value={props.query}
              placeholder={props.searchLabel}
              aria-label={props.searchLabel}
              onInput={(event) => props.onQuery(event.currentTarget.value)}
            />
          </div>
          <Show when={!props.compact}>{controls()}</Show>
        </div>
        <Show when={props.chips.length > 0}>
          <div data-view-chips class="-mx-1 overflow-x-auto px-1 pb-0.5">
            <Tabs
              aria-label={t('demoOverview.sectionsLabel')}
              options={chipOptions()}
              value={props.active}
              onChange={props.onJump}
              size="sm"
            />
          </div>
        </Show>
      </div>
    </>
  );
}
