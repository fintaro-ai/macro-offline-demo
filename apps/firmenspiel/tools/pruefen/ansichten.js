// Qualitätsprüfung für alle Ansichten: Größen, Überstand, kleine Tippflächen, Schriftgröße, Namen für Hilfsmittel, Überdeckung der Hauptknöpfe, Fehler.
//   node tools/pruefen/ansichten.js [ansicht …]      Adresse über URL=…, Bilder nach BILD=<Ordner>
const { chromium } = require('playwright'), fs = require('fs'), url = process.env.URL || 'http://localhost:8125/index.html', bild = process.env.BILD || '', nur = process.argv.slice(2);
const G = [['handy', 390, 844], ['schmal', 360, 640], ['quer', 844, 390], ['tablet', 820, 1180], ['pc', 1366, 768], ['gross', 1920, 1080]].filter(g => !process.env.NUR || process.env.NUR.split(',').includes(g[0]));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let schlecht = 0; if (bild) fs.mkdirSync(bild, { recursive: true });
  for (const s of nur.length ? nur : ['luft', 'buero', 'bruecke', 'tag']) for (const [name, w, h] of G) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900, colorScheme: process.env.DUNKEL ? 'dark' : 'light' }), p = await c.newPage(), err = []; p.on('pageerror', e => err.push(e.message.slice(0, 160))); p.on('response', r => r.status() >= 400 && err.push(`${r.status()} ${r.url().replace(/.*\/\/[^/]+/, '')}`));
    try {
      await p.goto(`${url}?stufe=1&sicht=${s}`); await p.waitForFunction(() => window.V?.sicht?.an && document.getElementById('wahl')?.childElementCount, null, { timeout: 60000 }); await p.click('.go .btn:nth-child(2)'); await p.waitForTimeout(1500); await p.evaluate(() => V.weg.frei()); await p.waitForTimeout(2500);
      const r = await p.evaluate(() => {
        const o = [], sicht = e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert],[aria-hidden=true]'), was = e => (e.id ? '#' + e.id : e.className ? '.' + String(e.className).split(' ')[0] : e.tagName.toLowerCase()) + ` „${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)}“`;
        if (V.sicht.an !== new URLSearchParams(location.search).get('sicht')) o.push(`falsche Ansicht: ${V.sicht.an}`); if (document.documentElement.scrollWidth > innerWidth + 1) o.push(`Seite ist ${document.documentElement.scrollWidth - innerWidth}px zu breit`);
        for (const e of document.querySelectorAll('button,a[href],input,select,textarea,[role=button],[tabindex="0"]')) { if (!sicht(e) || e.disabled) continue; const q = e.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue; if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length || e.title || e.placeholder)) o.push(`ohne Namen: ${was(e)}`);
          if ((q.width < 40 || q.height < 40) && !e.closest('.sk,#leiste,.schild')) o.push(`kleine Tippfläche ${Math.round(q.width)}×${Math.round(q.height)}: ${was(e)}`); const roll = e.closest('[data-roll],.roll,#sheet,#leiste') || (() => { for (let x = e.parentElement; x; x = x.parentElement) if (/(auto|scroll)/.test(getComputedStyle(x).overflow)) return x; })(); if (!roll && (q.right > innerWidth + 2 || q.bottom > innerHeight + 2 || q.left < -2 || q.top < -2)) o.push(`ragt hinaus: ${was(e)}`);
          const m = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, q.x + q.width / 2)), Math.min(innerHeight - 1, Math.max(0, q.y + q.height / 2))); if (!roll && m && m !== e && !e.contains(m) && !m.contains(e) && !(e.labels && [...e.labels].some(l => l.contains(m)))) o.push(`verdeckt von ${was(m)}: ${was(e)}`); }
        for (const e of document.querySelectorAll('body *')) { if (!e.childNodes.length || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) || !sicht(e)) continue; const f = parseFloat(getComputedStyle(e).fontSize); if (f < 12.9 && e.getBoundingClientRect().width > 1) o.push(`Schrift ${f}px: ${was(e)}`); if (e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).overflow === 'hidden' && getComputedStyle(e).textOverflow !== 'ellipsis' && e.clientWidth > 2) o.push(`Text abgeschnitten: ${was(e)}`); }
        return [...new Set(o)];
      });
      const alle = [...r, ...new Set(err)]; if (alle.length) schlecht++; console.log(`${s} ${name} ${w}×${h}: ${alle.length ? '\n   ' + alle.slice(0, 14).join('\n   ') : 'gut'}`); if (bild) await p.screenshot({ path: `${bild}/${s}-${name}${process.env.DUNKEL ? '-d' : ''}.png` });
    } catch (e) { schlecht++; console.log(`${s} ${name}: ABBRUCH ${e.message.slice(0, 200)} ${err.join(' | ')}`); } await c.close();
  }
  await b.close(); process.exit(schlecht ? 1 : 0);
})();
