/**
 * The desktop's assistant: the brand's house AI (Kira, Fintaro) as a person
 * in Warmthunder's command bar, with its avatar, its name and the AI label,
 * and a card that offers the business process (`process.ts`). A step opens
 * the Macro screen where it happens in a live window; nothing here talks to
 * a model or the network. The persona is always shown as an AI.
 */
import { t } from '@app/lib/i18n';
import { For, onCleanup, onMount, Show } from 'solid-js';
import { type AgentPersona, avatarLetter } from '../../agent/persona/persona';
import { Icon } from './icons';
import type { WtProcessStep } from './process';

function Avatar(props: { persona: AgentPersona }) {
  return (
    <span
      class="wt-assistant-avatar"
      aria-hidden="true"
      data-wt-persona-avatar={props.persona.id}
    >
      <Show
        when={(() => {
          const avatar = props.persona.avatar;
          return avatar.kind === 'svg' ? avatar.svg : undefined;
        })()}
        fallback={avatarLetter(props.persona)}
      >
        {(svg) => <span class="wt-assistant-svg" innerHTML={svg()} />}
      </Show>
    </span>
  );
}

/** "Kira · KI": the name and the AI label, never one without the other. */
export function assistantLabel(persona: AgentPersona): string {
  return `${persona.name} · ${t('demo.fintaroAiLabel')}`;
}

/** The persona's chip in the command bar; opens and closes the card. */
export function AssistantChip(props: {
  persona: AgentPersona;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      class="wt-assistant-chip"
      data-wt-assistant-chip
      aria-expanded={props.open}
      aria-controls="wt-assistant-card"
      aria-label={t('demoVariants.wtAssistantOpen', {
        name: assistantLabel(props.persona),
      })}
      title={t('demoVariants.wtAssistantOpen', {
        name: assistantLabel(props.persona),
      })}
      onClick={() => props.onToggle()}
    >
      <Avatar persona={props.persona} />
      <span class="wt-assistant-name">{props.persona.name}</span>
      <span class="wt-assistant-ai">{t('demo.fintaroAiLabel')}</span>
    </button>
  );
}

/** The card above the command bar: who the assistant is and the process. */
export function AssistantCard(props: {
  persona: AgentPersona;
  steps: readonly WtProcessStep[];
  onStep: (step: WtProcessStep) => void;
  onClose: () => void;
}) {
  let card: HTMLDivElement | undefined;
  onMount(() => {
    card?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      props.onClose();
    };
    window.addEventListener('keydown', onKey, true);
    onCleanup(() => window.removeEventListener('keydown', onKey, true));
  });
  return (
    <div
      ref={card}
      id="wt-assistant-card"
      class="wt-assistant-card"
      role="dialog"
      aria-labelledby="wt-assistant-title"
      data-wt-assistant-card
    >
      <div class="wt-assistant-head">
        <Avatar persona={props.persona} />
        <div class="wt-assistant-who">
          <strong id="wt-assistant-title">
            {assistantLabel(props.persona)}
          </strong>
          <small>{t(props.persona.roleKey)}</small>
        </div>
        <button
          type="button"
          class="wt-icon-button wt-close"
          aria-label={t('demoVariants.wtAssistantClose')}
          onClick={() => props.onClose()}
        >
          <Icon name="close" />
        </button>
      </div>
      <p class="wt-assistant-intro">
        {t('demoVariants.wtAssistantIntro', { name: props.persona.name })}
      </p>
      <p class="wt-kicker">{t('demoVariants.wtProcessTitle')}</p>
      <ol class="wt-assistant-steps">
        <For each={props.steps}>
          {(step, index) => (
            <li>
              <button
                type="button"
                data-wt-process-step={step.id}
                onClick={() => props.onStep(step)}
              >
                <span class="wt-assistant-step-number">{index() + 1}</span>
                <span class="wt-assistant-step-text">
                  <strong>{t(step.labelKey)}</strong>
                  <small>{t(step.hintKey)}</small>
                </span>
                <Icon name="chevron" />
              </button>
            </li>
          )}
        </For>
      </ol>
    </div>
  );
}
