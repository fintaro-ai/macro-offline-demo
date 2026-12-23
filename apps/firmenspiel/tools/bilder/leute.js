// Zeichnet alle Menschen der Firma einmal als Bilder, damit Ansichten ohne 3D dieselben Gesichter zeigen.
//   node tools/bilder/leute.js [Adresse des Spiels]
// img/leute/<id>.webp       Gesicht, 320 × 320, Hintergrund in der Farbe der Abteilung
// img/leute/<id>-steht.webp ganze Figur, freigestellt, 420 × 720
// img/leute/<id>-redet.webp / -winkt.webp / -jubelt.webp dieselbe Figur in anderer Haltung
const { chromium } = require('playwright'), fs = require('fs'), url = process.argv[2] || 'http://localhost:8125/index.html?stufe=2&sicht=luft';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 900, height: 700 } }); p.on('pageerror', e => console.log('Fehler', e.message));
  await p.goto(url); await p.waitForFunction(() => window.V?.w, null, { timeout: 90000 }); await p.waitForTimeout(2500);
  const wer = await p.evaluate(() => {
    const T = THREE, W = V.w, r = W.r, s = new T.Scene(), h = new T.HemisphereLight('#ffffff', '#d9c8d4', 2.1), l = new T.DirectionalLight('#fff1dc', 2.1), g = new T.DirectionalLight('#9ec5ff', 1.1); l.position.set(2, 3, 4); g.position.set(-3, 2, -2); s.add(h, l, g);
    const crowd = new V.Crowd(s, { max: 2, quality: 2, shadow: 0, calm: true }), cam = new T.PerspectiveCamera(24, 1, .1, 20);
    window.__bild = (id, was) => {
      const P = V.people[id] || { look: V.boss.look }, robot = P.robot, kopf = was === 'kopf', w = kopf ? 320 : 420, hh = kopf ? 320 : 720, k = 2, rt = new T.WebGLRenderTarget(w * k, hh * k), buf = new Uint8Array(w * hh * k * k * 4);
      const f = crowd.add({ ...P.look, robot }, { x: 0, y: 0, z: 0, r: kopf ? .22 : .3, scale: 1 }); f.set({ anim: { kopf: 'idle', steht: 'idle', redet: 'talk', winkt: 'wave', jubelt: 'cheer' }[was] }); if (was === 'redet') f.set({ talk: true }); cam.aspect = w / hh;
      if (kopf) { cam.fov = 24; cam.position.set(0, robot ? 1.35 : 1.62, robot ? 3.4 : 2.05); cam.lookAt(0, robot ? 1.05 : 1.52, 0); } else { cam.fov = 20; cam.position.set(0, 1.25, 6.2); cam.lookAt(0, 1.0, 0); } cam.updateProjectionMatrix(); cam.updateMatrixWorld(); for (let i = 0; i < 40; i++) crowd.update(10 + i * .05, cam, 2000);
      s.background = kopf ? new T.Color(V.houses.find(x => x.head === id)?.color || '#ff9f0a').lerp(new T.Color('#ffffff'), .62) : null; const tm = r.toneMapping; r.toneMapping = 0; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(s, cam); r.readRenderTargetPixels(rt, 0, 0, w * k, hh * k, buf); r.setRenderTarget(null); r.toneMapping = tm; f.remove(); rt.dispose();
      const c = Object.assign(document.createElement('canvas'), { width: w, height: hh }), x = c.getContext('2d'), im = x.createImageData(w, hh); // 2 × 2 Punkte mitteln, das glättet die Kanten
      for (let y = 0; y < hh; y++) for (let i = 0; i < w; i++) { let R = 0, G = 0, B = 0, A = 0; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const a = ((hh * k - 1 - y * k - v) * w * k + i * k + u) * 4, al = buf[a + 3]; R += buf[a] * al; G += buf[a + 1] * al; B += buf[a + 2] * al; A += al; } const o = (y * w + i) * 4; if (A) { im.data[o] = 255 * Math.pow(R / A / 255, 1 / 2.2); im.data[o + 1] = 255 * Math.pow(G / A / 255, 1 / 2.2); im.data[o + 2] = 255 * Math.pow(B / A / 255, 1 / 2.2); im.data[o + 3] = A / k / k; } }
      x.putImageData(im, 0, 0); return c.toDataURL('image/webp', .88);
    }; return [...Object.keys(V.people).filter(k => k !== 'kira'), 'lena'];
  });
  for (const id of wer) for (const was of ['kopf', 'steht', 'redet', 'winkt', 'jubelt']) fs.writeFileSync(`${__dirname}/../../img/leute/${id}${was === 'kopf' ? '' : '-' + was}.webp`, Buffer.from((await p.evaluate(([a, c]) => __bild(a, c), [id, was])).split(',')[1], 'base64'));
  console.log(wer.length, 'Menschen'); await b.close();
})();
