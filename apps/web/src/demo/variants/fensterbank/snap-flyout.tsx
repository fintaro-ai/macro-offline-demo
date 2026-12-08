/**
 * Fensterbank's snap layouts: the small flyout under a window's maximize
 * button. Four pictures (the whole desk, two halves, a half beside two
 * quarters, four quarters); a cell is one of the kit's snap zones, and a
 * press sends the window there. Hovering or focusing a cell asks the page to
 * draw where the window would land (`onPreview`). It opens from the pointer
 * after a short rest, from a long press on touch, and from the keyboard
 * (ArrowDown on the button); inside it the arrows walk the cells, Enter
 * snaps and Escape closes.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import { createSignal, For, onMount } from 'solid-js';
import type { SnapZone } from '../kit/float/geometry';
import { SNAP_LAYOUTS, type SnapCell, stepCell } from './snap-layouts';

type CellAt = { layout: number; cell: number };

const ZONE_LABELS: Record<SnapZone, TranslationKey> = {
  max: 'demoVariants.fensterbankZoneMax',
  left: 'demoVariants.fensterbankZoneLeft',
  right: 'demoVariants.fensterbankZoneRight',
  tl: 'demoVariants.fensterbankZoneTl',
  tr: 'demoVariants.fensterbankZoneTr',
  bl: 'demoVariants.fensterbankZoneBl',
  br: 'demoVariants.fensterbankZoneBr',
};

type FlyoutProps = {
  /** The window's current snap, marked in the pictures. */
  current: SnapZone | 'none';
  /** The flyout opened from the keyboard: its first cell takes focus. */
  focusFirst: boolean;
  onSnap: (zone: SnapZone) => void;
  /** The zone a cell would snap to, or none when the pointer leaves. */
  onPreview: (zone: SnapZone | undefined) => void;
  /** Escape: close and give the button its focus back. */
  onEscape: () => void;
};

export function SnapFlyout(props: FlyoutProps) {
  const [at, setAt] = createSignal<CellAt | undefined>();
  let root: HTMLDivElement | undefined;

  const cellElement = (place: CellAt) =>
    root?.querySelector<HTMLElement>(
      `[data-fb-layout="${place.layout}"] [data-fb-cell="${place.cell}"]`
    );
  const move = (place: CellAt) => {
    setAt(place);
    cellElement(place)?.focus();
  };

  onMount(() => {
    if (props.focusFirst) move(stepCell(undefined, 1));
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      props.onEscape();
      return;
    }
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !back) return;
    event.preventDefault();
    event.stopPropagation();
    move(stepCell(at(), forward ? 1 : -1));
  };

  const cellStyle = (cell: SnapCell) => ({
    left: `${cell.x * 100}%`,
    top: `${cell.y * 100}%`,
    width: `${cell.width * 100}%`,
    height: `${cell.height * 100}%`,
  });

  return (
    <div
      ref={root}
      class="fb-flyout"
      role="menu"
      aria-label={t('demoVariants.fensterbankSnapLayouts')}
      onKeyDown={onKeyDown}
    >
      <For each={SNAP_LAYOUTS}>
        {(layout, layoutIndex) => (
          <div class="fb-layout" data-fb-layout={layoutIndex()}>
            <For each={layout.cells}>
              {(cell, cellIndex) => (
                <button
                  type="button"
                  class="fb-cell"
                  role="menuitem"
                  tabindex="-1"
                  data-fb-cell={cellIndex()}
                  data-fb-zone={cell.zone}
                  data-current={props.current === cell.zone ? '' : undefined}
                  aria-label={t(ZONE_LABELS[cell.zone])}
                  style={cellStyle(cell)}
                  onPointerEnter={() => props.onPreview(cell.zone)}
                  onPointerLeave={() => props.onPreview(undefined)}
                  onFocus={() => {
                    setAt({ layout: layoutIndex(), cell: cellIndex() });
                    props.onPreview(cell.zone);
                  }}
                  onBlur={() => props.onPreview(undefined)}
                  onClick={() => props.onSnap(cell.zone)}
                />
              )}
            </For>
          </div>
        )}
      </For>
    </div>
  );
}
