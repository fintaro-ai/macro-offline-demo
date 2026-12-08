/**
 * The desktop's assistant: the brand's house AI (Kira, Fintaro) as a persona
 * at the foot of Warmthunder's launcher, with its avatar, its name and the
 * AI label (`../kit/assistant.tsx`), and a card that offers the business
 * process (`process.ts`) as a checklist: the step in progress is marked and
 * the steps done are ticked (`../kit/process.ts`). A step opens or brings
 * forward the module's window (a tab in the tab layout) at its route, and
 * "Play the whole process" lays the steps out one after another. Nothing
 * here talks to a model or the network; the persona is always shown as an
 * AI.
 */
import { t } from '@app/lib/i18n';
import { For, onCleanup, onMount, Show } from 'solid-js';
import type { AgentPersona } from '../../agent/persona/persona';
import { assistantLabel, PersonaAvatar } from '../kit/assistant';
import { NO_PROGRESS, type ProcessProgress, stepState } from '../kit/process';
import { Icon } from './icons';
import type { WtProcessStep } from './process';

export { assistantLabel };

function Avatar(props: { persona: AgentPersona }) {
  return (
    <PersonaAvatar
      persona={props.persona}
      class="wt-assistant-avatar"
      svgClass="wt-assistant-svg"
    />
  );
}

/** The persona's chip at the foot of the launcher; opens and closes the card. */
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

/** The card beside the launcher's foot: who the assistant is and the process. */
export function AssistantCard(props: {
  persona: AgentPersona;
  steps: readonly WtProcessStep[];
  /** How far the process has come; nothing done when left out. */
  progress?: ProcessProgress;
  /** Set while the play-through runs. */
  playing?: boolean;
  onStep: (step: WtProcessStep) => void;
  /** Plays the whole process, or stops it while it runs. */
  onPlay?: () => void;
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
  const progress = () => props.progress ?? NO_PROGRESS;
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
          {(step, index) => {
            const state = () => stepState(progress(), step.id);
            return (
              <li data-state={state()}>
                <button
                  type="button"
                  data-wt-process-step={step.id}
                  aria-current={state() === 'current' ? 'step' : undefined}
                  onClick={() => props.onStep(step)}
                >
                  <span class="wt-assistant-step-number">
                    <Show when={state() === 'done'} fallback={index() + 1}>
                      <Icon name="check" />
                    </Show>
                  </span>
                  <span class="wt-assistant-step-text">
                    <strong>
                      {t(step.labelKey)}
                      <Show when={state() !== 'todo'}>
                        <span class="wt-assistant-step-state">
                          {state() === 'done'
                            ? t('demoVariants.wtProcessDone')
                            : t('demoVariants.wtProcessNow')}
                        </span>
                      </Show>
                    </strong>
                    <small>{t(step.hintKey)}</small>
                  </span>
                  <Icon name="chevron" />
                </button>
              </li>
            );
          }}
        </For>
      </ol>
      <Show when={props.onPlay && props.steps.length > 1}>
        <button
          type="button"
          class="wt-button wt-assistant-play"
          data-wt-process-play
          aria-pressed={props.playing === true}
          onClick={() => props.onPlay?.()}
        >
          <Icon name={props.playing ? 'close' : 'arrow'} />
          {props.playing
            ? t('demoVariants.wtProcessStop')
            : t('demoVariants.wtProcessPlay')}
        </button>
      </Show>
    </div>
  );
}
