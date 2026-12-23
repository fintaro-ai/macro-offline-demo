/**
 * Resolves a script's target to the element a person would mean: shown,
 * not covered by a dialog or sheet above it, and found by role and name, a
 * link's destination, the app's tour targets or one data attribute.
 */
import { resolveTourTarget } from '@ui/components/Tour';
import type { Target, TargetSpec } from '../core/target';

/** Marks the agent's own UI, which the agent never points at. */
export const AGENT_UI_ATTRIBUTE = 'data-demo-agent-ui';

const TEXT_INPUT_TYPES = ['text', 'search', 'email', 'url', 'tel', 'password'];

/** Native elements that carry a role without a `role` attribute. */
const NATIVE_ROLE_SELECTORS: Record<string, string> = {
  button:
    'button, summary, input[type="button"], input[type="submit"], input[type="reset"]',
  link: 'a[href]',
  textbox: [
    'input:not([type])',
    ...TEXT_INPUT_TYPES.map((type) => `input[type="${type}"]`),
    'textarea',
    '[contenteditable="true"]',
    '[contenteditable=""]',
  ].join(', '),
  checkbox: 'input[type="checkbox"]',
  radio: 'input[type="radio"]',
  combobox: 'select',
  option: 'option',
  heading: 'h1, h2, h3, h4, h5, h6',
  listitem: 'li',
  dialog: 'dialog',
  row: 'tr',
  img: 'img',
};

/** Elements whose own text makes a `byText` match. */
const TEXT_HOLDERS =
  'a, button, label, p, span, div, li, dt, dd, td, th, h1, h2, h3, h4, h5, h6, summary, [role]';

export function resolveLazy(target: Target): TargetSpec {
  return typeof target === 'function' ? target() : target;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function isRendered(element: Element): boolean {
  if (!element.isConnected) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  // `aria-hidden` does not count: the app hides the layers under an open
  // sheet that way, and on phones a sheet's own host with them.
  if (element.closest('[hidden], [inert]')) return false;
  if (element.closest(`[${AGENT_UI_ATTRIBUTE}]`)) return false;

  const style = getComputedStyle(element);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

/** An editor's checklist item draws its box this far left of and below its corner. */
const CHECKBOX_FROM_ITEM = { x: -13, y: 11 };

/** The widest line of a text that wraps: the middle of its box may be another element. */
function aimedBox(element: Element): DOMRect {
  const lines = [...element.getClientRects()];
  if (lines.length < 2) return element.getBoundingClientRect();
  return lines.reduce((widest, line) =>
    line.width > widest.width ? line : widest
  );
}

/** The point the cursor aims at: the middle of the part inside the window. */
export function aimPoint(element: Element): { x: number; y: number } {
  if (
    element instanceof HTMLElement &&
    element.matches('li[role="checkbox"]')
  ) {
    const item = element.getBoundingClientRect();
    // A show enlarges the page: the box moves along with its item.
    const zoom = item.height / element.offsetHeight || 1;
    return {
      x: item.left + CHECKBOX_FROM_ITEM.x * zoom,
      y: item.top + CHECKBOX_FROM_ITEM.y * zoom,
    };
  }
  const rect = aimedBox(element);
  const left = Math.max(rect.left, 0);
  const right = Math.min(rect.right, window.innerWidth);
  const top = Math.max(rect.top, 0);
  const bottom = Math.min(rect.bottom, window.innerHeight);
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

function inViewport(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  return (
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  );
}

/**
 * The element a click at the target's aim point reaches, when that is the
 * target, a part of it or its label: undefined while something covers it.
 */
export function hitElement(element: Element): Element | undefined {
  if (!inViewport(element)) return undefined;
  const { x, y } = aimPoint(element);
  // The agent's own controls and bubble are not in the way: its events go
  // to the element, wherever its cursor is drawn.
  const top = document
    .elementsFromPoint(x, y)
    .find((entry) => !entry.closest(`[${AGENT_UI_ATTRIBUTE}]`));
  // The page sees only the host of a mail's body; its own tree sees the text.
  const root = element.getRootNode();
  const inBody = root instanceof ShadowRoot && top === root.host;
  const hit = inBody ? root.elementsFromPoint(x, y)[0] : top;
  if (!hit) return undefined;
  if (element.contains(hit)) return hit;
  // A visually hidden input is reached through what stands for it: the
  // control drawn around it, or its label.
  if (hit.contains(element)) return element;
  if (element instanceof HTMLInputElement) {
    const label = [...(element.labels ?? [])].find((entry) =>
      entry.contains(hit)
    );
    if (label) return hit;
  }
  return undefined;
}

function labelledBy(element: Element): string {
  const ids = element.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
  return collapse(
    ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
  );
}

/** The accessible name, as far as scripts need it. */
export function accessibleName(element: Element): string {
  const labelled = labelledBy(element);
  if (labelled) return labelled;

  const label = element.getAttribute('aria-label');
  if (label?.trim()) return collapse(label);

  const isField =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement;
  if (isField) {
    const own = [...(element.labels ?? [])]
      .map((entry) => entry.textContent ?? '')
      .join(' ');
    if (own.trim()) return collapse(own);
    const placeholder = element.getAttribute('placeholder');
    if (placeholder?.trim()) return collapse(placeholder);
  }

  if (element instanceof HTMLImageElement) return collapse(element.alt);

  const text = collapse(element.textContent ?? '');
  return text || collapse(element.getAttribute('title') ?? '');
}

function matchesText(
  actual: string,
  expected: string | RegExp,
  contains: boolean | undefined
): boolean {
  if (expected instanceof RegExp) return expected.test(actual);

  const have = actual.toLowerCase();
  const want = collapse(expected).toLowerCase();
  return contains ? have.includes(want) : have === want;
}

/** A value inside a double-quoted attribute selector. */
function quoted(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

function roleCandidates(root: ParentNode, role: string): Element[] {
  const explicit = [...root.querySelectorAll(`[role="${quoted(role)}"]`)];
  const native = NATIVE_ROLE_SELECTORS[role];
  if (!native) return explicit;

  // An explicit role replaces the native one (a button with role="tab").
  const implicit = [...root.querySelectorAll(native)].filter(
    (element) => !element.hasAttribute('role')
  );
  return [...explicit, ...implicit];
}

/** The bodies of the mails on screen, each in a tree of its own. */
function mailBodies(root: ParentNode): ShadowRoot[] {
  return [...root.querySelectorAll('div')].flatMap(
    ({ shadowRoot }) => shadowRoot ?? []
  );
}

/** Elements showing the text themselves, not through a matching descendant. */
function textCandidates(
  root: ParentNode,
  text: string | RegExp,
  contains: boolean | undefined
): Element[] {
  const matching = [...root.querySelectorAll(TEXT_HOLDERS)].filter((element) =>
    matchesText(collapse(element.textContent ?? ''), text, contains)
  );
  return matching.filter(
    (element) =>
      !matching.some((other) => other !== element && element.contains(other))
  );
}

function candidates(spec: TargetSpec, root: ParentNode): Element[] {
  if (spec.by === 'role') {
    const { name } = spec;
    const all = roleCandidates(root, spec.role);
    if (name === undefined) return all;
    return all.filter((element) =>
      matchesText(accessibleName(element), name, spec.contains)
    );
  }

  if (spec.by === 'text') {
    const onPage = textCandidates(root, spec.text, spec.contains);
    if (onPage.length > 0) return onPage;
    return mailBodies(root).flatMap((body) =>
      textCandidates(body, spec.text, spec.contains)
    );
  }

  if (spec.by === 'href') {
    const { href } = spec;
    return [...root.querySelectorAll('a[href]')].filter((element) => {
      const value = element.getAttribute('href') ?? '';
      return href instanceof RegExp ? href.test(value) : value.endsWith(href);
    });
  }

  if (spec.by === 'data') {
    const attribute = `data-${spec.name}`;
    const selector =
      spec.value === undefined
        ? `[${attribute}]`
        : `[${attribute}="${quoted(spec.value)}"]`;
    return [...root.querySelectorAll(selector)];
  }

  return [];
}

function scopeOf(spec: TargetSpec): ParentNode | undefined {
  if (!('within' in spec) || !spec.within) return document;
  return findTarget(spec.within);
}

/** Every shown element the target matches, reachable ones first. */
export function findTargets(spec: TargetSpec): Element[] {
  if (spec.by === 'focused') {
    const active = document.activeElement;
    return active && active !== document.body ? [active] : [];
  }
  if (spec.by === 'tour') {
    const element = resolveTourTarget(spec.targets, undefined);
    return element && isRendered(element) ? [element] : [];
  }

  const root = scopeOf(spec);
  if (!root) return [];

  const shown = candidates(spec, root).filter(isRendered);
  const reachable = shown.filter((element) => hitElement(element));
  const covered = shown.filter((element) => !reachable.includes(element));
  return [...reachable, ...covered];
}

/** The element the target means right now, if it is shown. */
export function findTarget(spec: TargetSpec): Element | undefined {
  const found = findTargets(spec);
  const nth = 'nth' in spec ? (spec.nth ?? 0) : 0;
  return found[nth];
}

const LOOK_DELAY_MS = 30;

/**
 * Calls `check` now and after every change to the page until it returns a
 * value; rejects when `signal` aborts (the step's timeout).
 */
export function waitUntil<Value>(
  check: () => Value | undefined,
  signal: AbortSignal
): Promise<Value> {
  return new Promise<Value>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('aborted', 'AbortError'));
      return;
    }
    const first = check();
    if (first !== undefined) {
      resolve(first);
      return;
    }

    let pending: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      pending = undefined;
      const value = check();
      if (value === undefined) return;
      stop();
      resolve(value);
    };
    // Many mutations at once are one look. A timer, not an animation frame:
    // hidden pages get no frames.
    const schedule = () => {
      pending ??= setTimeout(look, LOOK_DELAY_MS);
    };

    const observer = new MutationObserver(schedule);
    // Layout can change without a mutation (a transition ending).
    const timer = setInterval(schedule, 200);

    const stop = () => {
      observer.disconnect();
      clearTimeout(pending);
      clearInterval(timer);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      stop();
      reject(new DOMException('aborted', 'AbortError'));
    };

    signal.addEventListener('abort', abort);
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
}
