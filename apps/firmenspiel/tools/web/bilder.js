// Macht die Bildschirmfotos für das Manifest aus einer gebauten Fassung (Android und Computer zeigen sie beim Installieren).
//   sh tools/pruefen/allein.sh node tools/web/bilder.js [Ordner]      danach neu bauen, damit sie ins Paket kommen
const { chromium } = require('playwright'), path = require('path'), { starte } = require('./server.js'), Z = path.join(__dirname, 'bilder'), W = ms => new Promise(r => setTimeout(r, ms));
// Name, Breite, Höhe, Schärfe, Ansicht, was vorher geschieht, wie lange es laufen soll
const L = [['schmal-1', 390, 844, 2, 'zuschauen', () => { }, 9000], ['schmal-2', 390, 844, 2, 'fern', () => { }, 9000], ['schmal-3', 390, 844, 2, 'haus', () => { }, 6000], ['breit-1', 1280, 800, 1, 'zuschauen', () => { }, 9000], ['breit-2', 1280, 800, 1, 'haus', () => { }, 6000]];
(async () => {
  const s = await starte(process.argv[2] || path.join(__dirname, '..', '..', '..', 'game-web')), b = await chromium.launch(), nur = process.env.NUR;
  await Promise.all(L.filter(x => !nur || nur.split(',').includes(x[0])).map(async ([n, w, h, x, id, tun, ms]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: x, isMobile: w < 500, hasTouch: w < 500, locale: 'de-DE', serviceWorkers: 'block', colorScheme: 'light' }), p = await c.newPage(); await p.addInitScript(() => { try { localStorage.setItem('kira-app', '{"nie":1}'); } catch (e) { /* gesperrt */ } });
    await p.goto(s.url + '?sicht=' + id); await p.waitForFunction(() => window.V?.sicht?.an, null, { timeout: 40000 }); await W(400); await p.click('#go-quiet'); await W(1500); await p.evaluate(tun); await W(ms); await p.evaluate(() => { document.getElementById('toasts')?.replaceChildren(); }); await p.screenshot({ path: `${Z}/${n}.jpg`, type: 'jpeg', quality: 78 }); console.log(n); await c.close();
  })); await b.close(); await s.zu(); process.exit(0);
})();
