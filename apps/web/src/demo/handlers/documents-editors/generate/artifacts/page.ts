/**
 * The frame every seeded HTML artifact shares: one self-contained page with
 * inline CSS, inline script and inline SVG charts, and nothing it loads from
 * anywhere. The app shows it in the Code block's sandboxed `srcdoc` frame,
 * which inherits the demo's CSP and gets no theme message from the app, so
 * the page follows `prefers-color-scheme` itself.
 *
 * Chart colours follow a validated categorical, sequential and status
 * palette with separate light and dark steps; text keeps the text inks.
 */
import { runtimeWorldText } from '../../../../seed/world/rewrite';
import type { DemoLocale } from '../../../../store/types';

export const COMPANY = 'Alpenblick Software GmbH';

export const NUMBER_LOCALE: Record<DemoLocale, string> = {
  de: 'de-DE',
  en: 'en-US',
};

export function pick<T>(locale: DemoLocale, de: T, en: T): T {
  return locale === 'de' ? de : en;
}

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ] ?? char
  );
}

/** JSON that cannot close the script element it sits in. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const BASE_CSS = String.raw`
:root{color-scheme:light;--bg:#f6f6f4;--surface:#ffffff;--ink:#191919;--ink-2:#666666;--line:#e4e4e0;--grid:#ededea;--s1:#257de0;--s2:#f47230;--s3:#00b894;--pos:#257de0;--neg:#ec4647;--good:#0aac23;--warn:#d28e05;--crit:#dc3c3d;--idle:#8a8a8a;--seq1:#84b9f3;--seq2:#519ced;--seq3:#257de0;--seq4:#1b64be;--seq5:#0e3d7e;--chip:#efefec;--tip:#191919;--tip-ink:#ffffff;--focus:#257de0}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#111111;--surface:#191919;--ink:#efefef;--ink-2:#9c9c9c;--line:#2e2e2e;--grid:#262626;--s1:#338ced;--s2:#e76624;--s3:#00a888;--pos:#338ced;--neg:#eb6263;--good:#0aac23;--warn:#fbb315;--crit:#eb6263;--idle:#7a7a7a;--seq1:#1757ac;--seq2:#1b64be;--seq3:#2370cd;--seq4:#338ced;--seq5:#6aabf1;--chip:#242424;--tip:#efefef;--tip-ink:#191919;--focus:#338ced}}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink)}
body{font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:1180px;margin:0 auto;padding:24px 20px 40px}
header{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:16px}
.kicker{margin:0 0 4px;color:var(--ink-2);font-size:12px;letter-spacing:.02em}
h1{margin:0;font-size:22px;font-weight:650;letter-spacing:-.01em}
.lede{margin:4px 0 0;color:var(--ink-2);font-size:13px}
.stamp{color:var(--ink-2);font-size:12px}
.badge{display:inline-block;color:var(--ink-2);background:var(--chip);border-radius:999px;padding:2px 9px;font-size:12px;cursor:help}
.neg{color:var(--neg)}
.filters{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px}
.filters .label{color:var(--ink-2);font-size:12px;margin-right:4px}
.chip{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:4px 12px;font:inherit;font-size:13px;cursor:pointer}
.chip:hover{background:var(--chip)}
.chip[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--surface)}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.tile,.card{background:var(--surface);border:1px solid var(--line);border-radius:10px}
.tile{padding:14px 16px}
.tile .label{color:var(--ink-2);font-size:12px}
.tile .value{font-size:24px;font-weight:650;font-variant-numeric:tabular-nums;margin-top:2px}
.tile .note{color:var(--ink-2);font-size:12px;margin-top:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;margin-top:12px}
.wide{grid-column:1/-1}
.card{padding:16px;min-width:0}
.card h2{font-size:14px;font-weight:600;margin:0}
.card .sub{color:var(--ink-2);font-size:12px;margin:2px 0 10px}
.chart{width:100%;min-height:60px}
.chart svg{display:block;overflow:visible}
.chart text{fill:var(--ink-2);font-size:11px;font-variant-numeric:tabular-nums}
.gridline{stroke:var(--grid);stroke-width:1}
.axis{stroke:var(--line);stroke-width:1}
.ref{stroke:var(--ink-2);stroke-width:1;stroke-dasharray:4 4}
.cross{stroke:var(--ink-2);stroke-width:1}
.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:var(--ink-2);margin:0 0 8px}
.sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.sw.line{height:2px;border-radius:1px;vertical-align:3px;width:14px}
.sw.dash{height:0;border-top:1px dashed var(--ink-2);background:none;vertical-align:3px;width:14px}
.tablewrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;color:var(--ink-2);font-weight:500;border-bottom:1px solid var(--line);padding:6px 8px;white-space:nowrap}
td{padding:7px 8px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums;vertical-align:top}
tr:last-child td{border-bottom:0}
.num{text-align:right}
.muted{color:var(--ink-2)}
.empty{color:var(--ink-2);padding:16px 8px;text-align:center}
.status{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.status i{font-style:normal;font-size:10px;line-height:1}
.status.good i{color:var(--good)}.status.warn i{color:var(--warn)}.status.crit i{color:var(--crit)}.status.idle i{color:var(--idle)}.status.done i{color:var(--s1)}
.hbars{display:flex;flex-direction:column;gap:2px}
.hrow{display:grid;grid-template-columns:minmax(90px,140px) 1fr minmax(70px,auto);align-items:center;gap:10px;padding:4px 0;border-radius:6px}
.hrow:hover{background:var(--chip)}
.hl{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ht{height:14px}
.hb{display:block;height:100%;border-radius:0 4px 4px 0;min-width:2px}
.hv{text-align:right;font-variant-numeric:tabular-nums;font-size:13px}
.progress{display:flex;align-items:center;gap:8px}
.progress .track{flex:1;height:6px;border-radius:3px;background:var(--chip);min-width:60px}
.progress .fill{display:block;height:100%;border-radius:3px;background:var(--s1)}
.progress span:last-child{font-variant-numeric:tabular-nums;font-size:12px;color:var(--ink-2);min-width:34px;text-align:right}
.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px 20px}
.control label{display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px}
.control output{font-variant-numeric:tabular-nums;font-weight:600}
input[type=range]{width:100%;accent-color:var(--s1)}
#tip{position:fixed;left:0;top:0;pointer-events:none;background:var(--tip);color:var(--tip-ink);font-size:12px;line-height:1.4;padding:6px 8px;border-radius:6px;opacity:0;transition:opacity .12s;z-index:10;max-width:280px;white-space:pre-line;font-variant-numeric:tabular-nums}
footer{color:var(--ink-2);font-size:12px;margin-top:16px}
@media (max-width:560px){main{padding:16px 12px 32px}h1{font-size:19px}.tile .value{font-size:20px}.grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;

/**
 * Formatting, a shared tooltip and three chart forms (line or area with a
 * crosshair, columns with a hover per column, horizontal bars). Plain ES5
 * so any frame runs it; it reads `DATA.numberLocale`.
 */
const CLIENT_LIB = String.raw`
var LOC = DATA.numberLocale;
// Negative numbers take the typographic minus, directly before the number.
function nf(o){ var f = new Intl.NumberFormat(LOC, o); return { format: function(v){ return f.format(v).replace(/^-\s?/, '\u2212'); } }; }
function num(v, d){ d = d || 0; return nf({ minimumFractionDigits: d, maximumFractionDigits: d }).format(v); }
function eur(v){ return nf({ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v); }
function keur(v){ return nf({ style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: Math.abs(v) >= 1e6 ? 2 : 0 }).format(v); }
function pct(v, d){ return nf({ style: 'percent', minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(v); }
function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return '&#' + c.charCodeAt(0) + ';'; }); }
function byId(id){ return document.getElementById(id); }
function addDays(days){ var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + days); return d; }
function dateText(d, o){ return new Intl.DateTimeFormat(LOC, o || { day: 'numeric', month: 'short' }).format(d); }

var tip = document.createElement('div');
tip.id = 'tip';
tip.setAttribute('role', 'tooltip');
document.body.appendChild(tip);
function showTip(text, x, y){
  tip.textContent = text;
  tip.style.opacity = '1';
  var w = tip.offsetWidth, h = tip.offsetHeight;
  var left = Math.max(8, Math.min(x + 14, window.innerWidth - w - 8));
  var top = y - h - 12 < 8 ? y + 18 : y - h - 12;
  tip.style.transform = 'translate(' + left + 'px,' + top + 'px)';
}
function hideTip(){ tip.style.opacity = '0'; }
document.addEventListener('pointermove', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
  if (t) showTip(t.getAttribute('data-tip'), e.clientX, e.clientY);
  else if (!(e.target && e.target.closest && e.target.closest('[data-cross]'))) hideTip();
});
document.addEventListener('pointerleave', hideTip);
window.addEventListener('scroll', hideTip, true);

function chips(host, options, value, onChange){
  function draw(){
    host.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === value)); });
  }
  host.innerHTML += options.map(function(o){ return '<button type="button" class="chip" data-value="' + esc(o.value) + '">' + esc(o.label) + '</button>'; }).join('');
  host.addEventListener('click', function(e){
    var b = e.target.closest('button[data-value]');
    if (!b) return;
    value = b.getAttribute('data-value');
    draw();
    onChange(value);
  });
  draw();
}

function niceMax(v){
  if (v <= 0) return 1;
  var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
  var n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function chartWidth(host){ return Math.max(260, Math.floor(host.clientWidth || 600)); }
function yScale(values, top, height){
  var lo = Math.min(0, Math.min.apply(null, values)), hi = Math.max(0, Math.max.apply(null, values));
  hi = hi > 0 ? niceMax(hi) : 0;
  lo = lo < 0 ? -niceMax(-lo) : 0;
  if (hi === lo) hi = lo + 1;
  return { lo: lo, hi: hi, at: function(v){ return top + height - (v - lo) / (hi - lo) * height; } };
}
function gridLines(s, y, left, right, fmt){
  var out = '';
  for (var g = 0; g <= 4; g++) {
    var v = s.lo + (s.hi - s.lo) * g / 4, py = s.at(v).toFixed(1);
    out += '<line class="gridline" x1="' + left + '" x2="' + right + '" y1="' + py + '" y2="' + py + '"/>';
    out += '<text x="' + (left - 8) + '" y="' + (+py + 4) + '" text-anchor="end">' + esc(fmt(v, true)) + '</text>';
  }
  return out;
}
function xLabels(labels, x, bottom, room){
  var step = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(room / 56)))), out = '';
  labels.forEach(function(l, i){ if (i % step === 0) out += '<text x="' + x(i).toFixed(1) + '" y="' + bottom + '" text-anchor="middle">' + esc(l) + '</text>'; });
  return out;
}

/** o: { label, labels, series: [{ name, values, color, area }], refs: [{ value, name }], fmt, height } */
function lineChart(host, o){
  var w = chartWidth(host), h = o.height || 220, pl = 58, pr = 14, pt = 10, pb = 26;
  var iw = w - pl - pr, ih = h - pt - pb, n = o.labels.length;
  var all = [];
  o.series.forEach(function(s){ all = all.concat(s.values); });
  (o.refs || []).forEach(function(r){ all.push(r.value); });
  var s = yScale(all, pt, ih);
  function x(i){ return pl + (n < 2 ? iw / 2 : i * iw / (n - 1)); }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(o.label) + '">';
  out += gridLines(s, s.at, pl, w - pr, o.fmt);
  out += xLabels(o.labels, x, h - 6, iw);
  (o.refs || []).forEach(function(r){
    var py = s.at(r.value).toFixed(1);
    out += '<line class="ref" x1="' + pl + '" x2="' + (w - pr) + '" y1="' + py + '" y2="' + py + '"/>';
    out += '<text x="' + (w - pr) + '" y="' + (py - 5) + '" text-anchor="end">' + esc(r.name) + '</text>';
  });
  o.series.forEach(function(sr){
    var pts = sr.values.map(function(v, i){ return x(i).toFixed(1) + ',' + s.at(v).toFixed(1); });
    if (sr.area) out += '<path d="M' + pts.join('L') + 'L' + x(n - 1).toFixed(1) + ',' + s.at(Math.max(s.lo, 0)).toFixed(1) + 'L' + x(0).toFixed(1) + ',' + s.at(Math.max(s.lo, 0)).toFixed(1) + 'Z" fill="' + sr.color + '" fill-opacity=".12"/>';
    out += '<path d="M' + pts.join('L') + '" fill="none" stroke="' + sr.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
  });
  out += '<line class="cross" y1="' + pt + '" y2="' + (pt + ih) + '" visibility="hidden"/>';
  o.series.forEach(function(sr){ out += '<circle class="dot" r="4" fill="' + sr.color + '" stroke="var(--surface)" stroke-width="2" visibility="hidden"/>'; });
  out += '<rect data-cross="1" x="' + pl + '" y="' + pt + '" width="' + iw + '" height="' + ih + '" fill="transparent"/></svg>';
  host.innerHTML = out;
  var svg = host.firstChild, cross = svg.querySelector('.cross'), dots = svg.querySelectorAll('.dot'), over = svg.querySelector('[data-cross]');
  function hide(){ cross.setAttribute('visibility', 'hidden'); dots.forEach(function(d){ d.setAttribute('visibility', 'hidden'); }); hideTip(); }
  over.addEventListener('pointermove', function(e){
    var r = svg.getBoundingClientRect();
    var i = n < 2 ? 0 : Math.round((e.clientX - r.left - pl) / (iw / (n - 1)));
    i = Math.max(0, Math.min(n - 1, i));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    o.series.forEach(function(sr, k){ dots[k].setAttribute('cx', x(i)); dots[k].setAttribute('cy', s.at(sr.values[i])); dots[k].setAttribute('visibility', 'visible'); });
    showTip(o.labels[i] + '\n' + o.series.map(function(sr){ return sr.name + ': ' + o.fmt(sr.values[i]); }).join('\n'), e.clientX, e.clientY);
  });
  over.addEventListener('pointerleave', hide);
}

function columnPath(x, w, y0, y1, r){
  if (y1 <= y0) return 'M' + x + ',' + y0 + 'V' + (y1 + r) + 'Q' + x + ',' + y1 + ' ' + (x + r) + ',' + y1 + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y1 + ' ' + (x + w) + ',' + (y1 + r) + 'V' + y0 + 'Z';
  return 'M' + x + ',' + y0 + 'V' + (y1 - r) + 'Q' + x + ',' + y1 + ' ' + (x + r) + ',' + y1 + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y1 + ' ' + (x + w) + ',' + (y1 - r) + 'V' + y0 + 'Z';
}

/** o: { label, labels, values, color(v, i), tip(i), fmt, height } */
function columnChart(host, o){
  var w = chartWidth(host), h = o.height || 220, pl = 58, pr = 14, pt = 10, pb = 26;
  var iw = w - pl - pr, ih = h - pt - pb, n = o.values.length, band = iw / n;
  var bw = Math.max(4, Math.min(34, band - 2 - band * 0.3));
  var s = yScale(o.values, pt, ih);
  function x(i){ return pl + i * band + band / 2; }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(o.label) + '">';
  out += gridLines(s, s.at, pl, w - pr, o.fmt);
  out += xLabels(o.labels, x, h - 6, iw);
  var y0 = s.at(0);
  o.values.forEach(function(v, i){
    var y1 = s.at(v), r = Math.min(4, bw / 2, Math.abs(y1 - y0));
    var left = x(i) - bw / 2;
    out += '<path d="' + columnPath(+left.toFixed(1), +bw.toFixed(1), +y0.toFixed(1), +y1.toFixed(1), r) + '" fill="' + o.color(v, i) + '"/>';
  });
  out += '<line class="axis" x1="' + pl + '" x2="' + (w - pr) + '" y1="' + y0.toFixed(1) + '" y2="' + y0.toFixed(1) + '"/>';
  o.values.forEach(function(v, i){
    out += '<rect x="' + (pl + i * band).toFixed(1) + '" y="' + pt + '" width="' + band.toFixed(1) + '" height="' + ih + '" fill="transparent" data-tip="' + esc(o.tip ? o.tip(i) : o.labels[i] + ': ' + o.fmt(v)) + '"/>';
  });
  host.innerHTML = out + '</svg>';
}

/** rows: [{ label, value, color, tip }] */
function hbars(host, rows, fmt){
  var max = Math.max.apply(null, rows.map(function(r){ return r.value; }).concat([1]));
  host.innerHTML = '<div class="hbars">' + rows.map(function(r){
    return '<div class="hrow" data-tip="' + esc(r.tip || (r.label + ': ' + fmt(r.value))) + '"><span class="hl">' + esc(r.label) + '</span><span class="ht"><span class="hb" style="width:' + (r.value / max * 100).toFixed(1) + '%;background:' + r.color + '"></span></span><span class="hv">' + esc(fmt(r.value)) + '</span></div>';
  }).join('') + '</div>';
}

function onResize(fn){
  var timer;
  window.addEventListener('resize', function(){ clearTimeout(timer); timer = setTimeout(fn, 80); });
}
`;

export type ArtifactPage = {
  locale: DemoLocale;
  title: string;
  /** Department or source line above the title. */
  kicker: string;
  lede: string;
  body: string;
  footer: string;
  data: Record<string, unknown>;
  /** The page's own script; runs after `DATA` and the shared helpers. */
  script: string;
  /** Extra CSS for parts only this page has, after the shared styles. */
  css?: string;
  /** A short note beside the title, e.g. that the values are sample data. */
  badge?: { label: string; title: string };
};

/** One self-contained HTML document: no external stylesheet, font, image or script. */
export function artifactPage(page: ArtifactPage): string {
  const data = { ...page.data, numberLocale: NUMBER_LOCALE[page.locale] };
  return runtimeWorldText(`<!doctype html>
<html lang="${page.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(page.title)}</title>
<style>${BASE_CSS}${page.css ?? ''}</style>
</head>
<body>
<main>
<header>
<div>
<p class="kicker">${escapeHtml(COMPANY)} · ${escapeHtml(page.kicker)}</p>
<h1>${escapeHtml(page.title)}</h1>
<p class="lede">${escapeHtml(page.lede)}</p>
</div>
<p class="stamp" id="stamp"></p>${
    page.badge
      ? `
<span class="badge" title="${escapeHtml(page.badge.title)}">${escapeHtml(page.badge.label)}</span>`
      : ''
  }
</header>
${page.body}
<footer>${escapeHtml(page.footer)}</footer>
</main>
<script>
var DATA = ${scriptJson(data)};
${CLIENT_LIB}
byId('stamp').textContent = DATA.stampLabel ? DATA.stampLabel + ' ' + dateText(new Date(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
${page.script}
</script>
</body>
</html>
`);
}
