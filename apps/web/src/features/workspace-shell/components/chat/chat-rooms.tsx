import { t } from '@app/lib/i18n';
import { UserIcon } from '@core/component/UserIcon';
import { useChannelDirectory } from '@core/context/channels';
import { useUserId } from '@core/context/user';
import { getDisplayName, isAgentAccount } from '@core/user';
import { tryMacroId } from '@core/user/macroId';
import ChatsIcon from '@icon/system/regular/chats.svg';
import HashIcon from '@icon/system/regular/hash.svg';
import { queryReadyGate } from '@queries/gate';
import { useCurrentTeamQuery } from '@queries/team/teams';
import { useTeamAgentsQuery } from '@queries/team-agents/team-agents';
import { useQuery } from '@tanstack/solid-query';
import {
  createMemo,
  createSignal,
  For,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { useIsWorkspacePreview } from '../../primitives/preview';
import { chatPageQueryOptions } from '../../queries/chat/chat';
import type { AssistantSource } from '../../queries/chat/types';
import { Kugel, wordmarkName } from '../kugel';
import { AssistantChat } from './assistant-chat';
import { RoomConversation } from './room-conversation';
import {
  ASSISTANT_ROOM,
  buildRooms,
  type ChatRoom,
  ROOM_KINDS,
  roomKindLabelKey,
  roomsOfKind,
} from './rooms';
import { fitToSpace } from './scroll';

const ACTIVE_ROW = 'bg-ws-glass-strong shadow-[0_2px_10px_rgba(31,38,60,.10)]';

function RoomAvatar(props: { room: ChatRoom }) {
  return (
    <Switch>
      <Match when={props.room.kind === 'team'}>
        <span class="grid size-7 shrink-0 place-items-center rounded-full bg-ws-glass-hi">
          <HashIcon class="size-3.5" />
        </span>
      </Match>
      <Match when={props.room.kind === 'agent'}>
        <Kugel size={28} schein={false} />
      </Match>
      <Match when={props.room.peerId}>
        {(peerId) => (
          <div class="relative size-7 shrink-0">
            <UserIcon
              id={peerId()}
              size="fill"
              suppressClick
              showTooltip={false}
            />
          </div>
        )}
      </Match>
    </Switch>
  );
}

/**
 * The communication card (the original's `ChatRaeume`): the rooms on the
 * left, from the viewer's Macro channels and direct messages, the open room
 * on the right. The first room is the assistant's: questions to the brain.
 * Below the container's `2xl` width the list folds into a picker above the
 * conversation.
 */
export function ChatRooms(props: {
  onOpenSource?: (source: AssistantSource) => void;
}) {
  const viewerId = useUserId();
  const directory = useChannelDirectory();
  const team = useCurrentTeamQuery();
  const teamData = () => (queryReadyGate(team) ? team.data : undefined);
  const teamId = () => teamData()?.team.id ?? '';
  const agentsQuery = useTeamAgentsQuery(teamId, () => teamId() !== '');
  const agents = () =>
    (queryReadyGate(agentsQuery) ? agentsQuery.data.agents : [])
      .filter((agent) => agent.status !== 'released')
      .map((agent) => ({ userId: agent.userId, name: agent.name }));

  const page = useQuery(() => chatPageQueryOptions());
  const workspaceAgents = () =>
    (queryReadyGate(page) ? page.data.agenten : []).filter(
      (agent) => !agent.macro
    );

  const rooms = createMemo(() => {
    const agentIds = agents().map((agent) => agent.userId.toLowerCase());
    return buildRooms(
      directory.channels(),
      {
        viewerId: viewerId(),
        agents: agents(),
        teammates: (teamData()?.members ?? [])
          .map((member) => member.user_id)
          .filter((id) => !agentIds.includes(id.toLowerCase())),
        isAgent: (id: string) => isAgentAccount(tryMacroId(id)),
        workspaceAgents: workspaceAgents(),
      },
      (id) => getDisplayName(tryMacroId(id))
    );
  });

  const [activeId, setActiveId] = createSignal(ASSISTANT_ROOM);
  /** A room just created in Macro, until the directory lists it. */
  const [created, setCreated] = createSignal<ChatRoom>();
  const active = () =>
    rooms().find((room) => room.id === activeId()) ??
    (created()?.id === activeId() ? created() : undefined);
  const roomKey = () => {
    const room = active();
    return room ? (room.peerId ?? room.agentId ?? room.id) : undefined;
  };
  const roomCreated = (from: ChatRoom, channelId: string) => {
    setCreated({ ...from, id: channelId });
    setActiveId(channelId);
  };

  const name = wordmarkName;
  const firstName = (userId: string) =>
    getDisplayName(tryMacroId(userId)).split(' ')[0];

  // A miniature keeps the stylesheet's height; only the real page fills the window.
  const preview = useIsWorkspacePreview();
  let card: HTMLDivElement | undefined;
  onMount(() => {
    if (card && !preview) onCleanup(fitToSpace(card));
  });

  return (
    <div
      ref={card}
      class="@container ws-card flex h-[calc(100dvh-13rem)] overflow-hidden !p-0"
    >
      <aside
        class="hidden w-60 shrink-0 flex-col border-r border-ws-line @2xl:flex"
        aria-label={t('workspaceChat.rooms')}
      >
        <div class="flex-1 space-y-4 overflow-y-auto p-3">
          <button
            type="button"
            onClick={() => setActiveId(ASSISTANT_ROOM)}
            class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition"
            classList={{
              [ACTIVE_ROW]: activeId() === ASSISTANT_ROOM,
              'hover:bg-ws-glass-hi': activeId() !== ASSISTANT_ROOM,
            }}
          >
            <Kugel size={28} schein={false} />
            <span class="min-w-0">
              <span class="block text-sm font-semibold">{name()}</span>
              <span class="block truncate text-xs text-ws-muted">
                {t('workspaceChat.assistantHint')}
              </span>
            </span>
          </button>
          <For each={ROOM_KINDS}>
            {(kind) => (
              <Show when={roomsOfKind(rooms(), kind).length > 0}>
                <div>
                  <div class="ws-eyebrow mb-1 px-2.5 !text-[10px]">
                    {t(roomKindLabelKey(kind))}
                  </div>
                  <For each={roomsOfKind(rooms(), kind)}>
                    {(room) => (
                      <button
                        type="button"
                        onClick={() => setActiveId(room.id)}
                        class="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition"
                        classList={{
                          [ACTIVE_ROW]: activeId() === room.id,
                          'hover:bg-ws-glass-hi': activeId() !== room.id,
                        }}
                      >
                        <RoomAvatar room={room} />
                        <span class="min-w-0 flex-1">
                          <span class="block truncate text-sm font-medium">
                            {room.name}
                          </span>
                          <Show when={room.latest}>
                            {(latest) => (
                              <span class="block truncate text-xs text-ws-muted">
                                {t('workspaceChat.latest', {
                                  name:
                                    latest().senderName ??
                                    firstName(latest().senderId),
                                  text: latest().text,
                                })}
                              </span>
                            )}
                          </Show>
                        </span>
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            )}
          </For>
        </div>
        <Show when={directory.failed()}>
          <p
            class="border-t border-ws-line px-3 py-2 text-[11px] text-ws-warn"
            role="note"
          >
            {t('workspaceChat.roomsFailed')}
          </p>
        </Show>
        <div class="border-t border-ws-line px-3 py-2 text-[11px] text-ws-muted">
          {t('workspaceChat.connected')}
        </div>
      </aside>

      <section class="flex min-w-0 flex-1 flex-col">
        <div class="flex items-center gap-2 border-b border-ws-line px-4 py-2.5">
          <ChatsIcon class="size-4 text-ws-muted @2xl:hidden" />
          <select
            class="rounded-md bg-transparent text-sm font-semibold outline-none @2xl:hidden"
            value={activeId()}
            onChange={(event) => setActiveId(event.currentTarget.value)}
            aria-label={t('workspaceChat.pickRoom')}
          >
            <option value={ASSISTANT_ROOM}>
              {t('workspaceChat.assistantShort', { name: name() })}
            </option>
            <For each={ROOM_KINDS}>
              {(kind) => (
                <Show when={roomsOfKind(rooms(), kind).length > 0}>
                  <optgroup label={t(roomKindLabelKey(kind))}>
                    <For each={roomsOfKind(rooms(), kind)}>
                      {(room) => <option value={room.id}>{room.name}</option>}
                    </For>
                  </optgroup>
                </Show>
              )}
            </For>
          </select>
          <span class="hidden truncate text-sm font-semibold @2xl:inline">
            {activeId() === ASSISTANT_ROOM
              ? t('workspaceChat.assistantTitle', { name: name() })
              : (active()?.name ?? t('workspaceChat.room'))}
          </span>
          <Show when={active()?.kind === 'agent'}>
            <span class="ws-pill ws-pill-muted shrink-0 !text-[11px]">
              {t('workspaceChat.agentTasks')}
            </span>
          </Show>
          <Show when={active()?.kind === 'team'}>
            <span class="ws-pill ws-pill-muted shrink-0 !text-[11px]">
              {t('workspaceChat.teamMentions')}
            </span>
          </Show>
        </div>
        <div class="min-h-0 flex-1">
          <Switch
            fallback={
              <p class="p-6 text-sm text-ws-muted">
                {t('workspaceChat.opening')}
              </p>
            }
          >
            <Match when={activeId() === ASSISTANT_ROOM}>
              <AssistantChat onOpenSource={props.onOpenSource} />
            </Match>
            {/* Keyed by the person or agent of a room, so its first message
                (which creates the Macro conversation) keeps the composer. */}
            <Match when={roomKey()} keyed>
              <Show when={active()}>
                {(room) => (
                  <RoomConversation
                    room={room()}
                    onRoomCreated={(channelId) =>
                      roomCreated(room(), channelId)
                    }
                  />
                )}
              </Show>
            </Match>
          </Switch>
        </div>
      </section>
    </div>
  );
}
