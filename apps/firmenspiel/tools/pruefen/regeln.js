// Prüft jede Ansicht gegen GESTALTUNG.md, Punkt für Punkt gemessen, nicht geschätzt:
//   sh tools/pruefen/allein.sh node tools/pruefen/regeln.js [ansicht …]     GR=390x844,360x640:riesig  DUNKEL=1  BILD=<Ordner>  URL=…
// Geprüft wird: ein Knopf zum Abschicken je Eingabe, genau ein Redeknopf und KIRA mittig unten (Handy), Anteil halbfetter Texte, Schrift und Tippflächen,
// Wörter, die niemand kennt (FORSCHUNG.md, Punkt 12), Überstand, Fehler im Browser. Ohne Angaben laufen alle Ansichten.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..'), url = process.env.URL || 'http://localhost:8125/index.html', bild = process.env.BILD || '';
const alle = fs.readdirSync(path.join(R, 'js/sicht')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)), ids = process.argv.slice(2).length ? process.argv.slice(2) : alle, G = (process.env.GR || '390x844,1280x800').split(',');
const WORTE = /\b(Agent(en|s)?|Bots?|Prompts?|Threads?|Channels?|Dashboards?|Onboarding|Set-?up|Workflows?|synchronisier\w*|Features?|Fehler|Ungültig|Falsch)\b/;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), aufgaben = ids.flatMap(id => G.map(g => [id, g])), zeilen = []; let i = 0; if (bild) fs.mkdirSync(bild, { recursive: true });
  const los = async () => {
    while (i < aufgaben.length) {
      const [id, g] = aufgaben[i++], [m, ...x] = g.split(':'), [w, h] = m.split('x').map(Number), c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900, colorScheme: process.env.DUNKEL ? 'dark' : 'light' }), p = await c.newPage(), err = [];
      p.on('pageerror', e => err.push('Fehler: ' + e.message.slice(0, 140))); p.on('response', r => r.status() >= 400 && err.push(`${r.status()} ${r.url().replace(/.*\/\/[^/]+/, '')}`));
      try {
        await p.goto(`${url}?stufe=1&sicht=${id}`); await p.waitForFunction(() => window.V?.sicht && document.getElementById('go-quiet'), null, { timeout: 60000 }); await p.evaluate(x => { document.getElementById('go-quiet').click(); if (x.includes('riesig')) document.documentElement.dataset.schrift = 'riesig'; }, x); await p.waitForFunction(() => !V.sicht.def?.welt || V.w, null, { timeout: 25000 }).catch(() => { }); await p.waitForTimeout(3800); if (await p.evaluate(() => V.sicht.an) !== id) { zeilen.push(`${id} ${g}: Diese Ansicht gibt es nicht, offen ist ${await p.evaluate(() => V.sicht.an)}`); }
        const r = await p.evaluate(([W0, handy]) => {
          const G0 = matchMedia('(pointer:coarse)').matches ? 44 : 36, o = [], W = innerWidth, H = innerHeight, worte = new RegExp(W0), da = e => { const q = e.getBoundingClientRect(); return q.width > 2 && q.height > 2 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert]'); }, was = e => `„${(e.getAttribute('aria-label') || e.textContent || e.id || e.className || '').trim().replace(/\s+/g, ' ').slice(0, 34)}“`;
          let n = 0, fett = 0; const klein = [], fremd = [], t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (t.nextNode()) { const s = t.currentNode.textContent.trim(), e = t.currentNode.parentElement; if (s.length < 2 || !e || e.closest('script,style,svg,.av,.sk') || !da(e)) continue; const z = getComputedStyle(e); if (z.clipPath !== 'none' && e.offsetWidth < 3) continue; n++; if (+z.fontWeight >= 600) fett++; if (parseFloat(z.fontSize) < 14.5) klein.push(`${parseFloat(z.fontSize).toFixed(1)} ${was(e)}`); const f = worte.exec(s); if (f) fremd.push(`${f[0]} in ${was(e)}`); }
          if (klein.length) o.push(`${klein.length} Texte unter 15: ${klein.slice(0, 3).join(', ')}`); if (fremd.length) o.push(`Fremdwort: ${[...new Set(fremd)].slice(0, 3).join(', ')}`); if (n > 5 && fett / n > .3) o.push(`${Math.round(fett / n * 100)} % der Texte sind halbfett`);
          for (const f of document.querySelectorAll('form')) { const l = [...f.elements].filter(e => e.type === 'submit').length; if (l !== 1) o.push(`Eingabe ${was(f.querySelector('input,textarea') || f)} hat ${l} Knöpfe zum Abschicken`); }
          for (const e of document.querySelectorAll('button,a[href],input,select,textarea')) { if (!da(e) || e.disabled || e.closest('.sk')) continue; const q = e.getBoundingClientRect(), nach = getComputedStyle(e, '::after'), gross = nach.content !== 'none' && nach.position === 'absolute' && /^-/.test(nach.top); if (!gross && (q.width < G0 - .5 || q.height < G0 - .5)) o.push(`kleine Tippfläche ${Math.round(q.width)}×${Math.round(q.height)}: ${was(e)}`); let s = e.parentElement, rollt = false; while (s && s !== document.body) { if (/auto|scroll|hidden/.test(getComputedStyle(s).overflow)) rollt = true; s = s.parentElement; } if (!rollt && (q.right > W + 1 || q.left < -1)) o.push(`läuft über den Rand: ${was(e)}`); }
          if (document.documentElement.scrollWidth > W + 1) o.push(`Seite ist ${document.documentElement.scrollWidth - W} zu breit`);
          const k = [...document.querySelectorAll('.rk')].filter(da).map(e => { const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, q.width].map(Math.round); }), mikro = [...document.querySelectorAll('button')].filter(e => da(e) && !e.closest('.rk') && !e.matches('.rk') && /mikrofon|lieber sprechen|^reden$/i.test(e.getAttribute('aria-label') || e.textContent.trim()));
          if (k.length + mikro.length > 1) o.push(`${k.length + mikro.length} Knöpfe zum Reden`); if (!k.length && !mikro.length) o.push('kein Knopf zum Reden'); if (handy && k.length === 1 && Math.abs(k[0][0] - W / 2) > 4) o.push(`KIRA steht bei ${k[0][0]} statt ${W / 2}`); if (handy && k.length === 1 && (k[0][2] < 64)) o.push(`KIRA ist nur ${k[0][2]} groß`);
          return [...new Set(o)];
        }, [WORTE.source, w < 700]);
        const l = [...r, ...new Set(err)]; zeilen.push([id, g, l]); if (bild) await p.screenshot({ path: `${bild}/${id}-${g.replace(':', '-')}.png` });
      } catch (e) { zeilen.push([id, g, ['ABBRUCH ' + e.message.slice(0, 160), ...err]]); } await c.close();
    }
  };
  await Promise.all([los(), los(), los()]); await b.close(); zeilen.sort((a, b) => ids.indexOf(a[0]) - ids.indexOf(b[0]) || G.indexOf(a[1]) - G.indexOf(b[1]));
  for (const [id, g, l] of zeilen) console.log(`${id} ${g}: ${l.length ? '\n   ' + l.slice(0, 12).join('\n   ') : 'gut'}`); const gut = zeilen.filter(z => !z[2].length).length; console.log(`\n${gut} von ${zeilen.length} ohne Fund`); process.exit(gut === zeilen.length ? 0 : 1);
})();
