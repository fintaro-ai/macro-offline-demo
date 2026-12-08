import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import type { UseQueryResult } from '@tanstack/solid-query';
import { type JSX, Match, Switch } from 'solid-js';
import { isNoAccess } from '../../queries/work/work';

/**
 * A work page's read: a placeholder while it loads, the page's own content
 * once it has data (kept through refetch errors), a no-access note when the
 * rights don't grant it, and a retry when it failed.
 */
export function WorkPageState(props: {
  query: UseQueryResult<unknown>;
  children: JSX.Element;
}) {
  return (
    <Switch fallback={props.children}>
      <Match when={props.query.isPending}>
        <div
          class="ws-card skeleton-shimmer min-h-[280px] bg-skeleton"
          aria-busy="true"
        />
      </Match>
      <Match when={props.query.isError && isNoAccess(props.query.error)}>
        <p class="ws-card p-5 text-sm text-ws-muted">
          {t('workspaceWork.noAccess')}
        </p>
      </Match>
      <Match when={props.query.isError && props.query.data === undefined}>
        <div class="ws-card flex flex-wrap items-center gap-3 p-5 text-sm">
          <span class="text-ws-muted">{t('workspaceWork.loadFailed')}</span>
          <button
            type="button"
            class="ws-btn"
            onClick={() => {
              fireAndForget(props.query.refetch(), 'workspace-work');
            }}
          >
            {t('workspaceWork.retry')}
          </button>
        </div>
      </Match>
    </Switch>
  );
}
