/**
 * Names an element the way a script would: by what a person recognises
 * (link destination, role and name, a data attribute, its text), and only
 * when that name finds the element again. The recorder uses it to turn a
 * visitor's click into a step the agent can repeat.
 */
import {
  AGENT_UI_ATTRIBUTE,
  accessibleName,
  findTargets,
} from '../runtime/targets';
import { toTarget, type StoredTarget } from './lesson';

/** What a click lands on and means: the nearest control around it. */
const CONTROL_SELECTOR = [
  'button',
  'a[href]',
  'summary',
  'input',
  'textarea',
  'select',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="combobox"]',
  '[role="treeitem"]',
  '[role="row"]',
  '[role="gridcell"]',
  '[contenteditable="true"]',
].join(', ');

const IMPLICIT_ROLES: Record<string, string> = {
  BUTTON: 'button',
  SUMMARY: 'button',
  A: 'link',
  TEXTAREA: 'textbox',
  SELECT: 'combobox',
};

const MAX_NAME_LENGTH = 80;
const MAX_NTH = 4;
/** Attributes that say nothing stable about an element. */
const UNSTABLE_DATA =
  /^data-(slot|size|variant|appearance|button|closed|open|state|id|key|index|corvu|kb|expanded|selected|checked|focus|highlighted|disabled|orientation|finish|press)/;

/** The control a click meant, or undefined for a click on empty space. */
export function controlAround(target: EventTarget | null): Element | undefined {
  if (!(target instanceof Element)) return undefined;
  if (target.closest(`[${AGENT_UI_ATTRIBUTE}]`)) return undefined;
  return target.closest(CONTROL_SELECTOR) ?? undefined;
}

/** Whether the element takes typed text (the recorder skips plain focus clicks). */
export function isTextEntry(element: Element): boolean {
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) {
    return [
      'text',
      'search',
      'email',
      'url',
      'tel',
      'password',
      'number',
      '',
    ].includes(element.type);
  }
  return (
    element instanceof HTMLElement &&
    (element.isContentEditable ||
      element.closest('[contenteditable="true"]') !== null)
  );
}

function roleOf(element: Element): string | undefined {
  const explicit = element.getAttribute('role');
  if (explicit) return explicit;
  if (element instanceof HTMLInputElement) {
    if (element.type === 'checkbox') return 'checkbox';
    if (element.type === 'radio') return 'radio';
    if (['button', 'submit', 'reset'].includes(element.type)) return 'button';
    return 'textbox';
  }
  if (element instanceof HTMLElement && element.isContentEditable) {
    return 'textbox';
  }
  return IMPLICIT_ROLES[element.tagName];
}

/** The candidates for an element, most recognisable first. */
function candidates(element: Element): StoredTarget[] {
  const found: StoredTarget[] = [];

  const href = element.getAttribute('href');
  if (
    element instanceof HTMLAnchorElement &&
    href &&
    !href.startsWith('javascript')
  ) {
    found.push({ by: 'href', href });
  }

  const role = roleOf(element);
  const name = accessibleName(element);
  if (role && name && name.length <= MAX_NAME_LENGTH) {
    found.push({ by: 'role', role, name });
  }

  for (const attribute of element.attributes) {
    if (
      !attribute.name.startsWith('data-') ||
      UNSTABLE_DATA.test(attribute.name)
    ) {
      continue;
    }
    if (attribute.value.length > 40) continue;
    found.push({
      by: 'data',
      name: attribute.name.slice('data-'.length),
      value: attribute.value || undefined,
    });
  }

  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text && text.length <= MAX_NAME_LENGTH) {
    found.push({ by: 'text', text });
  }
  return found;
}

/** Whether `stored`, as a script would resolve it, reaches `element`. */
function reaches(
  stored: StoredTarget,
  element: Element
): StoredTarget | undefined {
  const spec = toTarget(stored);
  const shown = findTargets(spec);
  const at = shown.findIndex(
    (entry) => entry === element || entry.contains(element)
  );
  if (at === -1) return undefined;
  if (at === 0) return stored;
  if (at > MAX_NTH) return undefined;
  if (stored.by === 'role' || stored.by === 'text')
    return { ...stored, nth: at };
  return undefined;
}

/**
 * A stored target that finds `element` again, or undefined when nothing
 * stable names it (then the recorder leaves the click out and counts it).
 */
export function describeElement(element: Element): StoredTarget | undefined {
  for (const candidate of candidates(element)) {
    const verified = reaches(candidate, element);
    if (verified) return verified;
  }
  return undefined;
}
