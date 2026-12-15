import { createInputAttachmentTracker } from '@app/features/channel/Input/attachment-tracker';
import { attachmentEntityType } from '@app/features/channel/Input/message-payload';
import { uploadInputAttachments } from '@app/features/channel/Input/upload-attachments';
import { Attachments } from '@app/features/channel/Message/Attachments';
import { MessageProvider } from '@app/features/channel/Message/context';
import { formatLocale, t } from '@app/lib/i18n';
import { StaticMarkdown } from '@core/component/LexicalMarkdown/component/core/StaticMarkdown';
import {
  channelTheme,
  channelThemeSender,
} from '@core/component/LexicalMarkdown/theme';
import { UserIcon } from '@core/component/UserIcon';
import { useUserId } from '@core/context/user';
import { getDisplayName, isAgentAccount } from '@core/user';
import { tryMacroId } from '@core/user/macroId';
import { fireAndForget } from '@core/util/fireAndForget';
import { chatRuleset, uploadFile } from '@core/util/upload';
import ArrowUpIcon from '@icon/system/regular/arrow-up.svg';
import PaperclipIcon from '@icon/system/regular/paperclip.svg';
import PhoneIcon from '@icon/system/regular/phone.svg';
import XIcon from '@icon/system/regular/x.svg';
import { useGetOrCreateDirectMessageMutation } from '@queries/channel/get-or-create-dm';
import { queryReadyGate } from '@queries/gate';
import {
  newMessageId,
  useSendMessageMutation,
} from '@queries/messages/mutations';
import { useMessageTimelineQuery } from '@queries/messages/timeline';
import { timelineMessages } from '@queries/messages/timeline-entries';
import type { MessageListItem } from '@service-storage/messages';
import { useMutation } from '@tanstack/solid-query';
import {
  createEffect,
  createSignal,
  For,
  Match,
  on,
  Show,
  Switch,
} from 'solid-js';
import { roomPostMutationOptions } from '../../queries/chat/chat';
import { AgentAvatar } from '../avatar';
import {
  agentWrote,
  type ChatRoom,
  isNewAgentRoom,
  newDirectRoomPeer,
} from './rooms';
import { scrollToEnd } from './scroll';
import { VoiceButton } from './voice-button';

const MAX_TEXT = 4000;

function sentAt(iso: string) {
  return new Intl.DateTimeFormat(formatLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** The messages of a Macro channel, live: Macro's own timeline query. */
function ChannelMessages(props: {
  channelId: string;
  kind: ChatRoom['kind'];
  viewerId: string | undefined;
  /** The viewer's own private agent room, where agents write as the viewer. */
  privateAgentRoom: boolean;
}) {
  const timeline = useMessageTimelineQuery(
    () => ({ type: 'channel', id: props.channelId }),
    () => null
  );
  // The root messages, oldest first, without deleted ones.
  const messages = () =>
    queryReadyGate(timeline)
      ? timeline.data.pages
          .flatMap(timelineMessages)
          .filter((message) => !message.deleted_at)
          .reverse()
      : [];
  let end: HTMLDivElement | undefined;

  createEffect(
    on(
      () => messages().length,
      (count, previous) => {
        if (count !== previous) scrollToEnd(end, previous !== undefined);
      }
    )
  );

  return (
    <div class="flex-1 space-y-3 overflow-y-auto p-4 md:p-5">
      <Switch>
        <Match when={timeline.isPending}>
          <p class="p-2 text-sm text-ws-muted">{t('workspaceChat.opening')}</p>
        </Match>
        <Match when={timeline.isError && messages().length === 0}>
          <p class="rounded-xl bg-ws-warn-soft px-3 py-2 text-sm text-ws-warn">
            {t('workspaceChat.roomUnavailable')}
          </p>
        </Match>
        <Match when={messages().length === 0}>
          <EmptyRoom kind={props.kind} />
        </Match>
      </Switch>
      <For each={messages()}>
        {(message) => (
          <Show
            when={message.kind !== 'call_root'}
            fallback={<CallLine message={message} />}
          >
            <MessageBubble
              message={message}
              viewerId={props.viewerId}
              privateAgentRoom={props.privateAgentRoom}
            />
          </Show>
        )}
      </For>
      <div ref={end} />
    </div>
  );
}

function EmptyRoom(props: { kind: ChatRoom['kind'] }) {
  return (
    <p class="py-10 text-center text-sm text-ws-muted">
      {props.kind === 'team'
        ? t('workspaceChat.emptyRoom')
        : t('workspaceChat.emptyDirect')}
    </p>
  );
}

/** A call in the room: Macro keeps it as a message without text. */
function CallLine(props: { message: MessageListItem }) {
  return (
    <p class="flex items-center justify-center gap-1.5 text-xs text-ws-muted">
      <PhoneIcon class="size-3.5" aria-hidden="true" />
      {t('workspaceChat.callStarted', {
        name: getDisplayName(tryMacroId(props.message.sender_id)),
        time: sentAt(props.message.created_at),
      })}
    </p>
  );
}

/** One message in the original's bubble, its body rendered by Macro. */
function MessageBubble(props: {
  message: MessageListItem;
  viewerId: string | undefined;
  privateAgentRoom: boolean;
}) {
  /** An agent writing over the person's account: „[Name] text“. */
  const prefixed = () =>
    agentWrote(
      props.message.content,
      props.message.sender_id,
      props.viewerId,
      props.privateAgentRoom
    );
  const mine = () =>
    !prefixed() &&
    !!props.viewerId &&
    props.message.sender_id.toLowerCase() === props.viewerId.toLowerCase();
  const agent = () =>
    !!prefixed() ||
    !!props.message.bot_profile ||
    isAgentAccount(tryMacroId(props.message.sender_id));
  const name = () =>
    prefixed()?.name ??
    props.message.bot_profile?.name ??
    getDisplayName(tryMacroId(props.message.sender_id));
  const content = () => prefixed()?.text ?? props.message.content;

  return (
    <div
      class="ws-fade-up flex gap-2.5"
      classList={{ 'flex-row-reverse': mine() }}
    >
      <Show
        when={agent()}
        fallback={
          <div class="relative size-[30px] shrink-0">
            <UserIcon
              id={props.message.sender_id}
              size="fill"
              suppressClick
              showTooltip={false}
            />
          </div>
        }
      >
        <AgentAvatar size={30} />
      </Show>
      <div
        class="min-w-0 max-w-[78%] rounded-[14px] px-3.5 py-2 text-sm"
        classList={{
          'bg-ws-slate text-ws-on-slate': mine(),
          'bg-ws-glass-strong': !mine(),
        }}
      >
        <Show when={!mine()}>
          <div class="mb-0.5 text-xs font-semibold">{name()}</div>
        </Show>
        <div class="leading-relaxed">
          <StaticMarkdown
            markdown={content()}
            theme={mine() ? channelThemeSender : channelTheme}
            target="internal"
          />
        </div>
        <MessageProvider value={() => props.message}>
          <Attachments class="mt-1.5 mb-0" />
        </MessageProvider>
        <div
          class="mt-1 flex gap-2 text-[10.5px]"
          classList={{ 'opacity-70': mine(), 'text-ws-muted': !mine() }}
        >
          <span>{sentAt(props.message.created_at)}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * A room on Macro (the original's `RaumVerlauf`): the channel's messages,
 * live, and a composer that sends through Macro's own mutation, with files
 * uploaded as Macro attachments. A room with an agent, or `@Agent` in a team
 * room, also hands the message to the agent as a task. A conversation not
 * yet in Macro becomes a direct message with the first message.
 */
export function RoomConversation(props: {
  room: ChatRoom;
  onRoomCreated: (channelId: string) => void;
}) {
  const userId = useUserId();
  const sendMessage = useSendMessageMutation();
  const openDirect = useGetOrCreateDirectMessageMutation();
  const roomPost = useMutation(() => roomPostMutationOptions());
  const attachments = createInputAttachmentTracker();
  const [text, setText] = createSignal('');
  const [sending, setSending] = createSignal(false);
  const [notice, setNotice] = createSignal<string>();
  let fileInput: HTMLInputElement | undefined;

  const pendingPeer = () => newDirectRoomPeer(props.room.id);
  const notInMacro = () => !!pendingPeer() || isNewAgentRoom(props.room.id);
  // An agent without a room takes its first task as text; files go once the room exists.
  const takesFiles = () => !isNewAgentRoom(props.room.id);
  const canSend = () =>
    (!!text().trim() ||
      (takesFiles() && attachments.attachments().length > 0)) &&
    !sending() &&
    !attachments.hasPending();

  const channelFor = async (): Promise<string> => {
    const peer = pendingPeer();
    if (!peer) return props.room.id;
    const created = await openDirect.mutateAsync({ recipient_id: peer });
    return created.channel_id;
  };

  const send = async () => {
    const senderId = userId();
    const body = text().trim().slice(0, MAX_TEXT);
    if (!senderId || !canSend()) return;
    const files = attachments.attachments();
    setSending(true);
    setNotice(undefined);
    setText('');
    try {
      if (isNewAgentRoom(props.room.id)) {
        await firstTask(body);
        return;
      }
      const channelId = await channelFor();
      await sendMessage.mutateAsync({
        parent: { type: 'channel', id: channelId },
        message: {
          content: body,
          mentions: [],
          attachments: files.map((file) => ({
            entity_id: file.id,
            entity_type: file.entityType ?? attachmentEntityType(file.kind),
            width: file.width ?? null,
            height: file.height ?? null,
          })),
        },
        senderId,
        optimisticId: newMessageId(),
      });
      attachments.clearAttachments();
      if (channelId !== props.room.id) props.onRoomCreated(channelId);
      if (body) await handToAgent(channelId, body);
    } catch {
      setText(body);
      setNotice(t('workspaceChat.notSent'));
    } finally {
      setSending(false);
    }
  };

  /**
   * An agent of the digital team without a room yet: the workspace makes
   * the task and the agent's room in Macro and posts both there.
   */
  const firstTask = async (body: string) => {
    const handed = await roomPost.mutateAsync({
      id: props.room.id,
      text: body,
    });
    setNotice(handed.meldung);
    if (handed.raum) props.onRoomCreated(handed.raum);
  };

  /** An agent takes the message as a task; its failure never unsends it. */
  const handToAgent = async (channelId: string, body: string) => {
    try {
      const handed = await roomPost.mutateAsync({ id: channelId, text: body });
      setNotice(handed.meldung);
    } catch {
      // Only where a task was meant: an agent's room or an @mention.
      if (props.room.kind === 'agent' || body.includes('@'))
        setNotice(t('workspaceChat.taskFailed'));
    }
  };

  const attach = (files: FileList | null) => {
    if (!files?.length) return;
    fireAndForget(
      uploadInputAttachments({
        files: [...files],
        tracker: attachments,
        uploadFile: (file) =>
          uploadFile(file, chatRuleset, { hideProgressIndicator: true }),
      }),
      'workspace-chat'
    );
  };

  return (
    <div class="flex h-full min-h-0 flex-col">
      <Show
        when={!notInMacro()}
        fallback={
          <div class="flex-1 p-4 md:p-5">
            <EmptyRoom kind={props.room.kind} />
          </div>
        }
      >
        <ChannelMessages
          channelId={props.room.id}
          kind={props.room.kind}
          viewerId={userId()}
          privateAgentRoom={!!props.room.agentId}
        />
      </Show>
      <Show when={notice()}>
        <p
          class="mx-4 mb-2 rounded-xl bg-ws-glass-hi px-3 py-2 text-sm"
          role="status"
        >
          {notice()}
        </p>
      </Show>
      <Show when={attachments.attachments().length > 0}>
        <div class="flex flex-wrap gap-1.5 border-t border-ws-line px-3 pt-2.5">
          <For each={attachments.attachments()}>
            {(file) => (
              <span
                class="ws-pill ws-pill-muted max-w-[16rem]"
                classList={{ 'opacity-60': file.pending }}
              >
                <PaperclipIcon class="size-3 shrink-0" />
                <span class="truncate">{file.name}</span>
                <button
                  type="button"
                  class="shrink-0 hover:text-ws-ink"
                  onClick={() => attachments.removeAttachment(file.id)}
                  aria-label={t('workspaceChat.removeFile', {
                    name: file.name,
                  })}
                >
                  <XIcon class="size-3" />
                </button>
              </span>
            )}
          </For>
        </div>
      </Show>
      <form
        class="flex items-center gap-2 border-t border-ws-line p-3"
        classList={{ 'border-t-0': attachments.attachments().length > 0 }}
        onSubmit={(event) => {
          event.preventDefault();
          fireAndForget(send(), 'workspace-chat');
        }}
      >
        <input
          ref={fileInput}
          type="file"
          multiple
          class="hidden"
          onChange={(event) => {
            attach(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />
        <button
          type="button"
          class="ws-btn ws-btn-ghost shrink-0 !px-2.5"
          onClick={() => fileInput?.click()}
          disabled={!takesFiles()}
          aria-label={t('workspaceChat.attach')}
          title={
            takesFiles()
              ? t('workspaceChat.attach')
              : t('workspaceChat.attachAfterFirstTask')
          }
        >
          <PaperclipIcon class="size-[17px]" />
        </button>
        <VoiceButton
          onText={(spoken) =>
            setText((draft) =>
              draft.trim() ? `${draft.trim()} ${spoken}` : spoken
            )
          }
        />
        <input
          class="ws-input"
          value={text()}
          onInput={(event) => setText(event.currentTarget.value)}
          placeholder={
            props.room.kind === 'agent'
              ? t('workspaceChat.agentPlaceholder')
              : t('workspaceChat.messagePlaceholder')
          }
          aria-label={t('workspaceChat.messageLabel')}
          maxLength={MAX_TEXT}
        />
        <button
          type="submit"
          class="ws-btn ws-btn-primary !px-3"
          disabled={!canSend()}
          aria-label={t('workspaceChat.sendMessage')}
        >
          <ArrowUpIcon class="size-[18px]" />
        </button>
      </form>
    </div>
  );
}
