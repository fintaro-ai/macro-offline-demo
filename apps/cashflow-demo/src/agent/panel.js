// Agent panel: the timeline of the agent's hourly checks (08:00–18:00), the
// end-of-day card ("Tagesabschluss") and the "Tag im Zeitraffer" replay.
// All text comes from buildAgentLog(); this module only renders it, with
// textContent (never innerHTML for data), so imported labels stay inert.

import { buildAgentLog } from './log.js';
import { formatEUR, formatDate } from '../data/model.js';

const LEVELS = {
  ok: { label: 'OK', icon: '<circle cx="8" cy="8" r="7.25" class="agent-ico__bg"/><path d="M4.6 8.3 7 10.6 11.4 5.8" class="agent-ico__glyph"/>' },
  info: { label: 'Hinweis', icon: '<circle cx="8" cy="8" r="7.25" class="agent-ico__bg"/><path d="M8 7.2v4.1M8 4.7v.1" class="agent-ico__glyph"/>' },
  warning: { label: 'Warnung', icon: '<path d="M8 1.4 15.1 14H.9Z" class="agent-ico__bg"/><path d="M8 6v3.9M8 11.8v.1" class="agent-ico__glyph"/>' },
  critical: { label: 'Kritisch', icon: '<path d="M5.1 1h5.8L15 5.1v5.8L10.9 15H5.1L1 10.9V5.1Z" class="agent-ico__bg"/><path d="m5.6 5.6 4.8 4.8m0-4.8-4.8 4.8" class="agent-ico__glyph"/>' },
};
const PLAY_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M5 3.2v9.6L12.6 8Z"/></svg>';
const PLAY_LABEL = 'Tag im Zeitraffer abspielen';
const FIRST_HOUR = 8;
const LAST_HOUR = 18;

const VIEW = Symbol('agentPanelView');

function h(tag, cls, attrs, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  for (const c of children) if (c !== null && c !== undefined) node.append(c);
  return node;
}

function hourOf(time) {
  return Number.parseInt(String(time).slice(0, 2), 10);
}

function normalizeHour(hour) {
  const n = Math.floor(Number(hour));
  return Number.isFinite(n) ? n : LAST_HOUR;
}

function level(l) {
  return LEVELS[l] ? l : 'info';
}

function statusBadge(l) {
  const lv = level(l);
  const badge = h('span', `agent-status agent-status--${lv}`);
  const icon = h('span', 'agent-ico', { 'aria-hidden': 'true' });
  icon.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" focusable="false">${LEVELS[lv].icon}</svg>`;
  badge.append(icon, h('span', 'agent-status__label', null, LEVELS[lv].label));
  return badge;
}

function entryNode(entry, date, { animate = false, latest = false } = {}) {
  const lv = level(entry.level);
  const li = h('li', `agent-entry agent-entry--${lv}${animate ? ' is-new' : ''}${latest ? ' is-latest' : ''}`, {
    'data-testid': 'agent-log-entry',
    'data-level': lv,
    'data-time': entry.time,
  });
  const time = h('time', 'agent-entry__time', { datetime: `${date}T${entry.time}` }, entry.time);
  const rail = h('span', 'agent-entry__rail', { 'aria-hidden': 'true' }, h('span', 'agent-entry__dot'));
  const head = h('div', 'agent-entry__head', null, h('p', 'agent-entry__title', null, entry.title), statusBadge(lv));
  const body = h('div', 'agent-entry__body', null, head, h('p', 'agent-entry__text', null, entry.text));
  li.append(time, rail, body);
  return li;
}

function eodNode(log, endLevel, { animate = false } = {}) {
  const s = log.summary;
  const titleId = `agent-eod-title-${log.date}`;
  const card = h('article', `agent-eod${animate ? ' is-new' : ''}`, { 'data-testid': 'agent-eod', 'aria-labelledby': titleId });
  const head = h('header', 'agent-eod__head', null,
    h('div', 'agent-eod__heading', null,
      h('p', 'agent-eod__eyebrow', null, '18:00 · Bericht des Agenten'),
      h('h3', 'agent-eod__title', { id: titleId }, s.title)),
    statusBadge(endLevel));
  const balance = h('p', 'agent-eod__balance', null,
    h('span', 'agent-eod__balance-label', null, 'Kontostand'),
    h('span', 'agent-eod__balance-value', null, formatEUR(s.balance)));
  const bullets = h('ul', 'agent-eod__list', null, ...s.bullets.map((b) => h('li', null, null, b)));
  const steps = h('ol', 'agent-eod__steps', null, ...s.nextSteps.map((b) => h('li', null, null, b)));
  const grid = h('div', 'agent-eod__grid', null,
    h('div', 'agent-eod__col', null, h('h4', 'agent-eod__subtitle', null, 'Das Wichtigste'), bullets),
    h('div', 'agent-eod__col', null, h('h4', 'agent-eod__subtitle', null, 'Nächste Schritte'), steps));
  card.append(head, balance, grid);
  return card;
}

function metaText(log, shown, hour, playing) {
  const total = log.entries.length;
  const hh = `${String(Math.min(Math.max(hour, FIRST_HOUR), LAST_HOUR)).padStart(2, '0')}:00`;
  if (playing) return shown ? `Zeitraffer läuft · ${hh} · ${shown} von ${total} Prüfungen` : 'Zeitraffer startet um 08:00 …';
  if (!shown) return `${formatDate(log.date)} · noch keine Prüfung gelaufen`;
  return `${shown} von ${total} Prüfungen · letzter Lauf ${hh}`;
}

function emptyNote() {
  return h('p', 'agent-panel__empty', null, 'Noch kein Lauf – die erste Prüfung startet um 08:00.');
}

function cancelPlayback(el) {
  const view = el && el[VIEW];
  if (view && view.play) {
    const job = view.play;
    view.play = null;
    job.timers.forEach(clearTimeout);
    job.resolve({ cancelled: true });
  }
}

function setPlaying(view, playing) {
  const btn = view.button;
  btn.classList.toggle('is-playing', playing);
  btn.setAttribute('aria-disabled', playing ? 'true' : 'false');
  view.buttonLabel.textContent = playing ? 'Zeitraffer läuft …' : PLAY_LABEL;
  view.root.classList.toggle('is-playing', playing);
}

function buildView(el, ds, opts) {
  const log = buildAgentLog(ds);
  const endEntry = log.entries.find((e) => hourOf(e.time) === LAST_HOUR);
  const view = { el, ds, log, endLevel: endEntry ? endEntry.level : 'info', play: null, opts };

  const button = h('button', 'agent-btn agent-play', { type: 'button', 'data-testid': 'agent-play-day', 'aria-disabled': 'false' });
  const icon = h('span', 'agent-btn__icon', { 'aria-hidden': 'true' });
  icon.innerHTML = PLAY_ICON;
  const buttonLabel = h('span', 'agent-btn__label', null, PLAY_LABEL);
  button.append(icon, buttonLabel);
  button.addEventListener('click', () => {
    if (view.play) return;
    playDay(el, view.ds, { stepMs: opts.stepMs });
  });

  const meta = h('p', 'agent-panel__meta');
  const progress = h('div', 'agent-panel__progress', { 'aria-hidden': 'true' }, h('span', 'agent-panel__progress-bar'));
  const list = h('ol', 'agent-timeline', { 'aria-label': `Prüfungen des Agenten am ${formatDate(log.date)}` });
  const extra = h('div', 'agent-panel__extra');
  const feed = h('div', 'agent-feed', { 'aria-live': 'polite', 'aria-relevant': 'additions text' }, list, extra);
  const bar = h('div', 'agent-panel__bar', null, meta, button);
  const root = h('div', 'agent-panel', null, bar, progress, feed);

  Object.assign(view, { root, button, buttonLabel, meta, progress, list, extra, feed });
  el.replaceChildren(root);
  el[VIEW] = view;
  return view;
}

function fillView(view, hour, { animate = false } = {}) {
  const { log } = view;
  const shown = log.entries.filter((e) => hourOf(e.time) <= hour);
  view.list.replaceChildren(...shown.map((e, i) => entryNode(e, log.date, { animate, latest: i === shown.length - 1 })));
  view.extra.replaceChildren();
  if (!shown.length) view.extra.append(emptyNote());
  if (hour >= LAST_HOUR) view.extra.append(eodNode(log, view.endLevel, { animate }));
  view.meta.textContent = metaText(log, shown.length, hour, false);
  view.progress.style.setProperty('--agent-progress', '0');
  view.root.dataset.hour = String(hour);
  return shown.length;
}

export function renderAgentPanel(el, ds, { hour = 18, stepMs = 500 } = {}) {
  if (!el) return null;
  cancelPlayback(el);
  const hr = normalizeHour(hour);
  let view;
  try {
    view = buildView(el, ds, { stepMs });
  } catch (err) {
    console.error('Agent-Protokoll konnte nicht erstellt werden:', err);
    el.replaceChildren(h('p', 'agent-panel__empty', { role: 'alert' }, 'Das Agent-Protokoll konnte für diese Daten nicht erstellt werden.'));
    return null;
  }
  setPlaying(view, false);
  const count = fillView(view, hr);
  return { entries: count, summary: hr >= LAST_HOUR };
}

// "Zeitraffer": replays the day 08:00 → 18:00, one entry per stepMs, then the
// end-of-day card. Resolves with {cancelled:false} at the end, or with
// {cancelled:true} when the panel is re-rendered or the replay restarted.
export function playDay(el, ds, { stepMs = 500 } = {}) {
  if (!el) return Promise.resolve({ cancelled: true });
  cancelPlayback(el);
  let view = el[VIEW];
  // Reuse the panel (and its focused button) when it shows the same data.
  if (!view || view.ds !== ds || !el.contains(view.root)) {
    try {
      view = buildView(el, ds, { stepMs });
    } catch (err) {
      console.error('Zeitraffer konnte nicht starten:', err);
      return Promise.resolve({ cancelled: true });
    }
  }
  const { log } = view;
  const delay = Math.max(0, Number(stepMs) || 0);
  const entries = log.entries;
  const total = entries.length + 1;

  return new Promise((resolve) => {
    const job = { timers: [], resolve };
    view.play = job;
    setPlaying(view, true);
    view.list.replaceChildren();
    view.extra.replaceChildren();
    view.meta.textContent = metaText(log, 0, FIRST_HOUR - 1, true);
    view.progress.style.setProperty('--agent-progress', '0');

    let i = 0;
    const tick = () => {
      if (view.play !== job) return;
      if (i < entries.length) {
        const prev = view.list.querySelector('.is-latest');
        if (prev) prev.classList.remove('is-latest');
        view.list.append(entryNode(entries[i], log.date, { animate: true, latest: true }));
        i += 1;
        view.meta.textContent = metaText(log, i, hourOf(entries[i - 1].time), true);
        view.progress.style.setProperty('--agent-progress', String(i / total));
        view.root.dataset.hour = String(hourOf(entries[i - 1].time));
        job.timers.push(setTimeout(tick, delay));
        return;
      }
      const endHour = entries.length ? hourOf(entries[entries.length - 1].time) : LAST_HOUR;
      if (endHour >= LAST_HOUR) view.extra.append(eodNode(log, view.endLevel, { animate: true }));
      view.progress.style.setProperty('--agent-progress', '1');
      view.meta.textContent = metaText(log, entries.length, endHour, false);
      view.play = null;
      setPlaying(view, false);
      resolve({ cancelled: false });
    };
    job.timers.push(setTimeout(tick, Math.min(delay, 120)));
  });
}
