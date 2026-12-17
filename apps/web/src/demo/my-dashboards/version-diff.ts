import {
  DASHBOARD_BLOCKS,
  type ModuleMetric,
  moduleBlock,
} from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';
import { currentCategory } from './comparison';

export type VersionState = {
  number: number;
  title?: string;
  blocks: string[];
  metrics?: Record<string, ModuleMetric>;
};

type ValueChange = {
  id: string;
  before: string;
  after: string;
  changes: { label: string; before: number; after: number }[];
  periodChanged: boolean;
};

const knownBlocks = new Set<string>(DASHBOARD_BLOCKS.map(({ id }) => id));

// Missing snapshots and denied modules have no comparable categories. They
// must not look like a fall to zero, which is a valid observation.
function comparable(metric: ModuleMetric | undefined): metric is ModuleMetric {
  return (
    !!metric &&
    metric.labels.length > 0 &&
    metric.labels.length === metric.values.length &&
    metric.values.every((n) => Number.isSafeInteger(n) && n >= 0)
  );
}

/** Compare only the two saved states, without reading today's data. */
export function compareVersions(from: VersionState, to: VersionState) {
  const previous = from.blocks.filter((id) => knownBlocks.has(id));
  const next = to.blocks.filter((id) => knownBlocks.has(id));
  const oldOrder = previous.filter((id) => next.includes(id));
  const newOrder = next.filter((id) => previous.includes(id));
  const values: ValueChange[] = [];
  const unknown: string[] = [];

  for (const id of newOrder) {
    if (!moduleBlock(id)) continue;
    const before = from.metrics?.[id];
    const after = to.metrics?.[id];
    if (
      !comparable(before) ||
      !comparable(after) ||
      before.labels.length !== after.labels.length
    ) {
      unknown.push(id);
      continue;
    }

    // Closed category sets have stable indices in both locales. A rolling
    // calendar, however, must never compare e.g. Monday with Tuesday.
    const periodChanged =
      id === 'calendar' &&
      before.labels.some((_, i) => currentCategory(id, before, after, i) !== i);
    const changes: ValueChange['changes'] = [];
    if (!periodChanged) {
      after.values.forEach((value, i) => {
        if (value !== before.values[i]) {
          changes.push({
            label: after.labels[i],
            before: before.values[i],
            after: value,
          });
        }
      });
    }

    // Formatted totals may differ solely in their thousands separator. The
    // counts form a partition and also detect moves with the same total.
    if (changes.length || periodChanged) {
      values.push({
        id,
        before: before.value,
        after: after.value,
        changes,
        periodChanged,
      });
    }
  }

  return {
    added: next.filter((id) => !previous.includes(id)),
    removed: previous.filter((id) => !next.includes(id)),
    reordered: newOrder.some((id, i) => oldOrder[i] !== id),
    renamed:
      from.title !== undefined &&
      to.title !== undefined &&
      from.title !== to.title,
    values,
    unknown,
  };
}

const blockLabel = (id: string, locale: 'de' | 'en') =>
  DASHBOARD_BLOCKS.find((block) => block.id === id)?.label[locale] ?? id;

/**
 * The layout changes between two versions as short lines for a chat answer,
 * e.g. "+ Netto-Cashflow" or "− Posteingang". Saved values are left out: a
 * new version is about what the person changed, not about today's counts.
 * `addedNote` appends context to an added block, such as a new page tab.
 */
export function changeSummary(
  from: VersionState,
  to: VersionState,
  locale: 'de' | 'en',
  addedNote?: (id: string) => string | undefined
): string[] {
  const changes = compareVersions(from, to);
  const added = changes.added.map((id) => {
    const note = addedNote?.(id);
    return '+ ' + blockLabel(id, locale) + (note ? ' (' + note + ')' : '');
  });
  const removed = changes.removed.map(
    (id) => '\u2212 ' + blockLabel(id, locale)
  );
  const order = changes.reordered
    ? [locale === 'de' ? 'neue Reihenfolge' : 'new order']
    : [];
  const name = changes.renamed
    ? [locale === 'de' ? 'neuer Name' : 'new name']
    : [];
  return [...added, ...removed, ...order, ...name];
}
