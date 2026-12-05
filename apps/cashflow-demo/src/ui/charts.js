// Hand-drawn SVG charts: line (balance + forecast), grouped columns and
// horizontal bars. No data logic lives here; the caller passes ready series.
//
// Every chart renders into its container `el`:
//   - an optional legend (only for >= 2 series),
//   - one <svg role="img" aria-label=…>,
//   - one tooltip [data-testid="chart-tooltip"],
//   - a table twin (shown when the container has data-view="table").
// Hover works with pointer, mouse (also synthetic events dispatched on `el`)
// and keyboard (the svg is focusable; arrows, Home/End, PageUp/PageDown).
// Charts re-render when their width changes (one ResizeObserver per container).
// Colours come from CSS classes in styles.css, so a theme switch needs no redraw.
// Labels are inserted with textContent only (they may come from imported files).

import { addDays, daysBetween } from '../data/model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const BAR_MAX = 24;
const BAR_RADIUS = 4;
const BAR_GAP = 2;
let chartSeq = 0;

// ---------- DOM helpers ----------

function svgNode(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null && v !== false) node.setAttribute(k, String(v));
    }
  }
  if (parent) parent.appendChild(node);
  return node;
}

function svgText(parent, str, attrs) {
  const node = svgNode('text', attrs, parent);
  node.textContent = str;
  return node;
}

function htmlNode(tag, { cls, text, attrs } = {}, parent) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (parent) parent.appendChild(node);
  return node;
}

let measureCtx = null;
function textWidth(str, size = 12, weight = 400) {
  if (measureCtx === null) {
    try {
      measureCtx = document.createElement('canvas').getContext('2d') || false;
    } catch {
      measureCtx = false;
    }
  }
  const s = String(str);
  if (!measureCtx) return s.length * size * 0.6;
  measureCtx.font = `${weight} ${size}px ${FONT}`;
  return measureCtx.measureText(s).width;
}

// Shortens a label with an ellipsis until it fits maxWidth.
function fitText(str, maxWidth, size = 12, weight = 400) {
  const s = String(str);
  if (textWidth(s, size, weight) <= maxWidth) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (textWidth(`${s.slice(0, mid).trimEnd()}…`, size, weight) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${s.slice(0, lo).trimEnd()}…` : '…';
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const crisp = (v) => Math.round(v) + 0.5;

// ---------- number formatting for axes (de-AT style: 1.234,5) ----------

function groupThousands(intStr) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Axis ticks use tabular figures, where a hyphen-minus is widened and centred
// ('- 10 Tsd.'); the true minus sign U+2212 fills the figure box like '+'.
function formatNumberDE(v, decimals = 0) {
  const fixed = Math.abs(v).toFixed(decimals);
  const [i, f] = fixed.split('.');
  const neg = v < 0 && Number(fixed) !== 0;
  return `${neg ? '\u2212' : ''}${groupThousands(i)}${f ? `,${f}` : ''}`;
}

// Same for formatted values shown with tabular figures (tooltips, value labels, table cells).
function tabMinus(str) {
  return String(str).replace(/^-/, '\u2212');
}

// One style per axis: in full below 10.000, compact ("20 Tsd.") on an axis that reaches it.
function tickFormatter(ticks) {
  const maxAbs = Math.max(0, ...ticks.map((t) => Math.abs(t)));
  if (maxAbs >= 10000) {
    const fractional = ticks.some((t) => Math.abs(t / 1000 - Math.round(t / 1000)) > 1e-9);
    return (v) => (v === 0 ? '0' : `${formatNumberDE(v / 1000, fractional ? 1 : 0)} Tsd.`);
  }
  return (v) => formatNumberDE(v, 0);
}

function niceTicks(min, max, count) {
  let lo = min;
  let hi = max;
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  lo = Math.floor(lo / step + 1e-9) * step;
  hi = Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 1e6; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi, step, ticks };
}

// Rounded data end (4px), square at the baseline.
function columnPath(x, baseY, topY, w) {
  const h = baseY - topY;
  if (!(h > 0) || !(w > 0)) return '';
  const r = Math.min(BAR_RADIUS, h, w / 2);
  return `M${x},${baseY}V${topY + r}A${r},${r} 0 0 1 ${x + r},${topY}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${topY + r}V${baseY}Z`;
}

function barPathH(x0, y, w, h) {
  if (!(w > 0) || !(h > 0)) return '';
  const r = Math.min(BAR_RADIUS, w, h / 2);
  return `M${x0},${y}H${x0 + w - r}A${r},${r} 0 0 1 ${x0 + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x0 + w - r},${y + h}H${x0}Z`;
}

// ---------- shared chart frame ----------

function mount(el, kind, opts, setup, draw) {
  let st = el.__chart;
  if (!st || st.kind !== kind) {
    if (st && st.ro) st.ro.disconnect();
    el.textContent = '';
    st = { kind, id: `chart-${++chartSeq}`, width: 0 };
    el.__chart = st;
    el.classList.add('chart');
    if (!el.dataset.view) el.dataset.view = 'chart';
    st.legend = htmlNode('ul', { cls: 'chart-legend', attrs: { 'aria-label': 'Legende' } }, el);
    st.plot = htmlNode('div', { cls: 'chart-svg-wrap' }, el);
    st.tooltip = htmlNode('div', {
      cls: 'chart-tooltip',
      attrs: { 'data-testid': 'chart-tooltip', role: 'status', 'aria-live': 'polite' },
    }, el);
    st.tooltip.hidden = true;
    st.tableWrap = htmlNode('div', { cls: 'chart-table-wrap', attrs: { tabindex: '0' } }, el);
    bindPointer(el, st);
    if ('ResizeObserver' in window) {
      st.ro = new ResizeObserver(() => {
        const w = Math.floor(el.clientWidth);
        if (w > 0 && Math.abs(w - st.width) >= 1) {
          st.width = w;
          st.redraw();
        }
      });
      st.ro.observe(el);
    }
  }
  st.opts = opts || {};
  st.cur = undefined;
  st.redraw = () => {
    hideTooltip(st);
    st.plot.textContent = '';
    st.svg = null;
    st.hit = null;
    draw(el, st);
  };
  st.width = Math.floor(el.clientWidth) || st.width || 640;
  setup(el, st);
  st.redraw();
}

function bindPointer(el, st) {
  const onMove = (e) => {
    if (el.dataset.view === 'table' || !st.svg || !st.hit) return;
    const r = st.svg.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (x < 0 || y < 0 || x > r.width || y > r.height) {
      hideTooltip(st);
      return;
    }
    st.hit(x, y);
  };
  el.addEventListener('pointermove', onMove);
  el.addEventListener('mousemove', onMove);
  el.addEventListener('pointerdown', onMove);
  const onLeave = (e) => {
    if (e.relatedTarget && el.contains(e.relatedTarget)) return;
    if (st.svg && document.activeElement === st.svg && st.svg.matches(':focus-visible')) return;
    hideTooltip(st);
  };
  el.addEventListener('pointerleave', onLeave);
  el.addEventListener('mouseleave', onLeave);
}

function bindKeys(st) {
  const node = st.svg;
  node.addEventListener('focus', () => { if (st.focusDefault) st.focusDefault(); });
  node.addEventListener('blur', () => hideTooltip(st));
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideTooltip(st);
      return;
    }
    if (st.key && st.key(e.key, e.shiftKey)) e.preventDefault();
  });
}

function hideTooltip(st) {
  if (st.tooltip) st.tooltip.hidden = true;
  if (st.clearHover) st.clearHover();
}

// content: {title, rows:[{key, value, label}], note?}; (ax, ay) = anchor in svg coordinates.
// The tooltip never covers what it describes:
//   - beside the anchor: right of ax, or left of opt.ax0 (the anchor's left
//     edge, e.g. a column group; defaults to ax), vertically centred on ay;
//   - when neither side has room (narrow charts): above the anchor, else below
//     opt.below (default: just under ay). It may rise over the legend and up to
//     TIP_RISE px above the chart, which is better than hiding the inspected
//     point or bar;
//   - opt.band = {top, bottom} (a bar row): below that row, else above it,
//     right-aligned to ax.
const TIP_RISE = 64;

function showTooltip(el, st, content, ax, ay, opt = {}) {
  const tip = st.tooltip;
  tip.textContent = '';
  htmlNode('div', { cls: 'tt-title', text: content.title }, tip);
  for (const row of content.rows) {
    const line = htmlNode('div', { cls: 'tt-row' }, tip);
    htmlNode('span', { cls: `tt-key ${row.key || 'none'}`, attrs: { 'aria-hidden': 'true' } }, line);
    htmlNode('span', { cls: 'tt-val', text: tabMinus(row.value) }, line);
    htmlNode('span', { cls: 'tt-lab', text: row.label }, line);
  }
  if (content.note) htmlNode('div', { cls: 'tt-note', text: content.note }, tip);
  tip.hidden = false;

  const elRect = el.getBoundingClientRect();
  const svgRect = st.svg.getBoundingClientRect();
  const ox = svgRect.left - elRect.left;
  const oy = svgRect.top - elRect.top;
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  const maxW = el.clientWidth;
  const gap = 14;
  const fitX = (x) => clamp(x, 0, Math.max(0, maxW - tw));
  let left;
  let top;
  if (opt.band) {
    left = fitX(ox + ax - tw);
    const below = oy + opt.band.bottom + 8;
    const above = oy + opt.band.top - th - 8;
    top = below + th <= oy + svgRect.height || above < 0 ? below : above;
  } else {
    const ax0 = Number.isFinite(opt.ax0) ? opt.ax0 : ax;
    const centred = clamp(oy + ay - th / 2, oy, Math.max(oy, oy + svgRect.height - th));
    if (ox + ax + gap + tw <= maxW) {
      left = ox + ax + gap;
      top = centred;
    } else if (ox + ax0 - gap - tw >= 0) {
      left = ox + ax0 - gap - tw;
      top = centred;
    } else {
      left = fitX(ox + (ax0 + ax) / 2 - tw / 2);
      const above = oy + ay - th - 12;
      top = above >= -TIP_RISE ? above : oy + (Number.isFinite(opt.below) ? opt.below : ay) + 12;
    }
  }
  tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

function renderLegend(st, items) {
  const box = st.legend;
  box.textContent = '';
  box.hidden = items.length === 0;
  for (const it of items) {
    const li = htmlNode('li', { cls: 'legend-item' }, box);
    const extra = [it.slot ? `k-${it.slot}` : '', it.dashed ? 'dashed' : '', it.level ? `level-${it.level}` : '']
      .filter(Boolean).join(' ');
    htmlNode('span', { cls: `lg-${it.type} ${extra}`.trim(), attrs: { 'aria-hidden': 'true' } }, li);
    htmlNode('span', { text: it.label }, li);
  }
}

function renderTable(st, { caption, head, rows, numericFrom = 1 }) {
  const wrap = st.tableWrap;
  wrap.textContent = '';
  const table = htmlNode('table', { cls: 'data-table chart-table' }, wrap);
  htmlNode('caption', { cls: 'table-caption', text: caption }, table);
  const thead = htmlNode('thead', {}, table);
  const hr = htmlNode('tr', {}, thead);
  head.forEach((label, i) => htmlNode('th', { cls: i >= numericFrom ? 'num' : '', text: label, attrs: { scope: 'col' } }, hr));
  const tbody = htmlNode('tbody', {}, table);
  for (const row of rows) {
    const tr = htmlNode('tr', {}, tbody);
    row.forEach((cell, i) => {
      // Row headers are text (tabular figures would widen hyphens in labels);
      // only dates get tabular figures, via the "date" class.
      if (i === 0) htmlNode('th', { cls: /^\d{2}\.\d{2}\.\d{4}$/.test(cell) ? 'date' : '', text: cell, attrs: { scope: 'row' } }, tr);
      else htmlNode('td', { cls: i >= numericFrom ? 'num' : '', text: i >= numericFrom ? tabMinus(cell) : cell }, tr);
    });
  }
  return table;
}

function renderEmpty(st, message) {
  htmlNode('div', { cls: 'chart-empty', text: message }, st.plot);
}

// ---------- line chart ----------

export function renderLineChart(el, opts) {
  mount(el, 'line', opts, setupLine, drawLine);
}

function lineSeries(o) {
  return (o.series || [])
    .filter((s) => s && Array.isArray(s.points) && s.points.length)
    .map((s, i) => ({ ...s, slot: s.slot || 1, index: i }));
}

function splitDateOf(o, series) {
  if (o.splitDate) return o.splitDate;
  const dashed = series.find((s) => s.dashed);
  return dashed ? dashed.points[0].date : null;
}

function setupLine(el, st) {
  const o = st.opts;
  const series = lineSeries(o);
  const formatY = o.formatY || ((v) => formatNumberDE(v, 2));
  const formatX = o.formatX || String;
  const legend = series.length >= 2
    ? series.map((s) => ({ type: 'line', slot: s.slot, dashed: !!s.dashed, label: s.label }))
    : [];
  if (legend.length && Number.isFinite(o.reserve)) {
    legend.push({ type: 'ref', label: o.reserveLabel || `Reserve ${formatY(o.reserve)}` });
  }
  for (const mk of o.markers || []) if (mk.label) legend.push({ type: 'marker', level: mk.level || 'warning', label: mk.label });
  renderLegend(st, legend);

  // Table twin: daily values would be hundreds of rows, so long ranges list each
  // month's last day plus the split date ("today") and marked dates.
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort();
  const maps = series.map((s) => new Map(s.points.map((p) => [p.date, p.balance])));
  let rows = dates;
  let caption = o.tableCaption || o.ariaLabel || '';
  if (dates.length > 62) {
    const keep = new Set([dates[0], dates[dates.length - 1]]);
    const split = splitDateOf(o, series);
    if (split) keep.add(split);
    for (const mk of o.markers || []) keep.add(mk.date);
    for (let i = 0; i < dates.length - 1; i++) {
      if (dates[i].slice(0, 7) !== dates[i + 1].slice(0, 7)) keep.add(dates[i]);
    }
    rows = dates.filter((d) => keep.has(d));
    caption = `${caption} – je Monatsende, heute und markierte Tage`.replace(/^ – /, '');
  }
  renderTable(st, {
    caption,
    head: [o.xLabel || 'Datum', ...series.map((s) => s.label)],
    rows: rows.map((d) => [formatX(d), ...maps.map((m) => (m.has(d) ? formatY(m.get(d)) : '–'))]),
  });
}

function drawLine(el, st) {
  const o = st.opts;
  const series = lineSeries(o);
  if (!series.length) {
    renderEmpty(st, o.emptyText || 'Keine Daten vorhanden.');
    return;
  }
  const formatY = o.formatY || ((v) => formatNumberDE(v, 2));
  const formatX = o.formatX || String;
  const formatXTick = o.formatXTick || formatX;
  const hasReserve = Number.isFinite(o.reserve);

  let minD = null;
  let maxD = null;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const s of series) {
    for (const p of s.points) {
      if (minD === null || p.date < minD) minD = p.date;
      if (maxD === null || p.date > maxD) maxD = p.date;
      if (p.balance < minV) minV = p.balance;
      if (p.balance > maxV) maxV = p.balance;
    }
  }
  const W = st.width;
  const H = W < 560 ? 250 : 320;
  const lo = Math.min(0, minV, hasReserve ? o.reserve : Infinity);
  const hi = Math.max(maxV, hasReserve ? o.reserve : -Infinity);
  const yt = niceTicks(lo, hi, H < 300 ? 4 : 5);
  const fmtTick = o.formatTick || tickFormatter(yt.ticks);
  const labelW = Math.max(...yt.ticks.map((t) => textWidth(fmtTick(t), 12)));
  // The value at the end of the last line gets a right gutter so its label can
  // always sit beside the end dot (only where the plot keeps enough width).
  const lastEnd = series.map((s) => s.points[s.points.length - 1]).find((p) => p.date === maxD);
  const endLabelW = lastEnd ? textWidth(tabMinus(formatY(lastEnd.balance)), 12, 600) : 0;
  const gutter = W >= 560 && lastEnd ? Math.ceil(endLabelW) + 14 : 0;
  const m = { top: 26, right: Math.max(14, gutter), bottom: 30, left: Math.ceil(labelW) + 12 };
  const pw = Math.max(20, W - m.left - m.right);
  const ph = H - m.top - m.bottom;
  const span = Math.max(1, daysBetween(minD, maxD));
  const xOf = (d) => m.left + (daysBetween(minD, d) / span) * pw;
  const yOf = (v) => m.top + ((yt.hi - v) / (yt.hi - yt.lo)) * ph;
  const baseY = m.top + ph;

  const svg = svgNode('svg', {
    class: 'chart-svg',
    width: W,
    height: H,
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': o.ariaLabel || '',
    tabindex: 0,
  }, st.plot);
  st.svg = svg;

  // grid + y ticks
  const gGrid = svgNode('g', { 'aria-hidden': 'true' }, svg);
  for (const t of yt.ticks) {
    const y = crisp(yOf(t));
    const isZero = t === 0 && yt.lo < 0;
    if (t !== yt.lo) svgNode('line', { class: isZero ? 'axis' : 'grid', x1: m.left, x2: W - m.right, y1: y, y2: y }, gGrid);
    svgText(gGrid, fmtTick(t), { class: 'tick', x: m.left - 8, y: yOf(t), 'text-anchor': 'end', 'dominant-baseline': 'middle' });
  }

  // reserve zone + reference line (drawn under the data)
  let reserveY = null;
  if (hasReserve) {
    reserveY = yOf(o.reserve);
    svgNode('rect', { class: 'reserve-zone', x: m.left, y: reserveY, width: pw, height: Math.max(0, baseY - reserveY) }, gGrid);
  }

  svgNode('line', { class: 'axis', x1: m.left, x2: W - m.right, y1: crisp(baseY), y2: crisp(baseY) }, gGrid);

  // x ticks at month starts, thinned so labels never collide
  const monthStarts = [];
  let cursor = `${minD.slice(0, 7)}-01`;
  if (cursor < minD) cursor = nextMonth(cursor);
  while (cursor <= maxD) {
    monthStarts.push(cursor);
    cursor = nextMonth(cursor);
  }
  if (monthStarts.length) {
    const widest = Math.max(...monthStarts.map((d) => textWidth(formatXTick(d), 12)));
    const pxPerMonth = pw / Math.max(1, span / 30.44);
    const step = [1, 2, 3, 4, 6, 12].find((k) => k * pxPerMonth >= widest + 14) || 12;
    for (const d of monthStarts) {
      const month = Number(d.slice(5, 7)) - 1;
      if (month % step !== 0) continue;
      const x = xOf(d);
      const label = formatXTick(d);
      const half = textWidth(label, 12) / 2;
      svgNode('line', { class: 'tick-mark', x1: crisp(x), x2: crisp(x), y1: baseY, y2: baseY + 4 }, gGrid);
      if (x - half < 0 || x + half > W) continue;
      svgText(gGrid, label, { class: 'tick', x, y: baseY + 18, 'text-anchor': 'middle' });
    }
  }

  // split ("today") marker
  const split = splitDateOf(o, series);
  if (split && split > minD && split <= maxD) {
    const x = crisp(xOf(split));
    svgNode('line', { class: 'today-line', x1: x, x2: x, y1: m.top - 6, y2: baseY }, gGrid);
    const label = o.splitLabel || 'Heute';
    const half = textWidth(label, 12) / 2;
    svgText(gGrid, label, { class: 'ref-label', x: clamp(x, m.left + half, W - m.right - half), y: m.top - 12, 'text-anchor': 'middle' });
  }

  // area wash under the first solid series; it stops at the reserve line so the
  // reserve zone keeps its own tint
  const gData = svgNode('g', { 'aria-hidden': 'true' }, svg);
  const pathOf = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${xOf(p.date).toFixed(1)},${yOf(p.balance).toFixed(1)}`).join('');
  const solid = series.find((s) => !s.dashed);
  if (solid && solid.points.length > 1) {
    const pts = solid.points;
    const floorY = hasReserve ? reserveY : baseY;
    const d = `${pathOf(pts)}L${xOf(pts[pts.length - 1].date).toFixed(1)},${floorY.toFixed(1)}L${xOf(pts[0].date).toFixed(1)},${floorY.toFixed(1)}Z`;
    const clipId = `${st.id}-wash`;
    const clip = svgNode('clipPath', { id: clipId }, svgNode('defs', null, gData));
    svgNode('rect', { x: m.left, y: m.top - 2, width: pw, height: Math.max(0, floorY - m.top + 2) }, clip);
    svgNode('path', { class: 'area', d, 'clip-path': `url(#${clipId})` }, gData);
  }

  if (hasReserve) {
    svgNode('line', { class: 'reserve-line', x1: m.left, x2: W - m.right, y1: crisp(reserveY), y2: crisp(reserveY) }, gData);
  }

  for (const s of series) {
    svgNode('path', {
      class: `line k-${s.slot}${s.dashed ? ' dashed line-forecast' : ' line-actual'}`,
      'data-series': s.id,
      d: pathOf(s.points),
    }, gData);
  }

  // Label placement: a candidate box is used only when it crosses no line and
  // no label placed before it.
  const screen = series.map((s) => s.points.map((p) => [xOf(p.date), yOf(p.balance)]));
  const boxes = [];
  const boxOf = (x, y, w, anchor) => {
    const l = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
    return { l: l - 2, r: l + w + 2, t: y - 11, b: y + 4 };
  };
  const hitsLine = (box) => {
    for (const pts of screen) {
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1] || pts[i];
        if (Math.max(x1, x2) < box.l || Math.min(x1, x2) > box.r) continue;
        let ya = y1;
        let yb = y2;
        if (x2 !== x1) {
          const t1 = clamp((box.l - x1) / (x2 - x1), 0, 1);
          const t2 = clamp((box.r - x1) / (x2 - x1), 0, 1);
          ya = y1 + (y2 - y1) * t1;
          yb = y1 + (y2 - y1) * t2;
        }
        if (Math.max(ya, yb) >= box.t && Math.min(ya, yb) <= box.b) return true;
      }
    }
    return false;
  };
  const valueLabels = []; // end labels the crosshair mutes while it crosses them
  const free = (box) => box.l >= m.left - 2 && box.r <= W + 1 && box.t >= m.top - 4 && box.b <= baseY - 1
    && !hitsLine(box)
    && !boxes.some((b) => b.l < box.r && b.r > box.l && b.t < box.b && b.b > box.t);
  const place = (label, cls, candidates, { force = false, weight = 400 } = {}) => {
    const w = textWidth(label, 12, weight);
    let chosen = candidates.find((c) => free(boxOf(c.x, c.y, w, c.anchor)));
    if (!chosen && force) chosen = candidates[0];
    if (!chosen) return false;
    const box = boxOf(chosen.x, chosen.y, w, chosen.anchor);
    boxes.push(box);
    // A label lifted away from its dot gets a thin connector back to it.
    const leader = chosen.leader
      ? svgNode('line', { class: 'leader', x1: chosen.leader.x, x2: chosen.leader.x, y1: chosen.leader.y1, y2: chosen.leader.y2 }, gData)
      : null;
    const node = svgText(gData, label, { class: cls, x: chosen.x, y: chosen.y, 'text-anchor': chosen.anchor });
    if (cls === 'value-label' && node) valueLabels.push({ node, box, leader });
    return true;
  };

  // reserve label (halo keeps it legible even when it must sit on a line)
  if (hasReserve) {
    const label = o.reserveLabel || `Reserve ${formatY(o.reserve)}`;
    place(label, 'ref-label', [
      { x: m.left + 8, y: reserveY - 7, anchor: 'start' },
      { x: m.left + 8, y: reserveY + 16, anchor: 'start' },
      { x: W - m.right - 8, y: reserveY + 16, anchor: 'end' },
      { x: W - m.right - 8, y: reserveY - 7, anchor: 'end' },
    ], { force: true });
  }

  // markers (e.g. first reserve breach)
  for (const mk of o.markers || []) {
    if (!(mk.date >= minD && mk.date <= maxD) || !Number.isFinite(mk.value)) continue;
    const cx = xOf(mk.date);
    const cy = yOf(mk.value);
    svgNode('circle', { class: 'marker-ring', cx, cy, r: 7.5 }, gData);
    svgNode('circle', { class: `marker level-${mk.level || 'warning'}`, cx, cy, r: 5 }, gData);
    boxes.push({ l: cx - 8, r: cx + 8, t: cy - 8, b: cy + 8 });
  }

  // end dots and selective end labels (value at the end of each line); a label
  // that would collide is dropped – the value stays in the tooltip and table
  const ends = [];
  for (const s of series) {
    const last = s.points[s.points.length - 1];
    const cx = xOf(last.date);
    const cy = yOf(last.balance);
    svgNode('circle', { class: `dot k-${s.slot}`, cx, cy, r: 4 }, gData);
    if (!ends.some((p) => Math.abs(p.x - cx) < 2 && Math.abs(p.y - cy) < 2)) ends.push({ x: cx, y: cy, v: last.balance });
  }
  for (const e of ends) {
    const label = tabMinus(formatY(e.v));
    const w = textWidth(label, 12, 600);
    const xm = clamp(e.x, m.left + w / 2, W - m.right - w / 2);
    const atRight = e.x >= W - m.right - 1;
    const xe = Math.min(e.x, W - m.right);
    const candidates = [
      { x: xm, y: e.y - 12, anchor: 'middle' },
      { x: xm, y: e.y + 21, anchor: 'middle' },
      { x: e.x - 9, y: e.y + 4, anchor: 'end' },
      { x: e.x + 9, y: e.y + 4, anchor: 'start' },
      { x: xe, y: e.y - 12, anchor: 'end' },
      { x: xe, y: e.y + 21, anchor: 'end' },
    ];
    if (atRight) {
      // The line's final value: beside the dot in the reserved gutter first,
      // and as a last resort lifted above/below it with a connector.
      if (gutter) candidates.unshift({ x: e.x + 8, y: e.y + 4, anchor: 'start' });
      for (const lift of [30, 48, 66]) {
        candidates.push({ x: xe, y: e.y - lift, anchor: 'end', leader: { x: crisp(e.x - 1), y1: e.y - 6, y2: e.y - lift + 5 } });
      }
      for (const drop of [38, 56]) {
        candidates.push({ x: xe, y: e.y + drop, anchor: 'end', leader: { x: crisp(e.x - 1), y1: e.y + 6, y2: e.y + drop - 13 } });
      }
    }
    place(label, 'value-label', candidates, { weight: 600 });
  }

  // hover layer: crosshair + one dot per series
  const gHover = svgNode('g', { class: 'hover-layer', 'aria-hidden': 'true' }, svg);
  const cross = svgNode('line', { class: 'crosshair', y1: m.top, y2: baseY, x1: 0, x2: 0, visibility: 'hidden' }, gHover);
  const hoverDots = series.map((s) => svgNode('circle', { class: `dot k-${s.slot}`, r: 4.5, cx: 0, cy: 0, visibility: 'hidden' }, gHover));
  const maps = series.map((s) => new Map(s.points.map((p) => [p.date, p.balance])));

  const findDate = (offset) => {
    const base = clamp(Math.round(offset), 0, span);
    for (let delta = 0; delta <= span; delta++) {
      for (const cand of delta ? [base - delta, base + delta] : [base]) {
        if (cand < 0 || cand > span) continue;
        const d = addDays(minD, cand);
        if (maps.some((mp) => mp.has(d))) return { d, off: cand };
      }
    }
    return { d: minD, off: 0 };
  };

  const setIndex = (offset) => {
    const { d, off } = findDate(offset);
    st.cur = off;
    const x = xOf(d);
    cross.setAttribute('x1', crisp(x));
    cross.setAttribute('x2', crisp(x));
    cross.setAttribute('visibility', 'visible');
    // the tooltip carries the value now; a label under the crosshair would only collide with it
    for (const vl of valueLabels) {
      const muted = x >= vl.box.l - 14 && x <= vl.box.r + 14;
      vl.node.classList.toggle('is-muted', muted);
      if (vl.leader) vl.leader.classList.toggle('is-muted', muted);
    }
    const rows = [];
    let topY = baseY;
    series.forEach((s, i) => {
      const dot = hoverDots[i];
      if (!maps[i].has(d)) {
        dot.setAttribute('visibility', 'hidden');
        return;
      }
      const v = maps[i].get(d);
      const y = yOf(v);
      topY = Math.min(topY, y);
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      dot.setAttribute('visibility', 'visible');
      rows.push({ key: `k-${s.slot}${s.dashed ? ' dashed' : ''}`, value: formatY(v), label: s.label });
    });
    const note = o.tooltipNote ? o.tooltipNote(d, rows) : null;
    showTooltip(el, st, { title: formatX(d), rows, note }, x, topY);
  };

  st.clearHover = () => {
    for (const vl of valueLabels) {
      vl.node.classList.remove('is-muted');
      if (vl.leader) vl.leader.classList.remove('is-muted');
    }
    cross.setAttribute('visibility', 'hidden');
    hoverDots.forEach((dot) => dot.setAttribute('visibility', 'hidden'));
  };
  st.hit = (x) => setIndex(((x - m.left) / pw) * span);
  st.focusDefault = () => setIndex(st.cur ?? (split ? daysBetween(minD, split) : span));
  st.key = (key, shift) => {
    const cur = st.cur ?? (split ? daysBetween(minD, split) : span);
    const moves = { ArrowLeft: shift ? -7 : -1, ArrowRight: shift ? 7 : 1, PageUp: -30, PageDown: 30 };
    if (key in moves) setIndex(clamp(cur + moves[key], 0, span));
    else if (key === 'Home') setIndex(0);
    else if (key === 'End') setIndex(span);
    else return false;
    return true;
  };
  bindKeys(st);
}

function nextMonth(iso) {
  const y = Number(iso.slice(0, 4));
  const mo = Number(iso.slice(5, 7));
  return mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, '0')}-01`;
}

// ---------- grouped columns ----------

export function renderBarChart(el, opts) {
  mount(el, 'bars', opts, setupBars, drawBars);
}

function setupBars(el, st) {
  const o = st.opts;
  const series = o.series || [];
  const groups = o.groups || [];
  const formatY = o.formatY || ((v) => formatNumberDE(v, 2));
  renderLegend(st, series.length >= 2 ? series.map((s, i) => ({ type: 'rect', slot: i + 1, label: s.label })) : []);
  const withNet = groups.length > 0 && groups.every((g) => Number.isFinite(g.net));
  renderTable(st, {
    caption: o.tableCaption || o.ariaLabel || '',
    head: [o.xLabel || 'Monat', ...series.map((s) => s.label), ...(withNet ? [o.netLabel || 'Netto'] : [])],
    rows: groups.map((g) => [
      g.label,
      ...series.map((s) => formatY(Number(g.values?.[s.id]) || 0)),
      ...(withNet ? [formatY(g.net)] : []),
    ]),
  });
}

function drawBars(el, st) {
  const o = st.opts;
  const series = o.series || [];
  const groups = o.groups || [];
  if (!groups.length || !series.length) {
    renderEmpty(st, o.emptyText || 'Keine Daten vorhanden.');
    return;
  }
  const formatY = o.formatY || ((v) => formatNumberDE(v, 2));
  const valueOf = (g, s) => Math.max(0, Number(g.values?.[s.id]) || 0);
  const maxV = Math.max(0, ...groups.flatMap((g) => series.map((s) => valueOf(g, s))));

  const W = st.width;
  const H = W < 560 ? 220 : 260;
  const yt = niceTicks(0, maxV || 1, H < 240 ? 4 : 5);
  const fmtTick = o.formatTick || tickFormatter(yt.ticks);
  const labelW = Math.max(...yt.ticks.map((t) => textWidth(fmtTick(t), 12)));
  const m = { top: 10, right: 4, bottom: 28, left: Math.ceil(labelW) + 12 };
  const pw = Math.max(20, W - m.left - m.right);
  const ph = H - m.top - m.bottom;
  const baseY = m.top + ph;
  const yOf = (v) => m.top + ((yt.hi - v) / (yt.hi - yt.lo)) * ph;
  const band = pw / groups.length;
  const n = series.length;
  const barW = Math.max(2, Math.min(BAR_MAX, (band * 0.72 - BAR_GAP * (n - 1)) / n));
  const groupW = n * barW + (n - 1) * BAR_GAP;

  const svg = svgNode('svg', {
    class: 'chart-svg',
    width: W,
    height: H,
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': o.ariaLabel || '',
    tabindex: 0,
  }, st.plot);
  st.svg = svg;

  const gGrid = svgNode('g', { 'aria-hidden': 'true' }, svg);
  for (const t of yt.ticks) {
    const y = crisp(yOf(t));
    if (t !== 0) svgNode('line', { class: 'grid', x1: m.left, x2: W - m.right, y1: y, y2: y }, gGrid);
    svgText(gGrid, fmtTick(t), { class: 'tick', x: m.left - 8, y: yOf(t), 'text-anchor': 'end', 'dominant-baseline': 'middle' });
  }

  const bands = groups.map((g, i) => svgNode('rect', {
    class: 'hover-band',
    x: m.left + i * band,
    y: m.top,
    width: band,
    height: ph,
    rx: 4,
  }, gGrid));

  // x labels: thinned so they never collide; the latest group is always labelled
  const widest = Math.max(...groups.map((g) => textWidth(g.label, 12)));
  const every = Math.max(1, Math.ceil((widest + 10) / band));
  groups.forEach((g, i) => {
    if ((groups.length - 1 - i) % every !== 0) return;
    const half = textWidth(g.label, 12) / 2;
    const x = clamp(m.left + i * band + band / 2, half, W - half);
    svgText(gGrid, g.label, { class: 'tick', x, y: baseY + 18, 'text-anchor': 'middle' });
  });

  const gBars = svgNode('g', { 'aria-hidden': 'true' }, svg);
  const groupNodes = groups.map((g, i) => {
    // A group still in progress (e.g. the running month) is drawn lighter.
    const gg = svgNode('g', { class: `bar-group${g.partial ? ' is-partial' : ''}`, 'data-key': g.key }, gBars);
    const x0 = m.left + i * band + (band - groupW) / 2;
    series.forEach((s, si) => {
      const v = valueOf(g, s);
      const d = columnPath(x0 + si * (barW + BAR_GAP), baseY, yOf(v), barW);
      if (d) svgNode('path', { class: `bar k-${si + 1}`, 'data-series': s.id, d }, gg);
    });
    return gg;
  });
  svgNode('line', { class: 'axis', x1: m.left, x2: W - m.right, y1: crisp(baseY), y2: crisp(baseY), 'aria-hidden': 'true' }, svg);

  const setActive = (i) => {
    st.cur = i;
    groupNodes.forEach((gg, j) => gg.classList.toggle('dim', j !== i));
    bands.forEach((b, j) => b.classList.toggle('on', j === i));
    const g = groups[i];
    // Square keys: the swatch matches the columns and the legend.
    const rows = series.map((s, si) => ({ key: `k-${si + 1} rect`, value: formatY(valueOf(g, s)), label: s.label }));
    const note = Number.isFinite(g.net) ? `${o.netLabel || 'Netto'}: ${tabMinus(formatY(g.net))}` : (g.note || null);
    const tallest = Math.max(...series.map((s) => valueOf(g, s)));
    const gx0 = m.left + i * band + (band - groupW) / 2;
    // Anchor: the group's right edge (ax) and left edge (ax0), so a left flip
    // ends before the columns; on narrow charts above the tallest column or
    // below the axis labels.
    showTooltip(el, st, { title: g.title || g.label, rows, note }, gx0 + groupW, yOf(tallest), {
      ax0: gx0,
      below: baseY + 24,
    });
  };
  st.clearHover = () => {
    groupNodes.forEach((gg) => gg.classList.remove('dim'));
    bands.forEach((b) => b.classList.remove('on'));
  };
  st.hit = (x) => {
    const i = Math.floor((x - m.left) / band);
    if (i < 0 || i >= groups.length) {
      hideTooltip(st);
      return;
    }
    setActive(i);
  };
  st.focusDefault = () => setActive(st.cur ?? groups.length - 1);
  st.key = (key) => {
    const cur = st.cur ?? groups.length - 1;
    if (key === 'ArrowLeft') setActive(clamp(cur - 1, 0, groups.length - 1));
    else if (key === 'ArrowRight') setActive(clamp(cur + 1, 0, groups.length - 1));
    else if (key === 'Home') setActive(0);
    else if (key === 'End') setActive(groups.length - 1);
    else return false;
    return true;
  };
  bindKeys(st);
}

// ---------- horizontal bars (one series) ----------

export function renderHBarChart(el, opts) {
  mount(el, 'hbars', opts, setupHBars, drawHBars);
}

function shareText(total, sum) {
  if (!(sum > 0)) return '';
  const pct = (total / sum) * 100;
  return `${formatNumberDE(pct, pct < 10 ? 1 : 0)} %`;
}

function setupHBars(el, st) {
  const o = st.opts;
  const items = o.items || [];
  const formatValue = o.formatValue || ((v) => formatNumberDE(v, 2));
  const sum = items.reduce((s, it) => s + (Number(it.total) || 0), 0);
  renderLegend(st, []);
  renderTable(st, {
    caption: o.tableCaption || o.ariaLabel || '',
    head: [o.itemLabel || 'Kategorie', o.valueLabel || 'Betrag', 'Anteil'],
    rows: items.map((it) => [it.label, formatValue(it.total), shareText(it.total, sum)]),
  });
}

function drawHBars(el, st) {
  const o = st.opts;
  const items = (o.items || []).filter((it) => Number(it.total) > 0);
  if (!items.length) {
    renderEmpty(st, o.emptyText || 'Keine Daten im Zeitraum.');
    return;
  }
  const formatValue = o.formatValue || ((v) => formatNumberDE(v, 2));
  const sum = items.reduce((s, it) => s + Number(it.total), 0);
  const maxV = Math.max(...items.map((it) => Number(it.total)));

  const W = st.width;
  const stacked = W < 460;
  const valueW = Math.max(...items.map((it) => textWidth(formatValue(it.total), 12, 600))) + 10;
  const labelW = stacked ? 0 : Math.min(Math.round(W * 0.36), Math.ceil(Math.max(...items.map((it) => textWidth(it.label, 13)))) + 18);
  const rowH = stacked ? 46 : 38;
  const barH = stacked ? 14 : 18;
  const top = 2;
  const H = top + items.length * rowH + 2;
  const x0 = labelW;
  const maxBar = Math.max(10, W - x0 - valueW - 2);

  const svg = svgNode('svg', {
    class: 'chart-svg',
    width: W,
    height: H,
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': o.ariaLabel || '',
    tabindex: 0,
  }, st.plot);
  st.svg = svg;

  const gRows = svgNode('g', { 'aria-hidden': 'true' }, svg);
  const rowNodes = [];
  const bands = [];
  items.forEach((it, i) => {
    const y = top + i * rowH;
    bands.push(svgNode('rect', { class: 'hover-band', x: 0, y: y + 1, width: W, height: rowH - 2, rx: 6 }, gRows));
    const g = svgNode('g', { class: 'hbar-row', 'data-id': it.id }, gRows);
    const barY = stacked ? y + 24 : y + (rowH - barH) / 2;
    if (stacked) {
      svgText(g, fitText(it.label, W - 4, 13), { class: 'cat-label', x: 0, y: y + 15 });
    } else {
      svgText(g, fitText(it.label, labelW - 14, 13), { class: 'cat-label', x: 0, y: y + rowH / 2, 'dominant-baseline': 'middle' });
    }
    const w = (Number(it.total) / maxV) * maxBar;
    const d = barPathH(x0, barY, w, barH);
    if (d) svgNode('path', { class: 'bar k-1', 'data-id': it.id, d }, g);
    svgText(g, formatValue(it.total), { class: 'value-label', x: x0 + w + 6, y: barY + barH / 2, 'dominant-baseline': 'middle' });
    rowNodes.push(g);
  });
  if (!stacked) svgNode('line', { class: 'axis', x1: crisp(x0), x2: crisp(x0), y1: top, y2: H - 2, 'aria-hidden': 'true' }, svg);

  const setActive = (i) => {
    st.cur = i;
    rowNodes.forEach((g, j) => g.classList.toggle('dim', j !== i));
    bands.forEach((b, j) => b.classList.toggle('on', j === i));
    const it = items[i];
    const share = shareText(it.total, sum);
    const barY = stacked ? top + i * rowH + 24 : top + i * rowH + (rowH - barH) / 2;
    const w = (Number(it.total) / maxV) * maxBar;
    // Below the active row (above it for the last rows), never on top of it.
    const rowTop = top + i * rowH;
    showTooltip(el, st, {
      title: it.label,
      rows: [{ key: 'k-1 rect', value: formatValue(it.total), label: share ? `${share} ${o.shareLabel || 'der Summe'}` : '' }],
      note: it.note || null,
    }, Math.min(x0 + w + 6 + textWidth(formatValue(it.total), 12, 600), W), barY + barH / 2, {
      band: { top: rowTop, bottom: rowTop + rowH },
    });
  };
  st.clearHover = () => {
    rowNodes.forEach((g) => g.classList.remove('dim'));
    bands.forEach((b) => b.classList.remove('on'));
  };
  st.hit = (x, y) => {
    const i = Math.floor((y - top) / rowH);
    if (i < 0 || i >= items.length) {
      hideTooltip(st);
      return;
    }
    setActive(i);
  };
  st.focusDefault = () => setActive(st.cur ?? 0);
  st.key = (key) => {
    const cur = st.cur ?? 0;
    if (key === 'ArrowUp' || key === 'ArrowLeft') setActive(clamp(cur - 1, 0, items.length - 1));
    else if (key === 'ArrowDown' || key === 'ArrowRight') setActive(clamp(cur + 1, 0, items.length - 1));
    else if (key === 'Home') setActive(0);
    else if (key === 'End') setActive(items.length - 1);
    else return false;
    return true;
  };
  bindKeys(st);
}
