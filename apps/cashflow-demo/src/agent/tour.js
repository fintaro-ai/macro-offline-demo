// Live agent cursor: a guided tour that glides a pointer across the dashboard,
// explains each part in German and performs the step's action (click / hover).
//
// Only one tour can run per page: there is exactly one cursor. start() on a
// running tour returns the running promise; start() on another instance takes
// over; stop() on any instance stops whatever tour is running.
// The cursor, the caption and the ripple are pointer-events:none, so they never
// block the user and elementFromPoint() sees the dashboard underneath.

import { RESERVE_EUR, formatEUR } from '../data/model.js';

const RESERVE_TEXT = formatEUR(RESERVE_EUR).replace(/,00(?=\s| )/, ''); // '5.000 €'

// say: German sentence. Placeholders are filled from what the user sees:
//   {value}                 text of the target's .kpi-value
//   {count:<testid>|one|many}  number of [data-testid=<testid>] inside the target
// point: CSS selector inside the target that the arrow points at (optional).
// value: for 'hover', the horizontal position in the chart (0..1).
// fallback: data-testid to use when the target is missing or hidden.
// avoid: data-testid(s) the caption must not cover (it then sits on the far side).
export const DEFAULT_STEPS = Object.freeze([
  {
    target: 'app-header',
    point: 'h1',
    say: 'Hallo, ich bin dein Cashflow-Agent! In ein paar Schritten zeige ich dir, wie du dieses Dashboard liest. Alles läuft offline in deinem Browser.',
  },
  {
    target: 'kpi-balance',
    point: '.kpi-value',
    say: 'Hier siehst du den Kontostand: {value}. Er ergibt sich aus allen gebuchten Umsätzen bis heute.',
  },
  {
    target: 'kpi-runway',
    point: '.kpi-value',
    say: 'Die Runway schätzt, wie lange das Geld beim aktuellen Tempo reicht: {value}. Grundlage ist das Ø-Netto der letzten drei vollen Monate.',
  },
  {
    target: 'chart-balance',
    action: 'hover',
    value: 0.66,
    say: 'Der Kontoverlauf: durchgezogen das Gebuchte, gestrichelt die Prognose aus geplanten Zahlungen. Fährst du darüber, zeigt der Tooltip den Stand an jedem Tag.',
  },
  {
    target: 'scenario-conservative',
    action: 'click',
    avoid: 'chart-balance',
    say: `Ich schalte auf „Vorsichtig“: 40\u00A0% weniger Einnahmen, 10\u00A0% mehr Ausgaben. Achte darauf, ob die Prognose unter die Reserve von ${RESERVE_TEXT} fällt.`,
  },
  {
    target: 'alerts',
    point: '[data-testid="alert-item"]',
    say: 'Die Hinweise sammeln, was Aufmerksamkeit braucht – aktuell {count:alert-item|Eintrag|Einträge}, von kritisch bis OK sortiert, jeweils mit Symbol und Stufe.',
  },
  {
    target: 'chart-monthly',
    point: 'svg[role="img"]',
    say: 'Die Monatsbalken stellen Einnahmen und Ausgaben gegenüber. So erkennst du sofort, in welchen Monaten mehr hinausging als hereinkam.',
  },
  {
    target: 'chart-categories',
    point: 'svg[role="img"]',
    say: 'Hier siehst du, wohin das Geld in den letzten 90 Tagen geflossen ist. Der größte Kostenblock steht ganz oben.',
  },
  {
    target: 'agent-log',
    point: 'h2',
    say: 'Im Agent-Protokoll halte ich meine stündlichen Prüfungen von 08:00 bis 18:00 fest. Um 18:00 folgt der Tagesabschluss mit den nächsten Schritten.',
  },
  {
    target: 'scenario-base',
    action: 'click',
    avoid: 'chart-balance',
    say: 'Zum Schluss schalte ich zurück ins Basis-Szenario: die Planung ohne Ab- und Zuschläge.',
  },
  {
    target: 'tour-start',
    fallback: 'app-header',
    say: 'Fertig! Mit „Agent-Tour starten“ zeige ich dir alles noch einmal. Unterwegs beendest du die Tour mit Esc oder „Tour stoppen“.',
  },
]);

const SPEEDS = {
  normal: { move: 900, captionFade: 160, press: 170, dwellBase: 1000, dwellPerChar: 28, dwellMin: 2400, dwellMax: 5200, outro: 450, sweep: true, smooth: true },
  fast: { move: 80, captionFade: 0, press: 40, dwellBase: 220, dwellPerChar: 0, dwellMin: 220, dwellMax: 220, outro: 80, sweep: false, smooth: false },
};

const MARGIN = 12; // min distance to the viewport edge
const GAP = 12; // distance between target and caption
const HOTSPOT = { x: 4, y: 3 }; // arrow tip inside the cursor box

const ARROW_SVG = '<svg class="agent-cursor__arrow" viewBox="0 0 28 28" width="28" height="28" focusable="false" aria-hidden="true">'
  + '<path d="M4.5 3.2 L4.5 22.6 L9.6 17.9 L13.1 25.4 L16.6 23.8 L13.2 16.5 L20.4 16.1 Z" /></svg>';

let active = null; // { run, stop } of the tour that owns the cursor right now

function getWindow() {
  return globalThis.window ?? null;
}

function coarsePointer() {
  const w = getWindow();
  return !!(w && w.matchMedia && w.matchMedia('(pointer: coarse)').matches);
}

function prefersReducedMotion() {
  const w = getWindow();
  return !!(w && w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function byTestId(id) {
  if (!id) return null;
  return document.querySelector(`[data-testid="${CSS.escape(id)}"]`);
}

function isShown(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}

function resolveTarget(step) {
  const el = byTestId(step.target);
  if (isShown(el)) return el;
  const alt = byTestId(step.fallback);
  return isShown(alt) ? alt : null;
}

function clamp(n, lo, hi) {
  return Math.min(Math.max(n, lo), Math.max(lo, hi));
}

function viewport() {
  const de = document.documentElement;
  return { w: de.clientWidth || window.innerWidth, h: window.innerHeight };
}

// ---------- caption text ----------

function readValue(el) {
  const v = el && el.querySelector('.kpi-value');
  if (!v) return '';
  return v.textContent.replace(/[ \t\r\n]+/g, ' ').trim().replace(/,00(?=[\s ]*€)/, '');
}

function fillText(say, el) {
  let text = String(say ?? '');
  text = text.replace(/\{count:([\w-]+)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, id, one, many) => {
    const n = el ? el.querySelectorAll(`[data-testid="${id}"]`).length : 0;
    return one === undefined ? String(n) : `${n} ${n === 1 ? one : many}`;
  });
  if (text.includes('{value}')) {
    const v = readValue(el);
    text = v ? text.split('{value}').join(v) : text.replace(/\s*[:–]?\s*\{value\}/g, '');
  }
  return text;
}

function dwellFor(text, t) {
  return clamp(t.dwellBase + text.length * t.dwellPerChar, t.dwellMin, t.dwellMax);
}

// ---------- cancellable waiting ----------

function makeRun() {
  const pending = new Set();
  const run = { aborted: false };
  run.wait = (ms) => new Promise((resolve) => {
    if (run.aborted) return resolve();
    const entry = { resolve };
    entry.t = setTimeout(() => { pending.delete(entry); resolve(); }, Math.max(0, ms));
    pending.add(entry);
  });
  run.frame = () => new Promise((resolve) => {
    if (run.aborted) return resolve();
    const entry = { resolve };
    entry.raf = requestAnimationFrame(() => { pending.delete(entry); resolve(); });
    pending.add(entry);
  });
  run.abort = () => {
    run.aborted = true;
    for (const e of pending) {
      clearTimeout(e.t);
      if (e.raf) cancelAnimationFrame(e.raf);
      e.resolve();
    }
    pending.clear();
  };
  return run;
}

// ---------- DOM pieces ----------

function el(tag, cls, attrs = {}) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function buildUi() {
  for (const stray of document.querySelectorAll('.agent-cursor, .agent-caption, .agent-ripple, .agent-ring')) stray.remove();

  const ring = el('div', 'agent-ring', { 'aria-hidden': 'true' });

  const cursor = el('div', 'agent-cursor', { 'data-testid': 'agent-cursor', 'aria-hidden': 'true' });
  cursor.innerHTML = ARROW_SVG;
  const badge = el('span', 'agent-cursor__badge');
  badge.textContent = 'Agent';
  cursor.append(badge);

  const caption = el('div', 'agent-caption', {
    'data-testid': 'agent-caption',
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'true',
    'data-state': 'hidden',
  });
  const head = el('div', 'agent-caption__head');
  const who = el('span', 'agent-caption__who');
  who.textContent = 'Agent erklärt';
  const count = el('span', 'agent-caption__count');
  const countSr = el('span', 'agent-sr-only');
  const countVis = el('span', '', { 'aria-hidden': 'true' });
  count.append(countSr, countVis);
  head.append(who, count);
  const text = el('p', 'agent-caption__text');
  const progress = el('div', 'agent-caption__progress', { 'aria-hidden': 'true' });
  const bar = el('span');
  progress.append(bar);
  const hint = el('p', 'agent-caption__hint', { 'aria-hidden': 'true' });
  // Touch screens have no Esc key.
  hint.textContent = coarsePointer() ? '„Tour stoppen“ beendet die Tour' : 'Esc beendet die Tour';
  const notch = el('span', 'agent-caption__notch', { 'aria-hidden': 'true' });
  caption.append(head, text, progress, hint, notch);

  document.body.append(ring, cursor, caption);
  return { ring, cursor, badge, caption, text, countSr, countVis, bar, notch };
}

function setCaption(ui, sentence, n, total) {
  ui.text.textContent = sentence;
  ui.countSr.textContent = `Schritt ${n} von ${total}: `;
  ui.countVis.textContent = `${n}/${total}`;
  ui.bar.style.width = `${Math.round((n / total) * 100)}%`;
}

function placeCursor(ui, tip) {
  ui.cursor.style.transform = `translate3d(${Math.round(tip.x - HOTSPOT.x)}px, ${Math.round(tip.y - HOTSPOT.y)}px, 0)`;
  ui.tip = tip;
}

// While hovering a chart, put the "Agent" badge on the side of the arrow that
// keeps the chart tooltip readable (the badge sits right of the tip by default).
function overlapArea(a, b) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

function placeBadge(ui, target) {
  ui.cursor.dataset.badge = 'right';
  const tooltip = [...target.querySelectorAll('[data-testid="chart-tooltip"]')].find(isShown);
  if (!tooltip || !ui.tip) return;
  const t = box(tooltip.getBoundingClientRect());
  const bw = ui.badge.offsetWidth;
  const bh = ui.badge.offsetHeight;
  const top = ui.tip.y - HOTSPOT.y + ui.badge.offsetTop;
  const rightLeft = ui.tip.x - HOTSPOT.x + ui.badge.offsetLeft;
  const leftLeft = ui.tip.x - HOTSPOT.x - bw;
  if (leftLeft < MARGIN / 2) return;
  const right = overlapArea(t, { left: rightLeft, right: rightLeft + bw, top, bottom: top + bh });
  const left = overlapArea(t, { left: leftLeft, right: leftLeft + bw, top, bottom: top + bh });
  if (left < right) ui.cursor.dataset.badge = 'left';
}

function ripple(tip) {
  const r = el('span', 'agent-ripple', { 'aria-hidden': 'true' });
  r.style.left = `${Math.round(tip.x)}px`; // transform is reserved for the animation
  r.style.top = `${Math.round(tip.y)}px`;
  document.body.append(r);
  const done = () => r.remove();
  r.addEventListener('animationend', done, { once: true });
  setTimeout(done, 900);
}

// ---------- geometry ----------

function topInset(target) {
  const header = byTestId('app-header');
  if (!header || header === target || header.contains(target) || target.contains(header)) return 0;
  const pos = getComputedStyle(header).position;
  if (pos !== 'sticky' && pos !== 'fixed') return 0;
  return Math.max(0, header.getBoundingClientRect().height);
}

function textRect(node) {
  const r = node.getBoundingClientRect();
  if (node instanceof SVGElement || node.querySelector('svg, canvas, img')) return r;
  try {
    const range = document.createRange();
    range.selectNodeContents(node);
    const tr = range.getBoundingClientRect();
    if (tr.width > 0 && tr.height > 0) return tr;
  } catch { /* fall back to the box */ }
  return r;
}

// The first of the selectors inside target that is actually rendered. A chart
// in "Tabelle" view keeps its svg in the DOM with display:none (a 0×0 box at
// the viewport origin), so the visible table stands in for it.
function shownIn(target, selectors) {
  for (const sel of selectors) {
    const n = sel && target.querySelector(sel);
    if (isShown(n)) return n;
  }
  return null;
}

function hoverArea(target) {
  return shownIn(target, ['svg[role="img"]', 'svg', '.chart-table-wrap']) || target;
}

function tipFor(target, step, frac) {
  const { w, h } = viewport();
  let x;
  let y;
  if (step.action === 'hover') {
    const a = hoverArea(target).getBoundingClientRect();
    x = a.left + a.width * frac;
    y = a.top + a.height * 0.5;
  } else {
    let p = (step.point && shownIn(target, [step.point, '.chart-table-wrap'])) || target;
    if (p === target && step.action !== 'click' && target.getBoundingClientRect().width > 360) {
      p = target.querySelector('h1, h2, h3') || target;
    }
    const r = textRect(p);
    if (/^H[1-6]$/.test(p.tagName)) {
      // Headings: point at the end of the text, so the badge sits in free space.
      x = r.right - Math.min(14, r.width * 0.25);
    } else {
      // Wide boxes: point into the left part, where labels and values start.
      x = r.left + (r.width > 420 ? Math.min(r.width * 0.35, 220) : r.width * 0.5);
    }
    y = r.top + r.height * 0.5;
  }
  return { x: clamp(x, MARGIN, w - MARGIN - 40), y: clamp(y, MARGIN, h - MARGIN - 40) };
}

function hoverFraction(step) {
  const v = Number(step.value);
  return Number.isFinite(v) ? clamp(v, 0.02, 0.98) : 0.5;
}

function box(r) {
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
}

function union(a, b) {
  const top = Math.min(a.top, b.top);
  const bottom = Math.max(a.bottom, b.bottom);
  const left = Math.min(a.left, b.left);
  const right = Math.max(a.right, b.right);
  return { top, bottom, left, right, width: right - left, height: bottom - top };
}

// Elements the caption must keep clear (e.g. the chart that a scenario click
// changes), as one rectangle, or null.
function avoidRect(step) {
  const ids = Array.isArray(step.avoid) ? step.avoid : step.avoid ? [step.avoid] : [];
  let u = null;
  for (const id of ids) {
    const n = byTestId(id);
    if (isShown(n)) u = u ? union(u, box(n.getBoundingClientRect())) : box(n.getBoundingClientRect());
  }
  return u;
}

// Where the caption goes: below the target, above it, or (for targets taller
// than the viewport) in the free band next to the arrow. With step.avoid the
// caption prefers the side away from those elements.
function captionBox(ui, target, tip, step, useAvoid = true) {
  const { w, h } = viewport();
  const capW = ui.caption.offsetWidth;
  const capH = ui.caption.offsetHeight;
  const curH = ui.cursor.offsetHeight || 44;
  const inset = topInset(target);
  const r = box(target.getBoundingClientRect());
  const avoid = useAvoid ? avoidRect(step) : null;
  const u = avoid ? union(r, avoid) : r;
  const left = clamp(tip.x - 34, MARGIN, w - capW - MARGIN);
  const notchX = clamp(tip.x - left, 18, capW - 18);

  // A few px of slack: smooth scrolling can stop a pixel short of the goal.
  const belowTop = Math.max(u.bottom, tip.y + curH - HOTSPOT.y) + GAP;
  const aboveTop = u.top - GAP - capH;
  const fits = {
    below: belowTop + capH <= h - MARGIN + 6,
    above: aboveTop >= inset + MARGIN - 6,
  };
  for (const side of avoid ? ['above', 'below'] : ['below', 'above']) {
    if (!fits[side]) continue;
    const top = side === 'below' ? Math.min(belowTop, h - capH - 4) : Math.max(aboveTop, inset + 4);
    return { left, top, side, notchX };
  }
  if (avoid) return captionBox(ui, target, tip, step, false);
  // The target fills the screen: keep the arrow and its surroundings free.
  const underTip = tip.y + curH + GAP;
  if (underTip + capH <= h - MARGIN) return { left, top: h - MARGIN - capH, side: 'below', notchX };
  return { left, top: clamp(tip.y - GAP - capH, inset + MARGIN, h - MARGIN - capH), side: 'above', notchX };
}

function placeCaption(ui, b) {
  ui.caption.style.transform = `translate3d(${Math.round(b.left)}px, ${Math.round(b.top)}px, 0)`;
  ui.caption.dataset.side = b.side;
  ui.caption.style.setProperty('--agent-notch-x', `${Math.round(b.notchX)}px`);
}

function placeCaptionAlone(ui) {
  const { w, h } = viewport();
  const capW = ui.caption.offsetWidth;
  const capH = ui.caption.offsetHeight;
  placeCaption(ui, { left: (w - capW) / 2, top: h - capH - MARGIN * 3, side: 'none', notchX: capW / 2 });
}

// The highlight ring is a fixed overlay (not an outline on the target), so an
// overflow:hidden parent cannot clip it. It is clipped to the viewport instead.
function placeRing(ui, target) {
  const { w, h } = viewport();
  const r = target.getBoundingClientRect();
  const pad = 5;
  const left = Math.max(2, r.left - pad);
  const top = Math.max(2, r.top - pad);
  const right = Math.min(w - 2, r.right + pad);
  const bottom = Math.min(h - 2, r.bottom + pad);
  const radius = Number.parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
  Object.assign(ui.ring.style, {
    transform: `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`,
    width: `${Math.max(0, Math.round(right - left))}px`,
    height: `${Math.max(0, Math.round(bottom - top))}px`,
    borderRadius: `${Math.round(Math.min(radius + pad, 24))}px`,
  });
}

// Scroll so that target + caption fit together; a target taller than the
// screen goes to the top, with the caption in the space above it.
// With step.avoid, those elements are kept in view as well, caption on top.
function scrollGoal(ui, target, step) {
  const { h } = viewport();
  const r = box(target.getBoundingClientRect());
  const capH = ui.caption.offsetHeight;
  const curH = ui.cursor.offsetHeight || 44;
  const inset = topInset(target);
  const avail = h - inset - 2 * MARGIN;
  const avoid = avoidRect(step);
  if (avoid) {
    const u = union(r, avoid);
    const block = capH + GAP + u.height;
    if (block <= avail) {
      const desiredTop = inset + MARGIN + (avail - block) * 0.4 + capH + GAP;
      return window.scrollY + (u.top - desiredTop);
    }
  }
  const block = r.height + GAP + capH + Math.min(curH, 24);
  // Fits: centre target + caption (slightly above the middle).
  // Too tall: target top just below the caption, which then sits above it.
  const desiredTop = block <= avail
    ? inset + MARGIN + (avail - block) * 0.4
    : inset + MARGIN + capH + GAP + 2;
  return window.scrollY + (r.top - desiredTop);
}

async function scrollToTarget(run, ui, target, step, smooth) {
  const goal = Math.max(0, Math.round(scrollGoal(ui, target, step)));
  if (Math.abs(goal - window.scrollY) < 2) return;
  window.scrollTo({ top: goal, behavior: smooth ? 'smooth' : 'instant' });
  // Wait until the scroll position settles (smooth scrolling) or 1.4s pass.
  let last = window.scrollY;
  let still = 0;
  const started = performance.now();
  while (!run.aborted && performance.now() - started < 1400) {
    await run.frame();
    const now = window.scrollY;
    still = Math.abs(now - last) < 0.5 ? still + 1 : 0;
    last = now;
    if (still >= (smooth ? 4 : 1)) break;
  }
}

// ---------- synthetic pointer ----------

function fire(node, type, x, y, bubbles) {
  const init = {
    bubbles, cancelable: true, composed: true, view: window,
    clientX: x, clientY: y, screenX: x, screenY: y, buttons: 0,
  };
  const isPointer = type.startsWith('pointer');
  const Ctor = (isPointer && globalThis.PointerEvent) || MouseEvent;
  const ev = new Ctor(type, isPointer ? { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true } : init);
  node.dispatchEvent(ev);
}

function chainUp(node, root) {
  const chain = [];
  for (let n = node; n; n = n.parentElement) {
    chain.push(n);
    if (n === root) break;
  }
  return chain;
}

function hoverAt(state, x, y) {
  const area = state.area;
  if (!area.isConnected) return;
  let hit = document.elementFromPoint(x, y);
  if (!hit || !state.root.contains(hit)) hit = area;
  if (state.hit !== hit) {
    if (state.hit && state.hit.isConnected) {
      fire(state.hit, 'pointerout', x, y, true);
      fire(state.hit, 'mouseout', x, y, true);
    }
    fire(hit, 'pointerover', x, y, true);
    fire(hit, 'mouseover', x, y, true);
    if (!state.entered) {
      for (const n of chainUp(hit, state.root).reverse()) {
        fire(n, 'pointerenter', x, y, false);
        fire(n, 'mouseenter', x, y, false);
      }
      state.entered = true;
    }
    state.hit = hit;
  }
  fire(hit, 'pointermove', x, y, true);
  fire(hit, 'mousemove', x, y, true);
  state.x = x;
  state.y = y;
}

function hoverLeave(state) {
  if (!state || !state.hit) return;
  const { x, y, hit } = state;
  if (hit.isConnected) {
    fire(hit, 'pointerout', x, y, true);
    fire(hit, 'mouseout', x, y, true);
    for (const n of chainUp(hit, state.root)) {
      fire(n, 'pointerleave', x, y, false);
      fire(n, 'mouseleave', x, y, false);
    }
  } else if (state.root.isConnected) {
    fire(state.root, 'pointerleave', x, y, false);
    fire(state.root, 'mouseleave', x, y, false);
  }
  state.hit = null;
}

// ---------- the tour ----------

export function createTour({ speed = 'normal', steps = DEFAULT_STEPS, ...overrides } = {}) {
  const list = Array.isArray(steps) && steps.length ? steps : DEFAULT_STEPS;
  const state = { running: false, step: 0, total: list.length, done: false, stopped: false, speed: SPEEDS[speed] ? speed : 'normal' };
  const w = getWindow();
  if (w && !w.__tour) w.__tour = state;
  let run = null;

  function timing() {
    const t = { ...SPEEDS[state.speed], ...overrides };
    if (prefersReducedMotion()) Object.assign(t, { move: 0, captionFade: 0, sweep: false, smooth: false });
    return t;
  }

  function teardown(r, completed) {
    if (!r || r.finished) return;
    r.finished = true;
    r.abort();
    for (const off of r.cleanups.splice(0)) off();
    hoverLeave(r.hover);
    restoreView(r);
    for (const node of document.querySelectorAll('.agent-focus')) node.classList.remove('agent-focus');
    if (r.ui) {
      r.ui.cursor.remove();
      r.ui.caption.remove();
      r.ui.ring.remove();
    }
    for (const stray of document.querySelectorAll('.agent-ripple, .agent-ring')) stray.remove();
    // A tour stopped half-way gives back the scenario the user had chosen –
    // but only while the tour's own choice is still active: a scenario the
    // user picked during the tour stays.
    if (!completed && r.scenarioBefore && r.tourScenario) {
      const pressed = document.querySelector('[data-testid^="scenario-"][aria-pressed="true"]');
      const current = pressed ? pressed.getAttribute('data-testid') : null;
      const btn = byTestId(r.scenarioBefore);
      if (current === r.tourScenario && btn && btn.getAttribute('aria-pressed') !== 'true') btn.click();
    }
    state.running = false;
    state.done = completed;
    state.stopped = !completed;
    if (active && active.run === r) active = null;
    if (run === r) run = null;
    const back = r.returnFocus;
    r.resolve({ ...state });
    setTimeout(() => {
      const fallback = byTestId('tour-start');
      const el = back && back.isConnected && back !== document.body && isShown(back) ? back : (isShown(fallback) ? fallback : null);
      if (el) el.focus?.({ preventScroll: true });
    }, 0);
  }

  async function playStep(r, step, i, t) {
    const ui = r.ui;
    state.step = i + 1;
    ui.caption.dataset.state = 'moving';
    if (t.captionFade) await r.wait(t.captionFade);
    if (r.aborted) return;

    const target = resolveTarget(step);
    const sentence = fillText(step.say, target);
    setCaption(ui, sentence, i + 1, list.length);
    r.current = null;
    ui.cursor.dataset.badge = 'right';

    if (!target) {
      placeCaptionAlone(ui);
      ui.caption.dataset.state = 'shown';
      await r.wait(dwellFor(sentence, t));
      return;
    }

    // A hover step needs the chart: if the user switched it to "Tabelle",
    // show the chart for this step and switch back afterwards.
    if (step.action === 'hover' && target.dataset.view === 'table') {
      const toggle = byTestId(String(step.target).replace(/^chart-/, 'table-toggle-'));
      if (toggle && isShown(toggle)) {
        toggle.click();
        if (target.dataset.view !== 'table') r.restoreView = { target, toggle };
      }
    }
    ui.ring.classList.remove('is-on');
    await scrollToTarget(r, ui, target, step, t.smooth);
    if (r.aborted) return;

    const frac = hoverFraction(step);
    const sweep = step.action === 'hover' && t.sweep;
    const startFrac = sweep ? clamp(frac - 0.16, 0.04, 0.96) : frac;
    const tip = tipFor(target, step, startFrac);
    ui.cursor.style.setProperty('--agent-move', `${t.move}ms`);
    placeCursor(ui, tip);
    placeCaption(ui, captionBox(ui, target, tipFor(target, step, frac), step));
    placeRing(ui, target);
    await r.wait(t.move + 20);
    if (r.aborted) return;

    target.classList.add('agent-focus');
    placeRing(ui, target);
    ui.ring.classList.add('is-on');
    r.current = { target, step, frac };

    if (step.action === 'click') {
      ui.cursor.classList.add('is-pressing');
      ripple(ui.tip);
      await r.wait(t.press);
      ui.cursor.classList.remove('is-pressing');
      if (r.aborted) return;
      target.click();
      if (String(step.target).startsWith('scenario-')) r.tourScenario = step.target;
    } else if (step.action === 'hover') {
      r.hover = { root: target, area: hoverArea(target), hit: null, entered: false, x: 0, y: 0 };
      if (sweep) {
        ui.cursor.style.setProperty('--agent-move', '70ms');
        ui.cursor.classList.add('is-linear');
        const n = 12;
        for (let k = 0; k <= n && !r.aborted; k += 1) {
          const p = tipFor(target, step, startFrac + ((frac - startFrac) * k) / n);
          placeCursor(ui, p);
          hoverAt(r.hover, p.x, p.y);
          await r.wait(70);
        }
        ui.cursor.classList.remove('is-linear');
        ui.cursor.style.setProperty('--agent-move', `${t.move}ms`);
      } else {
        hoverAt(r.hover, ui.tip.x, ui.tip.y);
      }
      // The chart may draw its tooltip on the next frame.
      await r.frame();
      if (r.aborted) return;
      placeBadge(ui, target);
    }
    if (r.aborted) return;

    // The click may re-render the page: re-measure before showing the caption.
    const live = resolveTarget(step) || target;
    if (live !== target) {
      live.classList.add('agent-focus');
      r.current.target = live;
    }
    placeRing(ui, live);
    placeCaption(ui, captionBox(ui, live, ui.tip, step));
    ui.caption.dataset.state = 'shown';
    r.phase = 'dwell';
    await r.wait(dwellFor(sentence, t));
    r.phase = 'move';
    for (const node of document.querySelectorAll('.agent-focus')) node.classList.remove('agent-focus');
    if (i < list.length - 1) ui.ring.classList.remove('is-on');
    if (r.hover) {
      hoverLeave(r.hover);
      r.hover = null;
    }
    restoreView(r);
  }

  // Puts a chart the tour switched out of "Tabelle" view back, unless the user
  // changed the view in the meantime.
  function restoreView(r) {
    const rv = r.restoreView;
    r.restoreView = null;
    if (rv && rv.target.isConnected && rv.target.dataset.view !== 'table' && rv.toggle.isConnected) rv.toggle.click();
  }

  // Follow the target when the user scrolls or the window is resized while a
  // caption is being read.
  function relayout(r) {
    if (r.aborted || r.phase !== 'dwell' || !r.current) return;
    const { target, step, frac } = r.current;
    if (!target.isConnected) return;
    const ui = r.ui;
    const parts = [ui.cursor, ui.caption, ui.ring];
    for (const p of parts) p.classList.add('is-tracking');
    const tip = tipFor(target, step, frac);
    placeCursor(ui, tip);
    placeRing(ui, target);
    placeCaption(ui, captionBox(ui, target, tip, step));
    requestAnimationFrame(() => {
      for (const p of parts) p.classList.remove('is-tracking');
    });
  }

  async function play(r) {
    const t = timing();
    const ui = buildUi();
    r.ui = ui;
    ui.cursor.style.setProperty('--agent-move', `${t.move}ms`);
    ui.cursor.style.setProperty('--agent-fade', `${t.outro}ms`);
    ui.caption.style.setProperty('--agent-fade', `${Math.max(t.captionFade, 60)}ms`);

    // Enter from the tour button (or the lower right corner).
    const { w: vw, h: vh } = viewport();
    const from = byTestId('tour-start');
    const fr = isShown(from) ? from.getBoundingClientRect() : null;
    ui.cursor.classList.add('is-tracking');
    const enter = fr ? { x: fr.left + fr.width / 2, y: fr.top + fr.height / 2 } : { x: vw - 80, y: vh - 80 };
    placeCursor(ui, { x: clamp(enter.x, MARGIN, vw - MARGIN - 40), y: clamp(enter.y, MARGIN, vh - MARGIN - 40) });
    await r.frame();
    ui.cursor.classList.remove('is-tracking');
    ui.cursor.classList.add('is-visible');

    let raf = 0;
    const onMove = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; relayout(r); });
    };
    window.addEventListener('scroll', onMove, { passive: true });
    window.addEventListener('resize', onMove);
    r.cleanups.push(() => {
      window.removeEventListener('scroll', onMove);
      window.removeEventListener('resize', onMove);
      if (raf) cancelAnimationFrame(raf);
    });

    for (let i = 0; i < list.length; i += 1) {
      if (r.aborted) return;
      await playStep(r, list[i], i, t);
    }
    if (r.aborted) return;
    ui.cursor.classList.add('is-leaving');
    ui.ring.classList.remove('is-on');
    ui.caption.dataset.state = 'leaving';
    await r.wait(t.outro);
    if (!r.aborted) teardown(r, true);
  }

  function start() {
    if (run && !run.finished) return run.promise;
    if (active) active.stop();
    const r = makeRun();
    r.cleanups = [];
    r.returnFocus = document.activeElement;
    const pressed = document.querySelector('[data-testid^="scenario-"][aria-pressed="true"]');
    r.scenarioBefore = pressed ? pressed.getAttribute('data-testid') : null;
    r.promise = new Promise((resolve) => { r.resolve = resolve; });
    run = r;
    active = { run: r, stop: () => teardown(r, false) };

    Object.assign(state, { running: true, step: 0, total: list.length, done: false, stopped: false });
    if (w) w.__tour = state;

    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') teardown(r, false);
    };
    const onClick = (e) => {
      const hit = e.target instanceof Element ? e.target.closest('[data-testid="tour-stop"]') : null;
      if (hit) teardown(r, false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick, true);
    r.cleanups.push(() => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('click', onClick, true);
    });

    play(r).catch((err) => {
      console.error('Agent-Tour abgebrochen:', err);
      teardown(r, false);
    });
    return r.promise;
  }

  function stop() {
    if (run && !run.finished) teardown(run, false);
    else if (active) active.stop();
  }

  return {
    start,
    stop,
    get state() { return state; },
    get steps() { return list; },
  };
}
