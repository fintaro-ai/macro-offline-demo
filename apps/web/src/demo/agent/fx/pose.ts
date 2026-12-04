/**
 * What the agent's cursor is doing, as one word: its shape follows it
 * (`ui/agent.css`), so a state reads from the pointer itself and not only
 * from where it is.
 */

export type CursorPose =
  /** At rest: it breathes and drifts a little, never frozen. */
  | 'idle'
  | 'moving'
  /** On a target it is about to press. */
  | 'hover'
  /** Down: between press and release. */
  | 'press'
  | 'drag'
  | 'typing'
  | 'thinking'
  /** The app is loading what it needs next. */
  | 'waiting'
  /** The run ended well. */
  | 'done';

export type PoseSigns = {
  moving: boolean;
  pressing: boolean;
  dragging: boolean;
  typing: boolean;
  thinking: boolean;
  waiting: boolean;
  /** It rests on something it is about to press. */
  aiming: boolean;
  done: boolean;
};

/**
 * The one pose that shows when several signs hold: what the hand does wins
 * over what the agent waits for, and that over where the cursor happens to be.
 */
export function poseOf(signs: PoseSigns): CursorPose {
  if (signs.pressing) return 'press';
  if (signs.dragging) return 'drag';
  if (signs.typing) return 'typing';
  if (signs.thinking) return 'thinking';
  if (signs.waiting) return 'waiting';
  if (signs.moving) return 'moving';
  if (signs.aiming) return 'hover';
  if (signs.done) return 'done';
  return 'idle';
}
