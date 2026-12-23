/** The demo's data before a tutorial and after it, compared row by row. */
import { LoroDoc } from 'loro-crdt';
import type { JSHandle, Page } from 'playwright';
import type { DemoSyncRow } from '../../handlers/documents-editors/sync/rooms';

type DocumentRow = Pick<DemoSyncRow, 'snapshot' | 'updates'>;

export type RememberedWorld = {
  /** Every row as text, by table and id. */
  rows: Map<string, string>;
  /** What each document held before it was changed. */
  documents: Map<string, DocumentRow>;
};

/** What a document holds is its edits, and going back is one more of them. */
const DOCUMENTS = 'docs_sync';
/** The page's own session, which a tutorial does not touch. */
const SESSION = 'session';

/** Kept in the page: the world is large. */
export function rememberWorld(page: Page): Promise<JSHandle<RememberedWorld>> {
  return page.evaluateHandle(
    ({ skipped, documentTable }): RememberedWorld => {
      const store = window.__MACRO_DEMO__?.store;
      if (!store) throw new Error('the demo has no store');
      const { tables, kv } = store.world;
      const rows = Object.entries({ ...tables, kv })
        .filter(([table]) => !skipped.includes(table))
        .flatMap(([table, entries]) =>
          Object.entries(entries).map(([id, row]): [string, string] => [
            `${table}/${id}`,
            JSON.stringify(row) ?? '',
          ])
        );
      const documentOf = (id: string) =>
        structuredClone(store.world.tables[documentTable]?.[id]) as
          | DocumentRow
          | undefined;
      const documents = new Map<string, DocumentRow>();
      const remember = (id: string) => {
        const row = documentOf(id);
        if (row && !documents.has(id)) documents.set(id, row);
      };
      Object.keys(tables[documentTable] ?? {}).forEach(remember);
      // One opened later is written as it is seeded, before anyone changes it.
      store.on(({ table, id }) => {
        if (table === documentTable) remember(id);
      });
      return { rows: new Map(rows), documents };
    },
    { skipped: [SESSION, DOCUMENTS], documentTable: DOCUMENTS }
  );
}

function contentOf({ snapshot, updates }: DocumentRow): string {
  const document = new LoroDoc();
  for (const part of [snapshot, ...updates]) {
    if (part) document.import(Buffer.from(part, 'base64'));
  }
  return JSON.stringify(document.toJSON());
}

/** What is not as it was, one line each. */
export async function changesSince(
  page: Page,
  before: JSHandle<RememberedWorld>
): Promise<string[]> {
  const now = await rememberWorld(page);
  const rows = await page.evaluate(
    ({ earlier, later }) => {
      const places = new Set([...earlier.rows.keys(), ...later.rows.keys()]);
      const fieldsOf = (row: string): Record<string, unknown> => {
        const parsed: unknown = JSON.parse(row);
        return parsed && typeof parsed === 'object' ? { ...parsed } : {};
      };
      return [...places].flatMap((place) => {
        const was = earlier.rows.get(place);
        const is = later.rows.get(place);
        if (was === is) return [];
        if (was === undefined) return [`${place} is new`];
        if (is === undefined) return [`${place} is gone`];
        const old = fieldsOf(was);
        const fields = Object.entries(fieldsOf(is))
          .filter(([key, value]) => {
            return JSON.stringify(value) !== JSON.stringify(old[key]);
          })
          .map(([key]) => key);
        return [`${place} differs in ${fields.join(', ')}`];
      });
    },
    { earlier: before, later: now }
  );

  const documents = await page.evaluate(
    ({ earlier, later }) =>
      [...later.documents].flatMap(([id, is]) => {
        const was = earlier.documents.get(id);
        return was && was.updates.length !== is.updates.length
          ? [{ id, was, is }]
          : [];
      }),
    { earlier: before, later: now }
  );
  const changed = documents
    .filter(({ was, is }) => contentOf(was) !== contentOf(is))
    .map(({ id }) => `the document ${id} holds something else`);
  return [...rows, ...changed];
}
