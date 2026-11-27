/**
 * Behaviour signals ("friction") for Umami: where people click without effect,
 * get stuck in a form or hover without clicking. Measures only. The signals are
 * named after what the pointer or form did, never after a state of mind.
 *
 * Detection rules are pure functions; `startFriction` wires them to the
 * document and returns `stop`, which removes every listener, timer and observer.
 * Nothing leaves here but `{kind, page, target, field?, count?}`: no text, field
 * values, coordinates or class lists.
 */
import type { FrictionEvent, FrictionKind } from './app-events';

/** Built in only with `VITE_UMAMI_FRICTION=on`; the default is off. */
export const FRICTION_BUILT = import.meta.env.VITE_UMAMI_FRICTION === 'on';

export const FRICTION_KINDS: ReadonlySet<string> = new Set<FrictionKind>([
  'rage_click',
  'dead_click',
  'disabled_click',
  'form_error',
  'field_abandon',
  'field_retry',
  'hover_hesitation',
  'mouse_shake',
  'back_and_forth',
  'long_dwell',
]);

/** Form field names Umami may receive; any other name is left out. */
export const FRICTION_FIELDS: ReadonlySet<string> = new Set([
  'email',
  'password',
  'name',
  'title',
  'subject',
  'to',
  'cc',
  'bcc',
  'body',
  'message',
  'description',
  'search',
  'query',
  'url',
  'link',
  'phone',
  'company',
  'code',
  'date',
  'time',
  'due',
  'tags',
  'channel',
  'project',
  'team',
]);

export const RAGE_CLICKS = 3;
export const RAGE_WINDOW_MS = 1000;
export const RAGE_RADIUS_PX = 30;
export const DEAD_CLICK_MS = 1000;
export const HOVER_MS = 3000;
export const SHAKE_REVERSALS = 4;
export const SHAKE_WINDOW_MS = 1000;
export const SHAKE_MIN_STEP_PX = 6;
export const BACK_AND_FORTH_MS = 30_000;
export const DEFAULT_DWELL_MS = 60_000;
export const RETRY_COUNT = 3;
export const THROTTLE_MS = 10_000;
export const MAX_PER_PAGE_VIEW = 30;
export const TICK_MS = 200;

/** `key` is the clicked element itself, so two buttons never merge. */
export type ClickSample = { t: number; x: number; y: number; key: unknown };
export type PointSample = { t: number; x: number; y?: number };
export type PageVisit = { page: string; t: number };

/** Three or more clicks in one second within 30 px on the same element. */
export function isRageClick(
  history: readonly ClickSample[],
  latest: ClickSample
): boolean {
  const near = history.filter(
    (c) =>
      c.key === latest.key &&
      latest.t - c.t <= RAGE_WINDOW_MS &&
      Math.hypot(c.x - latest.x, c.y - latest.y) <= RAGE_RADIUS_PX
  );
  return near.length + 1 >= RAGE_CLICKS;
}

/** Direction changes of the pointer along one axis within the window ending at `now`. */
export function countReversals(
  points: readonly PointSample[],
  now: number,
  axis: 'x' | 'y' = 'x'
): number {
  let reversals = 0;
  let direction = 0;
  let last: PointSample | undefined;
  for (const p of points) {
    if (now - p.t > SHAKE_WINDOW_MS) continue;
    if (!last) {
      last = p;
      continue;
    }
    const dx = (p[axis] ?? 0) - (last[axis] ?? 0);
    if (Math.abs(dx) < SHAKE_MIN_STEP_PX) continue;
    const next = dx > 0 ? 1 : -1;
    if (direction !== 0 && next !== direction) reversals++;
    direction = next;
    last = p;
  }
  return reversals;
}

/** A → B → A within 30 s; `visits` is oldest first and ends with the latest. */
export function isBackAndForth(visits: readonly PageVisit[]): boolean {
  const n = visits.length;
  if (n < 3) return false;
  const [a, b, c] = [visits[n - 3], visits[n - 2], visits[n - 1]];
  return (
    a.page === c.page && a.page !== b.page && c.t - a.t <= BACK_AND_FORTH_MS
  );
}

/** At most one event per kind and target in 10 s, 30 per page view. */
export function createThrottle(now: () => number) {
  const lastSent = new Map<string, number>();
  let sent = 0;
  return {
    allow(kind: string, target: string): boolean {
      if (sent >= MAX_PER_PAGE_VIEW) return false;
      const key = `${kind}\u0000${target}`;
      const t = now();
      const prev = lastSent.get(key);
      if (prev !== undefined && t - prev < THROTTLE_MS) return false;
      lastSent.set(key, t);
      sent++;
      return true;
    },
    /** A new page view starts with an empty budget. */
    reset() {
      lastSent.clear();
      sent = 0;
    },
  };
}

/** Same shape the Umami property filter keeps: lowercase-first token. */
const SAFE_TARGET = /^[a-z][A-Za-z0-9_.:-]{0,39}$/;
const OPAQUE_RUN = /[0-9a-z]{16,}|\d{5,}/i;

function safeTarget(value: string | null | undefined): string | undefined {
  if (!value || !SAFE_TARGET.test(value) || OPAQUE_RUN.test(value)) {
    return undefined;
  }
  return value;
}

const FORM_FIELDS = new Set(['input', 'select', 'textarea']);

/** `data-friction-id`, else `id`, else a form field's `name`, else the tag. */
export function frictionTarget(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const own = safeTarget(el.getAttribute('data-friction-id'));
  if (own) return own;
  const id = safeTarget(el.getAttribute('id'));
  if (id) return id;
  if (FORM_FIELDS.has(tag)) {
    const name = safeTarget(el.getAttribute('name'));
    if (name) return name;
  }
  return SAFE_TARGET.test(tag) ? tag : 'element';
}

/** The field name for form signals, only if it is on the fixed list. */
export function frictionField(el: Element): string | undefined {
  const name = (
    el.getAttribute('name') ??
    el.getAttribute('id') ??
    ''
  ).toLowerCase();
  return FRICTION_FIELDS.has(name) ? name : undefined;
}

const CLICKABLE =
  'a[href],button,summary,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[data-friction-id],input[type="button"],input[type="submit"]';

function clickableOf(target: EventTarget | null): Element | null {
  return target instanceof Element ? target.closest(CLICKABLE) : null;
}

function disabledOf(target: EventTarget | null): Element | null {
  return target instanceof Element
    ? target.closest(':disabled, [aria-disabled="true"]')
    : null;
}

export type FrictionOptions = {
  /** Receives each signal; the app sends it to Umami only. */
  emit: (data: FrictionEvent) => void;
  /** The screen id: a route pattern, never the URL. */
  page: () => string;
  /** True on private call pages: nothing is observed there. */
  isPrivate?: () => boolean;
  /** Dwell threshold per page in ms; default 60 s. */
  dwellMs?: (page: string) => number;
  now?: () => number;
};

/** Starts listening; the returned function removes everything. */
export function startFriction(options: FrictionOptions): () => void {
  const now = options.now ?? (() => performance.now());
  const throttle = createThrottle(now);
  const isPrivate = options.isPrivate ?? (() => false);
  const doc = document;

  let page = options.page();
  let pageSince = now();
  let acted = false;
  let dwellSent = false;
  const visits: PageVisit[] = [{ page, t: pageSince }];
  let clicks: ClickSample[] = [];
  let points: PointSample[] = [];
  const edited = new Set<Element>();
  const retries = new WeakMap<Element, { cleared: boolean; refills: number }>();
  let hover: { el: Element; since: number; sent: boolean } | undefined;
  const pending = new Set<() => void>();
  // Watchers of clicks still waiting for an effect; a request counts as one.
  const watchers = new Set<() => void>();
  let stopped = false;

  type Extra = { field?: string; count?: number };
  // Sends with the page as stored; only checkPage and flushAbandoned use it.
  const rawEmit = (kind: FrictionKind, target: string, extra?: Extra) => {
    if (stopped || isPrivate() || !throttle.allow(kind, target)) return;
    options.emit({ kind, page, target, ...extra });
  };
  // Every signal takes its page and its private check from the same moment.
  const emit = (kind: FrictionKind, target: string, extra?: Extra) => {
    if (stopped) return;
    checkPage();
    rawEmit(kind, target, extra);
  };

  // Page changes: back_and_forth, abandoned fields, dwell, fresh budget.
  const checkPage = () => {
    const current = options.page();
    if (current === page) return;
    flushAbandoned();
    page = current;
    pageSince = now();
    acted = false;
    dwellSent = false;
    hover = undefined;
    throttle.reset();
    visits.push({ page, t: pageSince });
    if (visits.length > 3) visits.shift();
    if (isBackAndForth(visits)) rawEmit('back_and_forth', 'document');
  };

  function flushAbandoned() {
    for (const el of edited) {
      const field = frictionField(el);
      rawEmit(
        'field_abandon',
        frictionTarget(el),
        field ? { field } : undefined
      );
    }
    edited.clear();
  }

  // Dead click: nothing happens for 1 s after a click on something clickable.
  const watchForEffect = (el: Element) => {
    const startPage = page;
    let effect = false;
    const mark = () => {
      effect = true;
    };
    const mo = new MutationObserver(mark);
    mo.observe(doc, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    let po: PerformanceObserver | undefined;
    try {
      po = new PerformanceObserver(mark);
      po.observe({ type: 'resource', buffered: false });
    } catch {
      po = undefined;
    }
    const focusBefore = doc.activeElement;
    watchers.add(mark);
    doc.addEventListener('focusin', mark, { once: true, capture: true });
    doc.addEventListener('focusout', mark, { once: true, capture: true });
    const cleanup = () => {
      clearTimeout(timer);
      pending.delete(cleanup);
      watchers.delete(mark);
      mo.disconnect();
      po?.disconnect();
      doc.removeEventListener('focusin', mark, true);
      doc.removeEventListener('focusout', mark, true);
    };
    const timer = setTimeout(() => {
      cleanup();
      if (
        !effect &&
        doc.activeElement === focusBefore &&
        page === startPage &&
        options.page() === startPage
      ) {
        emit('dead_click', frictionTarget(el));
      }
    }, DEAD_CLICK_MS);
    pending.add(cleanup);
  };

  const onClick = (e: MouseEvent) => {
    if (isPrivate()) return;
    checkPage();
    hover = undefined;
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    // Only a click on a tagged main action counts as the page's main action.
    if (el.closest('[data-friction-id]')) acted = true;

    const disabled = disabledOf(el);
    if (disabled) {
      emit('disabled_click', frictionTarget(disabled));
      return;
    }

    // A click on an icon inside a button belongs to the button.
    const clickable = clickableOf(el);
    const hit = clickable ?? el;
    const target = frictionTarget(hit);
    const sample: ClickSample = {
      t: now(),
      x: e.clientX,
      y: e.clientY,
      key: hit,
    };
    if (isRageClick(clicks, sample)) {
      emit('rage_click', target, { count: RAGE_CLICKS });
    }
    clicks = [
      ...clicks.filter((c) => sample.t - c.t <= RAGE_WINDOW_MS),
      sample,
    ];

    if (
      hit !== doc.documentElement &&
      hit !== doc.body &&
      !hit.matches('a[target="_blank"],[download]') &&
      !(hit instanceof HTMLInputElement && hit.type === 'file')
    ) {
      watchForEffect(hit);
    }
  };

  // Disabled controls swallow `click`; the earlier pointer event still arrives.
  const onPointerDown = (e: PointerEvent) => {
    if (isPrivate() || !(e.target instanceof Element)) return;
    const disabled = disabledOf(e.target);
    if (disabled && disabled.matches(':disabled')) {
      emit('disabled_click', frictionTarget(disabled));
    }
  };

  const onMove = (e: MouseEvent) => {
    if (isPrivate()) return;
    const t = now();
    points.push({ t, x: e.clientX, y: e.clientY });
    points = points.filter((p) => t - p.t <= SHAKE_WINDOW_MS);
    const n = Math.max(
      countReversals(points, t),
      countReversals(points, t, 'y')
    );
    if (n >= SHAKE_REVERSALS && e.target instanceof Element) {
      points = [];
      emit('mouse_shake', frictionTarget(e.target), { count: n });
    }
    const el = clickableOf(e.target);
    if (!el) {
      hover = undefined;
    } else if (hover?.el !== el) {
      hover = { el, since: t, sent: false };
    }
  };

  // The pointer left the hovered element or the document.
  const onMouseOut = (e: MouseEvent) => {
    if (!hover) return;
    const to = e.relatedTarget;
    if (!(to instanceof Node) || !hover.el.contains(to)) hover = undefined;
  };

  const onInput = (e: Event) => {
    const el = e.target;
    if (isPrivate()) return;
    if (
      !(
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
      )
    ) {
      return;
    }
    edited.add(el);
    const state = retries.get(el) ?? { cleared: false, refills: 0 };
    if (el.value === '') {
      state.cleared = true;
    } else if (state.cleared) {
      state.cleared = false;
      state.refills++;
      if (state.refills >= RETRY_COUNT) {
        state.refills = 0;
        const field = frictionField(el);
        emit('field_retry', frictionTarget(el), {
          ...(field ? { field } : {}),
          count: RETRY_COUNT,
        });
      }
    }
    retries.set(el, state);
  };

  const emitFormError = (el: Element) => {
    const field = frictionField(el);
    emit('form_error', frictionTarget(el), field ? { field } : undefined);
  };
  const onInvalid = (e: Event) => {
    if (e.target instanceof Element) emitFormError(e.target);
  };
  const onSubmit = (e: Event) => {
    if (!(e.target instanceof HTMLFormElement)) return;
    acted = true;
    for (const el of [...edited.keys()]) {
      if (e.target.contains(el)) edited.delete(el);
    }
  };
  const ariaObserver = new MutationObserver((records) => {
    for (const r of records) {
      if (
        r.target instanceof Element &&
        r.target.getAttribute('aria-invalid') === 'true' &&
        r.oldValue !== 'true'
      ) {
        emitFormError(r.target);
      }
    }
  });
  ariaObserver.observe(doc, {
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-invalid'],
    attributeOldValue: true,
  });

  const onLeave = () => {
    if (!isPrivate()) flushAbandoned();
  };

  // Short tick: a screen visited and left between two checks still counts.
  const tick = setInterval(() => {
    if (isPrivate()) {
      edited.clear();
      hover = undefined;
      return;
    }
    checkPage();
    // A form that left the document without a submit was abandoned.
    for (const el of [...edited]) {
      if (el.isConnected) continue;
      edited.delete(el);
      const field = frictionField(el);
      emit('field_abandon', frictionTarget(el), field ? { field } : undefined);
    }
    const t = now();
    if (hover && !hover.sent && t - hover.since > HOVER_MS) {
      hover.sent = true;
      emit('hover_hesitation', frictionTarget(hover.el));
    }
    const limit = options.dwellMs?.(page) ?? DEFAULT_DWELL_MS;
    if (!acted && !dwellSent && t - pageSince > limit) {
      dwellSent = true;
      emit('long_dwell', 'document');
    }
  }, TICK_MS);

  // A request started by a click is an effect (a pending one has no resource
  // timing entry yet). Pass-through wrappers, removed again on stop.
  const restoreFns: Array<() => void> = [];
  const notify = () => {
    for (const mark of [...watchers]) mark();
  };
  const origFetch = globalThis.fetch;
  if (typeof origFetch === 'function') {
    const wrapped: typeof fetch = function (this: unknown, ...args) {
      notify();
      return origFetch.apply(this, args);
    };
    globalThis.fetch = wrapped;
    restoreFns.push(() => {
      if (globalThis.fetch === wrapped) globalThis.fetch = origFetch;
    });
  }
  if (typeof XMLHttpRequest !== 'undefined') {
    const origSend = XMLHttpRequest.prototype.send;
    const wrappedSend: typeof origSend = function (this: XMLHttpRequest, body) {
      notify();
      return Reflect.apply(origSend, this, [body]);
    };
    XMLHttpRequest.prototype.send = wrappedSend;
    restoreFns.push(() => {
      if (XMLHttpRequest.prototype.send === wrappedSend) {
        XMLHttpRequest.prototype.send = origSend;
      }
    });
  }
  // Known limit: back_and_forth polls the screen every 200 ms. Two route changes
  // inside one tick (A -> B -> A in under 200 ms) are not seen. That is a
  // programmatic redirect, not a user move, and is deliberately not reported.

  const on = <T extends Event>(
    type: string,
    fn: (e: T) => void,
    target: EventTarget = doc
  ) => {
    target.addEventListener(type, fn as EventListener, true);
    return () => target.removeEventListener(type, fn as EventListener, true);
  };
  const removers = [
    on<MouseEvent>('click', onClick),
    on<PointerEvent>('pointerdown', onPointerDown),
    on<MouseEvent>('mousemove', onMove),
    on('input', onInput),
    on('invalid', onInvalid),
    on('submit', onSubmit),
    on<MouseEvent>('mouseout', onMouseOut),
    on('pagehide', onLeave, window),
    on('popstate', checkPage, window),
  ];

  return () => {
    stopped = true;
    clearInterval(tick);
    for (const cleanup of [...pending]) cleanup();
    ariaObserver.disconnect();
    for (const remove of removers) remove();
    for (const restore of restoreFns) restore();
    watchers.clear();
    edited.clear();
    clicks = [];
    points = [];
    hover = undefined;
  };
}
