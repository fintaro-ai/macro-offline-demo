/**
 * `pipelineEntries` of a company or contact: the rows of the viewer's
 * pipelines that reference the record (filled in by the pipelines module).
 */
import type { DemoStore } from '../../../store/store';

type EntriesSource = (
  store: DemoStore,
  recordId: string,
  recordType: 'company' | 'contact'
) => unknown[];

let source: EntriesSource = () => [];

export function setPipelineEntriesSource(next: EntriesSource): void {
  source = next;
}

export function pipelineEntriesFor(
  store: DemoStore,
  recordId: string,
  recordType: 'company' | 'contact'
): unknown[] {
  return source(store, recordId, recordType);
}
