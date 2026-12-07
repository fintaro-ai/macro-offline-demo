/**
 * What a highlight marks of the element the agent works on: the smallest
 * part of it that means something. The control a press lands on inside a
 * large target, the paragraph the caret types into, the selected text, the
 * text itself rather than the wide block that holds it. Reads the page;
 * `geometry.ts` caps what is still too large (`focusMark`).
 */
import { AGENT_UI_ATTRIBUTE, aimPoint } from '../runtime/targets';
import { type Box, oversized, type Size } from './geometry';

/** Something whose box is read every frame: an element or a range of text. */
export type Measured = Element | Range;

/** What a press reaches and a person would name: a control, a field, a row. */
const MEANINGFUL = [
  'button',
  'a[href]',
  'input',
  'textarea',
  'select',
  'summary',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="radio"]',
  '[role="textbox"]',
  '[role="combobox"]',
  '[role="gridcell"]',
  '[role="cell"]',
  '[role="row"]',
  '[role="listitem"]',
  'li',
  'tr',
  'td',
  'th',
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
].join(', ');

/** What only holds text: a range over its text is the tight box. */
const NOT_TEXT_ONLY = [
  'div',
  'p',
  'ul',
  'ol',
  'li',
  'table',
  'tr',
  'section',
  'article',
  'header',
  'footer',
  'nav',
  'img',
  'svg',
  'video',
  'canvas',
  'iframe',
  'button',
  'input',
  'textarea',
  'select',
  '[role]',
  '[contenteditable]',
].join(', ');

/** The blocks a caret types into inside an editor. */
const TEXT_BLOCKS = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, td, th';

/** The box of what is measured; undefined once it is gone or empty. */
export function measuredBox(measured: Measured | undefined): Box | undefined {
  if (!measured) return undefined;
  const connected =
    measured instanceof Range
      ? measured.startContainer.isConnected
      : measured.isConnected;
  if (!connected) return undefined;
  const rect = measured.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return undefined;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function boxOf(element: Element): Box | undefined {
  return measuredBox(element);
}

function isControl(element: Element): boolean {
  return (
    element.matches(MEANINGFUL) &&
    !element.matches('p, li, tr, td, th, h1, h2, h3, h4, h5, h6')
  );
}

/**
 * The element's text, as a range, when the element holds nothing but text
 * and inline marks and the text takes less room than the element: a line
 * in a wide block marks the line, not the block.
 */
function textRange(element: Element): Range | undefined {
  if (isControl(element)) return undefined;
  if (!element.textContent?.trim()) return undefined;
  if (element.querySelector(NOT_TEXT_ONLY)) return undefined;

  const range = document.createRange();
  range.selectNodeContents(element);
  const text = range.getBoundingClientRect();
  const own = element.getBoundingClientRect();
  if (text.width === 0 || text.height === 0) return undefined;
  const smaller = text.width * text.height < own.width * own.height * 0.9;
  return smaller ? range : undefined;
}

/** The element, or its text when that is tighter. */
function tightest(element: Element): Measured {
  return textRange(element) ?? element;
}

/**
 * The smallest meaningful element a press on a large `element` reaches: the
 * one under its aim point, or the nearest of its ancestors inside `element`
 * that a person would name and that is small enough to mark.
 */
function pressedPart(element: Element, viewport: Size): Element | undefined {
  const { x, y } = aimPoint(element);
  const hit = document
    .elementsFromPoint(x, y)
    .find((entry) => !entry.closest(`[${AGENT_UI_ATTRIBUTE}]`));
  if (!hit || hit === element || !element.contains(hit)) return undefined;

  let part: Element | null = hit;
  while (part && part !== element) {
    const box = boxOf(part);
    if (box && part.matches(MEANINGFUL) && !oversized(box, viewport)) {
      return part;
    }
    part = part.parentElement;
  }
  return undefined;
}

/**
 * What the spotlight marks while the agent points at or presses `element`.
 * A small element is marked whole (or its text, when that is tighter). A
 * large one a press goes into is narrowed to the part the press reaches; a
 * large one the agent only points at stays as it is, and `focusMark` puts a
 * ring at the cursor in its place.
 */
export function tightTarget(
  element: Element,
  intent: 'point' | 'press',
  viewport: Size
): Measured {
  const box = boxOf(element);
  if (!box) return element;
  if (!oversized(box, viewport)) return tightest(element);
  if (intent !== 'press') return element;
  const part = pressedPart(element, viewport);
  return part ? tightest(part) : element;
}

/**
 * Whether `element` is the editor the page's focus is in. The agent marks
 * it as it marks typing (`typingTarget`) from the moment it holds it, so a
 * callout read before the first key already sits beside the paragraph
 * rather than a ring that jumps there once typing starts.
 */
export function typesInto(element: Element): boolean {
  return (
    element === document.activeElement &&
    element instanceof HTMLElement &&
    element.isContentEditable === true
  );
}

/**
 * What the spotlight marks while the agent types into `field`: the selected
 * text when there is a selection in it, else the paragraph (or list item,
 * heading, cell) the caret is in, else the field.
 */
export function typingTarget(field: Element, viewport: Size): Measured {
  if (!(field instanceof HTMLElement) || !field.isContentEditable) return field;

  const selection = getSelection();
  if (!selection || selection.rangeCount === 0) return field;
  const range = selection.getRangeAt(0);
  if (!field.contains(range.commonAncestorContainer)) return field;

  if (!range.collapsed) {
    const box = measuredBox(range);
    if (box && !oversized(box, viewport)) return range.cloneRange();
  }

  const node = range.endContainer;
  const start = node instanceof Element ? node : node.parentElement;
  const block = start?.closest(TEXT_BLOCKS);
  if (block && block !== field && field.contains(block)) return tightest(block);
  return field;
}
