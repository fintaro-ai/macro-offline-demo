/**
 * The app writes "Macro" in many places outside `t()` (feature copy that is
 * not translated yet, promotions, tours). While a kit with another name is
 * applied, this observer rewrites the visible text and the text attributes of
 * the page to that name, and writes the originals back when the brand goes.
 *
 * Where the page names Macro as the one asking (Ask Macro, Macro fragen, Macro AI,
 * @Macro), the kit's house AI takes the name when it has one: "Ask Kira", not
 * "Ask Kira Secure Suite".
 *
 * It never touches editable content (`contenteditable`, form fields), code,
 * or anything inside `[data-brand-keep]`, which the studio puts around text
 * that must keep saying Macro (the "Original Macro" kit).
 */

const PRODUCT_NAME = /\bMacro\b/g;
// The AI surfaces: "Ask Macro", "@Macro", "Macro fragen", "Macro AI", "Macro-KI".
const AI_NAME =
  /(?<=Ask |@)Macro\b|\bMacro(?= (AI|fragen|KI)\b)|\bMacro(?=-KI)/g;
const SKIP =
  '[contenteditable]:not([contenteditable="false"]), script, style, code, pre, textarea, [data-brand-keep]';
const TEXT_ATTRIBUTES = ['aria-label', 'title', 'placeholder', 'alt'] as const;

type Swap = { original: string; shown: string };

let observer: MutationObserver | undefined;
let currentKey: string | undefined;
let textSwaps = new WeakMap<Text, Swap>();
let attributeSwaps = new WeakMap<Element, Map<string, Swap>>();
// WeakMaps cannot be walked: remember which nodes to give their text back.
let swappedTexts = new Set<WeakRef<Text>>();
let swappedElements = new Set<WeakRef<Element>>();

const PRUNE_AT = 4000;

/** Drops references to nodes the page has let go of (long sessions re-render a lot). */
function prune<T extends object>(references: Set<WeakRef<T>>): void {
  if (references.size < PRUNE_AT) return;
  for (const reference of references) {
    if (reference.deref() === undefined) references.delete(reference);
  }
}

function skipped(element: Element | null): boolean {
  return element === null || element.closest(SKIP) !== null;
}

/** `value` with the AI's name on the AI surfaces, then the product's name. */
function renamed(
  value: string,
  name: string,
  aiName: string | undefined
): string {
  const asAi = aiName ? value.replace(AI_NAME, () => aiName) : value;
  return asAi.replace(PRODUCT_NAME, () => name);
}

function swapText(node: Text, name: string, aiName: string | undefined): void {
  const value = node.data;
  if (!value.includes('Macro') || skipped(node.parentElement)) return;
  const known = textSwaps.get(node);
  const original = known && known.shown === value ? known.original : value;
  const shown = renamed(original, name, aiName);
  if (shown === value) return;
  textSwaps.set(node, { original, shown });
  if (!known) {
    prune(swappedTexts);
    swappedTexts.add(new WeakRef(node));
  }
  node.data = shown;
}

function swapAttribute(
  element: Element,
  attribute: string,
  name: string,
  aiName: string | undefined
): void {
  const value = element.getAttribute(attribute);
  if (!value?.includes('Macro') || skipped(element)) return;
  const swaps = attributeSwaps.get(element) ?? new Map<string, Swap>();
  const known = swaps.get(attribute);
  const original = known && known.shown === value ? known.original : value;
  const shown = renamed(original, name, aiName);
  if (shown === value) return;
  swaps.set(attribute, { original, shown });
  if (!attributeSwaps.has(element)) {
    prune(swappedElements);
    swappedElements.add(new WeakRef(element));
  }
  attributeSwaps.set(element, swaps);
  element.setAttribute(attribute, shown);
}

function swapTree(root: Node, name: string, aiName: string | undefined): void {
  if (root.nodeType === Node.TEXT_NODE) {
    swapText(root as Text, name, aiName);
    return;
  }
  if (
    !(root instanceof Element) &&
    root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE
  )
    return;
  if (root instanceof Element) {
    if (skipped(root)) return;
    for (const attribute of TEXT_ATTRIBUTES)
      swapAttribute(root, attribute, name, aiName);
  }

  const doc = root.ownerDocument ?? document;
  const walker = doc.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        if (
          node.nodeType === Node.ELEMENT_NODE &&
          (node as Element).matches(SKIP)
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    }
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) swapText(node as Text, name, aiName);
    else
      for (const attribute of TEXT_ATTRIBUTES)
        swapAttribute(node as Element, attribute, name, aiName);
  }
}

function restoreAll(): void {
  for (const reference of swappedTexts) {
    const node = reference.deref();
    const swap = node ? textSwaps.get(node) : undefined;
    if (node && swap && node.data === swap.shown) node.data = swap.original;
  }
  for (const reference of swappedElements) {
    const element = reference.deref();
    const swaps = element ? attributeSwaps.get(element) : undefined;
    if (!element || !swaps) continue;
    for (const [attribute, swap] of swaps) {
      if (element.getAttribute(attribute) === swap.shown)
        element.setAttribute(attribute, swap.original);
    }
  }
  textSwaps = new WeakMap();
  attributeSwaps = new WeakMap();
  swappedTexts = new Set();
  swappedElements = new Set();
}

/**
 * Shows `name` instead of "Macro" across the page (`undefined` or "Macro"
 * gives the original text back), and `aiName` on the AI surfaces that name
 * Macro as the one asking. Idempotent; a new name replaces the old one.
 */
export function setBrandTextSwap(
  name: string | undefined,
  aiName?: string,
  doc: Document = document
): void {
  const next = name && name !== 'Macro' ? name : undefined;
  const nextAi = next && aiName ? aiName : undefined;
  const key = next ? `${next}\u0000${nextAi ?? ''}` : undefined;
  if (key === currentKey) return;

  restoreAll();
  observer?.disconnect();
  observer = undefined;
  currentKey = key;
  if (!next || !doc.body) return;

  swapTree(doc.body, next, nextAi);
  const swap = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData')
        swapText(record.target as Text, next, nextAi);
      else if (record.type === 'attributes' && record.attributeName) {
        swapAttribute(
          record.target as Element,
          record.attributeName,
          next,
          nextAi
        );
      } else
        for (const added of record.addedNodes) swapTree(added, next, nextAi);
    }
  });
  swap.observe(doc.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...TEXT_ATTRIBUTES],
  });
  observer = swap;
}
