// A line of the figure's as text to read: its strong words stand out.
import { createMemo, For } from 'solid-js';
import { lineWords } from '../core/speech';

export function MarkedWords(props: { text: string }) {
  const words = createMemo(() => lineWords(props.text));
  return (
    <For each={words()}>
      {(word) => (
        <>
          <span data-strong={word.strong ? '' : undefined}>
            {word.text}
          </span>{' '}
        </>
      )}
    </For>
  );
}
