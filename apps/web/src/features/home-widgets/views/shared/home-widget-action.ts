/**
 * Add to Home and Remove from Home for an item's title menu: shown while
 * Home widgets are available, for a document or database, as one entry that
 * reads by whether the item is on Home already. Artifacts are left out (see
 * `homeItem`): they are added through their own flow.
 */

import { beginInteraction } from '@app/observability/flow';
import type { EntityData } from '@entity';
import { homeItem } from '../../core/home-widgets';
import {
  useAddHomeWidget,
  useHomeWidgets,
  useRemoveHomeWidget,
} from '../../queries/home-widgets';
import { useHomeWidgetsAvailable } from './home-widgets-available';

/** Create it where the menu sets up: its mutations must not be made later. */
export function makeHomeWidgetAction() {
  const available = useHomeWidgetsAvailable();
  const widgets = useHomeWidgets(available);
  const add = useAddHomeWidget();
  const remove = useRemoveHomeWidget();

  const canExecute = (entity: EntityData): boolean =>
    available() && homeItem(entity) !== undefined;

  const isOnHome = (entity: EntityData): boolean =>
    widgets.isSuccess &&
    widgets.data.some((widget) => widget.itemId === entity.id);

  const execute = (entity: EntityData) => {
    if (isOnHome(entity)) {
      remove.mutate(entity.id);
      return;
    }
    const item = homeItem(entity);
    if (!item || add.isPending) return;

    // The add request joins the person's click.
    const interaction = beginInteraction('home.widget.add', {
      attributes: {
        'home_widget.item_type': item.itemType,
        'home_widget.item_id': item.itemId,
        'home_widget.source': 'menu',
      },
    });
    try {
      add.mutate({
        itemType: item.itemType,
        itemId: item.itemId,
        settings: {},
        parent: interaction.span,
      });
    } finally {
      interaction.end();
    }
  };

  return { canExecute, isOnHome, execute };
}
