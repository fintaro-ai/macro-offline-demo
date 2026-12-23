import { t } from '@app/lib/i18n';
import { useMutationState } from '@queries/mutation-state';
import { Button } from '@ui';
import { For, Show } from 'solid-js';
import {
  type TaskComposerSubmission,
  taskSubmissionKey,
} from '../util/taskComposerSubmissions';

export function RecoverTaskDrafts(props: {
  userId: string;
  drafts: TaskComposerSubmission[];
  onOpen: (id: string) => void;
}) {
  const pending = useMutationState(() => ({
    filters: {
      mutationKey: taskSubmissionKey(props.userId),
      status: 'pending',
    },
    select: (mutation) => mutation.options.mutationKey?.[2],
  }));

  return (
    <Show when={props.drafts.length > 0}>
      <div class="border-b border-edge-muted p-3 text-sm">
        <p>{t('docEditor.unconfirmedDrafts')}</p>
        <For each={props.drafts}>
          {(draft) => (
            <Button
              variant="secondary"
              class="mt-2 max-w-full"
              tooltip={draft.draft.title || t('docEditor.untitledTask')}
              disabled={pending().includes(draft.id)}
              onClick={() => props.onOpen(draft.id)}
            >
              <span class="truncate">
                {t(
                  pending().includes(draft.id)
                    ? 'docEditor.creatingNamed'
                    : 'docEditor.recoverNamed',
                  { title: draft.draft.title || t('docEditor.untitledTask') }
                )}
              </span>
            </Button>
          )}
        </For>
      </div>
    </Show>
  );
}
