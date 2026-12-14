import { createSearchParams, useNavigate } from '@app/lib/split-router';
import { taskDetailRoute } from '@app/routes/routes';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import Bank from '@phosphor/bank.svg';
import Receipt from '@phosphor/receipt.svg';
import { Tabs } from '@ui';
import { createResource, Show } from 'solid-js';
import { getDemoStore } from '../store/current';
import { AccountsView } from './accounts/view';
import { Finance } from './finance';
import { presentation } from './presentation';
import { defaults, paramsSchema } from './search';
import './fintaro-theme.css';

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
  const isPlan = () => params.area === 'accounts';
  const switchTo = (area: 'receipts' | 'accounts') => {
    if (params.area !== area) write({ area, booking: '' }, { history: 'push' });
  };
  return (
    <Show when={store()}>
      {(current) => {
        const { tr } = presentation(current().locale);
        return (
          <div class="finance-workspace" data-macro-finance="">
            <div class="fn-workspace-bar">
              <Tabs
                aria-label={tr('Finanzen', 'Finance')}
                options={[
                  {
                    value: 'receipts',
                    label: tr('Belegprüfung', 'Receipts'),
                    icon: Receipt,
                  },
                  {
                    value: 'accounts',
                    label: tr('Konten & Planung', 'Accounts & planning'),
                    icon: Bank,
                  },
                ]}
                value={isPlan() ? 'accounts' : 'receipts'}
                onChange={switchTo}
              />
            </div>
            <Show
              when={!isPlan()}
              fallback={<AccountsView store={current()} />}
            >
              <Finance
                store={current()}
                params={params}
                change={(patch) => write(patch, { history: 'push' })}
                visitTask={(taskId) =>
                  fireAndForget(
                    // Opening the desktop task list first on touch adds a
                    // redirect to history and traps Back in the task editor.
                    isTouchDevice()
                      ? navigate('/task/' + encodeURIComponent(taskId))
                      : navigate({
                          route: taskDetailRoute,
                          params: { taskId },
                        }),
                    'finance.open-task'
                  )
                }
              />
            </Show>
          </div>
        );
      }}
    </Show>
  );
}
