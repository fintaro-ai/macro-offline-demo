import { t } from '@app/lib/i18n';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { Match, Switch } from 'solid-js';
import { Approvals, type Decide } from '../../components/brain/approvals';
import { PageHeader } from '../../components/page-header';
import {
  brainApprovalsOptions,
  decideProposalMutationOptions,
} from '../../queries/brain/brain';

export default function BrainApprovalsPage() {
  const page = useQuery(() => brainApprovalsOptions());
  const decision = useMutation(() => decideProposalMutationOptions());
  const decide: Decide = async (id, aktion, notiz, projekte) => {
    try {
      return await decision.mutateAsync({
        id,
        aktion,
        ...(notiz ? { notiz } : {}),
        ...(projekte ? { projekte } : {}),
      });
    } catch {
      return null;
    }
  };
  const offen = () => (queryReadyGate(page) ? page.data.offen : 0);
  return (
    <div class="min-w-0">
      <PageHeader
        eyebrow={t('workspaceBrain.approvalsEyebrow')}
        titel={t('workspaceBrain.approvalsPageTitle')}
        text={
          offen()
            ? t('workspaceBrain.approvalsWaiting', { count: offen() })
            : t('workspaceBrain.approvalsNothing')
        }
      />
      <div class="px-4 pb-10 md:px-8">
        <Switch>
          <Match when={page.isPending}>
            <div class="ws-card skeleton-shimmer h-64 max-w-4xl bg-skeleton" />
          </Match>
          <Match when={queryReadyGate(page) ? page.data : undefined}>
            {(data) => <Approvals data={data()} decide={decide} />}
          </Match>
          <Match when={page.isError}>
            <p class="ws-note max-w-4xl" role="status">
              {t('workspaceBrain.unreachable')}
            </p>
          </Match>
        </Switch>
      </div>
    </div>
  );
}
