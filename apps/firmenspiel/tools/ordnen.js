// Eine Schriftleiter, vier Strichstärken, wenige Rundungen: bringt jede Stildatei auf dieselben Stufen.
//   node tools/ordnen.js <Ordner oder Datei> [--zeig]     schreibt die Dateien um (--zeig: nur zählen)
//   require('./ordnen.js').ordne(css)                     für den Testserver, der Stile beim Ausliefern ordnet
// Stufen und Begründung stehen in GESTALTUNG.md. Mehrfaches Anwenden ändert nichts mehr.
const fs = require('fs'), path = require('path');
// von, bis, Stufe. Die Werte stehen einmal in css/style.css, darum wirkt „Schrift größer“ überall. Unter 12 px sind es nur Zeichen auf Bildern, sie bleiben
const GROSS = [[12, 14.9, '--t-klein'], [15, 17.4, '--t-text'], [17.5, 21.4, '--t-gross'], [21.5, 25.4, '--t-titel'], [25.5, 30.9, '--t-kopf'], [31, 38, '--t-riesig']];
const STARK = w => w < 300 ? w : w < 450 ? 400 : w < 550 ? 500 : w < 670 ? 600 : 700;
const RUND = r => r < 4 ? r : r < 6 ? 4 : r < 10 ? 8 : r < 14 ? 12 : r < 18 ? 16 : r < 22 ? 20 : r;                                    // ab 22 sind es Pillen, deren Rundung zur Höhe gehört
const px = x => { const n = parseFloat(x); for (const [a, b, z] of GROSS) if (n >= a && n <= b) return `var(${z})`; return n + 'px'; };
// Halbfett bleibt für das, was auf einen Blick zählt: Überschrift, Frage, Hauptknopf und kleine Zählmarken. Alles andere in Klein und Lesegröße steht in 500.
// Gemessen am 23.12.2026: Vorher waren 70 bis 100 Prozent der Texte einer Ansicht halbfett, dann sticht nichts mehr heraus
const HAUPT = /(^|[\s>+~(,])h[1-6]\b|\.btn\b|\.big\b|\.ja\b|\.janein|frag|\bem\b|kopf|titel|\.got\b/i, NEBEN = /\.alt\b|\.mini\b|small|\bspan\b/;
const ruhig = css => css.replace(/([^{}]+)\{([^{}]*)\}/g, (m, wahl, regel) => {
  if (/@font-face/.test(wahl) || /\/\*\s*halbfett/.test(regel)) return m; const l = wahl.split(','), haupt = l.every(s => HAUPT.test(s) && !NEBEN.test(s.split(/[\s>+~]/).pop() || s)); if (haupt) return m;
  const klein = /font-size:\s*(?:min\(\s*)?var\(--t-(?:klein|text)\)/.test(regel) || /font:\s*(?:italic\s+)?\d{3}\s+(?:min\(\s*)?var\(--t-(?:klein|text)\)/.test(regel) || !/font-size|font:/.test(regel) && /font-weight/.test(regel);
  return klein ? `${wahl}{${regel.replace(/(font:\s*(?:italic\s+)?)[67]00(\s+(?:min\(\s*)?var\(--t-(?:klein|text)\))/g, '$1500$2').replace(/font-weight:\s*[67]00/g, 'font-weight:500')}}` : m; });
// Überschriften mit clamp() wachsen bei „Schrift größer“ mit. Beschriftungen auf Bildern (Grenze unter 24) bleiben
const waechst = css => { let o = '', i = 0; for (const m of css.matchAll(/font(?:-size)?:[^;{}]*?\bclamp\(/g)) { const a = m.index + m[0].length - 6; if (a < i) continue; let e = a + 6, t = 1; while (t && e < css.length) { if (css[e] === '(') t++; else if (css[e] === ')') t--; e++; } const c = css.slice(a, e), bis = +(c.match(/([\d.]+)px\s*\)$/)?.[1] || 0), rest = css.slice(e, e + 40); if (bis < 24 || /--lupe|--t-|--s\)/.test(c) || /calc\(\s*$/.test(css.slice(a - 6, a)) || /^[^;}]*\/\*\s*fest/.test(rest)) continue; o += css.slice(i, a) + `calc(${c}*var(--lupe,1))`; i = e; } return o + css.slice(i); };
function ordne(css) { return waechst(ruhig(stufen(css))); }
function stufen(css) {
  // /* fest */ hinter einer Angabe lässt sie, wie sie ist (Logos, Zeichen auf Bildern)
  return css.replace(/font-size:\s*([\d.]+)px(?!\s*\/\*\s*fest)/g, (m, n) => `font-size:${px(n)}`)
    .replace(/font-weight:\s*(\d{3})\b(?!\s*[\d/])/g, (m, w) => `font-weight:${STARK(+w)}`)
    .replace(/(font:\s*)(?:(italic)\s+)?(?:(\d{3})\s+)?((?:clamp|max|min|calc)\([^;}]*?\)|[\d.]+px)(\s*\/\s*[\d.]+(?:px)?)?(?=[^;}]*(?:var\(--(?:f|slab)|inherit|sans-serif))(?![^;}]*\/\*\s*fest)/g, (m, f, kur, w, g, zh) => `${f}${kur ? kur + ' ' : ''}${w ? STARK(+w) + ' ' : ''}${/^[\d.]+px$/.test(g) ? px(g) : g}${zh || ''}`)
    // Überschriften: eine Schrift für alles, dafür kräftiger. Die alte Zweitschrift war leicht und eng gestellt
    .replace(/(font:\s*)400(\s[^;}]*var\(--slab)/g, '$1600$2')
    .replace(/(font-family:\s*var\(--slab\);\s*font-weight:)\s*[34]\d\d/g, '$1600')
    .replace(/letter-spacing:\s*-\.0([2-9]\d?)em/g, 'letter-spacing:-.012em')
    .replace(/border-radius:\s*([\d.]+)px(?=\s*[;}!])/g, (m, r) => `border-radius:${RUND(+r)}px`);
}
module.exports = { ordne };
if (require.main === module) {
  const [ziel, zeig] = process.argv.slice(2); let n = 0; const geh = p => { if (fs.statSync(p).isDirectory()) return fs.readdirSync(p).forEach(f => geh(path.join(p, f))); if (!p.endsWith('.css')) return; const a = fs.readFileSync(p, 'utf8'), b = ordne(a); if (a !== b) { n++; if (!zeig) fs.writeFileSync(p, b); } };
  geh(ziel); console.log(n, zeig ? 'Dateien wären zu ordnen' : 'Dateien geordnet');
}
