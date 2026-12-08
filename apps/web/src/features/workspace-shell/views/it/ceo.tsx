import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowUpIcon from '@icon/system/regular/arrow-up.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import { queryReadyGate } from '@queries/gate';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { cn } from '@ui/utils/classname';
import {
  type Accessor,
  createEffect,
  createSignal,
  For,
  on,
  Show,
} from 'solid-js';
import { AgentAvatar, Avatar } from '../../components/avatar';
import { VoiceButton } from '../../components/chat/voice-button';
import { PageHeader } from '../../components/page-header';
import {
  itCeoMessagesQueryOptions,
  itCeoPageQueryOptions,
  sendCeoMessageMutationOptions,
} from '../../queries/it/it';
import type { ItCeoMessage, ItCeoPage } from '../../queries/it/types';
import { ItPage, ItSendToSetup } from './it-page';
import { useItHandoff, useOpenItPage } from './open-page';

/** The IT talks to the CEO agent, who leads the digital team (`/it/ceo`). */
export function ItCeoView() {
  const query = useQuery(() => itCeoPageQueryOptions());
  const open = useOpenItPage();
  return (
    <ItPage query={query}>
      {(data) => (
        <Show
          when={data().firma}
          fallback={<ItSendToSetup onOpen={() => open('setup')} />}
        >
          <CeoChat page={data} />
        </Show>
      )}
    </ItPage>
  );
}

function suggestions() {
  return [
    t('workspaceIt.ceoSuggestWeek'),
    t('workspaceIt.ceoSuggestOffer'),
    t('workspaceIt.ceoSuggestPurchasing'),
    t('workspaceIt.ceoSuggestReport'),
  ];
}

function CeoChat(props: { page: Accessor<ItCeoPage> }) {
  const handoff = useItHandoff();
  const messages = useQuery(() => itCeoMessagesQueryOptions());
  const send = useMutation(() => sendCeoMessageMutationOptions());
  const [text, setText] = createSignal(handoff.frage ?? '');
  const [sending, setSending] = createSignal<string | null>(null);
  let end: HTMLDivElement | undefined;

  const ceoName = () =>
    props.page().ceoName ?? t('workspaceIt.ceoFallbackName');
  const list = (): ItCeoMessage[] =>
    queryReadyGate(messages) ? messages.data : [];
  const shown = (): ItCeoMessage[] => {
    const pending = sending();
    if (pending === null) return list();
    return [...list(), { id: 'tmp', von: 'mensch', text: pending, zeit: '' }];
  };

  // Scroll the history (its own scroll box) to the end as messages arrive.
  createEffect(
    on([() => shown().length, () => send.isPending], () => {
      const box = end?.parentElement;
      if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    })
  );

  const sendNow = async (message: string) => {
    try {
      await send.mutateAsync(message);
    } finally {
      setSending(null);
    }
  };

  const submit = (value: string) => {
    const message = value.trim();
    if (!message || send.isPending) return;
    setText('');
    setSending(message);
    fireAndForget(sendNow(message), 'workspace-it.ceo');
  };

  return (
    <>
      <PageHeader
        eyebrow={t('workspaceIt.eyebrowLevel2')}
        titel={props.page().ceoName ?? t('workspaceIt.ceoAgent')}
        text={t('workspaceIt.ceoIntro')}
      />
      <div class="px-4 pb-6 md:px-8">
        <div class="ws-card flex h-[calc(100dvh-11rem)] min-h-[480px] flex-col">
          <div class="flex-1 space-y-5 overflow-y-auto p-5 md:p-6">
            <Show when={shown().length === 0}>
              <div class="mx-auto max-w-md py-10 text-center">
                <div class="mx-auto w-fit">
                  <AgentAvatar size={56} />
                </div>
                <h2 class="mt-4 font-semibold">{ceoName()}</h2>
                <p class="mt-1 text-sm text-ws-muted">
                  {t('workspaceIt.ceoEmpty')}
                </p>
              </div>
            </Show>
            <For each={shown()}>
              {(n) => (
                <div
                  class={cn(
                    'ws-fade-up flex gap-3',
                    n.von === 'mensch' && 'flex-row-reverse'
                  )}
                >
                  <Show
                    when={n.von === 'ceo'}
                    fallback={
                      <Avatar
                        name={props.page().ich}
                        farbe={props.page().farbe}
                        size={34}
                      />
                    }
                  >
                    <AgentAvatar size={34} />
                  </Show>
                  <div
                    class={cn(
                      'max-w-[75%] rounded-[14px] px-4 py-2.5 text-sm',
                      n.von === 'mensch'
                        ? 'bg-ws-slate text-ws-on-slate'
                        : 'bg-ws-bg'
                    )}
                  >
                    <p class="whitespace-pre-wrap">{n.text}</p>
                    <Show when={n.aktionen && n.aktionen.length > 0}>
                      <ul class="mt-2 space-y-1 border-t border-ws-line pt-2">
                        <For each={n.aktionen}>
                          {(a) => (
                            <li class="flex items-center gap-1.5 text-xs text-ws-muted">
                              <Show
                                when={a.typ === 'freigabe'}
                                fallback={
                                  <CheckCircleIcon class="size-[13px] text-ws-ok" />
                                }
                              >
                                <ShieldCheckIcon class="size-[13px] text-ws-accent" />
                              </Show>
                              {a.text}
                            </li>
                          )}
                        </For>
                      </ul>
                    </Show>
                  </div>
                </div>
              )}
            </For>
            <Show when={send.isPending}>
              <div class="flex items-center gap-3 text-sm text-ws-muted">
                <AgentAvatar size={34} aktiv /> {t('workspaceIt.ceoThinking')}
              </div>
            </Show>
            <div ref={end} />
          </div>
          <div class="border-t border-ws-line p-4">
            <Show when={shown().length === 0}>
              <div class="mb-3 flex flex-wrap gap-2">
                <For each={suggestions()}>
                  {(s) => (
                    <button
                      type="button"
                      class="ws-pill ws-pill-muted hover:bg-ws-accent-soft hover:text-ws-accent-readable"
                      onClick={() => submit(s)}
                    >
                      {s}
                    </button>
                  )}
                </For>
              </div>
            </Show>
            <form
              class="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                submit(text());
              }}
            >
              <VoiceButton onText={submit} />
              <input
                class="ws-input"
                placeholder={t('workspaceIt.ceoPlaceholder', {
                  name: ceoName(),
                })}
                value={text()}
                onInput={(e) => setText(e.currentTarget.value)}
                aria-label={t('workspaceIt.message')}
              />
              <button
                type="submit"
                class="ws-btn ws-btn-primary !px-3"
                disabled={!text().trim() || send.isPending}
                aria-label={t('workspaceIt.send')}
              >
                <ArrowUpIcon class="size-[18px]" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
