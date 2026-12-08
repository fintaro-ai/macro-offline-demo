/**
 * A UI kit's assistant, the parts every kit shows the same way: the
 * persona's avatar (its own SVG, else its letter) and its name with the AI
 * label, never one without the other. The persona is the brand's house AI
 * (`brand.ts`): an AI, never a person. A kit draws its chip and card around
 * these with its own classes; nothing here talks to a model or the network.
 */
import { t } from '@app/lib/i18n';
import { Show } from 'solid-js';
import { type AgentPersona, avatarLetter } from '../../agent/persona/persona';

/** "Kira · AI": the name and the AI label, never one without the other. */
export function assistantLabel(persona: AgentPersona): string {
  return `${persona.name} · ${t('demo.fintaroAiLabel')}`;
}

/** The persona's avatar, decorative (its name is beside it). */
export function PersonaAvatar(props: {
  persona: AgentPersona;
  class: string;
  /** The class of the SVG's box, when the persona has one. */
  svgClass: string;
}) {
  return (
    <span
      class={props.class}
      aria-hidden="true"
      data-kit-persona-avatar={props.persona.id}
    >
      <Show
        when={(() => {
          const avatar = props.persona.avatar;
          return avatar.kind === 'svg' ? avatar.svg : undefined;
        })()}
        fallback={avatarLetter(props.persona)}
      >
        {(svg) => <span class={props.svgClass} innerHTML={svg()} />}
      </Show>
    </span>
  );
}
