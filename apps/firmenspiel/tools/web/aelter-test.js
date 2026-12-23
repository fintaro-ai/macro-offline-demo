// Vergleicht eine gebaute Web-Fassung im heutigen Browser mit einem nachgestellten älteren ohne light-dark() und einem viel zu alten:  node tools/web/aelter-test.js <Web-Ordner> [Bilderordner/]
const { chromium } = require('playwright'), fs = require('fs'), Z = process.argv[3] || require('os').tmpdir() + '/kira-aelter/'; fs.mkdirSync(Z, { recursive: true });
(async () => {
  const sv = await require('./server.js').starte(process.argv[2]), B = sv.url;
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const css = fs.readFileSync(process.argv[2] + '/css/spiel.css', 'utf8');
  for (const [art, farbe, ids] of [['heute', 'light', ['zuschauen', 'nachrichten', 'anruf']], ['alt', 'light', ['zuschauen', 'nachrichten', 'anruf']], ['heute', 'dark', ['zuschauen', 'tafel']], ['alt', 'dark', ['zuschauen', 'tafel']], ['uralt', 'light', ['zuschauen']]]) {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, colorScheme: farbe, serviceWorkers: 'block', reducedMotion: 'reduce' });
    if (art !== 'heute') { await c.addInitScript(a => { const o = CSS.supports.bind(CSS); CSS.supports = (...x) => x.some(y => /light-dark/.test(y)) ? false : a === 'uralt' && /container-type/.test(x[0]) ? false : o(...x); }, art); await c.route(/css\/spiel\.css/, r => r.fulfill({ contentType: 'text/css', body: css.replaceAll('light-dark(', 'gibt-es-nicht(') })); }
    for (const id of ids) {
      const p = await c.newPage(), f = []; p.on('pageerror', e => f.push(String(e).slice(0, 200))); p.on('console', m => m.type() === 'error' && f.push(m.text().slice(0, 200)));
      await p.goto(B + '?sicht=' + id, { waitUntil: 'load' }); await p.waitForTimeout(1500); if (art !== 'uralt') { await p.evaluate(() => document.getElementById('go-quiet')?.click()); await p.waitForTimeout(5000); }
      const w = await p.evaluate(() => { const s = getComputedStyle(document.documentElement), h = (sel) => { const e = [...document.querySelectorAll(sel)].find(e => e.offsetWidth); if (!e) return null; const c = getComputedStyle(e); return [c.color, c.backgroundColor]; }; return { alt: !!document.querySelector('link[href*=aelter]'), body: getComputedStyle(document.body).backgroundColor, knopf: h('button'), haupt: h('h1,h2'), hinweis: document.querySelector('[role=alert]')?.innerText?.slice(0, 60) }; });
      await p.screenshot({ path: `${Z}${art}-${farbe}-${id}.png` }); console.log(art, farbe, id, JSON.stringify(w), f.length ? f : 'ohne Fehler'); await p.close();
    }
    await c.close();
  }
  await br.close(); await sv.zu();
})();
