import { formatLocale, t } from '@app/lib/i18n';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import { Match, Show, Switch } from 'solid-js';
import { BrainView } from '../../components/brain/brain-view';
import { PageHeader } from '../../components/page-header';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import { brainPageOptions } from '../../queries/brain/brain';
import type { BrainPage as BrainPageData } from '../../queries/brain/types';

/** The approvals card beside the search: what waits for me and where I release. */
function ApprovalsCard(props: { data: BrainPageData }) {
  const open = useOpenWorkspacePage();
  return (
    <section
      class="ws-card p-5"
      aria-label={t('workspaceBrain.approvalsTitle')}
    >
      <h2 class="mb-2 flex items-center gap-2 font-semibold">
        <ShieldCheckIcon class="size-[17px]" />{' '}
        {t('workspaceBrain.approvalsTitle')}
      </h2>
      <p class="text-sm text-ws-muted">
        {props.data.offen
          ? t('workspaceBrain.waitingForYou', { count: props.data.offen })
          : t('workspaceBrain.nothingWaiting')}
        <Show when={props.data.eigene}>
          {' '}
          {t('workspaceBrain.ownOpen', { count: props.data.eigene })}
        </Show>
      </p>
      <Show when={props.data.freigabe.length > 0}>
        <p class="mt-2 text-xs text-ws-muted">
          {t('workspaceBrain.youReleaseFor', {
            areas: new Intl.ListFormat(formatLocale()).format(
              props.data.freigabe
            ),
          })}
        </p>
      </Show>
      <button
        type="button"
        class="ws-btn ws-btn-primary mt-4"
        onClick={() => open('brain-approvals')}
      >
        {t('workspaceBrain.toApprovals')}
      </button>
    </section>
  );
}

export default function BrainPage() {
  const page = useQuery(() => brainPageOptions());
  return (
    <div class="min-w-0">
      <PageHeader
        eyebrow={t('workspaceBrain.brainEyebrow')}
        titel={t('workspaceBrain.brainTitle')}
        text={t('workspaceBrain.brainText')}
      />
      <Switch>
        <Match when={page.isPending}>
          <div class="px-4 pb-8 md:px-8">
            <div class="ws-card skeleton-shimmer h-40 bg-skeleton" />
          </div>
        </Match>
        <Match when={queryReadyGate(page) ? page.data : undefined}>
          {(data) => (
            <BrainView
              abteilungen={data().start.bereiche}
              projekte={data().start.projekte ?? []}
              zuletzt={data().start.zuletztGeaendert}
              freigaben={<ApprovalsCard data={data()} />}
            />
          )}
        </Match>
        <Match when={page.isError}>
          <div class="px-4 pb-8 md:px-8">
            <p class="ws-note" role="status">
              {t('workspaceBrain.unreachable')}
            </p>
          </div>
        </Match>
      </Switch>
    </div>
  );
}
