import { replacePaneSearchParams } from '@app/lib/split-router';
import { getWebOrigin } from '@core/util/webOrigin';
import { tasksTabSearch, tasksTabSearchCodec } from './tasks-tab-search';

/**
 * The link that opens the Tasks tab on a saved view. It leaves the device, so
 * it points at the web app: the native shells' own origin opens nowhere else.
 */
export function savedViewLink(id: string): string | undefined {
  const params = tasksTabSearchCodec.serialize({
    ...tasksTabSearch.defaults,
    savedView: id,
  });
  if (!params) return undefined;
  const url = new URL('/app/component/tasks', getWebOrigin());
  replacePaneSearchParams(url.searchParams, [
    { [tasksTabSearch.namespace]: params },
  ]);
  return url.toString();
}
