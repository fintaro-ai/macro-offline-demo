// Words of the agent that stream in briskly instead of popping in after a
// pause. The whole text holds its place from the start, so nothing around it
// moves while it fills, and it is there at once for screen readers and
// without motion.
import { cn } from '@ui';
import { createEffect, createSignal, on, onCleanup } from 'solid-js';
import { prefersReducedMotion } from '../runtime/stage';

/** About 240 characters a second: a sentence is there in a third of one. */
const CHARACTERS_PER_FRAME = 4;

export function StreamedText(props: { text: string; class?: string }) {
  const [shown, setShown] = createSignal(0);

  createEffect(
    on(
      () => props.text,
      (text) => {
        if (prefersReducedMotion()) {
          setShown(text.length);
          return;
        }

        let count = 0;
        let frame = 0;
        const more = () => {
          count = Math.min(count + CHARACTERS_PER_FRAME, text.length);
          setShown(count);
          if (count < text.length) frame = requestAnimationFrame(more);
        };
        setShown(0);
        frame = requestAnimationFrame(more);
        onCleanup(() => cancelAnimationFrame(frame));
      }
    )
  );

  return (
    <span class={cn('relative block', props.class)}>
      <span class="opacity-0">{props.text}</span>
      <span aria-hidden="true" class="absolute inset-0">
        {props.text.slice(0, shown())}
      </span>
    </span>
  );
}
