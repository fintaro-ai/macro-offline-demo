var e={de:`de-DE`,en:`en-US`};function t(e,t,n){return e===`de`?t:n}function n(e){return e.replace(/[&<>"']/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`,"'":`&#39;`})[e]??e)}function r(e){return JSON.stringify(e).replace(/</g,`\\u003c`).replace(/\u2028/g,`\\u2028`).replace(/\u2029/g,`\\u2029`)}var i=String.raw`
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
`,a=String.raw`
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
`;function o(t){let o={...t.data,numberLocale:e[t.locale]};return`<!doctype html>
<html lang="${t.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${n(t.title)}</title>
<style>${i}${t.css??``}</style>
</head>
<body>
<main>
<header>
<div>
<p class="kicker">${n(`Alpenblick Software GmbH`)} · ${n(t.kicker)}</p>
<h1>${n(t.title)}</h1>
<p class="lede">${n(t.lede)}</p>
</div>
<p class="stamp" id="stamp"></p>${t.badge?`
<span class="badge" title="${n(t.badge.title)}">${n(t.badge.label)}</span>`:``}
</header>
${t.body}
<footer>${n(t.footer)}</footer>
</main>
<script>
var DATA = ${r(o)};
${a}
byId('stamp').textContent = DATA.stampLabel ? DATA.stampLabel + ' ' + dateText(new Date(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
${t.script}
<\/script>
</body>
</html>
`}var s=124e4,c=4e5,l={subscriptions:[236e3,240700,245500,250400,255400,260500,265700,271e3,276400,281900,287500,293200],oneOff:[18e4,18e3,24e3,0,12e3,3e4,0,15e3,0,22e3,0,4e4],payroll:[168e3,168e3,171e3,171e3,171e3,342e3,174e3,174e3,174e3,174e3,348e3,174e3],rentAndOffice:[14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3,14e3],cloud:[21e3,21400,21800,22300,22700,23200,23600,24100,24600,25100,25600,26100],marketing:[18e3,53e3,53e3,18e3,18e3,22e3,18e3,18e3,26e3,18e3,18e3,18e3],taxes:[0,45e3,0,0,45e3,0,0,45e3,0,0,45e3,0],expansion:[0,0,24e3,84e3,26e3,26e3,26e3,26e3,26e3,26e3,52e3,26e3]},u=String.raw`
var T = DATA.t, P = DATA.plan;
function months(){
  var out = [], d = new Date();
  d.setDate(1);
  for (var i = 0; i < 12; i++) { d.setMonth(d.getMonth() + 1); out.push(new Date(d)); }
  return out;
}
function compute(){
  var change = +byId('scenario').value / 100, expansion = byId('expansion').checked;
  var balance = DATA.opening, rows = [];
  for (var i = 0; i < 12; i++) {
    var inflow = Math.round(P.subscriptions[i] * (1 + change)) + P.oneOff[i];
    var outflow = P.payroll[i] + P.rentAndOffice[i] + P.cloud[i] + P.marketing[i] + P.taxes[i] + (expansion ? P.expansion[i] : 0);
    balance += inflow - outflow;
    rows.push({ inflow: inflow, outflow: outflow, net: inflow - outflow, balance: balance });
  }
  return rows;
}
function render(){
  var rows = compute(), ms = months();
  var labels = ms.map(function(d){ return dateText(d, { month: 'short' }); });
  var full = ms.map(function(d){ return dateText(d, { month: 'long', year: 'numeric' }); });
  var change = +byId('scenario').value;
  byId('scenario-out').textContent = (change > 0 ? '+' : '') + pct(change / 100);
  var low = rows.reduce(function(m, r, i){ return r.balance < rows[m].balance ? i : m; }, 0);
  var avgNet = rows.reduce(function(s, r){ return s + r.net; }, 0) / 12;
  byId('t-now').textContent = eur(DATA.opening);
  byId('t-end').textContent = eur(rows[11].balance);
  byId('t-low').textContent = eur(rows[low].balance);
  byId('t-low-note').textContent = full[low];
  byId('t-net').textContent = eur(Math.round(avgNet));
  // Negative amounts carry the warning colour wherever they appear.
  ['t-end', 't-low', 't-net'].forEach(function(id){ byId(id).classList.toggle('neg', byId(id).textContent.charAt(0) === '\u2212'); });
  function cell(v){ return '<td class="num' + (v < 0 ? ' neg' : '') + '">' + eur(v) + '</td>'; }
  var below = rows.filter(function(r){ return r.balance < DATA.minimum; }).length;
  byId('t-alert').innerHTML = below
    ? '<span class="status crit"><i aria-hidden="true">■</i>' + esc(T.below.replace('{n}', num(below))) + '</span>'
    : '<span class="status good"><i aria-hidden="true">●</i>' + esc(T.above) + '</span>';
  lineChart(byId('balance'), {
    label: T.balance, labels: labels, fmt: keur,
    series: [{ name: T.balance, values: rows.map(function(r){ return r.balance; }), color: 'var(--s1)', area: true }],
    refs: [{ value: DATA.minimum, name: T.minimum }]
  });
  columnChart(byId('net'), {
    label: T.net, labels: labels, values: rows.map(function(r){ return r.net; }), fmt: keur,
    color: function(v){ return v < 0 ? 'var(--neg)' : 'var(--pos)'; },
    tip: function(i){ return full[i] + '\n' + T.inflow + ': ' + eur(rows[i].inflow) + '\n' + T.outflow + ': ' + eur(rows[i].outflow) + '\n' + T.net + ': ' + eur(rows[i].net); }
  });
  byId('rows').innerHTML = rows.map(function(r, i){
    return '<tr><td>' + esc(full[i]) + '</td>' + cell(r.inflow) + cell(r.outflow) + cell(r.net) + cell(r.balance) + '</tr>';
  }).join('');
}
byId('scenario').addEventListener('input', render);
byId('expansion').addEventListener('change', render);
render();
onResize(render);
`;function d(e){let n=(n,r)=>t(e,n,r);return o({locale:e,title:n(`Liquiditätsplanung 12 Monate`,`12-month cash flow plan`),kicker:n(`Finanzen`,`Finance`),lede:n(`Kontostand, Ein- und Auszahlungen mit Szenario für Umsatz und Expansion`,`Bank balance, receipts and payments with a revenue and expansion scenario`),footer:n(`Planwerte in Euro. Gehälter mit Urlaubs- und Weihnachtsgeld (14 Gehälter), Steuern quartalsweise. Mindestliquidität laut Finanzierungsvereinbarung.`,`Plan values in euros. Payroll includes holiday and Christmas bonuses (14 salaries), taxes quarterly. Minimum liquidity per the financing agreement.`),body:`
<section class="card" style="margin-bottom:12px">
  <div class="controls">
    <div class="control"><label for="scenario"><span>${n(`Umsatzszenario (Abos)`,`Revenue scenario (subscriptions)`)}</span><output id="scenario-out"></output></label><input id="scenario" type="range" min="-20" max="20" step="5" value="0"></div>
    <div class="control"><label for="expansion"><span>${n(`Expansion Deutschland einplanen`,`Include Germany expansion`)}</span></label><label style="justify-content:flex-start;gap:8px"><input id="expansion" type="checkbox" checked> <span class="muted">${n(`Drei Stellen und Büro München`,`Three hires and Munich office`)}</span></label></div>
  </div>
</section>
<section class="tiles">
  <div class="tile"><div class="label">${n(`Kontostand heute`,`Balance today`)}</div><div class="value" id="t-now"></div></div>
  <div class="tile"><div class="label">${n(`In 12 Monaten`,`In 12 months`)}</div><div class="value" id="t-end"></div></div>
  <div class="tile"><div class="label">${n(`Tiefster Stand`,`Lowest balance`)}</div><div class="value" id="t-low"></div><div class="note" id="t-low-note"></div></div>
  <div class="tile"><div class="label">${n(`Ø Netto pro Monat`,`Avg. net per month`)}</div><div class="value" id="t-net"></div></div>
  <div class="tile"><div class="label">${n(`Mindestliquidität`,`Minimum liquidity`)}</div><div class="value" style="font-size:16px;margin-top:8px" id="t-alert"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${n(`Kontostand`,`Bank balance`)}</h2><p class="sub">${n(`Monatsende, gestrichelt: Mindestliquidität`,`Month end, dashed: minimum liquidity`)}</p><div class="chart" id="balance"></div></div>
  <div class="card"><h2>${n(`Netto-Cashflow`,`Net cash flow`)}</h2><p class="sub">${n(`Einzahlungen minus Auszahlungen`,`Receipts minus payments`)}</p>
    <div class="legend"><span><span class="sw" style="background:var(--pos)"></span>${n(`Überschuss`,`Surplus`)}</span><span><span class="sw" style="background:var(--neg)"></span>${n(`Abfluss`,`Outflow`)}</span></div>
    <div class="chart" id="net"></div></div>
  <div class="card wide"><h2>${n(`Monatsübersicht`,`Monthly overview`)}</h2>
    <div class="tablewrap"><table><thead><tr><th>${n(`Monat`,`Month`)}</th><th class="num">${n(`Einzahlungen`,`Receipts`)}</th><th class="num">${n(`Auszahlungen`,`Payments`)}</th><th class="num">${n(`Netto`,`Net`)}</th><th class="num">${n(`Kontostand`,`Balance`)}</th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
</section>`,data:{stampLabel:n(`Stand`,`As of`),opening:s,minimum:c,plan:l,t:{balance:n(`Kontostand`,`Balance`),minimum:n(`Mindestliquidität`,`Minimum liquidity`),net:n(`Netto`,`Net`),inflow:n(`Einzahlungen`,`Receipts`),outflow:n(`Auszahlungen`,`Payments`),below:n(`{n} Monate darunter`,`{n} months below`),above:n(`Immer eingehalten`,`Always met`)}},script:u})}var f=[{key:`sophie`,name:`Sophie Wagner`},{key:`jonas`,name:`Jonas Berger`},{key:`clara`,name:`Clara Neumann`},{key:`tobias`,name:`Tobias Schmid`}],p=[{key:`lead`,de:`Lead`,en:`Lead`},{key:`qualified`,de:`Qualifiziert`,en:`Qualified`},{key:`proposal`,de:`Angebot`,en:`Proposal`},{key:`negotiation`,de:`Verhandlung`,en:`Negotiation`},{key:`upgrade`,de:`Upgrade`,en:`Upgrade`}],m=[{company:`Donautal Logistik AG`,city:`Regensburg`,stage:`proposal`,value:113760,probability:.6,owner:`sophie`,next:{de:`Rückfragen zum SLA klären`,en:`Clarify SLA questions`}},{company:`Stadtwerke Feldkirch`,city:`Feldkirch`,stage:`negotiation`,value:84e3,probability:.45,owner:`sophie`,next:{de:`Angebot bis 18.12. abgeben`,en:`Submit bid by 18 Dec`}},{company:`Hofmann Maschinenbau GmbH`,city:`Stuttgart`,stage:`qualified`,value:66e3,probability:.35,owner:`sophie`,next:{de:`Pilot mit zwei Kunden planen`,en:`Plan pilot with two customers`}},{company:`Rechenzentrum Süd GmbH`,city:`Nürnberg`,stage:`qualified`,value:42e3,probability:.3,owner:`sophie`,next:{de:`Sicherheitsfragebogen beantworten`,en:`Answer security questionnaire`}},{company:`Nordlicht Energie GmbH`,city:`Hamburg`,stage:`lead`,value:3e4,probability:.15,owner:`clara`,next:{de:`Erstgespräch vereinbaren`,en:`Book first call`}},{company:`Bergwerk Outdoor GmbH`,city:`Innsbruck`,stage:`qualified`,value:18960,probability:.4,owner:`jonas`,next:{de:`Demo Filial-App`,en:`Store app demo`}},{company:`Zirbenholz Möbelmanufaktur`,city:`Schwaz`,stage:`proposal`,value:14220,probability:.55,owner:`jonas`,next:{de:`Angebot nachfassen`,en:`Follow up on proposal`}},{company:`Kanzlei Pichler & Partner`,city:`Wien`,stage:`negotiation`,value:11400,probability:.7,owner:`clara`,next:{de:`Vertragsentwurf an Kanzlei`,en:`Send draft contract`}},{company:`Bäckerei Steinbauer GmbH`,city:`Linz`,stage:`upgrade`,value:9480,probability:.8,owner:`jonas`,next:{de:`Upgrade-Angebot nachfassen`,en:`Follow up on upgrade offer`}},{company:`Moser Steuerberatung`,city:`Wien`,stage:`lead`,value:6840,probability:.25,owner:`clara`,next:{de:`Bedarf im Team klären`,en:`Scope needs with the team`}},{company:`Praxisgemeinschaft Dr. Weber`,city:`Graz`,stage:`lead`,value:5400,probability:.2,owner:`tobias`,next:{de:`DSGVO-Unterlagen schicken`,en:`Send GDPR documents`}}],h={sophie:[24e3,0,38400,12e3,0,52800,18e3,0,31200,0,45600,21600],jonas:[4740,9480,0,7110,5400,0,12640,4740,0,9480,6320,0],clara:[0,0,0,0,0,0,0,0,0,5400,0,6840],tobias:[2160,0,3240,0,0,2700,0,1620,0,0,2160,0]},g=String.raw`
var T = DATA.t, state = 'all';
var STAGE_COLORS = ['var(--seq1)', 'var(--seq2)', 'var(--seq3)', 'var(--seq4)', 'var(--seq5)'];
function stageName(key){ for (var i = 0; i < DATA.stages.length; i++) if (DATA.stages[i].key === key) return DATA.stages[i].name; return key; }
function ownerName(key){ for (var i = 0; i < DATA.owners.length; i++) if (DATA.owners[i].key === key) return DATA.owners[i].name; return key; }
function deals(){ return DATA.deals.filter(function(d){ return state === 'all' || d.owner === state; }); }
function monthLabels(){
  var out = [], d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 11);
  for (var i = 0; i < 12; i++) { out.push(dateText(d, { month: 'short' })); d.setMonth(d.getMonth() + 1); }
  return out;
}
function won(){
  var keys = state === 'all' ? DATA.owners.map(function(o){ return o.key; }) : [state];
  return DATA.won[keys[0]].map(function(_, i){ return keys.reduce(function(s, k){ return s + DATA.won[k][i]; }, 0); });
}
function render(){
  var list = deals();
  var total = list.reduce(function(s, d){ return s + d.value; }, 0);
  var weighted = list.reduce(function(s, d){ return s + d.value * d.probability; }, 0);
  var wonValues = won(), wonTotal = wonValues.reduce(function(s, v){ return s + v; }, 0);
  byId('t-total').textContent = eur(total);
  byId('t-weighted').textContent = eur(Math.round(weighted));
  byId('t-open').textContent = num(list.length);
  byId('t-prob').textContent = list.length ? pct(weighted / total) : '–';
  byId('t-won').textContent = eur(wonTotal);
  hbars(byId('funnel'), DATA.stages.map(function(s, i){
    var inStage = list.filter(function(d){ return d.stage === s.key; });
    var value = inStage.reduce(function(sum, d){ return sum + d.value; }, 0);
    return { label: s.name, value: value, color: STAGE_COLORS[i], tip: s.name + '\n' + eur(value) + ' · ' + inStage.length + ' ' + T.deals };
  }), keur);
  var labels = monthLabels();
  columnChart(byId('won'), {
    label: T.wonTitle, labels: labels, values: wonValues, fmt: keur,
    color: function(){ return 'var(--s1)'; },
    tip: function(i){ return labels[i] + ': ' + eur(wonValues[i]); }
  });
  var rows = list.slice().sort(function(a, b){ return b.value * b.probability - a.value * a.probability; });
  byId('deals').innerHTML = rows.length ? rows.map(function(d){
    return '<tr><td>' + esc(d.company) + '<div class="muted">' + esc(d.city) + '</div></td><td>' + esc(stageName(d.stage)) + '</td><td class="num">' + eur(d.value) + '</td><td class="num">' + pct(d.probability) + '</td><td class="num">' + eur(Math.round(d.value * d.probability)) + '</td><td>' + esc(d.next) + '</td><td>' + esc(ownerName(d.owner)) + '</td></tr>';
  }).join('') : '<tr><td colspan="7" class="empty">' + esc(T.none) + '</td></tr>';
}
chips(byId('owner'), [{ value: 'all', label: T.all }].concat(DATA.owners.map(function(o){ return { value: o.key, label: o.name }; })), state, function(v){ state = v; render(); });
render();
onResize(render);
`;function _(e){let n=(n,r)=>t(e,n,r);return o({locale:e,title:n(`Vertriebs-Pipeline Q4`,`Sales pipeline Q4`),kicker:n(`Vertrieb DACH`,`Sales DACH`),lede:n(`Offene Chancen, gewichteter Wert und Abschlüsse der letzten zwölf Monate`,`Open opportunities, weighted value and deals won over the last twelve months`),footer:n(`Quelle: CRM-Pipeline „Neukunden DACH“, Werte in Euro pro Jahr. Gewichtet = Wert × Wahrscheinlichkeit.`,`Source: CRM pipeline “New customers DACH”, values in euros per year. Weighted = value × probability.`),body:`
<div class="filters" id="owner"><span class="label">${n(`Verantwortlich`,`Owner`)}</span></div>
<section class="tiles">
  <div class="tile"><div class="label">${n(`Pipeline gesamt`,`Total pipeline`)}</div><div class="value" id="t-total"></div><div class="note">${n(`Jahreswert offener Deals`,`Annual value of open deals`)}</div></div>
  <div class="tile"><div class="label">${n(`Gewichtet`,`Weighted`)}</div><div class="value" id="t-weighted"></div><div class="note">${n(`nach Abschlusswahrscheinlichkeit`,`by win probability`)}</div></div>
  <div class="tile"><div class="label">${n(`Offene Deals`,`Open deals`)}</div><div class="value" id="t-open"></div></div>
  <div class="tile"><div class="label">${n(`Ø Wahrscheinlichkeit`,`Avg. probability`)}</div><div class="value" id="t-prob"></div><div class="note">${n(`wertgewichtet`,`value-weighted`)}</div></div>
  <div class="tile"><div class="label">${n(`Gewonnen (12 Monate)`,`Won (12 months)`)}</div><div class="value" id="t-won"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${n(`Pipeline nach Phase`,`Pipeline by stage`)}</h2><p class="sub">${n(`Summe der Jahreswerte je Phase`,`Sum of annual values per stage`)}</p><div class="chart" id="funnel"></div></div>
  <div class="card"><h2>${n(`Gewonnen pro Monat`,`Won per month`)}</h2><p class="sub">${n(`Neuer Jahresvertragswert`,`New annual contract value`)}</p><div class="chart" id="won"></div></div>
  <div class="card wide"><h2>${n(`Offene Deals`,`Open deals`)}</h2><p class="sub">${n(`Sortiert nach gewichtetem Wert`,`Sorted by weighted value`)}</p>
    <div class="tablewrap"><table><thead><tr><th>${n(`Firma`,`Company`)}</th><th>${n(`Phase`,`Stage`)}</th><th class="num">${n(`Wert p. a.`,`Value p.a.`)}</th><th class="num">${n(`Wahrsch.`,`Prob.`)}</th><th class="num">${n(`Gewichtet`,`Weighted`)}</th><th>${n(`Nächster Schritt`,`Next step`)}</th><th>${n(`Verantwortlich`,`Owner`)}</th></tr></thead><tbody id="deals"></tbody></table></div>
  </div>
</section>`,data:{stampLabel:n(`Stand`,`As of`),owners:f,stages:p.map(t=>({key:t.key,name:t[e]})),deals:m.map(t=>({...t,next:t.next[e]})),won:h,t:{all:n(`Alle`,`All`),deals:n(`Deals`,`deals`),none:n(`Keine offenen Deals`,`No open deals`),wonTitle:n(`Gewonnen pro Monat`,`Won per month`)}},script:g})}var v=[{key:`wien`,de:`Wien`,en:`Vienna`,descriptionDe:`Sprint-Review am Vormittag, danach Heuriger`,descriptionEn:`Sprint review in the morning, then a wine tavern`,short:{de:`Wien`,en:`Vienna`},votes:9},{key:`muenchen`,de:`München`,en:`Munich`,descriptionDe:`Wanderung im Voralpenland mit gemeinsamer Brotzeit`,descriptionEn:`Hike in the Alpine foothills with a shared picnic`,short:{de:`München`,en:`Munich`},votes:7},{key:`berlin`,de:`Berlin`,en:`Berlin`,descriptionDe:`Workshop-Tag und Stadtführung durch die Gründerszene`,descriptionEn:`Workshop day and a city tour of the startup scene`,short:{de:`Berlin`,en:`Berlin`},votes:6},{key:`remote`,de:`Online`,en:`Online`,descriptionDe:`Digitaler Teamtag mit Spieleabend per Videocall`,descriptionEn:`Digital team day with a game night over video`,short:{de:`Online`,en:`Online`},votes:4}],y=String.raw`
.poll{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;margin-top:12px}
.card .question{font-size:17px;font-weight:650;margin:0 0 4px}
.opts{display:grid;gap:8px;margin-top:12px}
.opt{position:relative;display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 12px;width:100%;text-align:left;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:10px;padding:10px 14px;font:inherit;cursor:pointer;overflow:hidden}
.opt .fill{position:absolute;left:0;top:0;bottom:0;background:var(--s1);opacity:.16;pointer-events:none;transition:width .25s}
.opt>span{position:relative}
.opt:hover:not(:disabled){border-color:var(--s1)}
.opt:disabled{cursor:default}
.opt[aria-checked="true"]{border-color:var(--s1);box-shadow:inset 0 0 0 1px var(--s1)}
.opt[aria-checked="true"] .fill{background:var(--s2)}
.opt .name{font-weight:600}
.opt .desc{grid-column:1;color:var(--ink-2);font-size:12px}
.opt .pct{grid-column:2;grid-row:1;text-align:right;font-weight:650;font-variant-numeric:tabular-nums}
.opt .cnt{grid-column:2;grid-row:2;text-align:right;color:var(--ink-2);font-size:12px;font-variant-numeric:tabular-nums}
.mine{color:var(--s2);font-size:12px;font-weight:600;margin-left:8px}
.pollbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin-top:12px}
.note{color:var(--ink-2);font-size:12px;margin:0}
.btn{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:8px;padding:6px 14px;font:inherit;font-size:13px;cursor:pointer}
.btn:hover{background:var(--chip)}
.btn:disabled{opacity:.5;cursor:default}
`,b=String.raw`
var T = DATA.t, opts = DATA.options, mine = null;
function sum(a){ return a.reduce(function(s, v){ return s + v; }, 0); }
function counts(){ return opts.map(function(o){ return o.votes + (mine === o.key ? 1 : 0); }); }
function leaders(c){ var max = Math.max.apply(null, c); return opts.filter(function(o, i){ return c[i] === max; }); }
function say(text){ byId('status').textContent = text; }
function render(){
  var c = counts(), total = sum(c), lead = leaders(c);
  byId('t-votes').textContent = num(total);
  byId('t-turnout').textContent = pct(total / DATA.eligible);
  byId('t-open').textContent = num(DATA.eligible - total);
  byId('t-leader').textContent = lead.length > 1 ? T.tie : lead[0].name;
  byId('t-leader-note').textContent = lead.length > 1 ? lead.map(function(o){ return o.name; }).join(', ') : pct(Math.max.apply(null, c) / total) + ' ' + T.ofVotes;
  byId('opts').innerHTML = opts.map(function(o, i){
    var share = total ? c[i] / total : 0, isMine = mine === o.key;
    return '<button type="button" class="opt" role="radio" aria-checked="' + isMine + '" data-opt="' + esc(o.key) + '"' + (mine !== null ? ' disabled' : '') + '>' +
      '<span class="fill" style="width:' + (share * 100).toFixed(1) + '%"></span>' +
      '<span class="name">' + esc(o.name) + (isMine ? '<span class="mine">✓ ' + esc(T.yourVote) + '</span>' : '') + '</span>' +
      '<span class="pct">' + pct(share) + '</span>' +
      '<span class="desc">' + esc(o.description) + '</span>' +
      '<span class="cnt">' + num(c[i]) + ' ' + esc(c[i] === 1 ? T.voteOne : T.votes) + '</span></button>';
  }).join('');
  byId('reset').disabled = mine === null;
  columnChart(byId('chart'), {
    label: T.chart, labels: opts.map(function(o){ return o.short; }), values: c, fmt: function(v){ return num(v, v % 1 ? 1 : 0); },
    color: function(v, i){ return opts[i].key === mine ? 'var(--s2)' : 'var(--s1)'; },
    tip: function(i){ return opts[i].name + '\n' + num(c[i]) + ' ' + (c[i] === 1 ? T.voteOne : T.votes) + ' · ' + pct(total ? c[i] / total : 0) + (opts[i].key === mine ? '\n' + T.yourVote : ''); }
  });
  byId('legend-mine').style.display = mine === null ? 'none' : '';
}
byId('opts').addEventListener('click', function(e){
  var b = e.target.closest ? e.target.closest('button[data-opt]') : null;
  if (!b || mine !== null) return;
  mine = b.getAttribute('data-opt');
  render();
  say(T.thanks);
  byId('reset').focus();
});
byId('reset').addEventListener('click', function(){
  if (mine === null) return;
  mine = null;
  render();
  say(T.cleared);
  var first = byId('opts').querySelector('button');
  if (first) first.focus();
});
byId('closes').textContent = T.closes.replace('{date}', dateText(addDays(6), { weekday: 'long', day: 'numeric', month: 'long' }));
say(T.pick);
render();
onResize(render);
`;function x(e){let n=(n,r)=>t(e,n,r);return o({locale:e,title:n(`Umfrage: Teamtag im Frühjahr`,`Poll: spring team day`),kicker:n(`People & Culture`,`People & Culture`),lede:n(`Eine Stimme pro Person, das Ergebnis aktualisiert sich sofort`,`One vote per person, the result updates right away`),footer:n(`Anonyme Umfrage unter allen 38 Mitarbeitenden. In dieser Ansicht wird Ihre Stimme nur im geöffneten Fenster gespeichert; „Stimme zurücknehmen“ stellt den Stand der Umfrage wieder her.`,`Anonymous poll among all 38 employees. In this view your vote is kept only in the open window; “Withdraw vote” restores the poll as it was.`),body:`
<section class="tiles">
  <div class="tile"><div class="label">${n(`Abgegebene Stimmen`,`Votes cast`)}</div><div class="value" id="t-votes"></div></div>
  <div class="tile"><div class="label">${n(`Beteiligung`,`Turnout`)}</div><div class="value" id="t-turnout"></div><div class="note">${n(`von 38 Mitarbeitenden`,`of 38 employees`)}</div></div>
  <div class="tile"><div class="label">${n(`Noch offen`,`Still open`)}</div><div class="value" id="t-open"></div></div>
  <div class="tile"><div class="label">${n(`Vorn liegt`,`Leading`)}</div><div class="value" id="t-leader"></div><div class="note" id="t-leader-note"></div></div>
</section>
<section class="poll">
  <div class="card">
    <h2 class="question">${n(`Wo soll unser Teamtag im Frühjahr stattfinden?`,`Where should our spring team day take place?`)}</h2>
    <p class="sub" id="closes"></p>
    <div class="opts" id="opts" role="radiogroup" aria-label="${n(`Antwortmöglichkeiten`,`Answers`)}"></div>
    <div class="pollbar">
      <p class="note" id="status" role="status" aria-live="polite"></p>
      <button type="button" class="btn" id="reset">${n(`Stimme zurücknehmen`,`Withdraw vote`)}</button>
    </div>
  </div>
  <div class="card"><h2>${n(`Ergebnis`,`Result`)}</h2><p class="sub">${n(`Stimmen je Antwort`,`Votes per answer`)}</p>
    <div class="legend"><span><span class="sw" style="background:var(--s1)"></span>${n(`Stimmen`,`Votes`)}</span><span id="legend-mine"><span class="sw" style="background:var(--s2)"></span>${n(`Ihre Stimme`,`Your vote`)}</span></div>
    <div class="chart" id="chart"></div></div>
</section>`,data:{stampLabel:n(`Stand`,`As of`),eligible:38,options:v.map(n=>({key:n.key,name:n[e],description:t(e,n.descriptionDe,n.descriptionEn),short:n.short[e],votes:n.votes})),t:{tie:n(`Gleichstand`,`Tie`),ofVotes:n(`der Stimmen`,`of votes`),votes:n(`Stimmen`,`votes`),voteOne:n(`Stimme`,`vote`),yourVote:n(`Ihre Stimme`,`Your vote`),chart:n(`Stimmen je Antwort`,`Votes per answer`),pick:n(`Bitte wählen Sie eine Antwort aus.`,`Please choose one answer.`),thanks:n(`Danke, Ihre Stimme wurde gezählt.`,`Thank you, your vote has been counted.`),cleared:n(`Ihre Stimme wurde zurückgenommen. Sie können neu abstimmen.`,`Your vote has been withdrawn. You can vote again.`),closes:n(`Abstimmung offen bis {date}`,`Open for voting until {date}`)}},css:y,script:b})}var S=[{name:{de:`Release 4.3 „Gletscher“`,en:`Release 4.3 “Glacier”`},lead:`Maximilian Gruber`,status:`atRisk`,progress:.68,budget:.74,start:-40,due:47,note:{de:`Konfliktauflösung im Offline-Modus aufwendiger als geplant`,en:`Offline conflict resolution harder than planned`},milestones:[{day:10,name:{de:`Feature Freeze`,en:`Feature freeze`}},{day:30,name:{de:`QA-Runde abgeschlossen`,en:`QA round done`}},{day:47,name:{de:`Release & Release Notes`,en:`Release & release notes`}}]},{name:{de:`ISO/IEC 27001 & NIS2`,en:`ISO/IEC 27001 & NIS2`},lead:`Lena Hofer`,status:`critical`,progress:.52,budget:.81,start:-60,due:60,note:{de:`Lieferantenbewertung offen, Auditor-Termin fix`,en:`Supplier assessment open, audit date fixed`},milestones:[{day:17,name:{de:`Stage-1-Audit`,en:`Stage 1 audit`}},{day:60,name:{de:`Zertifizierungsaudit`,en:`Certification audit`}}]},{name:{de:`Kundenportal Relaunch`,en:`Customer Portal Relaunch`},lead:`Lukas Mayer`,status:`onTrack`,progress:.45,budget:.4,start:-45,due:90,note:{de:`Designsystem abgenommen, API-Anbindung läuft`,en:`Design system approved, API work in progress`},milestones:[{day:24,name:{de:`Beta für Pilotkunden`,en:`Beta for pilot customers`}},{day:90,name:{de:`Go-live`,en:`Go-live`}}]},{name:{de:`Expansion Deutschland 2027`,en:`Germany Expansion 2027`},lead:`Sophie Wagner`,status:`onTrack`,progress:.3,budget:.22,start:-30,due:130,note:{de:`Zwei von drei Stellen besetzt`,en:`Two of three roles hired`},milestones:[{day:38,name:{de:`Partnerprogramm startet`,en:`Partner program launch`}},{day:56,name:{de:`Büro München eröffnet`,en:`Munich office opens`}}]},{name:{de:`Jahresabschluss 2026`,en:`Annual Accounts 2026`},lead:`Anna Steiner`,status:`onTrack`,progress:.15,budget:.1,start:-5,due:88,note:{de:`Inventur geplant, Belege zu 80 % gebucht`,en:`Stocktake scheduled, 80% of receipts booked`},milestones:[{day:24,name:{de:`Inventur`,en:`Stocktake`}},{day:88,name:{de:`Übergabe an Steuerberatung`,en:`Handover to tax advisor`}}]},{name:{de:`Kampagne Q1 2027`,en:`Q1 2027 Campaign`},lead:`Katharina Huber`,status:`planned`,progress:.05,budget:.08,start:10,due:100,note:{de:`Start nach Freigabe des Budgets`,en:`Starts once the budget is approved`},milestones:[{day:31,name:{de:`Messe-Landingpage live`,en:`Trade fair landing page live`}}]},{name:{de:`Onboarding Brauerei Kaltenbach`,en:`Kaltenbach Brewery Onboarding`},lead:`Jonas Berger`,status:`done`,progress:1,budget:.92,start:-48,due:-14,note:{de:`Abnahme unterschrieben`,en:`Acceptance signed`},milestones:[{day:-14,name:{de:`Abnahme`,en:`Acceptance`}}]}],C={onTrack:{de:`Im Plan`,en:`On track`},atRisk:{de:`Gefährdet`,en:`At risk`},critical:{de:`Kritisch`,en:`Critical`},planned:{de:`Geplant`,en:`Planned`},done:{de:`Abgeschlossen`,en:`Done`}},w=String.raw`
var T = DATA.t, filter = 'all';
var STATUS = {
  onTrack: { cls: 'good', icon: '●', color: 'var(--good)' },
  atRisk: { cls: 'warn', icon: '▲', color: 'var(--warn)' },
  critical: { cls: 'crit', icon: '■', color: 'var(--crit)' },
  planned: { cls: 'idle', icon: '○', color: 'var(--idle)' },
  done: { cls: 'done', icon: '✓', color: 'var(--s1)' }
};
function statusChip(s){ return '<span class="status ' + STATUS[s].cls + '"><i aria-hidden="true">' + STATUS[s].icon + '</i>' + esc(DATA.statusNames[s]) + '</span>'; }
function nextMilestone(p){ for (var i = 0; i < p.milestones.length; i++) if (p.milestones[i].day >= 0) return p.milestones[i]; return p.milestones[p.milestones.length - 1]; }
function shown(){ return DATA.projects.filter(function(p){ return filter === 'all' || p.status === filter; }); }
function count(s){ return DATA.projects.filter(function(p){ return p.status === s; }).length; }
byId('t-active').textContent = num(DATA.projects.filter(function(p){ return p.status !== 'done'; }).length);
byId('t-track').textContent = num(count('onTrack'));
byId('t-risk').textContent = num(count('atRisk') + count('critical'));
var upcoming = [];
DATA.projects.forEach(function(p){ p.milestones.forEach(function(m){ if (m.day >= 0 && m.day <= 30) upcoming.push(m); }); });
byId('t-miles').textContent = num(upcoming.length);
function renderTable(){
  var rows = shown();
  byId('rows').innerHTML = rows.length ? rows.map(function(p){
    var m = nextMilestone(p), over = p.budget > p.progress + 0.15 && p.status !== 'done';
    return '<tr><td>' + esc(p.name) + '<div class="muted">' + esc(p.note) + '</div></td><td>' + statusChip(p.status) + '</td><td><div class="progress"><span class="track"><span class="fill" style="width:' + Math.round(p.progress * 100) + '%"></span></span><span>' + pct(p.progress) + '</span></div></td><td class="num">' + pct(p.budget) + (over ? ' <span class="status warn"><i aria-hidden="true">▲</i></span>' : '') + '</td><td>' + esc(m.name) + '<div class="muted">' + dateText(addDays(m.day)) + '</div></td><td>' + esc(p.lead) + '</td></tr>';
  }).join('') : '<tr><td colspan="6" class="empty">' + esc(T.none) + '</td></tr>';
}
function renderTimeline(){
  var host = byId('timeline'), rows = shown();
  var w = chartWidth(host), label = Math.min(200, Math.max(110, w * 0.26)), pr = 14, rowH = 30, top = 22;
  var from = -30, to = 120, iw = w - label - pr, h = top + rows.length * rowH + 6;
  function x(day){ return label + (Math.max(from, Math.min(to, day)) - from) / (to - from) * iw; }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(T.timeline) + '">';
  var d = addDays(from); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d <= addDays(to)) {
    var day = Math.round((d - addDays(0)) / 864e5), px = x(day).toFixed(1);
    out += '<line class="gridline" x1="' + px + '" x2="' + px + '" y1="' + (top - 6) + '" y2="' + h + '"/><text x="' + (+px + 4) + '" y="12">' + esc(dateText(d, { month: 'short' })) + '</text>';
    d.setMonth(d.getMonth() + 1);
  }
  rows.forEach(function(p, i){
    var y = top + i * rowH, x0 = x(p.start), x1 = x(p.due), bw = Math.max(2, x1 - x0);
    var name = p.name.length > 30 ? p.name.slice(0, 29) + '…' : p.name;
    out += '<text x="0" y="' + (y + 18) + '" style="fill:var(--ink)">' + esc(name) + '</text>';
    out += '<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + bw.toFixed(1) + '" height="12" rx="4" fill="var(--chip)" data-tip="' + esc(p.name + '\n' + dateText(addDays(p.start)) + ' – ' + dateText(addDays(p.due)) + '\n' + DATA.statusNames[p.status] + ' · ' + pct(p.progress)) + '"/>';
    out += '<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + (bw * p.progress).toFixed(1) + '" height="12" rx="4" fill="' + STATUS[p.status].color + '" pointer-events="none"/>';
    p.milestones.forEach(function(m){
      if (m.day < from || m.day > to) return;
      var mx = x(m.day), my = y + 14;
      out += '<path d="M' + mx.toFixed(1) + ',' + (my - 7) + 'l7,7l-7,7l-7,-7z" fill="var(--ink)" stroke="var(--surface)" stroke-width="2" data-tip="' + esc(m.name + '\n' + dateText(addDays(m.day), { weekday: 'short', day: 'numeric', month: 'long' })) + '"/>';
    });
  });
  var tx = x(0).toFixed(1);
  out += '<line class="ref" x1="' + tx + '" x2="' + tx + '" y1="' + (top - 6) + '" y2="' + h + '"/><text x="' + tx + '" y="' + (top - 8) + '" text-anchor="middle" style="fill:var(--ink)">' + esc(T.today) + '</text>';
  host.innerHTML = out + '</svg>';
}
function render(){ renderTable(); renderTimeline(); }
chips(byId('status'), [{ value: 'all', label: T.all }].concat(['onTrack', 'atRisk', 'critical', 'planned', 'done'].map(function(s){ return { value: s, label: DATA.statusNames[s] }; })), filter, function(v){ filter = v; render(); });
render();
onResize(renderTimeline);
`;function T(e){let n=(n,r)=>t(e,n,r);return o({locale:e,title:n(`Projektstatus Portfolio`,`Project portfolio status`),kicker:n(`Produkt & Geschäftsführung`,`Product & management`),lede:n(`Fortschritt, Budget und Meilensteine aller laufenden Projekte`,`Progress, budget and milestones of every running project`),footer:n(`Quelle: Projekte in Macro, Budget als Anteil des freigegebenen Budgets. ▲ beim Budget: Verbrauch liegt über dem Fortschritt.`,`Source: projects in Macro, budget as a share of the approved budget. ▲ next to budget: spend is ahead of progress.`),body:`
<div class="filters" id="status"><span class="label">${n(`Status`,`Status`)}</span></div>
<section class="tiles">
  <div class="tile"><div class="label">${n(`Aktive Projekte`,`Active projects`)}</div><div class="value" id="t-active"></div></div>
  <div class="tile"><div class="label">${n(`Im Plan`,`On track`)}</div><div class="value" id="t-track"></div></div>
  <div class="tile"><div class="label">${n(`Gefährdet oder kritisch`,`At risk or critical`)}</div><div class="value" id="t-risk"></div></div>
  <div class="tile"><div class="label">${n(`Meilensteine in 30 Tagen`,`Milestones in 30 days`)}</div><div class="value" id="t-miles"></div></div>
</section>
<section class="grid">
  <div class="card wide"><h2>${n(`Zeitplan`,`Timeline`)}</h2><p class="sub">${n(`Laufzeit, Fortschritt (gefüllt) und Meilensteine (◆)`,`Duration, progress (filled) and milestones (◆)`)}</p><div class="chart" id="timeline"></div></div>
  <div class="card wide"><h2>${n(`Projekte`,`Projects`)}</h2>
    <div class="tablewrap"><table><thead><tr><th>${n(`Projekt`,`Project`)}</th><th>${n(`Status`,`Status`)}</th><th>${n(`Fortschritt`,`Progress`)}</th><th class="num">${n(`Budget`,`Budget`)}</th><th>${n(`Nächster Meilenstein`,`Next milestone`)}</th><th>${n(`Leitung`,`Lead`)}</th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
</section>`,data:{stampLabel:n(`Stand`,`As of`),projects:S.map(t=>({...t,name:t.name[e],note:t.note[e],milestones:t.milestones.map(t=>({day:t.day,name:t.name[e]}))})),statusNames:Object.fromEntries(Object.entries(C).map(([t,n])=>[t,n[e]])),t:{all:n(`Alle`,`All`),today:n(`Heute`,`Today`),timeline:n(`Zeitplan`,`Timeline`),none:n(`Keine Projekte mit diesem Status`,`No projects with this status`)}},script:w})}var E=[{key:`sued`,de:`Deutschland Süd`,en:`Germany South`,color:`var(--s1)`},{key:`nord`,de:`Deutschland Nord`,en:`Germany North`,color:`var(--s3)`},{key:`at`,de:`Österreich`,en:`Austria`,color:`var(--s2)`}],D={Regensburg:`sued`,Stuttgart:`sued`,Nürnberg:`sued`,Hamburg:`nord`,Feldkirch:`at`,Innsbruck:`at`,Schwaz:`at`,Wien:`at`,Linz:`at`,Graz:`at`},O={sued:[82e3,84e3,85500,88e3,9e4,91500,94e3,95500,98e3,99e3,100500,102e3],nord:[33e3,34e3,34500,35e3,36500,37500,38e3,39500,40500,41500,42e3,43e3],at:[72e3,73500,74e3,76e3,77e3,79e3,8e4,82e3,83e3,85e3,86e3,87e3]},k={sued:[2,2,3,3,2,3,3,4,3,3,3,3],nord:[0,1,1,1,1,1,0,1,1,1,1,1],at:[4,5,5,6,5,6,6,7,6,7,7,7]};function A(){let e={sued:{count:0,value:0},nord:{count:0,value:0},at:{count:0,value:0}};for(let t of m){let n=D[t.city];if(!n)throw Error(`No region for ${t.city}`);e[n].count+=1,e[n].value+=t.value}return e}var j=String.raw`
.hit{fill:transparent}
.hit:hover{fill:var(--ink);fill-opacity:.07}
.switch{display:flex;flex-wrap:wrap;align-items:center;gap:6px 24px;margin:0 0 12px}
.switch .filters{margin:0}
tfoot td{border-top:1px solid var(--line);font-weight:600}
`,M=String.raw`
var T = DATA.t, metric = 'revenue', region = 'all';
function keys(){ return region === 'all' ? DATA.regions.map(function(r){ return r.key; }) : [region]; }
function sum(a){ return a.reduce(function(s, v){ return s + v; }, 0); }
function signed(v){ return (v > 0 ? '+' : '') + pct(v, 1); }
function months(){
  var out = [], d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 11);
  for (var i = 0; i < 12; i++) { out.push(new Date(d)); d.setMonth(d.getMonth() + 1); }
  return out;
}
var MS = months();
var SHORT = MS.map(function(d){ return dateText(d, { month: 'short' }); });
var FULL = MS.map(function(d){ return dateText(d, { month: 'long', year: 'numeric' }); });
function values(r, m){ return m === 'revenue' ? DATA.revenue[r.key] : DATA.deals[r.key]; }
function chosen(){ return DATA.regions.filter(function(r){ return keys().indexOf(r.key) >= 0; }); }

function niceTop(max, integer){
  var q = Math.max(max, 1) / 4, base = Math.pow(10, Math.floor(Math.log(q) / Math.LN10)) / 2;
  var step = Math.ceil(q / base) * base;
  if (integer) step = Math.ceil(step);
  return step * 4;
}
/** o: { label, labels, series: [{ name, values, color }], axisFmt, integer, tip(i), height } */
function stacked(host, o){
  var w = chartWidth(host), h = o.height || 250, pl = 58, pr = 14, pt = 10, pb = 26;
  var iw = w - pl - pr, ih = h - pt - pb, n = o.labels.length, band = iw / n;
  var bw = Math.max(6, Math.min(40, band * 0.62));
  var totals = o.labels.map(function(_, i){ return sum(o.series.map(function(sr){ return sr.values[i]; })); });
  var hi = niceTop(Math.max.apply(null, totals), o.integer);
  var s = { lo: 0, hi: hi, at: function(v){ return pt + ih - v / hi * ih; } };
  function x(i){ return pl + i * band + band / 2; }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(o.label) + '">';
  out += gridLines(s, s.at, pl, w - pr, o.axisFmt);
  out += xLabels(o.labels, x, h - 6, iw);
  totals.forEach(function(_, i){
    var acc = 0;
    o.series.forEach(function(sr){
      var v = sr.values[i];
      if (!v) return;
      var y1 = s.at(acc + v), y0 = s.at(acc);
      acc += v;
      out += '<rect class="seg" x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (y0 - y1).toFixed(1) + '" fill="' + sr.color + '" stroke="var(--surface)" stroke-width="1"/>';
    });
  });
  out += '<line class="axis" x1="' + pl + '" x2="' + (w - pr) + '" y1="' + s.at(0).toFixed(1) + '" y2="' + s.at(0).toFixed(1) + '"/>';
  totals.forEach(function(_, i){
    out += '<rect class="hit" x="' + (pl + i * band).toFixed(1) + '" y="' + pt + '" width="' + band.toFixed(1) + '" height="' + ih + '" data-tip="' + esc(o.tip(i)) + '"/>';
  });
  host.innerHTML = out + '</svg>';
}

function render(){
  var rs = chosen(), isRevenue = metric === 'revenue', fmt = isRevenue ? eur : num;
  var all = DATA.regions;
  // Tiles follow the region filter.
  var monthly = MS.map(function(_, i){ return sum(rs.map(function(r){ return DATA.revenue[r.key][i]; })); });
  var total = sum(monthly), best = 0;
  monthly.forEach(function(v, i){ if (v > monthly[best]) best = i; });
  byId('t-revenue').textContent = eur(total);
  byId('t-average').textContent = eur(Math.round(total / 12));
  byId('t-best').textContent = eur(monthly[best]);
  byId('t-best-note').textContent = FULL[best];
  byId('t-deals').textContent = num(sum(rs.map(function(r){ return DATA.pipeline[r.key].count; })));
  byId('t-pipeline').textContent = eur(sum(rs.map(function(r){ return DATA.pipeline[r.key].value; })));

  // Monthly stacked bars for the chosen metric and regions.
  byId('chart-title').textContent = isRevenue ? T.revenuePerMonth : T.dealsPerMonth;
  byId('chart-sub').textContent = isRevenue ? T.revenueSub : T.dealsSub;
  byId('legend').innerHTML = rs.map(function(r){ return '<span><span class="sw" style="background:' + r.color + '"></span>' + esc(r.name) + '</span>'; }).join('');
  var series = rs.map(function(r){ return { name: r.name, color: r.color, values: values(r, metric) }; });
  stacked(byId('monthly'), {
    label: isRevenue ? T.revenuePerMonth : T.dealsPerMonth, labels: SHORT, series: series,
    axisFmt: isRevenue ? keur : function(v){ return num(v); }, integer: !isRevenue,
    tip: function(i){
      var lines = series.map(function(sr){ return sr.name + ': ' + fmt(sr.values[i]); });
      if (series.length > 1) lines.push(T.total + ': ' + fmt(sum(series.map(function(sr){ return sr.values[i]; }))));
      return FULL[i] + '\n' + lines.join('\n');
    }
  });

  // Comparison of all regions.
  byId('cmp-title').textContent = isRevenue ? T.revenueByRegion : T.dealsByRegion;
  byId('cmp-sub').textContent = isRevenue ? T.revenueByRegionSub : T.dealsByRegionSub;
  hbars(byId('regions'), all.map(function(r){
    var v = isRevenue ? sum(DATA.revenue[r.key]) : DATA.pipeline[r.key].count;
    return { label: r.name, value: v, color: r.color, tip: r.name + '\n' + fmt(v) };
  }), isRevenue ? keur : function(v){ return num(v); });

  // Table.
  var grand = sum(all.map(function(r){ return sum(DATA.revenue[r.key]); }));
  function row(r){
    var rev = DATA.revenue[r.key], p = DATA.pipeline[r.key];
    return '<td class="num">' + eur(sum(rev)) + '</td><td class="num">' + pct(sum(rev) / grand, 1) + '</td><td class="num">' + eur(rev[11]) + '</td><td class="num">' + signed(rev[11] / rev[0] - 1) + '</td><td class="num">' + num(p.count) + '</td><td class="num">' + eur(p.value) + '</td>';
  }
  var html = rs.map(function(r){ return '<tr><td><span class="sw" style="background:' + r.color + '"></span>' + esc(r.name) + '</td>' + row(r) + '</tr>'; }).join('');
  byId('table').innerHTML = html;
  var foot = '';
  if (rs.length > 1) {
    var rev0 = sum(rs.map(function(r){ return DATA.revenue[r.key][0]; })), rev11 = sum(rs.map(function(r){ return DATA.revenue[r.key][11]; }));
    foot = '<tr><td>' + esc(T.total) + '</td><td class="num">' + eur(total) + '</td><td class="num">' + pct(1, 1) + '</td><td class="num">' + eur(rev11) + '</td><td class="num">' + signed(rev11 / rev0 - 1) + '</td><td class="num">' + num(sum(rs.map(function(r){ return DATA.pipeline[r.key].count; }))) + '</td><td class="num">' + eur(sum(rs.map(function(r){ return DATA.pipeline[r.key].value; }))) + '</td></tr>';
  }
  byId('table-foot').innerHTML = foot;
}
chips(byId('metric'), [{ value: 'revenue', label: T.revenue }, { value: 'deals', label: T.openDeals }], metric, function(v){ metric = v; render(); });
chips(byId('region'), [{ value: 'all', label: T.all }].concat(DATA.regions.map(function(r){ return { value: r.key, label: r.name }; })), region, function(v){ region = v; render(); });
render();
onResize(render);
`;function N(e){let n=(n,r)=>t(e,n,r),r=A();return o({locale:e,title:n(`Umsatz und offene Deals nach Region`,`Revenue and open deals by region`),kicker:n(`Vertrieb DACH`,`Sales DACH`),lede:n(`Umsatz pro Monat und offene Deals der letzten zwölf Monate im Regionenvergleich`,`Revenue per month and open deals over the last twelve months, compared by region`),footer:n(`Quelle: Finanzbuchhaltung (Umsatz je Monat aus Abos und Einmalerlösen, in Euro) und CRM-Pipeline „Neukunden DACH“ (offene Deals, Jahreswerte). Regionen nach Kundensitz.`,`Source: general ledger (monthly revenue from subscriptions and one-off fees, in euros) and CRM pipeline “New customers DACH” (open deals, annual values). Regions by customer location.`),body:`
<div class="switch">
  <div class="filters" id="metric"><span class="label">${n(`Kennzahl`,`Metric`)}</span></div>
  <div class="filters" id="region"><span class="label">${n(`Region`,`Region`)}</span></div>
</div>
<section class="tiles">
  <div class="tile"><div class="label">${n(`Umsatz (12 Monate)`,`Revenue (12 months)`)}</div><div class="value" id="t-revenue"></div></div>
  <div class="tile"><div class="label">${n(`Ø pro Monat`,`Avg. per month`)}</div><div class="value" id="t-average"></div></div>
  <div class="tile"><div class="label">${n(`Bester Monat`,`Best month`)}</div><div class="value" id="t-best"></div><div class="note" id="t-best-note"></div></div>
  <div class="tile"><div class="label">${n(`Offene Deals`,`Open deals`)}</div><div class="value" id="t-deals"></div></div>
  <div class="tile"><div class="label">${n(`Pipeline-Wert`,`Pipeline value`)}</div><div class="value" id="t-pipeline"></div><div class="note">${n(`Jahreswert offener Deals`,`Annual value of open deals`)}</div></div>
</section>
<section class="grid">
  <div class="card wide"><h2 id="chart-title"></h2><p class="sub" id="chart-sub"></p>
    <div class="legend" id="legend"></div>
    <div class="chart" id="monthly"></div></div>
  <div class="card wide"><h2 id="cmp-title"></h2><p class="sub" id="cmp-sub"></p><div class="chart" id="regions"></div></div>
  <div class="card wide"><h2>${n(`Regionen im Detail`,`Regions in detail`)}</h2><p class="sub">${n(`Umsatz der letzten zwölf Monate und offene Pipeline`,`Revenue over the last twelve months and open pipeline`)}</p>
    <div class="tablewrap"><table><thead><tr><th>${n(`Region`,`Region`)}</th><th class="num">${n(`Umsatz`,`Revenue`)}</th><th class="num">${n(`Anteil`,`Share`)}</th><th class="num">${n(`Letzter Monat`,`Last month`)}</th><th class="num">${n(`Verlauf`,`Change`)}</th><th class="num">${n(`Deals`,`Deals`)}</th><th class="num">${n(`Pipeline`,`Pipeline`)}</th></tr></thead><tbody id="table"></tbody><tfoot id="table-foot"></tfoot></table></div>
  </div>
</section>`,data:{stampLabel:n(`Stand`,`As of`),regions:E.map(t=>({key:t.key,name:t[e],color:t.color})),revenue:O,deals:Object.fromEntries(E.map(({key:e})=>[e,[...k[e].slice(0,11),r[e].count]])),pipeline:r,t:{all:n(`Alle`,`All`),total:n(`Gesamt`,`Total`),revenue:n(`Umsatz`,`Revenue`),openDeals:n(`Offene Deals`,`Open deals`),revenuePerMonth:n(`Umsatz pro Monat`,`Revenue per month`),revenueSub:n(`Euro je Monat, gestapelt nach Region`,`Euros per month, stacked by region`),dealsPerMonth:n(`Offene Deals pro Monat`,`Open deals per month`),dealsSub:n(`Anzahl am Monatsende, gestapelt nach Region`,`Count at month end, stacked by region`),revenueByRegion:n(`Umsatz nach Region`,`Revenue by region`),revenueByRegionSub:n(`Summe der letzten zwölf Monate`,`Sum of the last twelve months`),dealsByRegion:n(`Offene Deals nach Region`,`Open deals by region`),dealsByRegionSub:n(`Stand heute`,`As of today`)}},css:j,script:M})}var P={techs:40,dispatchers:4,minutes:15,hours:6,rate:58,workDays:220,workWeeks:46,business:{key:`business`,price:79,setup:14900}},F=String.raw`
var T = DATA.t;
var FIELDS = ['techs', 'dispatchers', 'minutes', 'hours', 'rate'];
function value(id){ return +byId(id).value; }
function plan(){ var p = byId('plan').value; for (var i = 0; i < DATA.plans.length; i++) if (DATA.plans[i].key === p) return DATA.plans[i]; return DATA.plans[0]; }
function render(){
  var techs = value('techs'), disp = value('dispatchers'), minutes = value('minutes'), hours = value('hours'), rate = value('rate');
  byId('techs-out').textContent = num(techs);
  byId('dispatchers-out').textContent = num(disp);
  byId('minutes-out').textContent = num(minutes) + ' min';
  byId('hours-out').textContent = num(hours) + ' h';
  byId('rate-out').textContent = eur(rate);
  var p = plan(), users = techs + disp;
  var licence = users * p.price * 12, setup = p.setup;
  var savedHours = techs * minutes / 60 * DATA.workDays + disp * hours * DATA.workWeeks;
  var savings = savedHours * rate;
  var firstYear = licence + setup;
  var roi = (savings - firstYear) / firstYear;
  var monthlyNet = (savings - licence) / 12;
  byId('r-licence').textContent = eur(licence);
  byId('r-licence-note').textContent = T.users.replace('{n}', num(users)) + ' · ' + eur(p.price) + ' ' + T.perUser + (setup ? ' · ' + T.setup + ' ' + eur(setup) : '');
  byId('r-hours').textContent = num(Math.round(savedHours)) + ' h';
  byId('r-savings').textContent = eur(Math.round(savings));
  byId('r-roi').textContent = pct(roi);
  var cumulative = [], labels = [], total = -setup;
  for (var m = 1; m <= 24; m++) { total += monthlyNet; cumulative.push(Math.round(total)); labels.push(T.monthShort + ' ' + m); }
  var first = -1;
  for (var k = 0; k < cumulative.length; k++) if (cumulative[k] >= 0) { first = k; break; }
  byId('r-payback').textContent = first >= 0 ? num(first + 1) + ' ' + (first === 0 ? T.monthOne : T.months) : T.never;
  columnChart(byId('cumulative'), {
    label: T.cumulative, labels: labels, values: cumulative, fmt: keur,
    color: function(v){ return v < 0 ? 'var(--neg)' : 'var(--pos)'; },
    tip: function(i){ return T.month + ' ' + (i + 1) + '\n' + T.cumulative + ': ' + eur(cumulative[i]); }
  });
}
FIELDS.forEach(function(id){ byId(id).addEventListener('input', render); });
byId('plan').addEventListener('change', render);
render();
onResize(render);
`;function I(e,t,n,r,i,a){return`<div class="control"><label for="${e}"><span>${t}</span><output id="${e}-out"></output></label><input id="${e}" type="range" min="${n}" max="${r}" step="${i}" value="${a}"></div>`}function L(e){let n=(n,r)=>t(e,n,r);return o({locale:e,title:n(`ROI-Rechner Einsatzplanung`,`Field scheduling ROI calculator`),kicker:n(`Vertrieb · Angebote`,`Sales · Proposals`),lede:n(`Was Alpenblick Cloud einem Kunden pro Jahr spart, zum Mitrechnen im Termin`,`What Alpenblick Cloud saves a customer per year, to work through in the meeting`),footer:n(`Annahmen: 220 Arbeitstage und 46 Arbeitswochen pro Jahr, Preise netto pro Nutzer und Monat bei jährlicher Zahlung. Eine Schätzung, kein Angebot.`,`Assumptions: 220 working days and 46 working weeks per year, prices net per user and month, billed annually. An estimate, not a quote.`),body:`
<section class="card" style="margin-bottom:12px">
  <h2>${n(`Eingaben`,`Inputs`)}</h2><p class="sub">${n(`Werte des Kunden`,`The customer’s figures`)}</p>
  <div class="controls">
    ${I(`techs`,n(`Techniker im Außendienst`,`Field technicians`),5,300,5,P.techs)}
    ${I(`dispatchers`,n(`Disponent:innen`,`Dispatchers`),1,30,1,P.dispatchers)}
    ${I(`minutes`,n(`Ersparnis je Techniker und Tag`,`Saved per technician per day`),5,60,5,P.minutes)}
    ${I(`hours`,n(`Ersparnis je Disponent:in und Woche`,`Saved per dispatcher per week`),0,20,1,P.hours)}
    ${I(`rate`,n(`Interner Stundensatz`,`Internal hourly cost`),30,120,2,P.rate)}
    <div class="control"><label for="plan"><span>${n(`Tarif`,`Plan`)}</span></label><select id="plan" style="width:100%;font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink)"><option value="business" selected>Business</option><option value="starter">Starter</option></select></div>
  </div>
</section>
<section class="tiles">
  <div class="tile"><div class="label">${n(`Lizenzkosten pro Jahr`,`Licence cost per year`)}</div><div class="value" id="r-licence"></div><div class="note" id="r-licence-note"></div></div>
  <div class="tile"><div class="label">${n(`Gesparte Stunden pro Jahr`,`Hours saved per year`)}</div><div class="value" id="r-hours"></div></div>
  <div class="tile"><div class="label">${n(`Einsparung pro Jahr`,`Savings per year`)}</div><div class="value" id="r-savings"></div></div>
  <div class="tile"><div class="label">${n(`ROI im ersten Jahr`,`First-year ROI`)}</div><div class="value" id="r-roi"></div><div class="note">${n(`inkl. Einrichtung`,`incl. setup`)}</div></div>
  <div class="tile"><div class="label">${n(`Amortisiert nach`,`Pays back after`)}</div><div class="value" id="r-payback"></div></div>
</section>
<section class="grid">
  <div class="card wide"><h2>${n(`Kumulierter Nutzen`,`Cumulative benefit`)}</h2><p class="sub">${n(`Einsparung minus Lizenz und Einrichtung, 24 Monate`,`Savings minus licence and setup, 24 months`)}</p>
    <div class="legend"><span><span class="sw" style="background:var(--neg)"></span>${n(`noch nicht amortisiert`,`not yet paid back`)}</span><span><span class="sw" style="background:var(--pos)"></span>${n(`Gewinn`,`Gain`)}</span></div>
    <div class="chart" id="cumulative"></div></div>
</section>`,data:{plans:[{key:`starter`,price:29,setup:4900},P.business],workDays:P.workDays,workWeeks:P.workWeeks,t:{users:n(`{n} Nutzer`,`{n} users`),perUser:n(`pro Nutzer/Monat`,`per user/month`),setup:n(`Einrichtung`,`setup`),monthOne:n(`Monat`,`month`),months:n(`Monaten`,`months`),never:n(`nicht absehbar`,`not in sight`),month:n(`Monat`,`Month`),monthShort:n(`M`,`M`),cumulative:n(`Kumulierter Nutzen`,`Cumulative benefit`)}},script:F})}var R={de:[`Login/SSO`,`Mobile App`,`Plantafel`,`Schnittstellen`,`Abrechnung`],en:[`Login/SSO`,`Mobile app`,`Planning board`,`Integrations`,`Billing`]};function z(){let e=[];for(let t=1;t<=30;t+=1){let n=(t+6)%7;if(n===0||n===6)continue;let r=14+t*7%11;e.push({day:t,created:r,resolved:r-2+t*3%5,response:Number((2+t*13%23/10).toFixed(1)),category:t%5})}return e}var B=[{id:2841,company:`Donautal Logistik AG`,subject:{de:`SSO-Anmeldung schlägt für Disponenten fehl`,en:`SSO sign-in fails for dispatchers`},priority:`P1`,overdueHours:3.5,assignee:`Tobias Schmid`},{id:2829,company:`Hofmann Maschinenbau GmbH`,subject:{de:`Entra-ID-Gruppen werden nicht synchronisiert`,en:`Entra ID groups do not sync`},priority:`P1`,overdueHours:1.5,assignee:`David Novak`},{id:2836,company:`Stadtwerke Feldkirch`,subject:{de:`Plantafel lädt langsam ab 200 Aufträgen`,en:`Planning board slow above 200 jobs`},priority:`P2`,overdueHours:6,assignee:`David Novak`},{id:2817,company:`Bergwerk Outdoor GmbH`,subject:{de:`Push-Benachrichtigungen fehlen auf Android`,en:`Push notifications missing on Android`},priority:`P2`,overdueHours:9,assignee:`Tobias Schmid`},{id:2822,company:`Bäckerei Steinbauer GmbH`,subject:{de:`Rechnungsadresse ändern`,en:`Change billing address`},priority:`P3`,overdueHours:20,assignee:`Jonas Berger`},{id:2810,company:`Praxisgemeinschaft Dr. Weber`,subject:{de:`DSGVO-Auskunft: Export der Einsatzdaten`,en:`GDPR request: export of job data`},priority:`P3`,overdueHours:30,assignee:`Tobias Schmid`}],V=String.raw`
var T = DATA.t, prio = 'all';
var created = DATA.days.map(function(d){ return d.created; });
var resolved = DATA.days.map(function(d){ return d.resolved; });
function sum(a){ return a.reduce(function(s, v){ return s + v; }, 0); }
function dayLabel(d){ return dateText(new Date(2026, 10, d.day, 12), { day: 'numeric', month: 'short' }); }
byId('t-new').textContent = num(sum(created));
byId('t-resolved').textContent = num(sum(resolved));
byId('t-backlog').textContent = num(DATA.openAtStart + sum(created) - sum(resolved));
byId('t-response').textContent = num(sum(DATA.days.map(function(d){ return d.response; })) / DATA.days.length, 1) + ' h';
byId('t-sla').textContent = pct(DATA.slaRate, 1);
byId('t-csat').textContent = num(DATA.csat, 1) + ' / 5';
var counts = DATA.categories.map(function(){ return 0; });
DATA.days.forEach(function(d){ counts[d.category] += d.created; });
function renderCharts(){
  var labels = DATA.days.map(dayLabel);
  lineChart(byId('trend'), {
    label: T.trend, labels: labels, fmt: function(v){ return num(v); },
    series: [
      { name: T.created, values: created, color: 'var(--s1)' },
      { name: T.resolved, values: resolved, color: 'var(--s2)' }
    ]
  });
  hbars(byId('cats'), DATA.categories.map(function(c, i){ return { label: c, value: counts[i], color: 'var(--s1)', tip: c + ': ' + num(counts[i]) + ' ' + T.tickets }; })
    .sort(function(a, b){ return b.value - a.value; }), function(v){ return num(v); });
}
function renderBreaches(){
  var rows = DATA.breaches.filter(function(b){ return prio === 'all' || b.priority === prio; });
  byId('breaches').innerHTML = rows.length ? rows.map(function(b){
    var cls = b.priority === 'P1' ? 'crit' : b.priority === 'P2' ? 'warn' : 'idle';
    var icon = b.priority === 'P1' ? '■' : b.priority === 'P2' ? '▲' : '●';
    return '<tr><td class="muted">#' + b.id + '</td><td>' + esc(b.subject) + '<div class="muted">' + esc(b.company) + '</div></td><td><span class="status ' + cls + '"><i aria-hidden="true">' + icon + '</i>' + esc(b.priority) + '</span></td><td class="num">' + num(b.overdueHours, b.overdueHours % 1 ? 1 : 0) + ' h</td><td>' + esc(b.assignee) + '</td></tr>';
  }).join('') : '<tr><td colspan="5" class="empty">' + esc(T.none) + '</td></tr>';
}
chips(byId('prio'), [{ value: 'all', label: T.all }, { value: 'P1', label: 'P1' }, { value: 'P2', label: 'P2' }, { value: 'P3', label: 'P3' }], prio, function(v){ prio = v; renderBreaches(); });
renderCharts();
renderBreaches();
onResize(renderCharts);
`;function H(e){let n=(n,r)=>t(e,n,r);return o({locale:e,title:n(`Support-KPIs November 2026`,`Support KPIs November 2026`),kicker:n(`Customer Success · Support`,`Customer Success · Support`),lede:n(`Ticketeingang, Erstreaktion und SLA-Verletzungen im Überblick`,`Ticket intake, first response and SLA breaches at a glance`),footer:n(`Quelle: Helpdesk-Export „Ticket-Statistik November“, nur Arbeitstage. SLA-Ziele: P1 1 h, P2 4 h, P3 8 h Erstreaktion.`,`Source: helpdesk export “Ticket statistics November”, working days only. SLA targets: P1 1 h, P2 4 h, P3 8 h first response.`),body:`
<section class="tiles">
  <div class="tile"><div class="label">${n(`Neue Tickets`,`New tickets`)}</div><div class="value" id="t-new"></div></div>
  <div class="tile"><div class="label">${n(`Gelöst`,`Resolved`)}</div><div class="value" id="t-resolved"></div></div>
  <div class="tile"><div class="label">${n(`Offen am Monatsende`,`Open at month end`)}</div><div class="value" id="t-backlog"></div></div>
  <div class="tile"><div class="label">${n(`Ø Erstreaktion`,`Avg. first response`)}</div><div class="value" id="t-response"></div></div>
  <div class="tile"><div class="label">${n(`SLA eingehalten`,`SLA met`)}</div><div class="value" id="t-sla"></div><div class="note">${n(`Ziel 95 %`,`Target 95%`)}</div></div>
  <div class="tile"><div class="label">${n(`Zufriedenheit (CSAT)`,`Satisfaction (CSAT)`)}</div><div class="value" id="t-csat"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${n(`Eingang und Lösungen`,`Created and resolved`)}</h2><p class="sub">${n(`Tickets pro Arbeitstag`,`Tickets per working day`)}</p>
    <div class="legend"><span><span class="sw line" style="background:var(--s1)"></span>${n(`Neu`,`Created`)}</span><span><span class="sw line" style="background:var(--s2)"></span>${n(`Gelöst`,`Resolved`)}</span></div>
    <div class="chart" id="trend"></div></div>
  <div class="card"><h2>${n(`Tickets nach Kategorie`,`Tickets by category`)}</h2><p class="sub">${n(`Häufigste Kategorie je Tag, nach Eingang gewichtet`,`Top category per day, weighted by intake`)}</p><div class="chart" id="cats"></div></div>
  <div class="card wide"><h2>${n(`Offene SLA-Verletzungen`,`Open SLA breaches`)}</h2><p class="sub">${n(`Erstreaktion überfällig`,`First response overdue`)}</p>
    <div class="filters" id="prio"><span class="label">${n(`Priorität`,`Priority`)}</span></div>
    <div class="tablewrap"><table><thead><tr><th>${n(`Ticket`,`Ticket`)}</th><th>${n(`Betreff`,`Subject`)}</th><th>${n(`Priorität`,`Priority`)}</th><th class="num">${n(`Überfällig`,`Overdue`)}</th><th>${n(`Zuständig`,`Assignee`)}</th></tr></thead><tbody id="breaches"></tbody></table></div>
  </div>
</section>`,data:{days:z(),categories:R[e],openAtStart:38,slaRate:.941,csat:4.6,breaches:B.map(t=>({...t,subject:t.subject[e]})),t:{all:n(`Alle`,`All`),created:n(`Neu`,`Created`),resolved:n(`Gelöst`,`Resolved`),tickets:n(`Tickets`,`tickets`),trend:n(`Eingang und Lösungen`,`Created and resolved`),none:n(`Keine überfälligen Tickets`,`No overdue tickets`)}},script:V})}var U=[{id:`pipeline`,title:{de:`Vertrieb`,en:`Sales`},build:_},{id:`regionen`,title:{de:`Regionen`,en:`Regions`},build:N},{id:`projekte`,title:{de:`Projekte`,en:`Projects`},build:T},{id:`support`,title:{de:`Support`,en:`Support`},build:H},{id:`cashflow`,title:{de:`Liquidität`,en:`Cash flow`},build:d},{id:`roi`,title:{de:`ROI-Rechner`,en:`ROI calculator`},build:L},{id:`umfrage`,title:{de:`Teamumfrage`,en:`Team poll`},build:x}];function W(e,t){return[...new Set(t.map(e=>e===`umsatz`?`pipeline`:e))].flatMap(t=>{let n=U.find(e=>e.id===t);return n?[{id:t,title:n.title,path:t+`.html`,html:n.build(e)}]:[]})}export{t as C,n as S,s as _,L as a,e as b,N as c,v as d,x as f,_ as g,h,P as i,S as l,p as m,H as n,E as o,m as p,z as r,A as s,W as t,T as u,l as v,o as x,d as y};