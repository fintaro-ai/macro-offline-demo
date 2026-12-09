/**
 * Where the lead-hunt drafts show up in Mail: the Drafts tab and the row of a
 * lead's draft, for the presence box (`adapters/lead-hunt.ts`) and for the
 * layout (`surfaces.ts`). Everything that touches the page only reads it.
 *
 * Spike S4, from the code (see the top comment of `email-writer.ts` for S1):
 * - The tab is the `mail` search namespace of the Mail route, `tab: 'drafts'`
 *   (`features/email-view/email-route.ts`; `emailTabSearchUpdate('drafts')`
 *   serializes to `{ mail: { tab: 'drafts' } }`). `DRAFTS_TAB_SEARCH` is that
 *   object, so the layout can pass it where the router takes a `search`.
 * - A thread's row is the element with `data-entity-id="<thread id>"`
 *   (`entityIdAttribute` in `features/entity/core/Root.tsx`); the thread id of
 *   lead `n` is `leadHuntIds.thread(n)`.
 * - Fallback (spec S4): open `/mail`, then press the tab button named like the
 *   Drafts tab once (`findDraftsTab`).
 */
import { entityIdSelector } from '@app/lib/core/dom-selectors';
import { publish } from '../graphql/pubsub';
import type { Rect } from '../live-edit/types';
import type { DemoStore } from '../store/store';
import {
  findSoupEntities,
  type SoupPatch,
  soupPatchesFor,
} from '../variants/soup-patches';
import { leadHuntIds } from './ids';

/** The Mail route's search for the Drafts tab (`emailTabSearchUpdate('drafts')`). */
export const DRAFTS_TAB_SEARCH = { mail: { tab: 'drafts' } } as const;

/** The Drafts tab's name in the interface languages of the demo (`viewMenus.drafts`). */
export const DRAFTS_TAB_LABELS: readonly string[] = ['Drafts', 'Entwürfe'];

/** The CSS selector of the list row that shows lead `n`'s draft thread. */
export function draftRowSelector(lead: number): string {
  return entityIdSelector(leadHuntIds.thread(lead));
}

function isLaidOut(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}

/** The visible Drafts row of lead `n`, if the list shows it right now. */
export function findDraftRow(
  lead: number,
  root: ParentNode = document
): HTMLElement | undefined {
  const rows = root.querySelectorAll<HTMLElement>(draftRowSelector(lead));
  return [...rows].find(isLaidOut);
}

/** The box of lead `n`'s Drafts row, for the agent's box overlay. */
export function draftRowRect(
  lead: number,
  root: ParentNode = document
): Rect | undefined {
  const row = findDraftRow(lead, root);
  if (!row) return undefined;
  const { left, top, width, height } = row.getBoundingClientRect();
  return { left, top, width, height };
}

/**
 * The Drafts tab's button, found by its name (`labels`, any of them, whole
 * text, case-insensitive). Used once by the layout when the tab cannot be
 * reached through the route.
 */
export function findDraftsTab(
  root: ParentNode = document,
  labels: readonly string[] = DRAFTS_TAB_LABELS
): HTMLElement | undefined {
  const wanted = labels.map((label) => label.trim().toLowerCase());
  const candidates = root.querySelectorAll<HTMLElement>(
    'button, [role="tab"], [role="button"]'
  );
  return [...candidates].find((element) => {
    const name = (
      element.getAttribute('aria-label') ??
      element.textContent ??
      ''
    )
      .trim()
      .toLowerCase();
    return wanted.includes(name) && isLaidOut(element);
  });
}

/**
 * The `soupUpdates` patches for these draft threads, as the server would push
 * them after a draft write: the app's normalized cache applies them at once,
 * while its mail list reads again after a `refresh_email` only every few
 * seconds.
 */
export function draftThreadPatches(
  store: DemoStore,
  threadIds: readonly string[]
): SoupPatch[] {
  return soupPatchesFor(
    threadIds,
    findSoupEntities(store, threadIds),
    new Map()
  );
}

/** Pushes `draftThreadPatches` to the open Soup subscriptions; the writer's `onFlush`. */
export function publishDraftPatches(
  store: DemoStore,
  threadIds: readonly string[]
): void {
  const patches = draftThreadPatches(store, threadIds);
  if (patches.length > 0) publish('soupUpdates', patches);
}
