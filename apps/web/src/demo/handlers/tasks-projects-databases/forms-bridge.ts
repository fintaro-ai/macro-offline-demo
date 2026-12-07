/**
 * Keeps a form's builder and the tab it opens for respondents on one demo
 * world. Preview and Open form open the respond page in a new tab, which is
 * a second demo document with its own store: without this, a response sent
 * there shows in the builder only after a reload, and the builder's next
 * save (the whole world, last writer wins) erases it.
 *
 * The world bridge (`runtime/world-bridge.ts`) runs on the forms channel in
 * a document booted on a respond route (`#/form/<id>/respond`) and in a
 * document that opens one (`runtime/opened-windows.ts`), never in other
 * tabs, so unrelated demo tabs stay independent. Writes from the other
 * document refresh the views as the server's pushes would: `form_changed`
 * and `database_table_changed` for each form written, then the active
 * queries and Soup entities (`variants/bridge-refresh.ts`).
 */
import { onDemoWindowOpened } from '../../runtime/opened-windows';
import { detach } from '../../runtime/timing';
import {
  startWorldBridge,
  type WorldBridge,
  type WorldBridgeChange,
} from '../../runtime/world-bridge';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import { changed, type FormRow, formsTable } from './forms';
import { TPD } from './model';

/** A respond route in a URL's hash; Preview adds `?preview=true`. */
const RESPOND_ROUTE = /#\/form\/[^/?#]+\/respond(?:[/?#]|$)/;

/** Whether `url` opens a form's respond page (or its Preview). */
export function isFormRespondUrl(url: string): boolean {
  return RESPOND_ROUTE.test(url);
}

/** The channel a builder and its respond tabs share their writes on. */
export function formsChannel(store: DemoStore): string {
  return `macro-demo-forms:${store.locale}`;
}

async function refreshViews(
  store: DemoStore,
  changes: readonly WorldBridgeChange[]
): Promise<void> {
  const formIds = new Set(
    changes.flatMap((change) =>
      change.kind === 'row' && change.table === TPD.forms ? [change.id] : []
    )
  );
  for (const id of formIds) {
    const form: FormRow | undefined = formsTable(store).get(id);
    if (form) changed(store, form);
  }
  const { refreshAfterRemoteWrites } = await import(
    '../../variants/bridge-refresh'
  );
  refreshAfterRemoteWrites(store, changes);
}

/** Starts the forms bridge for `store` (once). */
export function startFormsBridge(store: DemoStore): WorldBridge {
  return startWorldBridge(store, {
    channel: formsChannel(store),
    refresh: (changes) =>
      detach(refreshViews(store, changes), 'forms bridge refresh'),
  });
}

/**
 * Joins the forms channel in a document booted on a respond route, and in
 * a document as it opens one in another tab. The opener saves its world
 * first, so the new tab loads the form as the builder left it.
 */
function installFormsBridge(): void {
  if (typeof window === 'undefined') return;
  if (isFormRespondUrl(location.href)) startFormsBridge(getDemoStore());
  onDemoWindowOpened((url) => {
    if (!isFormRespondUrl(url)) return;
    const store = getDemoStore();
    startFormsBridge(store);
    detach(store.flush(), 'forms bridge save');
  });
}

installFormsBridge();
