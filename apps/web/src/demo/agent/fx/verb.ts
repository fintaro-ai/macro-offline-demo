/**
 * The one word beside the spotlight that says what the agent does with the
 * element: it points at it, clicks or taps it, opens it, types into it or
 * drags it.
 */

export type FxVerb =
  | 'point'
  | 'click'
  | 'tap'
  | 'open'
  | 'type'
  | 'write'
  | 'drag';

/** What the element is, as far as the verb depends on it. */
export type ElementTraits = {
  /** Pressing it goes somewhere or opens a menu, a dialog or a section. */
  opens: boolean;
};

export type VerbSituation = {
  typing: boolean;
  dragging: boolean;
  intent: 'point' | 'press';
  /** A phone or tablet: a finger taps and writes. */
  touch: boolean;
};

export function verbFor(
  situation: VerbSituation,
  traits: ElementTraits
): FxVerb {
  if (situation.dragging) return 'drag';
  if (situation.typing) return situation.touch ? 'write' : 'type';
  if (situation.intent === 'point') return 'point';
  if (traits.opens) return 'open';
  return situation.touch ? 'tap' : 'click';
}

const OPENERS = [
  'a[href]',
  '[role="link"]',
  '[aria-haspopup]:not([aria-haspopup="false"])',
  '[aria-expanded="false"]',
].join(', ');

export function traitsOf(element: Element | undefined): ElementTraits {
  return { opens: element?.closest(OPENERS) != null };
}
