// Zweite Stildatei für ältere Browser:  node aeltere.js <spiel.css> <aelter.css>
// light-dark() kennt das iPhone erst ab iOS 17.5, Chrome ab 123. Ohne Umwandlung fehlten dort alle Farben. Nur solche Browser laden diese Datei (start.js), alle anderen merken nichts davon
const fs = require('fs'), { transform } = require('lightningcss'), [, , von, nach] = process.argv, v = (a, b = 0) => (a << 16) | (b << 8);
let q = fs.readFileSync(von, 'utf8'); const regeln = [...q.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(m => [m[1].trim(), m[2]]);
// Bereiche mit eigener Helligkeit (etwa ein dunkler Raum auf heller Seite): Die umgewandelten Farben werden an der Wurzel ausgerechnet, deshalb stehen sie dort ein zweites Mal. :where hält sie schwächer als jede eigene Angabe
const eigen = [...new Set(regeln.filter(([s, r]) => /(^|;)\s*color-scheme:\s*(light|dark)\s*(;|$)/.test(r) && !s.startsWith(':root') && !s.startsWith('@')).map(([s]) => s))];
if (eigen.length) q += '\n' + regeln.filter(([s, r]) => /^:root[^\s,>+~]*$/.test(s) && /--[\w-]+:[^;]*light-dark\(/.test(r)).map(([s, r]) => `:where(${s} :is(${eigen.join(',')})){${r.split(/;(?![^(]*\))/).filter(d => /^\s*--[\w-]+:/.test(d) && (d.includes('light-dark(') || s !== ':root')).join(';')}}`).join('\n');
const r = transform({ filename: 'spiel.css', code: Buffer.from(q), minify: true, targets: { ios_saf: v(16, 4), safari: v(16, 4), chrome: v(111), android: v(111), samsung: v(22), firefox: v(113) } });
if (r.warnings.length) { console.error(r.warnings.slice(0, 5).map(w => w.message).join('\n')); process.exit(1); }
if (String(r.code).includes('light-dark(')) { console.error('light-dark() ist übrig geblieben'); process.exit(1); }
fs.writeFileSync(nach, r.code); console.log(`Für ältere Browser: ${(r.code.length / 1024).toFixed(0)} KB, eigene Helligkeit: ${eigen.join(' ') || 'keine'}`);
