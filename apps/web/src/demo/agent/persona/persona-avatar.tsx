// The agent's round picture: the first letter of its name (or the persona's
// own SVG) on the accent colour, with the AI marking beside names elsewhere.
import { cn } from '@ui';
import { Show } from 'solid-js';
import { usePersona } from './context';
import { avatarLetter } from './persona';

export function PersonaAvatar(props: { class?: string }) {
  const persona = usePersona();
  const avatar = () => persona().avatar;

  return (
    <span
      data-demo-persona-avatar={persona().id}
      aria-hidden="true"
      class={cn(
        'flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-button-accent-bg text-sm font-semibold text-button-accent-ink',
        props.class
      )}
    >
      <Show
        when={(() => {
          const current = avatar();
          return current.kind === 'svg' ? current.svg : undefined;
        })()}
        fallback={avatarLetter(persona())}
      >
        {(svg) => <span class="size-full" innerHTML={svg()} />}
      </Show>
    </span>
  );
}
