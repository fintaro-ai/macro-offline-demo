/**
 * The button that makes an HTML page one of the person's dashboards, and
 * takes it off again: as an icon on an Artifacts row, and as a labelled
 * action (and a `BlockTool` for the title menu) in the page's header. It
 * says which state the page is in, and shows nothing where Home widgets are
 * off.
 */

import { t } from '@app/lib/i18n';
import type { BlockTool } from '@components/app/block-tool';
import { HeaderActionButton } from '@components/app/HeaderActionButton';
import SquaresFour from '@icon/system/regular/squares-four.svg';
import { Button, cn } from '@ui';
import { Show } from 'solid-js';
import { useDashboardToggle, useIsDashboard } from './shared/dashboard-toggle';

function label(isDashboard: boolean): string {
  return isDashboard
    ? t('homeWidgets.dashboardRemove')
    : t('homeWidgets.dashboardAdd');
}

/** The icon button of an Artifacts row. */
export function DashboardRowButton(props: { documentId: string }) {
  const dashboard = useDashboardToggle(() => props.documentId);
  return (
    <Show when={dashboard.known()}>
      <Button
        variant="ghost"
        size="icon-sm"
        class={cn(
          'shrink-0 touch:size-11',
          dashboard.isDashboard() ? 'text-accent-ink' : 'text-ink-muted'
        )}
        aria-label={label(dashboard.isDashboard())}
        aria-pressed={dashboard.isDashboard()}
        data-dashboard-toggle={dashboard.isDashboard() ? 'on' : 'off'}
        disabled={dashboard.pending()}
        tooltip={label(dashboard.isDashboard())}
        onClick={(event: MouseEvent) => {
          // The row opens its page on a click; this only changes the dashboard.
          event.stopPropagation();
          dashboard.toggle();
        }}
      >
        <SquaresFour class="size-4" />
      </Button>
    </Show>
  );
}

/** The icon button of an HTML page's header; the page's view decides to show it. */
export function DashboardHeaderButton(props: { documentId: string }) {
  const dashboard = useDashboardToggle(() => props.documentId);
  return (
    <Show when={dashboard.known()}>
      <Button
        variant="ghost"
        size="icon-sm"
        class={dashboard.isDashboard() ? 'text-accent-ink' : 'text-ink-muted'}
        aria-label={label(dashboard.isDashboard())}
        aria-pressed={dashboard.isDashboard()}
        data-dashboard-toggle={dashboard.isDashboard() ? 'on' : 'off'}
        disabled={dashboard.pending()}
        tooltip={label(dashboard.isDashboard())}
        onClick={() => dashboard.toggle()}
      >
        <SquaresFour class="size-4" />
      </Button>
    </Show>
  );
}

/** Marks a row whose page is a dashboard, where the hover action is hidden. */
export function DashboardRowMarker(props: { documentId: string }) {
  const dashboard = useIsDashboard(() => props.documentId);
  return (
    <Show when={dashboard.isDashboard()}>
      <span
        role="img"
        aria-label={t('homeWidgets.dashboardMarker')}
        title={t('homeWidgets.dashboardMarker')}
        class="flex size-6 shrink-0 items-center justify-center text-accent-ink"
        data-dashboard-marker=""
      >
        <SquaresFour class="size-4" aria-hidden="true" />
      </span>
    </Show>
  );
}

/**
 * The page header's action, as a `BlockTool`: its own button in the header,
 * a row in the title menu. Create it where the header sets up.
 */
export function useDashboardBlockTool(documentId: () => string): BlockTool {
  const dashboard = useDashboardToggle(documentId);
  return {
    group: 'most-used',
    label: () => label(dashboard.isDashboard()),
    icon: SquaresFour,
    action: dashboard.toggle,
    condition: dashboard.known,
    isActive: dashboard.isDashboard,
    buttonComponent: (control) => (
      <HeaderActionButton
        grouped={control.grouped}
        label={label(dashboard.isDashboard())}
        tooltip={label(dashboard.isDashboard())}
        icon={<SquaresFour class="size-4 shrink-0" />}
        disabled={dashboard.pending()}
        class={cn(dashboard.isDashboard() && 'text-accent-ink')}
        onClick={dashboard.toggle}
      />
    ),
  };
}
