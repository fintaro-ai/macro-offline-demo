import type { ModuleMetric } from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';

// Calendar labels use DD.MM. in German and DD/MM in English. Days move
// between revisions. The other three modules have stable category order.
const day = (label: string) => label.replace(/\D/g, '');

export function currentCategory(
  block: string,
  snapshot: ModuleMetric | undefined,
  current: ModuleMetric,
  index: number
) {
  const label = snapshot?.labels[index];
  if (!label) return -1;
  if (block !== 'calendar') return current.labels[index] ? index : -1;
  return current.labels.findIndex((value) => day(value) === day(label));
}

export function metricDifference(
  block: string,
  snapshot: ModuleMetric | undefined,
  current: ModuleMetric
) {
  if (!snapshot) return;
  if (
    block === 'calendar' &&
    day(snapshot.labels[0] ?? '') !== day(current.labels[0] ?? '')
  )
    return 'period';
  const i = current.values.findIndex(
    (value, i) => value !== snapshot.values[i]
  );
  if (i >= 0)
    return {
      category: current.labels[i],
      before: snapshot.values[i],
      now: current.values[i],
    };
}
