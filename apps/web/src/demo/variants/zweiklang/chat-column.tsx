/**
 * Zweiklang's left column: the chat list with its search and New chat
 * button, the open conversation as a transcript (the user's messages, the
 * assistant's answers with their step rows collapsed) and the prompt box at
 * the bottom. The assistant is the brand's house AI, always labelled an AI.
 * The conversation is demo-scripted: answers come from the rule table in
 * `chat.ts` over Macro's real counts, nothing calls a model or the network.
 */
import { t } from '@app/lib/i18n';
import {
  createEffect,
  createSignal,
  For,
  Match,
  on,
  onCleanup,
  Show,
  Switch,
} from 'solid-js';
import type { AgentPersona } from '../../agent/persona/persona';
import { assistantLabel, PersonaAvatar } from '../kit/assistant';
import { entryLabel } from './catalog';
import {
  type AssistantMessage,
  type Chat,
  lastAsk,
  type Message,
  REPLY_KEYS,
  type Step,
  seedOf,
  type UserMessage,
} from './chat';
import { Glyph } from './icons';

/** The chips under the transcript: what a click sends as the person's message. */
const CHIPS = [
  'demoVariants.zweiklangChipToday',
  'demoVariants.zweiklangChipTasks',
  'demoVariants.zweiklangChipMail',
  'demoVariants.zweiklangChipCalendar',
  'demoVariants.zweiklangChipNotes',
] as const;

/** The longest prompt the box takes. */
export const PROMPT_MAX = 2000;

export type ChatListProps = {
  chats: Chat[];
  active: string;
  query: string;
  onQuery: (query: string) => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
};

export function ChatList(props: ChatListProps) {
  return (
    <section class="zk-chats" aria-label={t('demoVariants.zweiklangChats')}>
      <div class="zk-chats-bar">
        <label class="zk-search">
          <Glyph name="search" />
          <input
            type="search"
            class="zk-search-input"
            value={props.query}
            placeholder={t('demoVariants.zweiklangSearchChats')}
            aria-label={t('demoVariants.zweiklangSearchChats')}
            onInput={(event) => props.onQuery(event.currentTarget.value)}
          />
        </label>
        <button
          type="button"
          class="zk-icon-button"
          data-zk-new-chat=""
          aria-label={t('demoVariants.zweiklangNewChat')}
          title={t('demoVariants.zweiklangNewChat')}
          onClick={() => props.onNew()}
        >
          <Glyph name="plus" />
        </button>
      </div>
      <ul class="zk-chat-list">
        <For
          each={props.chats}
          fallback={
            <li class="zk-muted zk-chat-empty">
              {t('demoVariants.zweiklangNoChats')}
            </li>
          }
        >
          {(chat) => (
            <li
              class="zk-chat-item"
              data-active={props.active === chat.id ? '' : undefined}
            >
              <button
                type="button"
                class="zk-chat-row"
                data-chat={chat.id}
                aria-current={props.active === chat.id ? 'true' : undefined}
                onClick={() => props.onSelect(chat.id)}
              >
                <span class="zk-chat-title">{chatTitle(chat)}</span>
              </button>
              <button
                type="button"
                class="zk-chat-delete"
                aria-label={t('demoVariants.zweiklangDeleteChat', {
                  title: chatTitle(chat),
                })}
                title={t('demoVariants.zweiklangDeleteChat', {
                  title: chatTitle(chat),
                })}
                onClick={() => props.onDelete(chat.id)}
              >
                <Glyph name="trash" />
              </button>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}

function stepText(step: Step): string {
  if (step.kind === 'tasks')
    return t('demoVariants.zweiklangStepTasks', { n: step.n ?? 0 });
  if (step.kind === 'mail')
    return t('demoVariants.zweiklangStepMail', { n: step.n ?? 0 });
  if (step.kind === 'agenda')
    return t('demoVariants.zweiklangStepAgenda', { n: step.n ?? 0 });
  if (step.kind === 'notes') return t('demoVariants.zweiklangStepNotes');
  return t('demoVariants.zweiklangStepOpen', {
    view: step.view ? entryLabel(step.view) : '',
  });
}

type AssistantTurnProps = {
  message: AssistantMessage;
  persona: AgentPersona;
  onShow: (id: string) => void;
};

function AssistantTurn(props: AssistantTurnProps) {
  const text = () =>
    t(REPLY_KEYS[props.message.reply], {
      name: props.persona.name,
      tasks: props.message.counts.tasks,
      mail: props.message.counts.mail,
      events: props.message.counts.events,
    });
  return (
    <li class="zk-turn zk-turn-assistant" data-reply={props.message.reply}>
      <div class="zk-turn-head">
        <PersonaAvatar
          persona={props.persona}
          class="zk-avatar"
          svgClass="zk-avatar-svg"
        />
        <span class="zk-turn-name">{assistantLabel(props.persona)}</span>
      </div>
      <p class="zk-bubble">{text()}</p>
      <Show when={props.message.steps.length > 0}>
        <details class="zk-steps">
          <summary>
            {t('demoVariants.zweiklangSteps', {
              count: props.message.steps.length,
            })}
          </summary>
          <ul class="zk-step-list">
            <For each={props.message.steps}>
              {(step) => (
                <li class="zk-step">
                  <Glyph name="step" />
                  <span>{stepText(step)}</span>
                </li>
              )}
            </For>
          </ul>
        </details>
      </Show>
      <Show when={props.message.opened}>
        {(opened) => (
          <button
            type="button"
            class="zk-opened"
            onClick={() => props.onShow(opened())}
          >
            <Glyph name="frame" />
            <span>
              {t('demoVariants.zweiklangShowView', {
                view: entryLabel(opened()),
              })}
            </span>
          </button>
        )}
      </Show>
    </li>
  );
}

/** What the person said: a scripted question in the interface language. */
function userText(message: UserMessage): string {
  return message.textKey ? t(message.textKey) : message.text;
}

export type TranscriptProps = {
  messages: Message[];
  persona: AgentPersona;
  thinking: boolean;
  /** Shows the tab an answer opened. */
  onShow: (id: string) => void;
};

export function Transcript(props: TranscriptProps) {
  let scroller: HTMLDivElement | undefined;
  // New turns scroll into view: the DOM is the outside system here.
  createEffect(
    on(
      () => [props.messages.length, props.thinking] as const,
      () => {
        if (scroller) scroller.scrollTop = scroller.scrollHeight;
      }
    )
  );
  return (
    <div
      ref={scroller}
      class="zk-transcript"
      role="log"
      aria-live="polite"
      aria-label={t('demoVariants.zweiklangTranscript', {
        name: props.persona.name,
      })}
      tabIndex={0}
    >
      <ol class="zk-turns">
        <For each={props.messages}>
          {(message) => (
            <Switch>
              <Match when={message.role === 'user' ? message : undefined}>
                {(user) => (
                  <li class="zk-turn zk-turn-user">
                    <div class="zk-turn-head">
                      <span class="zk-turn-name">
                        {t('demoVariants.zweiklangYou')}
                      </span>
                    </div>
                    <p class="zk-bubble">{userText(user())}</p>
                  </li>
                )}
              </Match>
              <Match when={message.role === 'assistant' ? message : undefined}>
                {(assistant) => (
                  <AssistantTurn
                    message={assistant()}
                    persona={props.persona}
                    onShow={props.onShow}
                  />
                )}
              </Match>
            </Switch>
          )}
        </For>
        <Show when={props.thinking}>
          <li class="zk-turn zk-turn-assistant" role="status">
            <div class="zk-turn-head">
              <PersonaAvatar
                persona={props.persona}
                class="zk-avatar"
                svgClass="zk-avatar-svg"
              />
              <span class="zk-turn-name">{assistantLabel(props.persona)}</span>
            </div>
            <p class="zk-bubble zk-thinking">
              {t('demoVariants.zweiklangThinking', {
                name: props.persona.name,
              })}
              <span class="zk-dots" aria-hidden="true" />
            </p>
          </li>
        </Show>
      </ol>
    </div>
  );
}

export type PromptProps = {
  persona: AgentPersona;
  disabled: boolean;
  /** Whether the message went; the draft stays when it did not. */
  onSend: (text: string) => boolean;
};

/** The prompt box: multiline text, suggestion chips, attach, send, model chip. */
export function Prompt(props: PromptProps) {
  let field: HTMLTextAreaElement | undefined;
  const [draft, setDraft] = createSignal('');
  const [note, setNote] = createSignal(false);
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(noteTimer));

  const grow = () => {
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 168)}px`;
  };
  const send = (text: string) => {
    const clean = text.trim();
    if (!clean || props.disabled) return;
    if (!props.onSend(clean.slice(0, PROMPT_MAX))) return;
    setDraft('');
    setNote(false);
    queueMicrotask(grow);
  };
  const attach = () => {
    setNote(true);
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => setNote(false), 4000);
  };

  return (
    <form
      class="zk-prompt"
      onSubmit={(event) => {
        event.preventDefault();
        send(draft());
      }}
    >
      <div
        class="zk-chips"
        role="group"
        aria-label={t('demoVariants.zweiklangSuggestions')}
      >
        <For each={CHIPS}>
          {(key) => (
            <button
              type="button"
              class="zk-chip"
              disabled={props.disabled}
              onClick={() => send(t(key))}
            >
              {t(key)}
            </button>
          )}
        </For>
      </div>
      <div class="zk-prompt-box">
        <textarea
          ref={field}
          class="zk-prompt-field"
          rows={1}
          value={draft()}
          maxLength={PROMPT_MAX}
          aria-label={t('demoVariants.zweiklangPromptLabel', {
            name: props.persona.name,
          })}
          placeholder={t('demoVariants.zweiklangPromptPlaceholder')}
          onInput={(event) => {
            setDraft(event.currentTarget.value);
            grow();
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.isComposing)
              return;
            event.preventDefault();
            send(draft());
          }}
        />
        <div class="zk-prompt-bar">
          <button
            type="button"
            class="zk-icon-button"
            aria-label={t('demoVariants.zweiklangAttach')}
            title={t('demoVariants.zweiklangAttach')}
            onClick={attach}
          >
            <Glyph name="attach" />
          </button>
          <span class="zk-model">{t('demoVariants.zweiklangModel')}</span>
          <button
            type="submit"
            class="zk-send"
            aria-label={t('demoVariants.zweiklangSend')}
            title={t('demoVariants.zweiklangSend')}
            disabled={draft().trim().length === 0 || props.disabled}
          >
            <Glyph name="send" />
          </button>
        </div>
      </div>
      <p class="zk-prompt-hint" role="status">
        {note()
          ? t('demoVariants.zweiklangAttachNote')
          : t('demoVariants.zweiklangPromptHint')}
      </p>
    </form>
  );
}

/** A chat's title as the list shows it. */
export function chatTitle(chat: Chat): string {
  if (chat.title) return chat.title;
  const seed = seedOf(chat.seed);
  return seed ? t(seed.titleKey) : t('demoVariants.zweiklangNewChat');
}

/** The words a chat is searched by: its title and what was last asked. */
export function chatSearchText(chat: Chat): { title: string; ask: string } {
  return { title: chatTitle(chat), ask: lastAsk(chat, (key) => t(key)) };
}
