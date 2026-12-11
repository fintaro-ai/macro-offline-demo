import { createSearchParams, useNavigate } from '@app/lib/split-router';
import { taskDetailRoute } from '@app/routes/routes';
import { fireAndForget } from '@core/util/fireAndForget';
import { createResource, Show } from 'solid-js';
import { getDemoStore } from '../store/current';
import { Finance } from './finance';
import { defaults, paramsSchema } from './search';

export function FinanceRouteView() {
  const navigate = useNavigate();
  const [params, write] = createSearchParams({
    namespace: 'finance',
    schema: paramsSchema,
    defaults,
  });
  const [store] = createResource(async () => {
    const current = getDemoStore();
    await current.ready;
    return current;
  });
  return (
    <Show when={store()}>
      {(current) => (
        <Finance
          store={current()}
          params={params}
          change={(patch) => write(patch, { history: 'push' })}
          visitTask={(taskId) =>
            fireAndForget(
              navigate({ route: taskDetailRoute, params: { taskId } }),
              'finance.open-task'
            )
          }
        />
      )}
    </Show>
  );
}
