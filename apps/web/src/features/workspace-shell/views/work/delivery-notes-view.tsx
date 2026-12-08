import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createSignal, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { PageHeader } from '../../components/page-header';
import { DeliveryNotes } from '../../components/work/delivery-notes';
import {
  type DeliveryNoteCommand,
  deliveryNoteActionMutationOptions,
  deliveryNotesQueryOptions,
  workFailure,
} from '../../queries/work/work';
import { workspaceShellName } from '../../request';
import { WorkPageState } from './work-page-state';

/** Shrinks a photo in the browser (at most 1600 px, JPEG): less to send. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const factor = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * factor);
    canvas.height = Math.round(image.height * factor);
    canvas
      .getContext('2d')
      ?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The delivery notes page: capture, match against the order, book. */
export function DeliveryNotesView() {
  const notes = useQuery(() => deliveryNotesQueryOptions());
  const action = useMutation(() => deliveryNoteActionMutationOptions());
  const [running, setRunning] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [byHand, setByHand] = createSignal(false);
  const [chosen, setChosen] = createSignal<string | null>(null);
  const name = () => workspaceShellName() ?? t('workspaceShell.defaultName');

  // The first note is open until the person picks one.
  const selected = () =>
    chosen() ??
    (queryReadyGate(notes) ? (notes.data.liste[0]?.id ?? null) : null);

  const send = async (command: DeliveryNoteCommand, what: string) => {
    setRunning(what);
    setError(null);
    try {
      const state = await action.mutateAsync(command);
      if (state.neu) {
        setChosen(state.neu);
        setByHand(false);
      }
    } catch (failure) {
      const kind = workFailure(failure);
      if (kind === 'unreadable') setByHand(true);
      setError(
        match(kind)
          .with('network', () => t('workspaceWork.noConnection'))
          .with('forbidden', () => t('workspaceWork.notesNotAllowed'))
          .with('unreadable', () =>
            t('workspaceWork.notesUnreadable', { name: name() })
          )
          .with('refused', () => t('workspaceWork.didNotWork'))
          .exhaustive()
      );
    } finally {
      setRunning(null);
    }
  };

  const photo = async (file: File) => {
    try {
      const picture = await shrink(file);
      await send({ tun: 'foto', bild: picture }, 'foto');
    } catch {
      setError(t('workspaceWork.notesPictureBroken'));
    }
  };

  return (
    <div class="@container">
      <PageHeader
        eyebrow={t('workspaceWork.notesEyebrow')}
        titel={t('workspaceWork.notesTitle')}
        text={t('workspaceWork.notesIntro', { name: name() })}
      />
      <div class="px-4 pb-10 md:px-8">
        <WorkPageState query={notes}>
          <Show when={queryReadyGate(notes) && notes.data}>
            {(state) => (
              <DeliveryNotes
                state={state()}
                assistant={name()}
                running={running()}
                error={error()}
                byHand={byHand()}
                setByHand={setByHand}
                selected={selected()}
                select={setChosen}
                send={(command, what) => {
                  fireAndForget(send(command, what), 'workspace-work');
                }}
                photo={(file) => {
                  fireAndForget(photo(file), 'workspace-work');
                }}
              />
            )}
          </Show>
        </WorkPageState>
      </div>
    </div>
  );
}
