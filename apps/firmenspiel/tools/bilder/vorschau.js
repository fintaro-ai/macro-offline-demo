// Vorschaubild einer 3D-Ansicht ohne Bedienfläche: node tools/bilder/vorschau.js luft
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), id = process.argv[2] || 'luft';
(async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(`http://localhost:8125/index.html?stufe=3&sicht=${id}`); await p.waitForFunction(() => window.V?.w, null, { timeout: 90000 }); await p.waitForTimeout(3000); await p.addStyleTag({ content: 'body>*:not(#world){visibility:hidden!important}' });
  await p.evaluate(() => { const W = V.w; W.inset = { l: 0, r: 0, b: 0, t: 0 }; W.size(); W.overview(); W.to.dist *= .62; Object.assign(W.cur, W.to); }); await p.waitForTimeout(6000); await p.screenshot({ path: `/tmp/${id}.png` }); await b.close();
  execFileSync('python3', ['-c', `from PIL import Image\nImage.open('/tmp/${id}.png').convert('RGB').resize((640,360),Image.LANCZOS).save('${__dirname}/../../img/sicht/${id}.webp',quality=80)`]); })();
