/**
 * How a script names an element on screen. Targets are resolved at run time
 * (`runtime/targets.ts`) by what a person would recognise, never by a CSS
 * chain: the accessible role and name, a link's destination, the app's tour
 * target registry, or one data attribute.
 */
import type { TourTarget } from '@ui/components/Tour';

type Scope = {
  /** Resolve only inside this target (a dialog, a menu, a row). */
  within?: TargetSpec;
  /** Which match to take when several are shown; 0 is the first. */
  nth?: number;
};

export type RoleTarget = Scope & {
  by: 'role';
  role: string;
  /** The accessible name: the whole name for a string, unless `contains`. */
  name?: string | RegExp;
  contains?: boolean;
};

export type TextTarget = Scope & {
  by: 'text';
  /** Visible text of the innermost element showing it. */
  text: string | RegExp;
  contains?: boolean;
};

export type HrefTarget = Scope & { by: 'href'; href: string | RegExp };

/** A target the app's tours register (`defineTourTargets`), first shown wins. */
export type TourTargetSpec = { by: 'tour'; targets: readonly TourTarget[] };

/** One data attribute, e.g. `data-sidebar-next-item="tasks"`. */
export type DataTarget = Scope & { by: 'data'; name: string; value?: string };

/** The element that has the keyboard focus. */
export type FocusedTarget = { by: 'focused' };

export type TargetSpec =
  | RoleTarget
  | TextTarget
  | HrefTarget
  | TourTargetSpec
  | DataTarget
  | FocusedTarget;

/** A target, or a function read when the step runs (after earlier steps). */
export type Target = TargetSpec | (() => TargetSpec);

type RoleOptions = Scope & { contains?: boolean };

export function byRole(
  role: string,
  name?: string | RegExp,
  options: RoleOptions = {}
): RoleTarget {
  return { by: 'role', role, name, ...options };
}

export function byText(
  text: string | RegExp,
  options: RoleOptions = {}
): TextTarget {
  return { by: 'text', text, ...options };
}

export function byHref(href: string | RegExp, options: Scope = {}): HrefTarget {
  return { by: 'href', href, ...options };
}

export function byTour(...targets: TourTarget[]): TourTargetSpec {
  return { by: 'tour', targets };
}

export function byData(
  name: string,
  value?: string,
  options: Scope = {}
): DataTarget {
  return { by: 'data', name, value, ...options };
}

export const FOCUSED: FocusedTarget = { by: 'focused' };

function escapeLabel(label: string): string {
  return label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A name that is one of the app's labels in the interface language (`t`
 * values: "Nouvelle tâche" under French) or what `known` matches (the
 * German and English names the scripts were written against).
 */
export function labelled(labels: readonly string[], known: RegExp): RegExp {
  const own = labels
    .map((label) => label.trim())
    .filter((label) => label.length > 0)
    .map(escapeLabel);
  if (own.length === 0) return known;
  return new RegExp(`^(?:${own.join('|')})$|${known.source}`, known.flags);
}

function show(value: string | RegExp | undefined): string {
  if (value === undefined) return '';
  return typeof value === 'string' ? `"${value}"` : String(value);
}

/** A short description for logs and failure messages. */
export function describeTarget(target: TargetSpec): string {
  const inside =
    'within' in target && target.within
      ? ` in ${describeTarget(target.within)}`
      : '';

  if (target.by === 'role') {
    return `${target.role} ${show(target.name)}`.trim() + inside;
  }
  if (target.by === 'text') return `text ${show(target.text)}${inside}`;
  if (target.by === 'href') return `link to ${show(target.href)}${inside}`;
  if (target.by === 'tour') {
    return `tour target ${target.targets.map((entry) => entry.id).join(' | ')}`;
  }
  if (target.by === 'data') {
    const value = target.value === undefined ? '' : `="${target.value}"`;
    return `[data-${target.name}${value}]${inside}`;
  }
  return 'the focused element';
}
