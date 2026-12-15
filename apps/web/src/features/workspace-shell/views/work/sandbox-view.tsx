import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createSignal, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { PageHeader } from '../../components/page-header';
import type { SandboxAction } from '../../components/work/model/sandbox';
import { SandboxWall } from '../../components/work/sandbox-wall';
import { inselMelden } from '../../primitives/insel-bus';
import { useIsWorkspacePreview } from '../../primitives/preview';
import {
  sandboxActionMutationOptions,
  sandboxQueryOptions,
  workFailure,
} from '../../queries/work/work';
import { WorkPageState } from './work-page-state';

function doneText(action: SandboxAction): string {
  return match(action)
    .with('pausieren', () => t('workspaceWork.sandboxDonePaused'))
    .with('fortsetzen', () => t('workspaceWork.sandboxDoneResumed'))
    .with('uebernehmen', () => t('workspaceWork.sandboxDoneTakenOver'))
    .with('zurueckgeben', () => t('workspaceWork.sandboxDoneHandedBack'))
    .with('freigeben', () => t('workspaceWork.sandboxDoneApproved'))
    .with('ablehnen', () => t('workspaceWork.sandboxDoneRejected'))
    .exhaustive();
}

/** The sandbox page: header and the screen wall over the backend's sessions. */
export function SandboxView() {
  const preview = useIsWorkspacePreview();
  const sandbox = useQuery(() => sandboxQueryOptions(!preview));
  const action = useMutation(() => sandboxActionMutationOptions());
  const [running, setRunning] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<{
    id: string;
    text: string;
  } | null>(null);

  const act = async (id: string, what: SandboxAction) => {
    setRunning(id + what);
    setError(null);
    setNotice(null);
    try {
      await action.mutateAsync({ id, tun: what });
      const text = doneText(what);
      inselMelden({ art: 'ok', titel: text });
      setNotice({ id, text });
    } catch (failure) {
      setError(
        match(workFailure(failure))
          .with('network', () => t('workspaceWork.noConnection'))
          .with('forbidden', () => t('workspaceWork.notAllowed'))
          .with('unreadable', 'refused', () => t('workspaceWork.didNotWork'))
          .exhaustive()
      );
    } finally {
      setRunning(null);
    }
  };

  return (
    <div class="@container">
      <PageHeader
        eyebrow={t('workspaceWork.sandboxEyebrow')}
        titel={t('workspaceWork.sandboxTitle')}
        text={t('workspaceWork.sandboxIntro')}
      />
      <div class="px-4 pb-10 md:px-8">
        <WorkPageState query={sandbox}>
          <Show when={queryReadyGate(sandbox) && sandbox.data}>
            {(state) => (
              <SandboxWall
                state={state()}
                receivedAt={sandbox.dataUpdatedAt}
                animate={!preview}
                me={state().ich ?? ''}
                running={running()}
                error={error()}
                notice={notice()}
                act={(id, what) => {
                  fireAndForget(act(id, what), 'workspace-work');
                }}
              />
            )}
          </Show>
        </WorkPageState>
      </div>
    </div>
  );
}
