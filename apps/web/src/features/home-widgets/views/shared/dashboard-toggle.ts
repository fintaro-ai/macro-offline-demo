/**
 * Whether an HTML page is one of the person's dashboards, and adding or
 * removing it: a dashboard is a Home widget for an HTML document, so the
 * state is the person's Home widgets and the change is the widget's own
 * add and remove. Create it where the surface sets up: its mutations must
 * not be made after an await.
 */

import { beginInteraction } from '@app/observability/flow';
import { queryReadyGate } from '@queries/gate';
import {
  useAddHomeWidget,
  useHomeWidgets,
  useRemoveHomeWidget,
} from '../../queries/home-widgets';
import { useHomeWidgetsAvailable } from './home-widgets-available';

/** Whether a document is on Home, from the list a reader has. */
export function isOnDashboard(
  widgets: readonly { itemId: string }[] | undefined,
  documentId: string
): boolean {
  return widgets?.some((widget) => widget.itemId === documentId) ?? false;
}

/** Only the state: for a marker that has no button. */
export function useIsDashboard(documentId: () => string) {
  const available = useHomeWidgetsAvailable();
  const widgets = useHomeWidgets(available);
  return {
    available,
    /** `false` until the list has loaded: a marker never guesses. */
    isDashboard: () =>
      available() &&
      queryReadyGate(widgets) &&
      isOnDashboard(widgets.data, documentId()),
    /** Whether the list is known, so a button can wait instead of lying. */
    known: () => available() && queryReadyGate(widgets),
  };
}

/** The state and the toggle, for the button that adds or removes. */
export function useDashboardToggle(documentId: () => string) {
  const state = useIsDashboard(documentId);
  const add = useAddHomeWidget();
  const remove = useRemoveHomeWidget();

  const toggle = () => {
    const id = documentId();
    if (add.isPending || remove.isPending) return;
    if (state.isDashboard()) {
      remove.mutate(id);
      return;
    }
    // The add request joins the person's click.
    const interaction = beginInteraction('home.dashboard.add', {
      attributes: {
        'home_widget.item_type': 'document',
        'home_widget.item_id': id,
      },
    });
    try {
      add.mutate({
        itemType: 'document',
        itemId: id,
        settings: {},
        parent: interaction.span,
      });
    } finally {
      interaction.end();
    }
  };

  return {
    ...state,
    pending: () => add.isPending || remove.isPending,
    toggle,
  };
}
