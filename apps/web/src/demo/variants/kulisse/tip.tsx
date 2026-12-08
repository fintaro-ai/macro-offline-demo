/**
 * The one hover label of the page: a strip card's full title and route, or a
 * dock entry's name and number. Drawn once, fixed, outside every scroll box,
 * so no strip or dock clips it.
 */
import { Show } from 'solid-js';

/** What a pointer rests on, and where. */
export type TipInfo = {
  text: string;
  /** A second, smaller line: a route, or the Alt number. */
  hint?: string;
  /** The target's box in the page's pixels. */
  box: { left: number; top: number; width: number; height: number };
  /** Beside the target (strip cards) or above it (dock entries). */
  side: 'right' | 'top';
};

/** The gap between a target and its label. */
const TIP_GAP = 10;

export function tipFor(
  element: Element,
  text: string,
  side: TipInfo['side'],
  hint?: string
): TipInfo {
  const box = element.getBoundingClientRect();
  return {
    text,
    hint,
    side,
    box: {
      left: box.left,
      top: box.top,
      width: box.width,
      height: box.height,
    },
  };
}

export function Tip(props: { tip: TipInfo | undefined }) {
  return (
    <Show when={props.tip}>
      {(tip) => (
        <div
          class="ku-tip"
          role="tooltip"
          data-side={tip().side}
          style={
            tip().side === 'right'
              ? {
                  left: `${tip().box.left + tip().box.width + TIP_GAP}px`,
                  top: `${tip().box.top + tip().box.height / 2}px`,
                }
              : {
                  left: `${tip().box.left + tip().box.width / 2}px`,
                  top: `${tip().box.top - TIP_GAP}px`,
                }
          }
        >
          <span class="ku-tip-text">{tip().text}</span>
          <Show when={tip().hint}>
            <span class="ku-tip-hint">{tip().hint}</span>
          </Show>
        </div>
      )}
    </Show>
  );
}
