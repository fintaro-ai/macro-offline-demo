import { AgentFeedbackScope } from '@app/features/agent-feedback/agent-feedback';
import { MessageFeedbackDrawerRows } from '@app/features/agent-feedback/views/message-feedback-drawer-rows';
import { t } from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import { EmojiSelector } from '@core/component/Emoji/EmojiSelector';
import { recordEmojiUsage } from '@core/component/Emoji/emojiUsage';
import { focusInput } from '@core/directive/focusInput';
import type {
  MessageActionEvent,
  MessageActionHandler,
  MessageActions,
} from '@core/messages/types';
import { fireAndForget } from '@core/util/fireAndForget';
import ReplyIcon from '@icon/system/regular/arrow-bend-up-left.svg';
import CopyIcon from '@icon/system/regular/copy.svg';
import LinkIcon from '@icon/system/regular/link.svg';
import TaskIcon from '@icon/system/regular/list-checks.svg';
import PencilIcon from '@icon/system/regular/pencil-simple.svg';
import SmileyIcon from '@icon/system/regular/smiley.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import { CopyButton } from '@ui';
import {
  type Component,
  createSignal,
  For,
  type JSX,
  onMount,
  Show,
} from 'solid-js';
import {
  type MessageMenuActionId,
  messageMenuGroups,
} from '../core/message-menu';
import {
  messageFeedbackSubject,
  messageFeedbackSurface,
} from '../Message/agent-feedback-subject';
import { renderIcon } from '../Message/render-icon';
import { useMessageActionDrawer } from './message-action-drawer-context';

const QUICK_REACTION_EMOJIS = ['❤️', '👍', '👎', '😂', '😡'] as const;

type ActionItem = {
  id: MessageMenuActionId;
  label: string;
  icon: Component<JSX.SvgSVGAttributes<SVGSVGElement>> | string;
  onClick?: MessageActionHandler;
  destructive?: boolean;
  getFocusTarget?: () => HTMLElement | null | undefined;
};

function buildActionItems(
  actions: MessageActions | undefined,
  message: { id: string; thread_id?: string | null } | undefined
): ActionItem[] {
  const messageId = message?.id;
  // Reply inputs are keyed by the thread root, not the long-pressed message.
  const replyThreadId = message ? (message.thread_id ?? message.id) : undefined;
  return [
    {
      id: 'reply',
      label: t('channelView.reply'),
      icon: ReplyIcon,
      onClick: actions?.onReply,
      getFocusTarget: replyThreadId
        ? () =>
            document.querySelector<HTMLElement>(
              `[data-input-id="thread-reply-input-${replyThreadId}"] [contenteditable]`
            )
        : undefined,
    },
    {
      id: 'copy-message-text',
      label: t('channelView.copyMessageText'),
      icon: CopyIcon,
      onClick: actions?.onCopyMessageText,
    },
    {
      id: 'copy-link',
      label: t('channelView.copyLink'),
      icon: LinkIcon,
      onClick: actions?.onCopyLink,
    },
    {
      id: 'create-task',
      label: t('channelView.createTask'),
      icon: TaskIcon,
      onClick: actions?.onCreateTask,
    },
    {
      id: 'ask-macro',
      label: t('channelView.askMacro'),
      icon: SparkleIcon,
      onClick: actions?.onChat,
    },
    {
      id: 'edit',
      label: t('channelView.edit'),
      icon: PencilIcon,
      onClick: actions?.onEdit,
      getFocusTarget: messageId
        ? () =>
            document.querySelector<HTMLElement>(
              `[data-input-id="edit-message-input-${messageId}"] [contenteditable]`
            )
        : undefined,
    },
    {
      id: 'delete',
      label: t('channelView.delete'),
      icon: TrashIcon,
      onClick: actions?.onDelete,
      destructive: true,
    },
  ];
}

function EmojiSearchView(props: {
  onSelect: (emoji: string) => void;
  onBack: () => void;
}) {
  let inputRef: HTMLInputElement | undefined;
  const [query, setQuery] = createSignal('');

  onMount(() => {
    setTimeout(() => {
      inputRef?.focus();
    }, 0);
  });

  return (
    <div class="flex flex-col flex-1 min-h-0 pb-2">
      {/* Search input */}
      <div class="flex items-center gap-2 px-3 pb-2 shrink-0">
        <div class="flex flex-1 items-center bg-surface border border-edge-muted rounded-sm px-2 py-1.5 text-sm gap-1">
          <input
            ref={inputRef}
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            placeholder={t('channelView.searchEmojis')}
            aria-label={t('channelView.searchEmojis')}
            class="flex-1 bg-transparent outline-none placeholder:text-ink-placeholder"
          />
        </div>
      </div>

      {/* Emoji grid — onPointerDown preventDefault prevents the input from
          blurring before the click fires on an emoji button */}
      <div
        class="overflow-y-auto flex-1 px-1"
        onPointerDown={(e) => e.preventDefault()}
      >
        <EmojiSelector
          nameFilter={query()}
          onEmojiClick={(emoji) => props.onSelect(emoji.emoji)}
          columns={7}
        />
      </div>
    </div>
  );
}

export function ActionDrawer() {
  const drawerState = useMessageActionDrawer();
  const [showEmojiSearch, setShowEmojiSearch] = createSignal(false);

  if (!drawerState) {
    console.warn('No drawer state.');
    return null;
  }

  const message = () => drawerState.message();
  const actions = () => drawerState.actions();

  const handleReaction = (emoji: string, event?: MessageActionEvent) => {
    const msg = message();
    if (!msg) return;
    fireAndForget(
      actions()?.onReact?.({ message: msg, event, emoji }),
      'channel-message-actions'
    );
    drawerState.close();
    setShowEmojiSearch(false);
  };

  const handleAction = (
    handler: MessageActionHandler | undefined,
    event: MouseEvent
  ) => {
    const msg = message();
    if (!msg) return;
    fireAndForget(
      handler?.({ message: msg, event }),
      'channel-message-actions'
    );
    drawerState.close();
  };

  const actionItems = () => buildActionItems(actions(), message());
  const groupedActions = () => messageMenuGroups(actionItems());
  const hasReactAction = () => actions()?.onReact !== undefined;

  const feedbackSubject = () => {
    const msg = message();
    return msg ? messageFeedbackSubject(msg, drawerState.parent()) : undefined;
  };
  const feedbackSurface = () => {
    const msg = message();
    return msg ? messageFeedbackSurface(msg) : 'message_timeline';
  };

  return (
    // The scope sits outside the sheet so the note it opens after a rating
    // outlives the sheet closing.
    <AgentFeedbackScope subject={feedbackSubject()} surface={feedbackSurface()}>
      <MobileDrawer
        side="bottom"
        open={drawerState.isOpen()}
        closeOnOutsidePointerStrategy="pointerdown"
        onOpenChange={(v) => {
          if (!v) {
            drawerState.close();
            setShowEmojiSearch(false);
          }
        }}
        preventScroll={false}
        preventScrollbarShift={false}
        restoreFocus={false}
      >
        <MobileDrawer.Portal>
          <MobileDrawer.Overlay />
          <MobileDrawer.Content
            aria-label={t('channelView.messageActions')}
            class={showEmojiSearch() ? 'h-[80vh]' : undefined}
          >
            {/* Drag handle */}
            <MobileDrawer.Handle />

            <Show
              when={!showEmojiSearch()}
              fallback={
                <EmojiSearchView
                  onSelect={(emoji) => handleReaction(emoji)}
                  onBack={() => setShowEmojiSearch(false)}
                />
              }
            >
              {/* Emoji reaction row */}
              <Show when={hasReactAction()}>
                <div class="flex flex-row items-center justify-between px-3 pb-4 gap-1 shrink-0">
                  <For each={QUICK_REACTION_EMOJIS}>
                    {(emoji) => (
                      <button
                        type="button"
                        title={t('channelView.react', { emoji })}
                        aria-label={t('channelView.react', { emoji })}
                        class="size-12 flex items-center justify-center bg-edge rounded-full text-[28px]"
                        onClick={(event) => {
                          recordEmojiUsage(emoji);
                          handleReaction(emoji, event);
                        }}
                      >
                        {emoji}
                      </button>
                    )}
                  </For>
                  <button
                    type="button"
                    title={t('channelView.moreReactions')}
                    aria-label={t('channelView.moreReactions')}
                    class="size-12 bg-edge rounded-full flex items-center justify-center text-ink-muted"
                    onClick={() => setShowEmojiSearch(true)}
                  >
                    {renderIcon(SmileyIcon, 'size-[28px]')}
                  </button>
                </div>
              </Show>

              {/* Action sections scroll; the handle and reaction row stay pinned */}
              <MobileDrawer.ScrollBody>
                <MessageFeedbackDrawerRows onDone={() => drawerState.close()} />
                <For each={groupedActions()}>
                  {(group, index) => (
                    <MobileDrawer.Section
                      class={
                        index() > 0
                          ? 'mt-3 flex flex-col shrink-0'
                          : 'flex flex-col shrink-0'
                      }
                    >
                      <For each={group.items}>
                        {(action) => (
                          <Show
                            when={
                              action.id !== 'copy-link' &&
                              action.id !== 'copy-message-text'
                            }
                            fallback={
                              <CopyButton
                                as={MobileDrawer.Item}
                                data-message-action={action.id}
                                onClick={async (event) => {
                                  const msg = message();
                                  if (!msg || !action.onClick) return false;
                                  return action.onClick({
                                    message: msg,
                                    event,
                                    silent: true,
                                  });
                                }}
                                icon={
                                  <span class="size-5 flex items-center justify-center shrink-0">
                                    {renderIcon(action.icon)}
                                  </span>
                                }
                              >
                                {action.label}
                              </CopyButton>
                            }
                          >
                            <MobileDrawer.Item
                              type="button"
                              class={
                                action.destructive
                                  ? 'text-failure-ink'
                                  : undefined
                              }
                              data-message-action={action.id}
                              ref={(el) => {
                                const getTarget = action.getFocusTarget;
                                if (getTarget)
                                  focusInput(el, () => ({ getTarget }));
                              }}
                              onClick={(event) =>
                                handleAction(action.onClick, event)
                              }
                            >
                              <span class="size-5 flex items-center justify-center shrink-0">
                                {renderIcon(action.icon)}
                              </span>
                              {action.label}
                            </MobileDrawer.Item>
                          </Show>
                        )}
                      </For>
                    </MobileDrawer.Section>
                  )}
                </For>
              </MobileDrawer.ScrollBody>
            </Show>
          </MobileDrawer.Content>
        </MobileDrawer.Portal>
      </MobileDrawer>
    </AgentFeedbackScope>
  );
}
