/**
 * What "Build step by step" (`reveal`) has shown so far. Parts start hidden
 * and stay shown once revealed, for this page; the layer writes the list to
 * the document root (`data-demo-focus-revealed="rail header"`), where the
 * demo CSS reads it, so a part the app mounts again keeps its state.
 */
import { REVEAL_PARTS, type RevealPart } from './regions';

export type RevealBook = {
  /** Shows `part`; true when it was hidden until now. */
  reveal: (part: RevealPart) => boolean;
  /** Shows every part (the tour ended, Escape); true when any was hidden. */
  revealAll: () => boolean;
  isRevealed: (part: RevealPart) => boolean;
  /** Every part shown so far, in a fixed order. */
  revealed: () => RevealPart[];
  hidden: () => RevealPart[];
  /** Hides every part again (a new start in this mode). */
  reset: () => void;
  /** The root attribute's value: the shown parts, space-separated. */
  token: () => string;
};

export function createRevealBook(
  initial: readonly RevealPart[] = []
): RevealBook {
  const shown = new Set<RevealPart>(initial);
  const revealed = () => REVEAL_PARTS.filter((part) => shown.has(part));
  return {
    reveal: (part) => {
      if (shown.has(part)) return false;
      shown.add(part);
      return true;
    },
    revealAll: () => {
      const before = shown.size;
      for (const part of REVEAL_PARTS) shown.add(part);
      return shown.size !== before;
    },
    isRevealed: (part) => shown.has(part),
    revealed,
    hidden: () => REVEAL_PARTS.filter((part) => !shown.has(part)),
    reset: () => shown.clear(),
    token: () => revealed().join(' '),
  };
}
