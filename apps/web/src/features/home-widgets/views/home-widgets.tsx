/**
 * The person's items on desktop Home, under the composer: each live (a
 * database's table, a note or canvas in its editor, any other document as
 * its card) with its name, its owner when that isn't them,
 * Open, and a menu to move or remove it; then Add widget. They start once
 * Home has painted and the browser is idle, and one that fails collapses to
 * one line, so Home never waits on a widget or goes blank because of one.
 */

import { HomeSectionBoundary } from '@app/features/home/home-section-boundary';
import { t } from '@app/lib/i18n';
import {
  beginInteraction,
  TraceFlow,
  usePending,
} from '@app/observability/flow';
import { useUserId } from '@core/context/user';
import { idToDisplayName } from '@core/user/util';
import ArrowDown from '@icon/system/regular/arrow-down.svg';
import ArrowUp from '@icon/system/regular/arrow-up.svg';
import ArrowsInSimple from '@icon/system/regular/arrows-in-simple.svg';
import ArrowsOutLineVertical from '@icon/system/regular/arrows-out-line-vertical.svg';
import ArrowsOutSimple from '@icon/system/regular/arrows-out-simple.svg';
import DotsThree from '@icon/system/regular/dots-three.svg';
import Plus from '@icon/system/regular/plus.svg';
import Trash from '@icon/system/regular/trash.svg';
import { useUserNames } from '@queries/auth';
import { queryReadyGate } from '@queries/gate';
import type { HomeWidget } from '@service-storage/home-widgets';
import { Button, Card, Dropdown } from '@ui';
import { For, Match, Show, Switch } from 'solid-js';
import {
  desktopWidgetHeight,
  moveWidget,
  resizeTile,
  WIDGET_READY_TIMEOUT_MS,
  widgetView,
} from '../core/home-widgets';
import {
  createIdleStart,
  createWidgetLoad,
} from '../primitives/create-home-widget-load';
import {
  useHomeWidgets,
  useRemoveHomeWidget,
  useReorderHomeWidgets,
  useResizeHomeWidget,
} from '../queries/home-widgets';
import { useAddToHome } from './shared/add-to-home';
import { useHomeWidgetsAvailable } from './shared/home-widgets-available';
import { useOpenWidget } from './shared/open-widget';
import { WidgetBody } from './shared/widget-body';

type WidgetActions = {
  open: (widget: HomeWidget, shiftKey: boolean) => void;
  move: (itemId: string, delta: -1 | 1) => void;
  /** A dashboard tile one step taller (1) or shorter (−1). */
  resize: (widget: HomeWidget, delta: -1 | 1) => void;
  remove: (itemId: string) => void;
};

function WidgetMenu(props: {
  widget: HomeWidget;
  first: boolean;
  last: boolean;
  actions: WidgetActions;
}) {
  const tile = () => widgetView(props.widget) === 'html';
  const height = () => desktopWidgetHeight(props.widget);
  return (
    <Dropdown>
      <Dropdown.Trigger
        variant="ghost"
        size="icon-sm"
        class="shrink-0 text-ink-muted"
        aria-label={t('homeWidgets.actions', { name: props.widget.name })}
      >
        <DotsThree class="size-4" />
      </Dropdown.Trigger>
      <Dropdown.Content class="min-w-48 max-w-80">
        <Dropdown.Group>
          <Dropdown.Item
            disabled={props.first}
            onSelect={() => props.actions.move(props.widget.itemId, -1)}
          >
            <ArrowUp class="size-4 shrink-0" />
            <span class="flex-1 truncate">{t('homeWidgets.moveUp')}</span>
          </Dropdown.Item>
          <Dropdown.Item
            disabled={props.last}
            onSelect={() => props.actions.move(props.widget.itemId, 1)}
          >
            <ArrowDown class="size-4 shrink-0" />
            <span class="flex-1 truncate">{t('homeWidgets.moveDown')}</span>
          </Dropdown.Item>
          <Show when={tile()}>
            <Dropdown.Item
              disabled={resizeTile(height(), 1) === undefined}
              onSelect={() => props.actions.resize(props.widget, 1)}
            >
              <ArrowsOutLineVertical class="size-4 shrink-0" />
              <span class="flex-1 truncate">
                {t('homeWidgets.dashboardTaller')}
              </span>
            </Dropdown.Item>
            <Dropdown.Item
              disabled={resizeTile(height(), -1) === undefined}
              onSelect={() => props.actions.resize(props.widget, -1)}
            >
              <ArrowsInSimple class="size-4 shrink-0" />
              <span class="flex-1 truncate">
                {t('homeWidgets.dashboardShorter')}
              </span>
            </Dropdown.Item>
          </Show>
          <Dropdown.Item
            onSelect={() => props.actions.remove(props.widget.itemId)}
          >
            <Trash class="size-4 shrink-0" />
            <span class="flex-1 truncate">
              {tile()
                ? t('homeWidgets.dashboardRemove')
                : t('homeWidgets.remove')}
            </span>
          </Dropdown.Item>
        </Dropdown.Group>
      </Dropdown.Content>
    </Dropdown>
  );
}

/** One widget: its header over its item, or its failure line. */
function DesktopHomeWidget(props: {
  widget: HomeWidget;
  first: boolean;
  last: boolean;
  actions: WidgetActions;
}) {
  const userId = useUserId();
  const load = createWidgetLoad(WIDGET_READY_TIMEOUT_MS);
  const mine = () => props.widget.ownerId === userId();

  return (
    <Switch>
      <Match when={load.state() === 'failed'}>
        <p
          role="status"
          class="flex min-w-0 items-center gap-1 text-sm text-ink-muted"
        >
          <span class="min-w-0 truncate">
            {t('homeWidgets.failed', { name: props.widget.name })}
          </span>
          <span aria-hidden="true">·</span>
          <Button
            variant="ghost"
            size="sm"
            class="shrink-0"
            onClick={() => props.actions.remove(props.widget.itemId)}
          >
            {t('homeWidgets.remove')}
          </Button>
        </p>
      </Match>
      <Match when={true}>
        <section
          class="flex min-w-0 flex-col gap-1.5"
          aria-label={props.widget.name}
          data-home-widget={props.widget.itemId}
        >
          <header class="flex min-w-0 items-center gap-1.5 text-sm">
            <span class="min-w-0 shrink truncate font-medium text-ink">
              {props.widget.name}
            </span>
            <Show when={!mine()}>
              <span class="min-w-0 shrink truncate text-ink-extra-muted">
                {t('homeWidgets.owner', {
                  name: idToDisplayName(props.widget.ownerId),
                })}
              </span>
            </Show>
            <span class="flex-1" />
            <Button
              variant="ghost"
              size="icon-sm"
              class="shrink-0 text-ink-muted"
              aria-label={t('homeWidgets.openNamed', {
                name: props.widget.name,
              })}
              tooltip={{ content: t('homeWidgets.open') }}
              onClick={(event: MouseEvent) =>
                props.actions.open(props.widget, event.shiftKey)
              }
            >
              <ArrowsOutSimple class="size-4" />
            </Button>
            <WidgetMenu
              widget={props.widget}
              first={props.first}
              last={props.last}
              actions={props.actions}
            />
          </header>
          <Card variant="raised" class="overflow-hidden">
            <TraceFlow
              name="home.widget"
              attributes={{
                'home_widget.item_type': props.widget.itemType,
                'home_widget.item_id': props.widget.itemId,
              }}
            >
              <WidgetBody
                widget={props.widget}
                maxHeight={desktopWidgetHeight(props.widget)}
                interactive
                onLoadState={load.report}
              />
            </TraceFlow>
          </Card>
        </section>
      </Match>
    </Switch>
  );
}

function WidgetList() {
  const widgets = useHomeWidgets(() => true);
  const remove = useRemoveHomeWidget();
  const reorder = useReorderHomeWidgets();
  const resize = useResizeHomeWidget();
  const addToHome = useAddToHome();
  const openWidget = useOpenWidget();
  usePending('home.widgets.list', () => widgets.isPending);

  const list = () => (queryReadyGate(widgets) ? widgets.data : []);
  // Warms the name cache the owners' display names read.
  useUserNames({ userIds: () => list().map((widget) => widget.ownerId) });

  const actions: WidgetActions = {
    open: (widget, shiftKey) => {
      const interaction = beginInteraction('home.widget.open', {
        attributes: {
          'home_widget.item_type': widget.itemType,
          'home_widget.item_id': widget.itemId,
        },
      });
      try {
        openWidget(widget, { newSplit: shiftKey });
      } finally {
        interaction.end();
      }
    },
    move: (itemId, delta) => {
      const order = moveWidget(
        list().map((widget) => widget.itemId),
        itemId,
        delta
      );
      if (order) reorder.mutate(order);
    },
    resize: (widget, delta) => {
      const height = resizeTile(desktopWidgetHeight(widget), delta);
      if (height !== undefined) resize.mutate({ widget, height });
    },
    remove: (itemId) => remove.mutate(itemId),
  };

  return (
    <section
      aria-label={t('homeWidgets.title')}
      class="flex min-w-0 flex-col gap-6"
      data-home-widgets=""
    >
      <For each={list()}>
        {(widget, index) => (
          <HomeSectionBoundary title="widget" fallback={null}>
            <DesktopHomeWidget
              widget={widget}
              first={index() === 0}
              last={index() === list().length - 1}
              actions={actions}
            />
          </HomeSectionBoundary>
        )}
      </For>
      <div>
        <Button
          variant="ghost"
          size="sm"
          class="text-ink-muted"
          disabled={addToHome.pending()}
          onClick={addToHome.pickAndAdd}
        >
          <Plus class="size-4" />
          {t('homeWidgets.addWidget')}
        </Button>
      </div>
    </section>
  );
}

/**
 * Desktop Home's widgets. Nothing is asked or mounted until Home has painted
 * and the browser is idle; a native app shows none.
 */
export function HomeWidgets() {
  const available = useHomeWidgetsAvailable();
  const started = createIdleStart();
  return (
    <Show when={available() && started()}>
      <TraceFlow name="home.widgets">
        <WidgetList />
      </TraceFlow>
    </Show>
  );
}
