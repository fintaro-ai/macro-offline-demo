import { t } from '@app/lib/i18n';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createSignal, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { PageHeader } from '../../components/page-header';
import { Workshop } from '../../components/work/workshop';
import {
  type WorkshopCommand,
  workFailure,
  workshopActionMutationOptions,
  workshopQueryOptions,
} from '../../queries/work/work';
import { WorkPageState } from './work-page-state';

/** The workshop page: build, test and hand over agents and skills. */
export function WorkshopView() {
  const workshop = useQuery(() => workshopQueryOptions());
  const action = useMutation(() => workshopActionMutationOptions());
  const [running, setRunning] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const act = async (command: WorkshopCommand) => {
    setRunning(command.tun + ('id' in command ? (command.id ?? '') : ''));
    setError(null);
    try {
      const { eintrag } = await action.mutateAsync(command);
      return eintrag;
    } catch (failure) {
      setError(
        match(workFailure(failure))
          .with('network', () => t('workspaceWork.noConnection'))
          .with('forbidden', () => t('workspaceWork.workshopNotAllowed'))
          .with('unreadable', 'refused', () => t('workspaceWork.didNotWork'))
          .exhaustive()
      );
      return null;
    } finally {
      setRunning(null);
    }
  };

  return (
    <div class="@container">
      <PageHeader
        eyebrow={t('workspaceWork.workshopEyebrow')}
        titel={t('workspaceWork.workshopTitle')}
        text={t('workspaceWork.workshopIntro')}
      />
      <div class="px-4 pb-10 md:px-8">
        <WorkPageState query={workshop}>
          <Show when={queryReadyGate(workshop) && workshop.data}>
            {(page) => (
              <Workshop
                page={page()}
                running={running()}
                error={error()}
                act={act}
                refuse={setError}
              />
            )}
          </Show>
        </WorkPageState>
      </div>
    </div>
  );
}
