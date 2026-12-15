import { t } from '@app/lib/i18n';
import { UserIcon } from '@core/component/UserIcon';
import { useUserId } from '@core/context/user';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowUpIcon from '@icon/system/regular/arrow-up.svg';
import FilePlusIcon from '@icon/system/regular/file-plus.svg';
import FileTextIcon from '@icon/system/regular/file-text.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { createEffect, createSignal, For, on, Show } from 'solid-js';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import {
  askAssistantMutationOptions,
  assistantChatQueryOptions,
  chatPageQueryOptions,
  clearAssistantMutationOptions,
} from '../../queries/chat/chat';
import type {
  AssistantMessage,
  AssistantSource,
} from '../../queries/chat/types';
import { AgentAvatar } from '../avatar';
import { scrollToEnd } from './scroll';
import { VoiceButton } from './voice-button';

/**
 * Example questions on an empty conversation (the original's demo data): the
 * chip shows the question in the interface language and sends the German
 * one, which the brain's notes are written in. Only the ones whose answer
 * the viewer may read show (the page's `beispiele`).
 */
const EXAMPLES = [
  {
    id: 'angebot',
    label: 'workspaceChat.exampleOffer',
    ask: 'Was ist beim Polarwerk-Angebot offen?',
  },
  {
    id: 'projekt',
    label: 'workspaceChat.exampleProject',
    ask: 'Wie ist der Stand bei Projekt Nordlicht?',
  },
  {
    id: 'nachlass',
    label: 'workspaceChat.exampleDiscount',
    ask: 'Wer darf Nachlässe über 5 % freigeben?',
  },
  {
    id: 'urlaub',
    label: 'workspaceChat.exampleHoliday',
    ask: 'Wann ist Betriebsurlaub?',
  },
] as const;

/**
 * The conversation with the assistant (the original's `Chat`, frameless):
 * answers only from what the viewer may see in the brain, always with their
 * sources; „Merk dir …“ suggests new knowledge for approval.
 */
export function AssistantChat(props: {
  onOpenSource?: (source: AssistantSource) => void;
}) {
  const userId = useUserId();
  const openPage = useOpenWorkspacePage();
  const history = useQuery(() => assistantChatQueryOptions());
  const page = useQuery(() => chatPageQueryOptions());
  const examples = () => {
    if (!queryReadyGate(page)) return [];
    const allowed = page.data.beispiele;
    return EXAMPLES.filter((example) => allowed.includes(example.id));
  };
  const ask = useMutation(() => askAssistantMutationOptions());
  const clear = useMutation(() => clearAssistantMutationOptions());
  const [text, setText] = createSignal('');
  /** The question on its way, shown until the answer arrives. */
  const [asking, setAsking] = createSignal<string>();
  let end: HTMLDivElement | undefined;

  const messages = (): AssistantMessage[] =>
    queryReadyGate(history) ? history.data : [];
  const running = () => asking() !== undefined;
  const shown = (): AssistantMessage[] => {
    const question = asking();
    if (question === undefined) return messages();
    return [
      ...messages(),
      {
        id: 'pending',
        von: 'ich',
        text: question,
        zeit: new Date().toISOString(),
      },
    ];
  };

  const send = async (question: string) => {
    if (!question.trim() || running()) return;
    setText('');
    setAsking(question);
    try {
      await ask.mutateAsync(question);
    } catch {
      setText(question);
    } finally {
      setAsking(undefined);
    }
  };
  const start = (question: string) =>
    fireAndForget(send(question), 'workspace-chat');

  // The conversation scrolls to its end as it grows (an empty one stays at
  // the top, or the greeting is cut off on a phone).
  createEffect(
    on(
      () => shown().length + (running() ? 1 : 0),
      (count, previous) => {
        if (count > 0) scrollToEnd(end, previous !== undefined);
      }
    )
  );

  const openApprovals = () => openPage('brain-approvals');

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="flex-1 space-y-5 overflow-y-auto p-5 md:p-6">
        <Show when={shown().length === 0 && !history.isPending}>
          <div class="mx-auto max-w-lg py-2 text-center md:py-8">
            <div class="mx-auto w-fit">
              <AgentAvatar size={56} />
            </div>
            <h2 class="mt-4 font-semibold">
              {t('workspaceChat.assistantEmptyTitle')}
            </h2>
            <p class="mt-1 text-sm text-ws-muted">
              {t('workspaceChat.assistantEmptyText')}
            </p>
            <div class="mt-5 flex flex-wrap justify-center gap-2">
              <For each={examples()}>
                {(example) => (
                  <button
                    type="button"
                    class="ws-pill ws-pill-muted hover:bg-ws-accent-soft hover:text-ws-accent-readable"
                    onClick={() => start(example.ask)}
                  >
                    {t(example.label)}
                  </button>
                )}
              </For>
              <button
                type="button"
                class="ws-pill hover:opacity-80"
                onClick={() => setText(t('workspaceChat.rememberPrefix'))}
              >
                <FilePlusIcon class="size-3" />
                {t('workspaceChat.remember')}
              </button>
            </div>
          </div>
        </Show>
        <For each={shown()}>
          {(message) => (
            <div
              class="ws-fade-up flex gap-3"
              classList={{ 'flex-row-reverse': message.von === 'ich' }}
            >
              <Show
                when={message.von === 'assistent'}
                fallback={
                  <div class="relative size-[34px] shrink-0">
                    <UserIcon
                      id={userId() ?? ''}
                      size="fill"
                      suppressClick
                      showTooltip={false}
                    />
                  </div>
                }
              >
                <AgentAvatar size={34} />
              </Show>
              <div
                class="max-w-[78%] rounded-[14px] px-4 py-2.5 text-sm"
                classList={{
                  'bg-ws-slate text-ws-on-slate': message.von === 'ich',
                  'bg-ws-bg': message.von !== 'ich',
                }}
              >
                <p class="whitespace-pre-wrap leading-relaxed">
                  {message.text}
                </p>
                <Show when={message.quellen?.length}>
                  <div class="mt-3 flex flex-wrap gap-1.5 border-t border-ws-line pt-2.5">
                    <For each={message.quellen}>
                      {(source) => (
                        <button
                          type="button"
                          onClick={() => props.onOpenSource?.(source)}
                          class="flex items-center gap-1.5 rounded-lg border border-ws-line bg-ws-card px-2 py-1 text-left text-xs hover:border-ws-accent"
                          title={t('workspaceChat.sourceMeta', {
                            author: source.autor,
                            updated: source.aktualisiert,
                          })}
                        >
                          <FileTextIcon class="size-3 shrink-0 text-ws-accent" />
                          <span>
                            {source.titel}
                            <span class="block text-[10px] text-ws-muted">
                              {t('workspaceChat.sourceMeta', {
                                author: source.autor,
                                updated: source.aktualisiert,
                              })}
                            </span>
                          </span>
                        </button>
                      )}
                    </For>
                  </div>
                </Show>
                <Show when={message.vorschlag}>
                  {(suggestion) => (
                    <button
                      type="button"
                      onClick={openApprovals}
                      class="mt-3 flex w-full items-center gap-2 rounded-lg border border-ws-accent/50 bg-ws-card px-3 py-2 text-left text-xs hover:border-ws-accent"
                    >
                      <ShieldCheckIcon class="size-3.5 text-ws-accent" />
                      <span class="flex-1">
                        {t('workspaceChat.suggestionWaiting', {
                          title: suggestion().titel,
                          count: suggestion().sichtbar,
                        })}
                      </span>
                    </button>
                  )}
                </Show>
              </div>
            </div>
          )}
        </For>
        <Show when={running()}>
          <div class="flex items-center gap-3 text-sm text-ws-muted">
            <AgentAvatar size={34} aktiv />
            {t('workspaceChat.searching')}
          </div>
        </Show>
        <div ref={end} />
      </div>
      <div class="border-t border-ws-line p-4">
        <form
          class="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            start(text());
          }}
        >
          <VoiceButton onText={start} />
          <input
            class="ws-input"
            placeholder={t('workspaceChat.askPlaceholder')}
            value={text()}
            onInput={(event) => setText(event.currentTarget.value)}
            aria-label={t('workspaceChat.askLabel')}
          />
          <button
            type="submit"
            class="ws-btn ws-btn-primary !px-3"
            disabled={!text().trim() || running()}
            aria-label={t('workspaceChat.send')}
          >
            <ArrowUpIcon class="size-[18px]" />
          </button>
          <Show when={messages().length > 0}>
            <button
              type="button"
              class="ws-btn ws-btn-ghost !px-2.5"
              onClick={() => clear.mutate()}
              title={t('workspaceChat.clear')}
              aria-label={t('workspaceChat.clear')}
            >
              <TrashIcon class="size-4" />
            </button>
          </Show>
        </form>
      </div>
    </div>
  );
}
