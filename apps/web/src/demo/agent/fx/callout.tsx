// The callout: one short line beside the element the agent acts on, saying
// what it does there and why ("Copy the link to share it in the chat"). It
// looks like the app's own tooltip (`tooltipClasses`, a raised `Surface`),
// never covers its target (`calloutPlacement`) and takes no clicks.
import { Surface } from '@ui/components/Surface';
import { tooltipClasses } from '@ui/components/Tooltip';
import { Show } from 'solid-js';
import type { CalloutPlacement } from './geometry';

export function Callout(props: {
  /** The line, in the interface language; undefined shows nothing. */
  text: string | undefined;
  /** Where it goes; undefined until its size is known or while no side has room. */
  place: CalloutPlacement | undefined;
  ref: (element: HTMLElement) => void;
}) {
  return (
    <Show when={props.text}>
      {(text) => (
        <div
          ref={props.ref}
          data-demo-fx-callout={props.place?.side ?? ''}
          data-shown={props.place ? '' : undefined}
          class="demo-fx-callout pointer-events-none fixed top-0 left-0 max-w-[min(280px,calc(100vw-16px))]"
          style={{
            transform: props.place
              ? `translate3d(${props.place.left}px, ${props.place.top}px, 0)`
              : 'translate3d(-9999px, -9999px, 0)',
          }}
        >
          <Surface
            depth={3}
            class={tooltipClasses({
              class: 'justify-start text-left leading-snug text-ink',
            })}
          >
            {text()}
          </Surface>
        </div>
      )}
    </Show>
  );
}
