import { formatLocale, t } from '@app/lib/i18n';
import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import { createSignal, Show, Suspense } from 'solid-js';
import { NotePreview } from '../../components/brain/note-preview';
import { ChatRooms } from '../../components/chat/chat-rooms';
import { wordmarkName } from '../../components/kugel';
import { PageHeader } from '../../components/page-header';
import { chatPageQueryOptions } from '../../queries/chat/chat';
import type { ChatPageData } from '../../queries/chat/types';

/** What the assistant answers from: the viewer's areas and projects. */
function intro(data: ChatPageData | undefined) {
  const name = wordmarkName();
  const list = new Intl.ListFormat(formatLocale());
  const areas = list.format(data?.bereiche ?? []);
  const projects = list.format(data?.projekte ?? []);
  if (areas && projects)
    return t('workspaceChat.introAreasProjects', { name, areas, projects });
  if (areas) return t('workspaceChat.introAreas', { name, areas });
  if (projects) return t('workspaceChat.introProjects', { name, projects });
  return t('workspaceChat.intro', { name });
}

/**
 * Communication (the original's `/app/chat`): the assistant, the team's
 * rooms, the agents and direct messages, all on Macro's own channels.
 */
export default function CommunicationPage() {
  const page = useQuery(() => chatPageQueryOptions());
  const [source, setSource] = createSignal<string>();
  return (
    <>
      <PageHeader
        eyebrow={t('workspaceChat.eyebrow')}
        titel={t('workspaceChat.title')}
        text={intro(queryReadyGate(page) ? page.data : undefined)}
      />
      <div class="px-4 pb-6 md:px-8">
        <Suspense>
          <ChatRooms onOpenSource={(note) => setSource(note.pfad)} />
        </Suspense>
      </div>
      <Show when={source()}>
        {(pfad) => (
          <NotePreview pfad={pfad()} onClose={() => setSource(undefined)} />
        )}
      </Show>
    </>
  );
}
