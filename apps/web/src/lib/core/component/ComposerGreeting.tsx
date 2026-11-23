import type { JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import FintaroIcon from '../../../../branding/fintaro-icon.svg';

/** The shared brand treatment for empty conversation greetings. */
export function ComposerGreeting(props: {
  as?: 'h1' | 'h2';
  /** Coding variant; the mark is the same for both. */
  wireframe?: boolean;
  children: JSX.Element;
}) {
  return (
    <Dynamic
      component={props.as ?? 'h2'}
      class="m-0 flex items-center justify-center gap-3 font-[Roboto_Slab_Variable] text-[28px] font-[315] light-mode:font-[390] leading-[1.2] tracking-[-0.025em] text-ink light-mode:text-ink/80"
    >
      <span class="grid size-9 shrink-0" aria-hidden="true">
        <FintaroIcon class="greeting-mark col-start-1 row-start-1 size-9 overflow-visible" />
      </span>
      <span class="min-w-0 text-balance">{props.children}</span>
    </Dynamic>
  );
}
