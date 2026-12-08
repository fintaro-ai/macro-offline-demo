import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createSignal, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { PageHeader } from '../../components/page-header';
import { Cockpit } from '../../components/work/cockpit';
import { inselMelden } from '../../primitives/insel-bus';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import { useIsWorkspacePreview } from '../../primitives/preview';
import {
  cockpitQueryOptions,
  sandboxActionMutationOptions,
  workFailure,
} from '../../queries/work/work';
import { WorkPageState } from './work-page-state';

/** The admin cockpit page: what happens and what waits for approval. */
export function CockpitView() {
  const preview = useIsWorkspacePreview();
  const cockpit = useQuery(() => cockpitQueryOptions(!preview));
  const decide = useMutation(() => sandboxActionMutationOptions());
  const openPage = useOpenWorkspacePage();
  const [notice, setNotice] = createSignal<string | null>(null);

  const decideStep = async (id: string, approve: boolean) => {
    setNotice(null);
    try {
      await decide.mutateAsync({ id, tun: approve ? 'freigeben' : 'ablehnen' });
      const text = approve
        ? t('workspaceWork.cockpitApproved')
        : t('workspaceWork.cockpitRejected');
      setNotice(text);
      inselMelden({ art: 'ok', titel: text });
    } catch (failure) {
      setNotice(
        match(workFailure(failure))
          .with('network', () => t('workspaceWork.noConnection'))
          .with('forbidden', () => t('workspaceWork.notAllowed'))
          .with('unreadable', 'refused', () => t('workspaceWork.didNotWork'))
          .exhaustive()
      );
    }
  };

  const team = () => (queryReadyGate(cockpit) ? cockpit.data.team : undefined);

  return (
    <div class="@container">
      <PageHeader
        eyebrow={
          team()
            ? t('workspaceWork.cockpitEyebrowTeam', { team: team() ?? '' })
            : t('workspaceWork.cockpitEyebrow')
        }
        titel={t('workspaceWork.cockpitTitle')}
        text={t('workspaceWork.cockpitIntro')}
      />
      <div class="px-4 pb-8 md:px-8">
        <WorkPageState query={cockpit}>
          <Show when={queryReadyGate(cockpit) && cockpit.data}>
            {(state) => (
              <Cockpit
                state={state()}
                open={openPage}
                deciding={decide.isPending}
                notice={notice()}
                decide={(id, approve) => {
                  fireAndForget(decideStep(id, approve), 'workspace-work');
                }}
              />
            )}
          </Show>
        </WorkPageState>
      </div>
    </div>
  );
}
