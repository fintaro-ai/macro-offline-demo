// V.Crowd: bis 128 Menschen und Roboter in wenigen Zeichenaufrufen, ohne Modelldateien und ohne neue Exporte im Three-Bündel.
// Idee: alle Körper sind EIN Netz je Detailstufe. JS rechnet je Figur 18 Gelenke (Hände und Füße per Zwei-Knochen-IK) und schreibt sie
// in eine kleine Fließkomma-Textur, eine Zeile je Figur. Der Vertex-Shader holt sich dort Gelenke, Farben und Frisur; Gesicht und Kleidung
// zeichnet der Fragment-Shader (scharf in jeder Größe). Eingehängt in MeshLambertMaterial, Licht, Schatten und Nebel der Szene gelten also.
//
//   const crowd = new V.Crowd(scene, { max: 64, quality: 2 });     // quality 0 Handy schwach, 1 Handy, 2 PC
//   const f = crowd.add(V.people.jonas.look, { x: 0, z: 0, r: .6 }); // Roboter: crowd.add({ robot: 1, top: '#4757b8' })
//   f.set({ anim: 'walk', x, z, r }); f.set({ anim: 'idle', talk: true, lookAt: andereFigur });
//   crowd.update(zeitInSekunden, kamera, hoeheInGeraetepixeln);     // einmal je Bild, vor dem Rendern
//   f.remove(); crowd.dispose();
//
// anim: idle walk sit type tap talk wave cheer phone coffee. Lizenz: eigener Code des Projekts, keine fremden Modelle oder Animationen.
{
  const T = THREE, { sin, cos, abs, min, max, sqrt, exp, floor, atan2, PI } = Math, hypot = (x, y, z = 0) => sqrt(x * x + y * y + z * z); // Math.hypot ist in V8 vielfach langsamer
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mixn = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const hash = (a, b = 0) => { let h = Math.imul(a * 374761393 + b * 668265263 ^ 0x5bf03635, 1274126177); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return ((h ^ h >>> 12) >>> 0) / 4294967296; };

  // ---------- 1. Skelett in Ruhelage (Einheiten: Figur 1,72 hoch, Blick nach +z, links ist +x) ----------
  const A = 32 * PI / 180, UX = sin(A), UY = -cos(A), SX = .19, SY = 1.105, UP = .235, FO = .215, HX = .095, HY = .66, LT = .29, LS = .28;
  const B = { hip: 0, che: 1, hea: 2, ua: 3, fa: 4, ha: 5, th: 9, sh: 10, ft: 11, prop: 15, fi: 16 }, NB = 18; // rechts: ua+3, th+3, fi+1
  const ARM = k => [SX + UX * k, SY + UY * k, 0], REST = new Float32Array(NB * 3), HC = [0, 1.455, 0];
  { const put = (i, x, y, z) => REST.set([x, y, z], i * 3); put(0, 0, .68, 0); put(1, 0, .84, 0); put(2, 0, 1.23, 0); put(15, 0, 0, 0);
    for (const s of [1, -1]) { const o = s > 0 ? 0 : 3, e = ARM(UP), w = ARM(UP + FO), g = ARM(UP + FO + .062); put(3 + o, s * SX, SY, 0); put(4 + o, s * e[0], e[1], 0); put(5 + o, s * w[0], w[1], 0); put(16 + o / 3, s * g[0], g[1], 0); put(9 + o, s * HX, HY, 0); put(10 + o, s * .11, .37, 0); put(11 + o, s * .125, .09, 0); } }

  // ---------- 2. Körper aus Abstandsfunktionen (weiche Übergänge), daraus Dreiecke in drei Feinheiten ----------
  const ell = (cx, cy, cz, rx, ry, rz) => (x, y, z) => { x -= cx; y -= cy; z -= cz; const a = hypot(x / rx, y / ry, z / rz), b = hypot(x / rx / rx, y / ry / ry, z / rz / rz); return b < 1e-6 ? -min(rx, ry, rz) : a * (a - 1) / b; };
  const cap = (a, b, ra, rb, sz = 1) => (x, y, z) => { z = a[2] + (z - a[2]) / sz; const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return (hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t)) * min(1, sz); };
  const rbox = (cx, cy, cz, hx, hy, hz, r) => (x, y, z) => { const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(z - cz) - hz + r; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r; };
  const ring = (cx, cy, cz, R, r, sz = 1) => (x, y, z) => { x -= cx; y -= cy; z = (z - cz) / sz; return (hypot(hypot(x, z) - R, y) - r) * min(1, sz); };
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
  const field = p => { const fs = p.p.map(q => q[1]), ks = p.p.map(q => q.k || p.k), n = fs.length, cut = p.cut; return (x, y, z) => { let d = 9; for (let i = 0; i < n; i++) d = smin(d, fs[i](x, y, z), ks[i]); return cut ? max(d, cut(x, y, z)) : d; }; };

  // Hand: Handfläche, vier Finger, Daumen, im Rahmen (Armrichtung, Handrücken, Daumenseite)
  const hand = s => { const w = ARM(UP + FO), fr = f => (x, y, z) => { x = x * s - w[0]; y -= w[1]; return f(x * UX + y * UY, x * -UY + y * UX, z); }, o = s > 0 ? 0 : 3, fi = B.fi + o / 3, p = [[B.ha + o, fr(cap([-.03, 0, 0], [.02, 0, 0], .03, .033))], [B.ha + o, fr(ell(.036, 0, .001, .04, .023, .039))], [B.ha + o, fr(cap([.018, -.006, .028], [.056, -.014, .057], .016, .0135))]];
    [-.026, -.009, .009, .026].forEach((z, i) => p.push([fi, fr(cap([.06, 0, z], [.098 + [-.012, 0, .004, -.003][i], -.004, z * 1.12], .0135, .0118))])); return { slot: 0, k: .012, p, box: [min(s * (w[0] - .05), s * (w[0] + .1)), w[1] - .125, -.05, max(s * (w[0] - .05), s * (w[0] + .1)), w[1] + .055, .085], cell: [.0135, .03, .06] }; };
  const both = f => [f(1, 0), f(-1, 3)], P3 = (x, y, z) => [x, y, z];
  const human = () => [
    { slot: 1, k: .05, p: [[2, ell(...HC, .205, .222, .205)], [2, ell(0, 1.383, .034, .168, .132, .16)], [2, ell(0, 1.418, .196, .021, .02, .024)], ...both(s => [2, ell(s * .207, 1.435, -.008, .024, .043, .034)])], ks: [0, 0, .02, .014, .014], box: [-.25, 1.21, -.23, .25, 1.70, .25], cell: [.031, .058, .105] },
    { slot: 0, k: .02, p: [[1, cap(P3(0, 1.12, -.005), P3(0, 1.17, -.005), .066, .064)], [2, cap(P3(0, 1.21, 0), P3(0, 1.3, 0), .062, .062)]], box: [-.08, 1.08, -.09, .08, 1.36, .08], cell: [.034, .06, .09] },
    { slot: 2, k: .055, p: [[0, cap(P3(0, .73, 0), P3(0, .85, 0), .172, .156, .86)], [1, cap(P3(0, .9, 0), P3(0, 1.02, 0), .154, .16, .84)], [1, cap(P3(-.112, 1.08, 0), P3(.112, 1.08, 0), .074, .074)], [1, ring(0, 1.166, -.002, .072, .0195, .95)],
      ...both((s, o) => [3 + o, cap(P3(s * SX, SY, 0), P3(s * REST[12], REST[13], 0), .064, .056)]), ...both((s, o) => [4 + o, cap(P3(s * REST[12], REST[13], 0), P3(s * ARM(.43)[0], ARM(.43)[1], 0), .058, .05)])],
      flat: .695, cut: (x, y, z) => max(.695 - y, ((abs(x) - SX) * UX + (y - SY) * UY) - .445), box: [-.52, .66, -.19, .52, 1.22, .19], cell: [[.036, .042, .036], [.06, .075, .06], [.092, .125, .092]] },
    { slot: 3, k: .045, p: [[0, ell(0, .685, 0, .152, .11, .124)], ...both((s, o) => [9 + o, cap(P3(s * HX, HY, 0), P3(s * .11, .37, 0), .088, .076)]), ...both((s, o) => [10 + o, cap(P3(s * .11, .37, 0), P3(s * .125, .1, 0), .076, .07)])], flat: .07, cut: (x, y) => .07 - y, box: [-.23, .04, -.17, .23, .83, .17], cell: [[.036, .05, .036], [.06, .09, .06], [.088, .17, .088]] },
    ...both((s, o) => ({ slot: 4, k: .04, p: [[11 + o, cap(P3(s * .127, .05, -.05), P3(s * .137, .042, .088), .057, .064)], [11 + o, cap(P3(s * .125, .07, -.02), P3(s * .125, .12, -.012), .054, .052)]], flat: .001, cut: (x, y) => .001 - y, box: [s * .13 - .1, -.03, -.13, s * .13 + .1, .2, .18], cell: [.028, .046, .075] })),
    hand(1), hand(-1)];
  const RC = [0, 1.4, 0];
  const robot = () => [
    { slot: 7, k: .03, p: [[2, rbox(0, 1.4, -.01, .205, .162, .165, .14)]], box: [-.24, 1.2, -.21, .24, 1.6, .2], cell: [.03, .06, .1] },
    { slot: 10, k: .02, p: [[2, rbox(0, 1.398, .055, .172, .124, .124, .105)]], box: [-.21, 1.24, .02, .21, 1.56, .22], cut: (x, y, z) => .06 - z, cell: [.028, .055, .09] },
    { slot: 2, k: .02, p: [...both(s => [2, cap(P3(s * .2, 1.4, -.01), P3(s * .222, 1.4, -.01), .054, .046)]), [2, cap(P3(0, 1.56, -.01), P3(0, 1.575, -.01), .035, .03)]], box: [-.3, 1.32, -.08, .3, 1.63, .06], cell: [.026, .045, .075] },
    { slot: 8, k: .01, p: [[2, ell(0, 1.655, -.01, .028, .028, .028)], [0, ring(0, .69, 0, .1, .014)]], box: [-.14, .65, -.14, .14, 1.71, .17], cell: [.018, .028, .05] },
    { slot: 6, k: .02, p: [[2, cap(P3(0, 1.58, -.01), P3(0, 1.65, -.01), .009, .008)], [1, cap(P3(0, 1.12, 0), P3(0, 1.26, 0), .055, .05)], [0, cap(P3(0, .7, 0), P3(0, .8, 0), .08, .12)], ...both((s, o) => [3 + o, cap(P3(s * SX, SY - .02, 0), P3(s * REST[12], REST[13], 0), .036, .034)])], box: [-.4, .6, -.16, .4, 1.68, .16], cell: [.028, .05, .07] },
    { slot: 7, k: .06, p: [[1, ell(0, .97, 0, .176, .19, .155)], [0, ell(0, .84, 0, .15, .12, .135)]], flat: .765, cut: (x, y) => .765 - y, box: [-.21, .72, -.19, .21, 1.2, .19], cell: [.038, .068, .11] },
    ...both((s, o) => ({ slot: 2, k: .02, p: [[3 + o, ell(s * SX, SY - .015, 0, .062, .062, .062)], [1, ell(s * (SX - .05), SY - .02, 0, .04, .04, .04)]], box: [s * SX - .13, SY - .11, -.09, s * SX + .13, SY + .08, .09], cell: [.026, .048, .075] })),
    ...both((s, o) => ({ slot: 7, k: .02, p: [[4 + o, cap(P3(s * ARM(.25)[0], ARM(.25)[1], 0), P3(s * ARM(.42)[0], ARM(.42)[1], 0), .046, .054)]], box: [min(s * .27, s * .49), .69, -.08, max(s * .27, s * .49), .97, .08], cell: [.028, .048, .07] })),
    { ...hand(1), slot: 2 }, { ...hand(-1), slot: 2 }];

  const grad = (f, x, y, z, o) => { const e = .0015; o[0] = f(x + e, y, z) - f(x - e, y, z); o[1] = f(x, y + e, z) - f(x, y - e, z); o[2] = f(x, y, z + e) - f(x, y, z - e); const l = hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return l / (2 * e); };
  const nets = (f, b, c, y0, side) => { // Surface Nets: ein Punkt je Randzelle, danach genau auf die Oberfläche geschoben
    const [cx, cy, cz] = c.length ? c : [c, c, c]; b = [b[0] - cx, y0 == null ? b[1] - cy : y0 - cy * 1.5, b[2] - cz, b[3] + cx, b[4] + cy, b[5] + cz]; const nx = Math.ceil((b[3] - b[0]) / cx) + 1, ny = Math.ceil((b[4] - b[1]) / cy) + 1, nz = Math.ceil((b[5] - b[2]) / cz) + 1, v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], I = [], g = [0, 0, 0], at = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(b[0] + i * cx, b[1] + j * cy, b[2] + k * cz);
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], q = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let m = 0; for (let n = 0; n < 8; n++) { q[n] = v[at(i + (n & 1), j + (n >> 1 & 1), k + (n >> 2))]; if (q[n] < 0) m |= 1 << n; } if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, n = 0; for (const [a, d] of E) if ((m >> a & 1) !== (m >> d & 1)) { const t = q[a] / (q[a] - q[d]); x += mixn(a & 1, d & 1, t); y += mixn(a >> 1 & 1, d >> 1 & 1, t); z += mixn(a >> 2, d >> 2, t); n++; }
      x = b[0] + (i + x / n) * cx; y = b[1] + (j + y / n) * cy; z = b[2] + (k + z / n) * cz;
      for (let r = 0; r < 4; r++) { const l = grad(f, x, y, z, g), s = clamp(f(x, y, z) / max(l, .4), -cx * .5, cx * .5); x -= g[0] * s; y -= g[1] * s; z -= g[2] * s; } if (y0 != null && j === 1) { y = y0; grad(side, x, y, z, g); const s = clamp(side(x, y, z), -cx * .5, cx * .5); if (s > -cx * .5) { x -= g[0] * s; z -= g[2] * s; } else { g[0] = g[2] = 0; g[1] = -1; } } else grad(f, x, y, z, g); id[at(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(g[0], g[1], g[2]);
    }
    const quad = (a, b2, c2, d, flip) => { if (min(a, b2, c2, d) < 0) return; const dd = (u, w) => hypot(P[u * 3] - P[w * 3], P[u * 3 + 1] - P[w * 3 + 1], P[u * 3 + 2] - P[w * 3 + 2]); if (flip) [b2, d] = [d, b2]; dd(a, c2) < dd(b2, d) ? I.push(a, b2, c2, a, c2, d) : I.push(a, b2, d, b2, c2, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = v[at(i, j, k)] < 0;
      if (o !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o);
      if (o !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o);
      if (o !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o); }
    return { P, N, I };
  };

  // ---------- 3. Frisuren: ein gemeinsames Kugelnetz, je Frisur andere Punkte (Textur). Eine neue Frisur kostet keinen Zeichenaufruf. ----------
  const ico = n => { const g = new T.IcosahedronGeometry(1, n), p = g.attributes.position.array, m = new Map(), D = [], I = []; for (let i = 0; i < p.length; i += 3) { const k = [0, 1, 2].map(a => Math.round(p[i + a] * 1e4)).join(); if (!m.has(k)) { m.set(k, D.length); D.push([p[i], p[i + 1], p[i + 2]]); } I.push(m.get(k)); } g.dispose(); return { D, I }; };
  const curve = pts => a => { let i = 0; while (i < pts.length - 2 && a > pts[i + 1][0]) i++; const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; return mixn(y0, y1, ss(x0, x1, a)); }; // Haaransatz: Höhe über dem Winkel (0 vorn, PI hinten)
  const fib = (n, r, y0, o = 0) => Array.from({ length: n }, (_, i) => { const y = 1 - (i + .5) / n * (1 - y0), a = i * 2.39996 + o, q = sqrt(1 - y * y); return [q * cos(a) * r, y * r, q * sin(a) * r]; });
  const STYLES = {
    kurz: { k: .05, line: [[0, .5], [.62, .42], [.95, .3], [1.25, .02], [1.5, -.06], [1.75, .05], [2.05, -.42], [PI, -.52]], e: [ell(0, .012, -.012, .222, .24, .222), ell(-.045, .185, .1, .13, .062, .1), ell(.075, .2, .06, .1, .05, .1)] },
    lang: { k: .05, body: 1, line: [[0, .6], [.35, .52], [.75, .3], [1, -.2], [1.2, -1.2], [PI, -1.2]], e: [ell(0, .012, -.012, .226, .242, .226), ell(0, -.17, -.125, .195, .28, .098), ...[1, -1].flatMap(s => [ell(s * .178, -.12, .028, .052, .2, .07), ell(s * .09, .185, .1, .1, .05, .1)])] },
    dutt: { k: .022, line: [[0, .56], [.7, .42], [1.15, .14], [1.7, -.02], [2.3, -.4], [PI, -.5]], e: [ell(0, .008, -.01, .216, .236, .218), ell(0, .262, -.075, .09, .078, .09), ell(-.07, .16, .115, .1, .05, .085)] },
    bob: { k: .045, line: [[0, .38], [.62, .32], [.86, 0], [1.02, -.75], [1.3, -1.2], [PI, -1.2]], e: [ell(0, .012, -.012, .236, .246, .234), ell(0, -.1, -.035, .24, .16, .205), ell(0, .115, .125, .15, .07, .105)] },
    locken: { k: .025, line: [[0, .46], [.6, .4], [.95, .2], [1.2, -.08], [1.6, -.2], [2, -.45], [PI, -.6]], e: [ell(0, .015, -.012, .218, .236, .22), ...fib(30, .212, -.35, .4).filter(p => p[1] > .05 || p[2] < .06).map(p => ell(p[0], p[1] + .018, p[2] - .012, .063, .06, .063))] },
    glatze: { k: .03, line: [[0, 1.3], [1.15, 1.3], [1.3, .06], [1.5, -.06], [1.8, .02], [2.1, -.4], [PI, -.5]], top: [[0, -1], [1.05, -.4], [1.25, .2], [1.6, .34], [PI, .3]], e: [ell(0, 0, -.006, .216, .23, .216)] },
    zopf: { k: .03, body: .35, line: [[0, .56], [.7, .42], [1.15, .14], [1.7, -.04], [2.3, -.4], [PI, -.5]], e: [ell(0, .008, -.01, .217, .237, .219), ell(0, .07, -.235, .055, .055, .05), ell(0, -.1, -.268, .062, .17, .056)] },
    afro: { k: .04, line: [[0, .42], [.6, .36], [.95, .1], [1.2, -.1], [1.6, -.2], [2, -.42], [PI, -.55]], e: [ell(0, .075, -.035, .285, .275, .275)] },
    seite: { k: .045, line: [[0, .52], [.5, .4], [.9, .3], [1.25, .02], [1.5, -.08], [1.8, 0], [2.05, -.42], [PI, -.52]], e: [ell(0, .01, -.012, .221, .238, .222), ell(-.075, .2, .085, .15, .065, .11), ell(-.17, .1, .06, .065, .1, .1), ell(.13, .165, .05, .07, .06, .1)] },
    tuch: { k: .06, body: .7, line: [[0, .5], [.5, .42], [.82, .06], [.95, -.4], [1.05, -1.2], [PI, -1.2]], e: [ell(0, .012, -.012, .234, .25, .234), ell(0, -.17, -.03, .19, .14, .165), ell(0, .13, .08, .17, .085, .13)] },
  };
  const CUTS = Object.keys(STYLES);
  const hairPoint = (st, d, P, N) => { const [dx, dy, dz] = d, az = abs(atan2(dx, dz)), f = st.f ||= ((e, k) => (x, y, z) => { let q = 9; for (const g of e) q = smin(q, g(x, y, z), k); return q; })(st.e, st.k), rh = 1 / hypot(dx / .205, dy / .222, dz / .205), L = st.l ||= curve(st.line);
    let r = .72; for (let i = 0; i < 40; i++) { const q = f(dx * r, dy * r, dz * r); if (q < .0006) break; r -= max(q * .9, .0006); if (r < rh) { r = rh; break; } }
    let m = dy - L(az); if (st.top) m = min(m, (st.t ||= curve(st.top))(az) - dy); r = max(r, rh + .004); const w = ss(-.13, .15, m), rr = rh * .9 + (r - rh * .9) * w; P[0] = dx * rr; P[1] = dy * rr; P[2] = dz * rr; const l = grad(f, dx * r, dy * r, dz * r, N); void l; if (w < .97) { const q = w * w; N[0] = N[0] * q + dx * (1 - q); N[1] = N[1] * q + dy * (1 - q); N[2] = N[2] * q + dz * (1 - q); } return w; };

  const beard = (x, y, z) => { const ax = abs(x), up = mixn(-.058, .075, ss(.13, .2, ax)); return min(up - y, (hypot(x / .054, (y + .097) / .024) - 1) * .024, z + .045); }; // dieselbe Maske steht unten im Shader

  const AOH = [.025, .06, .12], AOW = [.5, .8, .6];
  const CACHE = { ms: 0, human: [], robot: [], hair: null }, timed = f => { const t = performance.now(), v = f(); CACHE.ms += performance.now() - t; return v; }; // Netze entstehen einmal und gelten für jede V.Crowd
  const hairTex = () => CACHE.hair ||= timed(() => { const dirs = [ico(7), ico(5), ico(1)], n = dirs.reduce((n, d) => n + d.D.length, 0), H = new Float32Array(n * CUTS.length * 8), P = [0, 0, 0], N = [0, 0, 0]; let o = 0;
    for (const d of dirs) { d.o = o; for (const v of d.D) { CUTS.forEach((c, i) => { const st = STYLES[c]; hairPoint(st, v, P, N); const a = (i * 2 * n + o) * 4; H[a] = P[0] + HC[0]; H[a + 1] = P[1] + HC[1]; H[a + 2] = P[2] + HC[2]; H[a + 3] = (st.body || 0) * ss(1.3, 1.05, P[1] + HC[1]); const b = a + n * 4; H[b] = N[0]; H[b + 1] = N[1]; H[b + 2] = N[2]; H[b + 3] = .62 + .38 * ss(-.35, .25, v[1]); }); o++; } } return { dirs, n, H }; });
  const make = (list, lod, robo) => { const ds = new Float64Array(NB), pos = [], nor = [], aB = [], aX = [], idx = [], fs = list.map(p => ({ f: field(p), b: p.box })), all = (x, y, z) => { let d = .3; for (let n = 0; n < fs.length; n++) { const b = fs[n].b; if (x > b[0] - .1 && x < b[3] + .1 && y > b[1] - .1 && y < b[4] + .1 && z > b[2] - .1 && z < b[5] + .1) d = min(d, fs[n].f(x, y, z)); } return d; };
      for (const p of list) { const f = field(p), m = nets(f, p.box, p.cell[lod], p.flat, p.flat != null && field({ ...p, cut: null })), base = pos.length / 3; for (let i = 0; i < m.P.length; i += 3) { const x = m.P[i], y = m.P[i + 1], z = m.P[i + 2], nx = m.N[i], ny = m.N[i + 1], nz = m.N[i + 2]; let oc = 0; for (let n = 0; n < 3; n++) { const h = AOH[n]; oc += max(0, h - all(x + nx * h, y + ny * h, z + nz * h)) / h * AOW[n]; }
        ds.fill(9); for (let n = 0; n < p.p.length; n++) { const b = p.p[n][0], d = p.p[n][1](x, y, z); if (d < ds[b]) ds[b] = d; } let b0 = 0, b1 = -1; for (let b = 1; b < NB; b++) if (ds[b] < ds[b0]) b0 = b; for (let b = 0; b < NB; b++) if (b !== b0 && ds[b] < 9 && (b1 < 0 || ds[b] < ds[b1])) b1 = b; const w = b1 < 0 ? 1 : 1 / (1 + exp((ds[b0] - ds[b1]) / .02)); if (b1 < 0) b1 = b0;
        pos.push(x, y, z); nor.push(nx, ny, nz, 0); aB.push(b0, b1, Math.round(w * 255), p.slot); aX.push(Math.round(clamp(1 - oc * .55, .3) * 255), 0, p.slot === 1 ? Math.round(ss(-.006, .022, beard(x, y - HC[1], z)) * 255) : 0, 0); } for (const i of m.I) idx.push(base + i); }
      const geo = (g, bone, slot, item, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new T.Object3D(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix(); g.applyMatrix4(o.matrix); const base = pos.length / 3, p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2], 0); aB.push(bone, bone, 255, slot); aX.push(255, item, 0, 0); } for (const i of g.index.array) idx.push(base + i); g.dispose(); };
      if (!robo) { const d = hairTex().dirs[lod], base = pos.length / 3; for (let i = 0; i < d.D.length; i++) { pos.push(d.o + i, 0, 0); nor.push(0, 1, 0, 0); aB.push(2, 1, 255, 5); aX.push(255, 0, 0, 0); } for (const i of d.I) idx.push(base + i);
        if (lod < 2) { const s = lod ? [3, 10] : [6, 20], y = HC[1]; for (const k of [1, -1]) { geo(new T.TorusGeometry(.05, .0062, s[0], s[1]), 2, 6, 1, k * .08, y + .006, .213, 0, k * .16); geo(new T.CylinderGeometry(.005, .005, .2, 5), 2, 6, 1, k * .168, y + .012, .108, PI / 2, 0, k * .33); } geo(new T.CylinderGeometry(.005, .005, .05, 5), 2, 6, 1, 0, y + .014, .223, 0, 0, PI / 2);
          geo(new T.TorusGeometry(.244, .012, s[0], s[1], PI), 2, 6, 2, 0, y + .002, -.01); for (const k of [1, -1]) geo(new T.SphereGeometry(.05, s[1] / 2, s[0]).scale(.55, 1.1, 1), 2, 6, 2, k * .236, y - .02, -.005); geo(new T.TubeGeometry(new T.CatmullRomCurve3([[-.236, y - .05, .02], [-.2, y - .115, .14], [-.075, y - .125, .222]].map(q => new T.Vector3(...q))), lod ? 5 : 10, .006, 5), 2, 6, 2); geo(new T.SphereGeometry(.015, 8, 6), 2, 8, 2, -.07, y - .125, .224); } }
      { const s = [18, 10, 5][lod]; if (lod < 2) geo(new T.CapsuleGeometry(.03, .085, lod ? 1 : 3, lod ? 6 : 10).scale(1, 1, .28), 15, 6, 3); else geo(new T.BoxGeometry(.06, .14, .018), 15, 6, 3); geo(new T.PlaneGeometry(.046, .1), 15, 9, 3, 0, 0, .0095); geo(new T.CylinderGeometry(.044, .035, .1, s), 15, 7, 4); if (lod < 2) geo(new T.CircleGeometry(.039, s).rotateX(-PI / 2), 15, 11, 4, 0, .0505, 0); if (lod < 2) geo(new T.CylinderGeometry(.0418, .0382, .034, s, 1, true).scale(1.02, 1, 1.02), 15, 8, 4, 0, .002, 0); if (!lod) geo(new T.TorusGeometry(.024, .007, 6, 12), 15, 7, 4, -.052, 0, 0);
        geo(new T.BoxGeometry(.25, .31, .008), 15, 7, 5, .118, .075, 0); if (lod < 2) for (const k of [1, -1]) for (let i = 0; i < 4; i++) geo(new T.PlaneGeometry(i === 3 ? .1 : .18, .015), 15, 6, 5, .118 - (i === 3 ? k * .04 : 0), .16 - i * .05, k * .0056, 0, k > 0 ? 0 : PI); } // Blatt Papier, beidseitig beschrieben, damit man es von vorn und hinten erkennt
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(nor.map(v => Math.round(clamp(v, -1, 1) * 127))), 4, true)); g.setAttribute('aB', new T.BufferAttribute(new Uint8Array(aB), 4)); g.setAttribute('aX', new T.BufferAttribute(new Uint8Array(aX), 4)); g.setIndex(new T.BufferAttribute(new Uint16Array(idx), 1)); return g; };
  let LISTS; const geom = (robo, lod) => { const c = robo ? CACHE.robot : CACHE.human; return c[lod] ||= timed(() => { if (!LISTS) { LISTS = [human(), robot()]; LISTS[0][0].p.forEach((q, i) => { q.k = LISTS[0][0].ks[i]; }); } return make(LISTS[robo ? 1 : 0], lod, robo); }); };

  // ---------- 4. Shader ----------
  // Zeile einer Figur in der Textur: 0..53 Gelenke (je 3 Texel), 54 Haut, 55 Haar, 56 Oberteil, 57 Hose, 58 Schuhe, 59 Akzent,
  // 60 Frisur/Bart/Teile/Muster, 61 Lid/Mund/Lächeln/Brauen, 62 Blick x,y/Glühen/Zufall, 63 Hüfte x,z/Boden y/Größe. Danach die Listen, wer in welcher Stufe gezeichnet wird.
  const VERT = `
#undef USE_INSTANCING
uniform highp sampler2D tB, tH; uniform highp ivec2 uL;
attribute vec4 aB, aX;
varying highp vec3 vP; varying vec3 vC, vD; varying vec4 vS, vF, vG;
vec3 cP, cN;
#define TX(i) texelFetch(tB, ivec2(i, row), 0)
void crowd() {
  int id = gl_InstanceID, row = int(texelFetch(tB, ivec2(id & 63, uL.y + (id >> 6)), 0)[uL.x] + .5), slot = int(aB.w + .5), item = int(aX.y + .5);
  vec4 a = TX(60), g = TX(62); highp vec3 p = position; vec3 n = normal; float w = aB.z / 255., ao = aX.x / 255.; ivec2 b = ivec2(aB.xy + .5) * 3;
  if (slot == 5) { ivec2 q = ivec2(int(p.x + .5), int(a.x + .5) * 2); vec4 h = texelFetch(tH, q, 0), m = texelFetch(tH, q + ivec2(0, 1), 0); p = h.xyz; n = m.xyz; ao = m.w; w = 1. - h.w; }
  p += n * aX.z * a.y * 7e-5; vP = p;
  vec4 r0 = TX(b.x) * w, r1 = TX(b.x + 1) * w, r2 = TX(b.x + 2) * w;
  if (w < .996) { float v = 1. - w; r0 += TX(b.y) * v; r1 += TX(b.y + 1) * v; r2 += TX(b.y + 2) * v; }
  vec4 q = vec4(p, 1.); cP = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); cN = normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
  if (item > 0 && (int(a.z + .5) >> (item - 1) & 1) == 0) cP = vec3(TX(45).w, TX(46).w, TX(47).w);
  int c = slot < 2 ? 54 : slot < 5 ? 54 + slot : slot == 5 ? 55 : 59;
  vC = slot == 6 ? vec3(.012, .016, .022) : slot == 7 ? vec3(.88, .9, .92) : slot == 11 ? vec3(.06, .022, .008) : TX(c).rgb;
  vD = slot == 1 ? TX(55).rgb : TX(59).rgb; vS = vec4(aB.w, ao, a.w, g.w); vF = TX(61); vG = vec4(g.xy, a.y, g.z);
}`;
  const FRAG = `
varying highp vec3 vP; varying vec3 vC, vD; varying vec4 vS, vF, vG;
vec3 cE = vec3(0.); float cV = 0.;
float st(float d, float w) { return clamp(.5 - d / w, 0., 1.); }
vec3 face(vec3 c, vec3 q, float w) {
  float ax = abs(q.x), s = q.x < 0. ? -1. : 1., sm = vF.z;
  { vec2 k = vec2(ax - .12, q.y + .05); c *= mix(vec3(1.), vec3(1.06, .68, .62), .6 * exp(-dot(k, k) * 800.) * step(0., q.z)); }
  if (vG.z > .01) { float up = mix(-.058, .075, smoothstep(.13, .2, ax)), m = min(min(up - q.y, (length(vec2(ax / .054, (q.y + .097) / .024)) - 1.) * .024), q.z + .045); c = mix(c, vD * (.82 + .12 * sin(q.x * 420.) * sin(q.y * 260.) * st(w - .004, .003)), st(-m, max(w, .006))); }
  if (q.z < 0.) return c;
  { // Mund
    float hw = .043 + .01 * sm - .009 * vF.y, u = q.x / hw, y = q.y + .096 - (u * u - .4) * .024 * sm, o = vF.y * .046, e = 1. - u * u;
    float line = max(abs(y) - .0042 * (1. - .5 * u * u), (abs(u) - 1.) * hw); vec3 dark = c * vec3(.42, .2, .18);
    if (o > .003) { float yb = -o * sqrt(max(e, 0.)), d = max(max(y - .004, yb - y), (abs(u) - 1.) * hw); vec3 m = vec3(.13, .018, .02); m = mix(m, vec3(.62, .13, .13), st(length(vec2(q.x / 1.5, y - yb - .001)) - .02 * smoothstep(0., .03, o), w * 1.5)); m = mix(m, vec3(.9), st(-(y + .0085), w) * smoothstep(.012, .02, o)); c = mix(c, dark, st(d - .0035, w)); c = mix(c, m, st(d, w)); }
    else c = mix(c, dark, st(line, w)); }
  { // Augen
    vec2 r = vec2(.0355, .046), e = vec2(ax - .08, q.y - .006); float n = clamp(e.x / r.x, -1., 1.), h = sqrt(max(0., 1. - n * n)) * r.y, b = vF.x, top = mix(h, -h * .62, b), bot = -h * mix(1., .72, max(sm, 0.));
    float d = max(max(e.y - top, bot - e.y) * .8, abs(e.x) - r.x);
    float hs = fract(vS.w * 7.13); vec3 iris = hs < .5 ? vec3(.13, .045, .016) : hs < .72 ? vec3(.03, .11, .27) : hs < .88 ? vec3(.04, .13, .06) : vec3(.07, .095, .125);
    vec2 i = vec2(q.x - s * .0765 - vG.x * .012, e.y - .001 - vG.y * .011); float di = length(i * vec2(1., .9));
    vec3 k = vec3(.93, .95, .97); k = mix(k, iris * .45, st(di - .0325, w)); k = mix(k, iris * (1.1 + 1.6 * smoothstep(.006, -.028, i.y)), st(di - .0285, w)); k = mix(k, vec3(.008), st(di - .0165, w));
    k *= mix(.6, 1., smoothstep(0., .02, top - e.y)); k = mix(k, vec3(1.), st(length(i - vec2(-.0095, .0135)) - .0085, w)); k = mix(k, vec3(.8), .7 * st(length(i - vec2(.0105, -.0125)) - .0042, w));
    c = mix(c, k, st(d, w)); float t = .0058 * (1. - .45 * n * n) + .001 * n; c = mix(c, vec3(.03, .014, .01), st(max(abs(e.y - top) * mix(1., .55, n * n) - t, abs(e.x) - r.x - .002), w)); }
  { // Brauen
    float x = ax - .082, t = clamp(x / .04, -1., 1.), y = q.y - .084 - vF.w * .017 + .013 * t * t - .003 * t; c = mix(c, vD * .62, st(max(abs(y) - mix(.0084, .0045, t * .5 + .5), abs(x) - .04), w)); }
  return c;
}
// KIRA als Aufnäher und Rückendruck. p in Buchstabenhöhen, w Kantenbreite, x: Abstand zu KI, y: Abstand zu RA
float sg(vec2 p, vec2 a, vec2 b) { vec2 u = p - a, v = b - a; return length(u - v * clamp(dot(u, v) / dot(v, v), 0., 1.)) - .13; }
vec2 kira(vec2 p) {
  float k = min(min(abs(p.x + 1.42) - .13, abs(p.x + .4) - .13), min(sg(p, vec2(-1.24, -.04), vec2(-.76, .66)), sg(p, vec2(-1.1, .12), vec2(-.7, -.66))));
  float b = max(abs(length(vec2(max(p.x - .24, 0.), p.y - .19)) - .19) - .12, .02 - p.x); b = p.x < .24 && p.x > .02 ? abs(abs(p.y - .19) - .19) - .12 : b;
  float r = min(min(abs(p.x - .04) - .13, b), min(sg(p, vec2(.3, -.08), vec2(.56, -.66)), min(min(sg(p, vec2(1.12, .6), vec2(.76, -.66)), sg(p, vec2(1.12, .6), vec2(1.48, -.66))), max(abs(p.y + .2) - .09, abs(p.x - 1.12) - .26))));
  return max(vec2(k, r), abs(p.y) - .5);
}
vec3 marke(vec3 c, vec2 p, float h, float w, float feld) { // feld 1: helles Schild dahinter, 0: Druck direkt auf dem Stoff
  p /= h; w /= h; if (abs(p.x) > 2.2 || abs(p.y) > 1.2) return c; vec2 r = abs(p) - vec2(1.72, .78); c = mix(c, vec3(.9), feld * st(length(max(r, 0.)) + min(max(r.x, r.y), 0.) - .16, w));
  vec2 k = kira(p); c = mix(c, feld > .5 ? vec3(.02, .028, .045) : vec3(.88), st(k.x, w)); return mix(c, vec3(1., .42, 0.), st(k.y, w));
}
vec3 cloth(vec3 c, vec3 q, float w) {
  int k = int(vS.z + .5); if (k == 9) return c; float ax = abs(q.x), arm = (ax - .2) * .53 + (q.y - 1.115) * -.848, isA = step(.235, ax - (1.0 - q.y) * .1), f = step(0., q.z); vec3 hi = c * 1.28 + .012, lo = c * .62;
  if (isA > .5) { c = mix(c, k == 1 || k == 4 ? hi : lo, st(.405 - arm, w)); if (k == 2) c = mix(c, vec3(.86, .85, .82), st(abs(fract(arm * 10.) - .5) - .22, w * 10.) * step(arm, .4)); }
  else {
    if (k == 2) c = mix(c, vec3(.86, .85, .82), st(abs(fract(q.y * 10.) - .5) - .22, w * 10.) * step(q.y, 1.14));
    if (k != 1) c = mix(c, lo, st(max(q.y - .725, -1.), w) * step(k == 4 ? 1. : 0., .5)); float nk = st(length(q.xz) - .1, w) * st(1.14 - q.y, w); c = mix(c, k == 4 ? hi : lo, nk);
    if (k == 1) { float vw = (q.y - .905) * .3, o = ax - vw; vec3 shirt = vec3(.84, .86, .87); c = mix(c, hi, st(max(max(o - .036, .905 - q.y), -f + .5), w)); c = mix(c, lo * .7, f * st(abs(o - .036) - .0022, w) * step(.905, q.y)); c = mix(c, shirt, f * st(o, w) * step(.905, q.y)); c = mix(c, lo * .6, f * st(abs(o) - .0025, w) * step(.905, q.y)); c = mix(c, shirt, nk);
      c = mix(c, lo * .55, f * st(abs(q.x - .004) - .002, w) * step(q.y, .905)); vec2 b = vec2(q.x - .018, q.y - (q.y > .85 ? .885 : .815)); c = mix(c, lo * .4, f * st(length(b) - .009, w)); }
    if (k == 4) { c = mix(c, lo, f * st(abs(ax - .016) - .0014, w) * step(q.y, 1.15)); c = mix(c, vec3(.85), f * st(length(vec2(q.x, mod(q.y, .075) - .0375)) - .0068, w) * step(q.y, 1.13)); float o = abs(q.y - 1.128 + ax * .8) - .021; c = mix(c, hi, f * st(max(o, ax - .085), w)); c = mix(c, lo, f * st(max(abs(o) - .0016, ax - .085), w)); }
    if (k == 3) { float o = max(abs(q.y - .835) - .055, ax - .115 + max(q.y - .835, 0.) * .6); c = mix(c, lo, f * st(abs(o) - .0022, w)); c = mix(c, vec3(.85), f * st(max(abs(ax - .035 - (1.1 - q.y) * .06) - .0048, abs(q.y - 1.09) - .05), w)); }
  }
  if (isA > .5) c = mix(c, vec3(1., .42, 0.), st(abs(arm - .17) - .013, w)); else c = f > .5 ? marke(c, vec2(q.x + .088, q.y - 1.035), .036, w, 1.) : marke(c, vec2(-q.x, q.y - 1.0), .082, w, 1.); // KIRA auf der Brust und groß am Rücken, gelber Streifen am Ärmel
  #if CQ > 1
  c *= 1. + .055 * sin(q.x * 330.) * sin(q.y * 330.) * st(w - .0045, .003);
  #endif
  return c;
}
vec3 screen(vec3 q, float w) { // Gesicht der Roboter: dunkles Glas, leuchtende Augen, Mund schlägt beim Sprechen aus
  vec3 c = vec3(.012, .02, .035) + vec3(.02, .035, .055) * smoothstep(-.12, .12, q.y), g = mix(vD, vec3(.35, 1., .95), .72); float ax = abs(q.x), s = q.x < 0. ? -1. : 1.; vec2 e = vec2(ax - .072, q.y - .02) - vec2(s * vG.x * .014, vG.y * .012);
  float happy = smoothstep(.75, .95, vF.z), a = length(max(abs(e) - vec2(.008, .021 * (1. - vF.x)), 0.)) - .0145, b = max(abs(length(e + vec2(0., .012)) - .026) - .0075, -e.y - .006), d = mix(a, b, happy);
  float m; if (vF.y > .02) { float x = q.x / .0155, i = floor(x + .5), h = .006 + .032 * vF.y * (1. - abs(i) * .22) * (.6 + .4 * sin(i * 2.4 + vF.y * 23.)); m = max(length(vec2(max(abs(q.x - i * .0155) - .001, 0.), max(abs(q.y + .062) - h, 0.))) - .0045, abs(i) - 3.2); } else { float u = q.x / .034; m = max(abs(q.y + .06 - (u * u - .5) * .013 * vF.z) - .0045, (abs(u) - 1.) * .034); }
  float l = max(st(d, w), st(m, w)), gl = exp(-max(d, 0.) * 55.) * .3 + exp(-max(m, 0.) * 80.) * .15; cE += g * (l * 1.05 + gl) * (.93 + .07 * sin(q.y * 900.) * st(w - .002, .002)); return c;
}
vec3 crowdPaint(vec3 c) {
  int s = int(vS.x + .5); float w = clamp(length(fwidth(vP)) * .85, 1e-4, .05), ao = vS.y; vec3 h = vP - vec3(0., 1.455, 0.); cV = s == 2 || s == 3 ? .12 : s == 5 ? .5 : s < 2 ? .4 : 1.;
  if (s == 1) c = face(c, h, w); else if (s == 2) { if (vP.y < 1.24) c = cloth(c, vP, w); } else if (s == 4) c = mix(c, vec3(.82), st(vP.y - .026, w));
  else if (s == 5) { float a = atan(h.x + .03, h.z + .04); c *= 1. + .13 * sin(a * 34. + h.y * 9.) * sin(a * 21. - h.y * 14.) * st(w - .006, .006); }
  else if (s == 7 && vS.z > 8.5 && vP.y < 1.2) { if (abs(vP.x) < .2) { c = mix(c, vD * vD * .8, st(abs(vP.y - .9) - .022, w)); c = marke(c, vec2(vP.z > 0. ? vP.x : -vP.x, vP.y - 1.02), .062, w, 0.); if (abs(vP.y - 1.02) < .04) { vec2 k = kira(vec2(vP.z > 0. ? vP.x : -vP.x, vP.y - 1.02) / .062); c = mix(c, vec3(.02, .028, .045), st(k.x, w / .062)); } } else { float q = (abs(vP.x) - .19) * .53 + (vP.y - 1.105) * -.848; c = mix(c, vD * vD * .8, st(abs(q - .425) - .008, w)); } }
  else if (s == 8) cE += c * .9; else if (s == 7 && vS.z < 8.5) cE += c * .16; else if (s == 9) cE += mix(vec3(.1, .35, .5), vec3(.5, .9, 1.), smoothstep(-.05, .05, vP.y)); else if (s == 10) c = screen(vP - vec3(0., 1.4, 0.), w);
  #if CQ < 1
  cE += vD * vG.w * .22; // Auswahlschein ohne Randlicht
  #endif
  if (s < 2) { c *= vec3(1.05, .97, .92); cE += c * vec3(.13, .045, .025) * ao; }
  return c * mix(s < 2 ? vec3(.42, .2, .16) : vec3(.3), vec3(1.), ao);
}`;
  const RIM = `
  { float l = dot(outgoingLight - totalEmissiveRadiance, vec3(.333)) / max(.02, dot(diffuseColor.rgb, vec3(.333))); vec3 v = normalize(vViewPosition); float fr = 1. - clamp(dot(normal, v), 0., 1.);
    outgoingLight += (diffuseColor.rgb * .55 + .05) * fr * fr * fr * l * (.5 + .5 * normal.y);
    #if CQ > 1
    float h = max(dot(normal, normalize(v + vec3(.35, .75, .5))), 0.); outgoingLight += l * cV * (pow(h, 60.) * .3 + pow(h, 9.) * .055);
    #endif
    outgoingLight += vD * vG.w * (fr * fr * 1.6 + .06); }
  #include <opaque_fragment>`;

  // ---------- 5. Posen: Zielpunkte für Hände und Füße, dazu Winkel für Hüfte, Brust und Kopf. Überblendet wird im Zielraum, das bleibt weich. ----------
  // p[]: 0-2 Hüfte dx dy dz, 3-5 Hüfte Nicken/Drehen/Kippen, 6-8 Brust, 9-11 Kopf, 12-19 linke Hand (x außen, y, z, Ellbogen, Drehen, Beugen, Greifen, am Kopf),
  // 20-27 rechte Hand, 28-31 linker Fuß (x, y, z, Nicken), 32-35 rechter Fuß, 36 Lächeln, 37 Mund, 38 Brauen, 39 Lid, 40-42 Requisit Nicken/Seite/Drehen
  const NP = 43, H = (p, s, x, y, z, el, roll, flex = 0, curl = .35, head = 0) => { const o = s > 0 ? 12 : 20; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = el; p[o + 4] = roll; p[o + 5] = flex; p[o + 6] = curl; p[o + 7] = head; };
  const HM = (p, s, w, ...v) => { const o = s > 0 ? 12 : 20; for (let i = 0; i < 8; i++) p[o + i] = mixn(p[o + i], v[i] ?? (i === 6 ? .35 : 0), w); };
  const FT = (p, s, x, y, z, r = 0) => { const o = s > 0 ? 28 : 32; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = r; };
  const wob = (t, s) => sin(t * .73 + s * 11) * .5 + sin(t * 1.27 + s * 23) * .3 + sin(t * .41 + s * 5) * .2;
  const stand = (p, f, t) => { const s = f.seed, b = sin(t * 1.9 + s * 6), sh = wob(t * .45, s); p.fill(0); p[39] = .1; p[0] = sh * .022; p[1] = -.006 - abs(sh) * .006; p[5] = -sh * .035; p[8] = sh * .045; p[4] = sh * .05; p[6] = b * .012 - .01; p[9] = b * -.01 + wob(t * .6, s + 3) * .03; p[10] = wob(t * .5, s + 1) * .12; p[36] = .55;
    H(p, 1, .248, .678 + b * .004, .035 + sh * .012, .2, .25, .1); H(p, -1, .248, .678 + b * .004, .035 - sh * .012, .2, .25, .1); FT(p, 1, .118, .09, .012); FT(p, -1, .118, .09, -.008); return b; };
  const seated = (p, f, t) => { const b = stand(p, f, t), y = f.seat / f.k; p[0] = 0; p[1] = y + .015 - .57; p[2] = -.02; p[3] = -.05; p[4] = 0; p[5] = 0; p[6] = .05 + b * .012; p[8] = wob(t * .3, f.seed) * .03; H(p, 1, .125, .79 + b * .003, .2, .55, .95, .1, .3); H(p, -1, .125, .79 + b * .003, .2, .55, .95, .1, .3); FT(p, 1, .115, .09, .25); FT(p, -1, .115, .09, .21); p[1] = min(p[1], 0); };
  const ANIM = {
    idle(p, f, t) { const b = stand(p, f, t), n = floor(t / 9 + f.seed * 7), u = (t / 9 + f.seed * 7) % 1, pick = i => { const h = hash(i, f.seed * 999 | 0); return h < .42 ? 0 : h < .74 ? 1 : 2; }, w = ss(0, .11, u);
      for (const [i, k] of [[n - 1, 1 - w], [n, w]]) { const m = pick(i); if (m === 1) { HM(p, 1, k, .035, .83 + b * .004, .185, .5, .75, .25, .5); HM(p, -1, k, .055, .81 + b * .004, .2, .5, .75, .25, .5); } else if (m === 2) HM(p, f.seed > .5 ? 1 : -1, k, .2, .82, .03, 1.5, 1.1, .6, .4); } },
    walk(p, f, t) { stand(p, f, t); const v = f.v, L = f.stride, q = f.phase, run = ss(1.9, 3.4, v), du = mixn(.6, .38, run), foot = (s, a) => { a -= floor(a); const h = L * du * .5; let y = .09, z, r; if (a < du) { const u = a / du; z = mixn(h, -h, u); r = u < .2 ? -.38 * (1 - u / .2) * (1 - run) : .75 * ss(.55, 1, u); } else { const u = (a - du) / (1 - du); z = mixn(-h, h, ss(0, 1, u)); r = mixn(.75, -.38 * (1 - run), ss(.05, .85, u)); y += sin(u * PI) * (.075 + .11 * run); } y += r > 0 ? sin(r) * .1 : -sin(r) * .035; FT(p, s, .1, y, z, r); };
      foot(1, q); foot(-1, q + .5); const c = cos(q * 2 * PI), c2 = cos(q * 4 * PI); p[0] = sin(q * 2 * PI) * -.012; p[1] = -.02 - .03 * run - c2 * mixn(.014, -.03, run); p[3] = .03 + .09 * run; p[4] = -c * .12; p[5] = sin(q * 2 * PI) * .035; p[6] = .02 + .04 * run; p[7] = c * .2; p[8] = -p[5]; p[9] = -.03 - .08 * run; p[10] = -c * .07; p[36] = .5;
      const sw = .12 + .05 * v; for (const s of [1, -1]) { const k = -s * c; H(p, s, mixn(.238, .2, run), mixn(.672 + abs(k) * .035, .93 + k * .06, run), mixn(.02 + k * (sw + .04), .1 + k * .16, run), mixn(.02, .4, run), .15, .15, mixn(.4, 1.1, run)); } },
    fliegen(p, f, t) { stand(p, f, t); const k = f.tempo ?? 1, b = sin(t * 2.4 + f.seed * 6); p[1] = .02 + b * .015; p[3] = .1 + .62 * k; p[6] = .04 + .12 * k; p[9] = -.1 - .5 * k; p[36] = .8; p[38] = .3; for (const s of [1, -1]) { FT(p, s, .1, .1 + .2 * k + .03 * sin(t * 2.4 + s), -.05 - .36 * k + (s > 0 ? -.05 : .04), .55 + .7 * k); H(p, s, .4 - .06 * k + .02 * b, .84 - .02 * k + .03 * b, .02 - .1 * k, .7, .1, .1, .1); } },
    sit(p, f, t) { seated(p, f, t); },
    type(p, f, t) { f.seat ? seated(p, f, t) : stand(p, f, t); if (!f.seat) p[2] = -.02; const y = (f.desk + .035) / f.k, on = ss(.12, .2, (t * .13 + f.seed) % 1) * ss(1, .94, (t * .13 + f.seed) % 1); p[3] = .06; p[6] = .1; p[9] = .1; p[10] = wob(t * .8, f.seed) * .1; p[36] = .25;
      for (const s of [1, -1]) { const j = floor(t * 7.5 + s * .25), u = (t * 7.5 + s * .25) % 1, x = mixn(hash(j, s + 9), hash(j + 1, s + 9), ss(0, .6, u)) - .5; H(p, s, .1 + x * .045 * on, y + .05 + (1 - abs(2 * u - 1)) * .014 * on, .285 + (hash(j, s) - .5) * .02 * on, .5, 1.45, .12, .45 + .35 * abs(sin(t * 23 + s)) * on); } },
    tap(p, f, t) { stand(p, f, t); const c = (t * .42 + f.seed) % 1, n = floor(t * .42 + f.seed), a = ss(0, .1, c) * ss(1, .86, c), tx = hash(n, 3) * .14, ty = 1.0 + hash(n, 4) * .14, hit = ss(.24, .3, c) * ss(.4, .32, c) + ss(.55, .6, c) * ss(.72, .64, c); p[6] = .03; p[36] = .4; HM(p, -1, .3 + .7 * a, tx + .1 - .16 * ss(.45, .56, c) * (n % 2), ty, .27 + hit * .07, .22, .95, -.25, .2); HM(p, 1, .9, .1, .87, .2, .5, -.6, .05, .5); p[10] = -.16 * a; p[9] = -.02; },
    talk(p, f, t) { grund(p, f, t); },
    wave(p, f, t) { stand(p, f, t); const w = sin(t * 8.5); H(p, -1, .4 + w * .06, 1.345 - abs(w) * .012, .08, .75, 1.35, w * -.35, -.05); p[8] = .06; p[11] = -.09; p[36] = 1; p[38] = .7; p[6] = -.03; },
    cheer(p, f, t) { stand(p, f, t); const c = (t * 1.35 + f.seed) % 1, a = c < .22 ? sin(c / .22 * PI) : 0, u = clamp((c - .26) / .5), j = c > .26 && c < .76 ? 4 * u * (1 - u) : 0, g = f.calm ? 0 : 1; p[1] = (-.07 * a - .05 * ss(.76, .82, c) * ss(1, .84, c) + .2 * j) * g; for (const s of [1, -1]) { FT(p, s, .125, .09 + (.2 * j) * g + (j ? .03 : 0), .01, .5 * ss(0, .3, j)); H(p, s, .35 + .03 * sin(t * 9 + s), 1.33 + .13 * (1 - a) + .02 * j, .05 - .1 * a, .9, 1.35, 0, .1); } p[6] = -.06 + .1 * a; p[9] = -.14; p[36] = 1; p[37] = .75; p[38] = 1; },
    phone(p, f, t) { grund(p, f, t); p[11] = -.1; p[9] = .03 + .04 * sin(t * 1.3 + f.seed); p[10] = .1 + wob(t * .5, f.seed) * .25; H(p, -1, .243, 1.33, .07, .5, .15, .25, .75, 1); const g = ss(.2, .8, wob(t * 1.3, f.seed + 2) + .5); HM(p, 1, .9, mixn(.07, .2, g), mixn(.86, .93, g), .2, .45, mixn(.6, -.8, g), .1, .4); p[40] = .12; p[41] = .06; p[42] = PI / 2; p[36] = .4; },
    coffee(p, f, t) { grund(p, f, t); const c = (t / 6.5 + f.seed) % 1, up = ss(.42, .53, c) * ss(.8, .69, c), sip = ss(.53, .57, c) * ss(.69, .65, c); H(p, -1, mixn(.12, .115, up), mixn(.93, 1.305, up), mixn(.23, .2, up), mixn(.35, .75, up), .1, 0, .95, up); HM(p, 1, .75, .06, .85, .17, .4, .3, .1, .5); p[9] = -.03 + .02 * up - .16 * sip; p[39] = sip * .75; p[40] = -.1 * up - .75 * sip; p[36] = .5 + .4 * ss(.72, .8, c); p[38] = sip * .5; },
  };
  // Haltungen für den Live-Stand (V.tun in js/status.js). Wer dabei sitzen soll, bekommt sitzt: true (und seat wie bei sit)
  const grund = (p, f, t) => f.sitzt ? seated(p, f, t) : stand(p, f, t);
  Object.assign(ANIM, {
    // liest: ein Blatt in beiden Händen, Kopf gesenkt, der Blick wandert von Zeile zu Zeile, ab und zu blättern
    read(p, f, t) { grund(p, f, t); const c = (t / 7 + f.seed) % 1, um = ss(.9, .94, c) * ss(1, .96, c), z = (t * .55 + f.seed) % 1; H(p, 1, .118, 1.0 + um * .05, .29 - um * .04, .5, 1.05, .1, .75); H(p, -1, .118, 1.0, .29, .5, 1.05, .1, .75); p[6] = .05; p[9] = .3; p[10] = (z < .8 ? mixn(-.09, .09, z / .8) : mixn(.09, -.09, (z - .8) / .2)); p[36] = .3; p[39] = .28; p[40] = .26; },
    // arbeitet in Macro: linke Hand ruht auf den Tasten, rechte Hand führt die Maus und klickt
    click(p, f, t) { ANIM.type(p, f, t); const y = (f.desk + .035) / f.k, k = floor(t * .7 + f.seed * 5), u = (t * .7 + f.seed * 5) % 1, w = ss(0, .45, u), x = mixn(hash(k, 21), hash(k + 1, 21), w) - .5, z = mixn(hash(k, 22), hash(k + 1, 22), w) - .5, kl = ss(.6, .64, u) * ss(.74, .68, u); H(p, 1, .1, y + .052, .28, .5, 1.45, .12, .5); H(p, -1, .21 + x * .07, y + .05 - kl * .008, .29 + z * .06, .5, 1.45, .1, .55 + kl * .35); p[10] = -x * .14; p[36] = .35; },
    // braucht dich: ein Arm ganz oben, offene Hand, leicht auf den Zehen
    raise(p, f, t) { grund(p, f, t); const w = sin(t * 4.2 + f.seed * 6), auf = f.sitzt ? 0 : .5 + .5 * sin(t * 1.6 + f.seed * 4); H(p, -1, .27 + w * .045, 1.56, .03, .9, 1.35, w * -.2, -.06); p[8] = -.12; p[7] = -.05; p[11] = .08; p[9] = -.04; p[36] = .75; p[38] = .75; if (!f.sitzt) { p[1] += .02 * auf; for (const s of [1, -1]) FT(p, s, .118, .09 + .025 * auf, s * .01, .25 * auf); } },
    // zeigt etwas: ein Arm zeigt zur Seite auf das Bild, der Kopf geht zwischen Bild und Zuhörern hin und her
    show(p, f, t) { grund(p, f, t); const c = (t * .16 + f.seed) % 1, hin = ss(0, .08, c) * ss(.5, .42, c), tipp = sin(t * 3.1) * .02; H(p, -1, .6, 1.17 + tipp, .16, .3, .2, 0, .02); HM(p, 1, .8, .1, .9, .22, .45, -.5, .05, .3); p[4] = -.12; p[7] = -.16; p[10] = -.62 * hin + .12 * (1 - hin); p[36] = .7; p[38] = .35; },
    // ist nicht da: Augen zu, Kopf sinkt mit dem Atem, Hände liegen ineinander
    sleep(p, f, t) { grund(p, f, t); const a = sin(t * 1.05 + f.seed * 6); p[39] = 1; p[9] = .42 + a * .045; p[11] = .13; p[10] = .1; p[6] = .1 + a * .022; p[36] = .15; p[4] = 0; if (!f.sitzt) { H(p, 1, .035, .83 + a * .006, .185, .5, .75, .25, .5); H(p, -1, .055, .81 + a * .006, .2, .5, .75, .25, .5); } },
  });
  // Deutsche Namen der Haltungen (pose in V.tun) gehen überall, wo eine Bewegung gefragt ist
  const NAMEN = { tippen: 'type', lesen: 'read', telefon: 'phone', reden: 'talk', zeigen: 'show', melden: 'raise', trinken: 'coffee', stehen: 'idle', jubeln: 'cheer', weg: 'sleep', sitzen: 'sit', gehen: 'walk', winken: 'wave' }, RUHIG = { phone: 1, coffee: 1, type: 1, tap: 1, wave: 1, cheer: 1, read: 1, click: 1, raise: 1, show: 1, sleep: 1 }; // RUHIG: Beim Reden bleiben die Hände, wo sie sind
  const GEST = [[[.19, .95, .24, .35, -.85, 0, .12], [.19, .95, .24, .35, -.85, 0, .12]], [[.1, .86, .19, .4, .2, .1, .5], [.15, 1.05, .27, .45, -.35, -.1, .2]], [[.14, .84, .17, .4, .5, .1, .5], [.045, 1.0, .165, .75, 1.1, .35, .15]], [[.09, .95, .22, .4, -1.35, 0, .15], [.1, 1.06, .24, .5, .7, .2, .8]], [[.32, .97, .15, .6, -1, 0, .1], [.32, .97, .15, .6, -1, 0, .1]], [[.045, .86, .19, .5, .75, .25, .5], [.05, .84, .2, .5, .75, .25, .5]], [[.16, 1.05, .25, .45, -.3, -.1, .2], [.11, .86, .18, .4, .2, .1, .5]]];
  const talkOver = (p, f, t, w) => { if (w < .003) return; const k = t / 1.45 + f.seed * 5, n = floor(k), e = ss(0, .34, k - n), pick = i => { const a = floor(hash(i, f.seed * 777 | 0) * GEST.length); return a === floor(hash(i - 1, f.seed * 777 | 0) * GEST.length) ? (a + 1) % GEST.length : a; }, a = GEST[pick(n - 1)], b = GEST[pick(n)], beat = sin(t * 8.2) * .016 * f.loud, low = RUHIG[f.anim];
    for (const s of low ? [] : [1, -1]) { const o = s > 0 ? 12 : 20, i = s > 0 ? 0 : 1; for (let j = 0; j < 7; j++) p[o + j] = mixn(p[o + j], mixn(a[i][j], b[i][j], e) + (j === 1 ? beat * (1 + s * .3) + (f.anim === 'sit' ? .06 : 0) : 0), w); p[o + 7] *= 1 - w; }
    p[9] += (sin(t * 5.1 + f.seed) * .045 + .01) * w * (.4 + f.loud); p[10] += sin(t * 1.9 + f.seed * 3) * .07 * w; p[11] += sin(t * 1.3 + f.seed * 9) * .06 * w; p[7] += sin(t * 1.1 + f.seed) * .06 * w; p[6] += .03 * w; p[38] += (.35 + .4 * sin(t * 2.3)) * w; };

  // ---------- 6. Rechnen je Figur: kleine 3x3-Matrizen in festen Feldern, kein Object3D, kein Müll für den Speicher ----------
  const M = () => new Float32Array(9), mul = (o, a, b) => { for (let i = 0; i < 9; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2]; o[i] = x * b[0] + y * b[3] + z * b[6]; o[i + 1] = x * b[1] + y * b[4] + z * b[7]; o[i + 2] = x * b[2] + y * b[5] + z * b[8]; } return o; };
  const eul = (o, x, y, z) => { const a = cos(x), b = sin(x), c = cos(y), d = sin(y), e = cos(z), f = sin(z); o[0] = c * e + d * b * f; o[1] = -c * f + d * b * e; o[2] = d * a; o[3] = a * f; o[4] = a * e; o[5] = -b; o[6] = -d * e + c * b * f; o[7] = d * f + c * b * e; o[8] = c * a; return o; }; // Reihenfolge YXZ
  const axis = (o, x, y, z, w) => { const c = cos(w), s = sin(w), t = 1 - c; o[0] = t * x * x + c; o[1] = t * x * y - s * z; o[2] = t * x * z + s * y; o[3] = t * x * y + s * z; o[4] = t * y * y + c; o[5] = t * y * z - s * x; o[6] = t * x * z - s * y; o[7] = t * y * z + s * x; o[8] = t * z * z + c; return o; };
  const Rm = Array.from({ length: NB }, M), J = new Float32Array(NB * 3), t1 = M(), t2 = M(), t3 = M(), t4 = M(), tv = [0, 0, 0], tw = [0, 0, 0];
  const app = (o, m, x, y, z) => { o[0] = m[0] * x + m[1] * y + m[2] * z; o[1] = m[3] * x + m[4] * y + m[5] * z; o[2] = m[6] * x + m[7] * y + m[8] * z; return o; };
  const frame = (o, ux, uy, uz, hx, hy, hz, tr) => { const wx = uy * hz - uz * hy, wy = uz * hx - ux * hz, wz = ux * hy - uy * hx; if (tr) { o[0] = ux; o[1] = uy; o[2] = uz; o[3] = hx; o[4] = hy; o[5] = hz; o[6] = wx; o[7] = wy; o[8] = wz; } else { o[0] = ux; o[1] = hx; o[2] = wx; o[3] = uy; o[4] = hy; o[5] = wy; o[6] = uz; o[7] = hz; o[8] = wz; } return o; };
  // Ruherahmen der Glieder: Richtung und Scharnierachse
  const restF = (ux, uy, px, py, pz) => { const hx = py * 0 - pz * uy, hy = pz * ux - px * 0, hz = px * uy - py * ux, l = hypot(hx, hy, hz); return frame(M(), ux, uy, 0, hx / l, hy / l, hz / l, 1); }, RA = [restF(UX, UY, 0, 0, -1), restF(-UX, UY, 0, 0, -1)], legU = hypot(.03, .57), RL = [restF(.03 / legU, -.57 / legU, 0, 0, 1), restF(-.03 / legU, -.57 / legU, 0, 0, 1)];
  const ik = (root, mid, end, a, b, tx, ty, tz, px, py, pz, rest) => { // Zwei-Knochen-IK: Wurzelgelenk steht in J, Ziel t, Knick zeigt nach p
    const i = root * 3, m = mid * 3, e = end * 3, sx = J[i], sy = J[i + 1], sz = J[i + 2]; let x = tx - sx, y = ty - sy, z = tz - sz, d = hypot(x, y, z) || 1e-5; x /= d; y /= d; z /= d; d = clamp(d, abs(a - b) + .02, (a + b) * .9985);
    const k = px * x + py * y + pz * z; px -= x * k; py -= y * k; pz -= z * k; let l = hypot(px, py, pz); if (l < 1e-4) { px = 0; py = 0; pz = -1; l = 1; } px /= l; py /= l; pz /= l; const ca = (a * a + d * d - b * b) / (2 * a * d), sa = sqrt(max(0, 1 - ca * ca)), ux = x * ca + px * sa, uy = y * ca + py * sa, uz = z * ca + pz * sa;
    J[m] = sx + ux * a; J[m + 1] = sy + uy * a; J[m + 2] = sz + uz * a; J[e] = sx + x * d; J[e + 1] = sy + y * d; J[e + 2] = sz + z * d; const fx = (J[e] - J[m]) / b, fy = (J[e + 1] - J[m + 1]) / b, fz = (J[e + 2] - J[m + 2]) / b, hx = py * z - pz * y, hy = pz * x - px * z, hz = px * y - py * x;
    mul(Rm[root], frame(t1, ux, uy, uz, hx, hy, hz), rest); mul(Rm[mid], frame(t1, fx, fy, fz, hx, hy, hz), rest); };
  const child = (b, par) => { const q = par * 3, r = b * 3; app(tv, Rm[par], REST[r] - REST[q], REST[r + 1] - REST[q + 1], REST[r + 2] - REST[q + 2]); J[r] = J[q] + tv[0]; J[r + 1] = J[q + 1] + tv[1]; J[r + 2] = J[q + 2] + tv[2]; };

  const solve = (f, p, data, row, wx, wy, wz) => { const wd = f.wide;
    J[0] = p[0]; J[1] = REST[1] + p[1]; J[2] = p[2]; eul(Rm[0], p[3], p[4], p[5]); child(1, 0); eul(t1, p[6], p[7] + f.lk[0] * .22, p[8]); mul(Rm[1], Rm[0], t1); child(2, 1); eul(t1, p[9] + f.lk[1], p[10] + f.lk[0] * .78, p[11]); mul(Rm[2], Rm[1], t1);
    for (const s of [1, -1]) { const o = s > 0 ? 0 : 3, q = s > 0 ? 12 : 20, u = 3 + o, a = s > 0 ? 0 : 1, C = Rm[1], hd = p[q + 7]; child(u, 1); if (wd !== 1) { app(tv, C, s * SX * (wd - 1), 0, 0); J[u * 3] += tv[0]; J[u * 3 + 1] += tv[1]; J[u * 3 + 2] += tv[2]; }
      const hd0 = 1 - hd, x = s * p[q] * (1 + (wd - 1) * .8 * hd0), y = p[q + 1], z = p[q + 2]; app(tw, C, x, y - REST[4], z); let tx = J[3] + tw[0], ty = J[4] + tw[1], tz = J[5] + tw[2]; if (hd > .001) { app(tw, Rm[2], x, y - REST[7], z); tx = mixn(tx, J[6] + tw[0], hd); ty = mixn(ty, J[7] + tw[1], hd); tz = mixn(tz, J[8] + tw[2], hd); }
      const sw = p[q + 3]; app(tw, C, s * sin(sw), -cos(sw) * .8, -cos(sw) * .6); ik(u, u + 1, u + 2, UP, FO, tx, ty, tz, tw[0], tw[1], tw[2], RA[a]);
      axis(t2, s * UX, UY, 0, s * p[q + 4]); axis(t3, 0, 0, 1, -s * p[q + 5]); mul(t4, t2, t3); mul(Rm[u + 2], Rm[u + 1], t4); child(16 + a, u + 2); axis(t3, 0, 0, 1, -s * p[q + 6] * .95); mul(Rm[16 + a], Rm[u + 2], t3);
      const th = 9 + o, fo = s > 0 ? 28 : 32; child(th, 0); if (wd !== 1) { app(tv, Rm[0], s * HX * (wd - 1) * .7, 0, 0); J[th * 3] += tv[0]; J[th * 3 + 2] += tv[2]; } app(tw, Rm[0], s * .16, 0, 1); ik(th, th + 1, th + 2, LT, LS, s * p[fo] * (1 + (wd - 1) * .7), p[fo + 1], p[fo + 2], tw[0], tw[1], tw[2], RL[a]); eul(Rm[th + 2], p[fo + 3], s * .16, 0); }
    // Requisit in der rechten Hand: Lage folgt der Hand, Neigung bleibt gewollt (Tasse gerade, Telefon am Ohr)
    { const R = Rm[8], q = f.items & 4 ? .034 : .06; app(tv, R, -UX * .062 - UY * q, UY * .062 - UX * q, .004); J[45] = J[24] + tv[0]; J[46] = J[25] + tv[1]; J[47] = J[26] + tv[2]; eul(t1, p[40], p[42], p[41]); mul(Rm[15], f.items & 4 ? Rm[2] : f.flat, t1); }
    const c = cos(f.r) * f.k, n = sin(f.r) * f.k, k = f.k; for (let b = 0; b < NB; b++) { const R = Rm[b], i = b * 3, rx = REST[i], ry = REST[i + 1], rz = REST[i + 2], sx = b < 2 ? wd : 1, dx = J[i] - (R[0] * rx * sx + R[1] * ry + R[2] * rz * sx), dy = J[i + 1] - (R[3] * rx * sx + R[4] * ry + R[5] * rz * sx), dz = J[i + 2] - (R[6] * rx * sx + R[7] * ry + R[8] * rz * sx); let o = row + b * 12;
      data[o] = (c * R[0] + n * R[6]) * sx; data[o + 1] = c * R[1] + n * R[7]; data[o + 2] = (c * R[2] + n * R[8]) * sx; data[o + 3] = c * dx + n * dz + wx; o += 4; data[o] = k * R[3] * sx; data[o + 1] = k * R[4]; data[o + 2] = k * R[5] * sx; data[o + 3] = k * dy + wy; o += 4; data[o] = (-n * R[0] + c * R[6]) * sx; data[o + 1] = -n * R[1] + c * R[7]; data[o + 2] = (-n * R[2] + c * R[8]) * sx; data[o + 3] = -n * dx + c * dz + wz; } };

  // ---------- 7. V.Crowd ----------
  const tex = (data, w, h) => { const t = new T.Texture(); t.isDataTexture = true; t.image = { data, width: w, height: h }; t.format = 1023; t.type = 1015; t.minFilter = t.magFilter = 1003; t.generateMipmaps = false; t.flipY = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; }; // DataTexture steht nicht im Bündel
  const PAT = { pulli: 0, blazer: 1, streifen: 2, hoodie: 3, hemd: 4 }, SHOES = ['#23272f', '#5b3a26', '#e8e4da', '#39424e', '#7a2f2a'], LODPX = [[1e9, 230], [430, 140], [280, 90]];
  const col = new T.Color(), white = new T.Color('#ffffff');

  class Figure {
    constructor(crowd, look, o) {
      this.crowd = crowd; this.look = look; this.row = crowd.free.pop(); const id = [look.skin, look.hair, look.top, look.leg, look.cut].join('') || 'x'; let h = 7; for (const c of id) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; this.seed = o.seed ?? hash(h, look.robot ? this.row : 1);
      Object.assign(this, { x: 0, y: 0, z: 0, r: 0, anim: 'idle', speed: null, talk: 0, lookAt: null, mood: 0, glow: 0, seat: .5, desk: .9, visible: true, calm: crowd.calm }, { robot: !!(o.robot || look.robot), k: (o.scale || 1.2) * (look.tall || 1 + (hash(h, 5) - .5) * .05), wide: look.build || .95 + hash(h, 6) * .13 });
      this.p = new Float32Array(NP); this.q = new Float32Array(NP); this.from = new Float32Array(NP); this.w = 1; this.lk = [0, 0]; this.gz = [0, 0]; this.phase = hash(h, 2); this.stride = 1; this.v = 0; this.talkW = 0; this.mouth = 0; this.loud = 0; this.nb = 0; this.nk = h & 1023; this.lod = -1; this.flat = eul(M(), 0, 0, 0); this.items = 0; this.px = null; this.dress(look); this.set(o);
    }
    dress(look) { // Farben, Frisur, Kleidung; geht auch mitten im Spiel
      const d = this.crowd.data, o = this.row * 256, put = (i, c, k = 1) => { col.set(c); d[o + i * 4] = col.r * k; d[o + i * 4 + 1] = col.g * k; d[o + i * 4 + 2] = col.b * k; d[o + i * 4 + 3] = 1; }; this.look = look; const s = this.seed;
      put(54, look.skin || '#e8b48c'); put(55, look.hair || '#3a2a20'); put(56, look.top || '#3b7fd0'); put(57, look.leg || '#2f3b4c'); put(58, look.shoe || SHOES[floor(s * 77) % SHOES.length]); col.set(look.accent || look.top || '#59d8ff'); col.lerp(white, look.accent ? 0 : .3); d.set([col.r, col.g, col.b, 1], o + 59 * 4);
      const pat = this.robot ? 9 : look.blazer ? 1 : PAT[look.wear] ?? [0, 4, 3, 0, 4, 2][floor(s * 101) % 6]; this.base = (look.glasses ? 1 : 0) | (look.headset ? 2 : 0); d.set([max(0, CUTS.indexOf(look.cut || 'kurz')), look.beard ? 1 : 0, this.base, pat], o + 60 * 4);
    }
    set(o) { const a = NAMEN[o.anim] || o.anim; if (a && a !== this.anim) { if (!ANIM[a]) throw Error('V.Crowd: unbekannte Bewegung ' + a); this.from.set(this.p); this.w = this.px === null ? 1 : 0; } Object.assign(this, o); if (a) this.anim = a; return this; }
    head(out = {}) { out.x = this.x; out.y = this.y + (1.82 + this.p[1]) * this.k; out.z = this.z; return out; } // für Namensschilder
    remove() { const c = this.crowd, i = c.figs.indexOf(this); if (i < 0) return; c.figs.splice(i, 1); c.free.push(this.row); }
    think(t, dt) {
      const p = this.p, q = this.q, sm = k => 1 - exp(-dt * k), tk = this.talk || (this.anim === 'talk' && this.talk !== false ? true : 0);
      if (this.px !== null && dt > 0) { const d = hypot(this.x - this.px, this.z - this.pz); let v = d < 1.5 ? d / dt / this.k : this.v; if (this.speed != null) v = this.speed / this.k; else if (v < .05 && this.anim === 'walk') v = this.v < .06 ? 1.4 : this.v * .8; this.v += (clamp(v, 0, 5) - this.v) * sm(12); } this.px = this.x; this.pz = this.z; this.stride = .42 + .3 * this.v; this.phase = (this.phase + this.v * dt / this.stride) % 1;
      this.talkW += ((tk ? 1 : 0) - this.talkW) * sm(6); let m = typeof tk === 'number' ? tk : tk ? clamp(sin(t * 13.1 + this.seed * 9) * .5 + sin(t * 7.7 + this.seed * 31) * .45 + .3) * (wob(t * 2.1, this.seed) > -.38 ? 1 : 0) : 0; this.mouth += (m - this.mouth) * sm(m > this.mouth ? 26 : 16); this.loud += ((tk ? .35 + m * .65 : 0) - this.loud) * sm(4);
      ANIM[this.anim](q, this, t); if (this.anim === 'sit' && this.talkW > .003) { q[6] += .04 * this.talkW; } talkOver(q, this, t, this.talkW * (this.calm ? .4 : 1)); if (this.w < 1) { this.w = min(1, this.w + dt / .38); const w = ss(0, 1, this.w), a = this.from; for (let i = 0; i < NP; i++) p[i] = a[i] + (q[i] - a[i]) * w; } else p.set(q);
      p[36] = clamp(p[36] + this.mood * .55, -1, 1); if (this.mood < 0) { p[6] -= this.mood * .09; p[9] -= this.mood * .16; } p[38] += this.mood * .3; p[37] = max(p[37], this.mouth);
      let yaw = 0, pit = 0; const L = this.lookAt; if (L) { const ax = L.x ?? L[0], az = L.z ?? L[2], fig = L instanceof Figure, ay = fig ? L.y + (1.45 + L.p[1]) * L.k : L.y ?? L[1], dx = ax - this.x, dz = az - this.z; if (dx || dz) { yaw = atan2(dx, dz) - this.r; yaw = atan2(sin(yaw), cos(yaw)); if (abs(yaw) > 2.4) yaw = 0; pit = -atan2(ay - this.y - (1.45 + p[1]) * this.k, hypot(dx, dz)); } }
      const hy = clamp(yaw * .92, -1.15, 1.15), hp = clamp(pit * .85, -.55, .6), c = sm(6.5); this.lk[0] += (hy - this.lk[0]) * c; this.lk[1] += (hp - this.lk[1]) * c; if (L) { p[10] *= .4; p[7] *= .7; }
      const sc = floor(t * .8 + this.seed * 9), wx = (hash(sc, this.nk) - .5) * (L ? .3 : 1.1), wy = (hash(sc, this.nk + 7) - .5) * (L ? .2 : .5); this.gz[0] += (clamp((yaw - this.lk[0]) * 1.6 + wx, -1, 1) - this.gz[0]) * sm(22); this.gz[1] += (clamp((this.lk[1] - pit) * 1.6 + wy - p[9] * .5, -1, 1) - this.gz[1]) * sm(22);
      if (t > this.nb + .16) this.nb = t + (hash(++this.nk, 77) < .14 ? .1 : 1.4 + hash(this.nk, 5) * 3.8); this.lid = max(p[39], t > this.nb ? sin(clamp((t - this.nb) / .15) * PI) : 0);
      if (this.robot) { p[1] = max(p[1], -.2) + .05 + (this.calm ? 0 : sin(t * 2.1 + this.seed * 6) * .022); if (this.anim === 'walk') { p[3] += .1; p[4] *= .3; } }
      this.items = this.base | (this.anim === 'phone' && this.w > .55 ? 4 : 0) | (this.anim === 'coffee' && this.w > .35 ? 8 : 0) | (this.anim === 'read' && this.w > .45 ? 16 : 0);
    }
    write() { const d = this.crowd.data, o = this.row * 256, p = this.p; solve(this, p, d, o, this.x, this.y, this.z); d[o + 242] = this.items; d.set([this.lid, clamp(p[37]), p[36], clamp(p[38], -1, 1.2), this.gz[0], this.gz[1], this.glow, this.seed, this.x, this.z, this.y, this.k], o + 244); }
  }

  V.Crowd = class {
    constructor(scene, o = {}) {
      const cap = this.max = min(128, o.max || 64), idx = Math.ceil(cap / 64), g = hairTex(); this.scene = scene; this.calm = !!o.calm; this.quality = o.quality ?? 2; this.figs = []; this.free = Array.from({ length: cap }, (_, i) => cap - 1 - i); this.t = null; this.n = 0; this.data = new Float32Array(64 * (cap + idx * 2) * 4); this.tB = tex(this.data, 64, cap + idx * 2); this.tH = tex(g.H, g.n, CUTS.length * 2); this.mats = []; this.list = [[[], [], []], [[], [], []]];
      const Q = this.quality, mk = (lod, robo) => { const u = { tB: { value: this.tB }, tH: { value: this.tH }, uL: { value: { x: lod, y: cap + (robo ? idx : 0) } } }, m = new T.MeshLambertMaterial(); m.defines = { CQ: Q }; m.customProgramCacheKey = () => 'crowd' + Q;
        m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = VERT + '\n' + s.vertexShader.replace('void main() {', 'void main() {\n crowd();').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = cN;').replace('#include <begin_vertex>', 'vec3 transformed = cP;'); s.fragmentShader = s.fragmentShader.replace('void main() {', FRAG + '\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb = crowdPaint(vC);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cE;').replace('#include <opaque_fragment>', Q > 0 ? RIM : '#include <opaque_fragment>'); };
        const mesh = new T.InstancedMesh(geom(robo, lod), m, cap); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = !!o.receiveShadow; if (o.castShadow) { mesh.castShadow = true; mesh.customDepthMaterial = new T.ShaderMaterial({ uniforms: u, vertexShader: VERT + '\nvoid main() { crowd(); gl_Position = projectionMatrix * viewMatrix * vec4(cP, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }); } scene.add(mesh); this.mats.push(m); return mesh; };
      this.mk = mk; this.mesh = [[], []]; // ein Netz entsteht erst, wenn seine Stufe gebraucht wird
      // Weicher Kontaktschatten: ein Zeichenaufruf für alle, unter jedem Fuß dunkler, hebt der Fuß ab, wird er heller
      const b = this.blob = new T.InstancedMesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tB: { value: this.tB }, uR: { value: cap }, uA: { value: o.shadow ?? .5 } }, vertexShader: `uniform highp sampler2D tB; uniform highp int uR; varying highp vec2 vQ; varying highp vec4 vA; varying vec4 vO;
        #define TX(i) texelFetch(tB, ivec2(i, row), 0)
        void main() { int id = gl_InstanceID, row = int(texelFetch(tB, ivec2(id & 63, uR + (id >> 6)), 0).w + .5); vec4 q = TX(63), hp = vec4(0., .68, 0., 1.); bool ro = TX(60).w > 8.; vec2 h = vec2(dot(TX(0), hp), dot(TX(2), hp)), a = h, b = h; vec2 hh = vec2(0.); vec4 f = vec4(.125, .04, .02, 1.);
          a = vec2(dot(TX(33), f), dot(TX(35), f)); hh.x = dot(TX(34), f) - q.z; f.x = -f.x; b = vec2(dot(TX(42), f), dot(TX(44), f)); hh.y = dot(TX(43), f) - q.z; if (ro) { a = b = h; hh = vec2(.12); }
          vec2 p = h + position.xz * q.w * .62; vQ = (p - h) / q.w; vA = vec4(a - h, b - h) / q.w; vO = vec4(exp(-hh * 9.), dot(TX(1), hp) - q.z, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, q.z + .012, p.y, 1.); }`,
        fragmentShader: `uniform float uA; varying highp vec2 vQ; varying highp vec4 vA; varying vec4 vO; void main() { vec2 a = vQ - vA.xy, b = vQ - vA.zw; float s = .62 * exp(-dot(vQ, vQ) * 11.) + .6 * vO.x * exp(-dot(a, a) * 75.) + .6 * vO.y * exp(-dot(b, b) * 75.); gl_FragColor = vec4(.02, .04, .07, min(s, 1.) * uA * smoothstep(1., .75, length(vQ) / .62)); }` }), cap); b.count = 0; b.frustumCulled = false; b.matrixAutoUpdate = false; b.renderOrder = 1; if (o.shadow !== 0) scene.add(b);
    }
    add(look = {}, o = {}) { if (!this.free.length) return null; const f = new Figure(this, look, o); this.figs.push(f); return f; }
    pick(origin, dir) { // Figur unter dem Finger: Strahl gegen senkrechte Kapsel
      let best = null, bt = 1e9; for (const f of this.figs) { if (!f.visible) continue; const h = 1.72 * f.k, ox = origin.x - f.x, oz = origin.z - f.z, a = dir.x * dir.x + dir.z * dir.z || 1e-6; let s = -(ox * dir.x + oz * dir.z) / a; const y = clamp(origin.y + dir.y * s - f.y, 0, h); if (abs(dir.y) > .2) s = (f.y + y - origin.y) / dir.y; if (s > 0 && s < bt && hypot(ox + dir.x * s, origin.y + dir.y * s - f.y - y, oz + dir.z * s) < .3 * f.k) { bt = s; best = f; } } return best; }
    update(t, cam, px = 800) {
      const dt = this.t === null ? 0 : clamp(t - this.t, 0, .1), L = this.list, lp = LODPX[this.quality], d = this.data; this.t = t; this.n++; for (const a of L) for (const b of a) b.length = 0; const vis = []; let v, p; if (cam) { cam.updateMatrixWorld(); v = cam.matrixWorldInverse.elements; p = cam.projectionMatrix.elements; }
      for (const f of this.figs) { f.think(t, dt); if (!f.visible) continue; let lod = this.quality > 1 ? 0 : 1;
        if (cam) { const y = f.y + .85 * f.k, cx = v[0] * f.x + v[4] * y + v[8] * f.z + v[12], cy = v[1] * f.x + v[5] * y + v[9] * f.z + v[13], cz = v[2] * f.x + v[6] * y + v[10] * f.z + v[14], w = p[11] * cz + p[15], R = 1.25 * f.k; if (cz > R || abs(p[0] * cx + p[8] * cz + p[12]) > w + R * p[0] || abs(p[5] * cy + p[9] * cz + p[13]) > w + R * p[5]) { f.seen = false; continue; }
          const h = 1.72 * f.k * p[5] * px * .5 / max(w, .1), k = f.lod; lod = h > lp[0] * (k === 0 ? .9 : 1.1) ? 0 : h > lp[1] * (k >= 0 && k < 2 ? .9 : 1.1) ? 1 : 2; f.size = h; } f.lod = lod; f.seen = true;
        if (this.quality || lod < 2 || (this.n + f.row & 1) || dt === 0) f.write(); L[f.robot ? 1 : 0][lod].push(f.row); vis.push(f.row); }
      const c = this.max, n2 = Math.ceil(c / 64), at = (r, i, k) => (((c + r * n2) + (i >> 6)) * 64 + (i & 63)) * 4 + k; for (const r of [0, 1]) for (const l of [0, 1, 2]) { const a = L[r][l], m = this.mesh[r][l] || (a.length ? this.mesh[r][l] = this.mk(l, r) : null); if (!m) continue; for (let i = 0; i < a.length; i++) d[at(r, i, l)] = a[i]; m.count = a.length; m.visible = a.length > 0; } vis.forEach((row, i) => { d[at(0, i, 3)] = row; }); this.blob.count = vis.length; this.blob.visible = vis.length > 0; this.tB.needsUpdate = true;
    }
    dispose() { for (const m of this.mesh.flat().filter(Boolean)) { this.scene.remove(m); m.dispose(); m.customDepthMaterial?.dispose(); } this.mats.forEach(m => m.dispose()); this.scene.remove(this.blob); this.blob.material.dispose(); this.blob.geometry.dispose(); this.blob.dispose(); this.tB.dispose(); this.tH.dispose(); this.figs.length = 0; }
  };
  V.Crowd.anims = Object.keys(ANIM); V.Crowd.namen = NAMEN;
  // Tätigkeit aus V.tun → Bewegung. figur.set({ anim: V.Crowd.tun[V.status.wer(id).tut] })
  V.Crowd.tun = { tippt: 'type', liest: 'read', klickt: 'click', telefon: 'phone', redet: 'talk', zeigt: 'show', wartet: 'raise', pause: 'coffee', frei: 'idle', fertig: 'cheer', weg: 'sleep' };
  V.Crowd.cuts = CUTS; V.Crowd.info = CACHE;
  // Vor dem ersten Auftritt aufrufen (Ladebildschirm): baut die Netze einzeln, dazwischen darf der Browser zeichnen
  V.Crowd.warm = async (quality = 2, robots = true) => { const jobs = [hairTex]; for (const r of robots ? [0, 1] : [0]) for (const l of quality ? [2, 1, 0] : [2, 1]) jobs.push(() => geom(r, l)); for (const j of jobs) { j(); await new Promise(ok => setTimeout(ok)); } return CACHE; };
}
