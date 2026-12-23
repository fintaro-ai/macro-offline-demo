// Nimmt Szenen aus dem laufenden Spiel Bild für Bild auf (eigene Uhr, siehe uhr.js).
// Aufruf: ADRESSE=http://localhost:8125 ZIEL=<ordner> node tools/film/aufnehmen.js <szene …>
// Eine Szene: Kennung einer Welt (Computer), Kennung-hand (Handy) oder ein Sonderfall aus SONDER.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ADRESSE = process.env.ADRESSE || 'http://localhost:8125', ZIEL = process.env.ZIEL || 'film', FPS = 30;
const DREI_D = ['luft', 'buero', 'rundflug', 'miniatur', 'brettspiel', 'modellbahn', 'kloetze', 'comic', 'fensterraum', 'zeittunnel', 'eintauchen'];
const klick = (p, wahl, text) => p.evaluate(([w, t]) => { const e = [...document.querySelectorAll(w)].find(x => x.offsetParent !== null && (!t || x.textContent.trim().startsWith(t))); e?.click(); return !!e; }, [wahl, text]);
const AUFTRAG = [['antwort', 'luma']], ZWEI = [['antwort', 'luma'], ['bericht', 'nova']];
const SONDER = {
  'titel-luft': { welt: 'luft', sek: 7, auftraege: ZWEI, vor: 1200 },
  theme: { welt: 'miniatur', sek: 9, auftraege: ZWEI },
  macro: { welt: 'zuschauen', sek: 7, auftraege: AUFTRAG, vor: 1500, tun: async p => { await p.evaluate(() => V.arbeit.uebernimm('luma')); await p.evaluate(() => __film.vorspulen(2500)); await p.waitForTimeout(2500); } },
  satz: { welt: 'satz', sek: 6, auftraege: AUFTRAG, vor: 600 },
  zuschauen: { welt: 'zuschauen', sek: 6, auftraege: AUFTRAG, vor: 2200 },
  frage: { welt: 'bruecke', sek: 7, auftraege: [], vor: 2600 },
  rueckblick: { welt: 'zuschauen', sek: 6, auftraege: AUFTRAG, vor: 9000, mitte: async p => { await klick(p, 'button', 'Rückblick'); } },
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const id of process.argv.slice(2)) {
    const hand = id.endsWith('-hand'), S = SONDER[id] || { welt: hand ? id.slice(0, -5) : id, sek: hand ? 5 : 2.4, auftraege: ZWEI }, O = path.join(ZIEL, id);
    if (fs.existsSync(path.join(O, 'fertig'))) continue; fs.rmSync(O, { recursive: true, force: true }); fs.mkdirSync(O, { recursive: true });
    const c = await b.newContext(hand ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 }), p = await c.newPage(), t0 = Date.now();
    p.on('pageerror', e => console.log(id, 'Fehler', String(e).slice(0, 160)));
    try {
      await p.addInitScript({ path: path.join(__dirname, 'uhr.js') });
      await p.goto(`${ADRESSE}/index.html?stufe=${DREI_D.includes(S.welt) ? 2 : 1}&sicht=${S.welt}`);
      await p.waitForFunction(() => window.V?.sicht?.an && V.arbeit, null, { timeout: 90000 });
      await p.evaluate(() => { document.getElementById('go-quiet').click(); V.weg?.frei?.(); });
      await p.waitForFunction(() => (!V.sicht.def?.welt || V.w) && !document.body.matches('.title,.wechselt'), null, { timeout: 120000 });
      await p.waitForTimeout(2500);
      await p.evaluate(async ([l, vor]) => { V.weg?.frei?.(); for (const [r, w] of l) { const x = V.auftraege.find(a => a.id === r); if (x) V.arbeit.gib(x, w); } __film.halt(); await __film.vorspulen(vor); }, [S.auftraege, S.vor || 1800]);
      if (S.tun) await S.tun(p);
      const cdp = await c.newCDPSession(p), n = Math.round(S.sek * FPS);
      for (let i = 0; i < n; i++) {
        if (S.mitte && i === Math.round(n * .3)) await S.mitte(p);
        await p.evaluate(d => __film.tick(d), 1000 / FPS);
        const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
        fs.writeFileSync(path.join(O, String(i).padStart(4, '0') + '.jpg'), Buffer.from(r.data, 'base64'));
      }
      fs.writeFileSync(path.join(O, 'fertig'), String(n)); console.log(id, n, 'Bilder', Math.round((Date.now() - t0) / 1000), 's');
    } catch (e) { console.log(id, 'AUS', String(e).slice(0, 200)); }
    await c.close();
  }
  await b.close();
})();
