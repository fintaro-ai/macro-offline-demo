// Baukasten: viele kleine Formen werden zu einem Netz mit Farbe je Ecke verschmolzen (wenige Zeichenaufrufe am Handy).
V.rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

V.Kit = class {
  constructor(seed = 1) { this.pos = []; this.nor = []; this.col = []; this.r = V.rng(seed); this.o = new THREE.Object3D(); this.c = new THREE.Color(); }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, jit = .03) {
    const o = this.o; o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix();
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(o.matrix); g.deleteAttribute('normal'); g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array, k = 1 + (this.r() - .5) * 2 * jit;
    this.c.set(color).multiplyScalar(k);
    for (let i = 0; i < p.length; i++) { this.pos.push(p[i]); this.nor.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) this.col.push(this.c.r, this.c.g, this.c.b);
    g.dispose(); return this;
  }
  smooth(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { // weiche Rundungen für Köpfe und Haare
    const o = this.o; o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(o.matrix); const p = g.attributes.position.array, n = g.attributes.normal.array; this.c.set(color);
    for (let i = 0; i < p.length; i++) { this.pos.push(p[i]); this.nor.push(n[i]); } for (let i = 0; i < p.length / 3; i++) this.col.push(this.c.r, this.c.g, this.c.b); g.dispose(); return this;
  }
  box(w, h, d, color, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(V.Kit.B, color, x, y + h / 2, z, rx, ry, rz, w, h, d); }
  cyl(r1, r2, h, color, x, y, z, seg = 10, rx = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y + h / 2, z, rx, 0, rz); }
  cone(r, h, color, x, y, z, seg = 7, ry = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, 0, ry, 0); }
  ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, det = 1) { return this.add(new THREE.IcosahedronGeometry(r, det), color, x, y, z, 0, this.r() * 6, 0, sx, sy, sz); }
  orb(r, color, x, y, z, sx = 1, sy = 1, sz = 1) { return this.smooth(new THREE.SphereGeometry(r, 14, 10), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  torus(r, t, color, x, y, z, rx = 0, ry = 0, seg = 16, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(r, t, 6, seg, arc), color, x, y, z, rx, ry, 0); }
  planks(w, d, color, x, y, z, n, alongX = true, h = .1) { for (let i = 0; i < n; i++) { const s = (alongX ? d : w) / n, t = -((alongX ? d : w) / 2) + s * (i + .5); alongX ? this.add(V.Kit.B, color, x, y + h / 2, z + t, 0, 0, 0, w, h, s * .97, .06) : this.add(V.Kit.B, color, x + t, y + h / 2, z, 0, 0, 0, s * .97, h, d, .06); } return this; }
  tube(pts, r, color, seg = 10, rad = 6) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, rad), color); }
  mesh(mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }
};
V.Kit.B = new THREE.BoxGeometry(1, 1, 1);

V.C = { oak: '#dcb98a', oak2: '#c79a63', dark: '#5b4636', white: '#f6f5f1', cream: '#ece6da', steel: '#aab4ba', iron: '#39444d', black: '#1d242a', slate: '#55626c', gold: '#ffc940', paper: '#fffdf6', red: '#d8432f', blue: '#3b7fd0', leaf: '#5f9e4a', leaf2: '#4a8a3e', ink: '#12262f', screen: '#a9e6ff', soil: '#6a4a33', card: '#cdb48d' };

{
  const C = V.C, B = V.Kit.B, H = 4.3;
  const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
  // Möbel, die in mehreren Räumen vorkommen
  const at = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return (a, b) => [x + a * c + b * s, z - a * s + b * c]; };
  const F = V.F = {
    desk(k, g, x, z, ry = 0, two) { const p = at(x, z, ry); let q = p(0, 0); k.box(1.9, .08, .95, C.white, q[0], .82, q[1], ry); for (const a of [-.86, .86]) { q = p(a, 0); k.box(.08, .82, .8, C.steel, q[0], 0, q[1], ry); }
      for (const m of two ? [-.42, .42] : [0]) { q = p(m, -.2); k.box(.78, .5, .06, C.black, q[0], 1.08, q[1], ry).box(.1, .2, .1, C.iron, q[0], .9, q[1], ry); q = p(m, -.165); g.box(.7, .42, .02, C.screen, q[0], 1.12, q[1], ry); }
      q = p(0, .16); k.box(.6, .03, .2, C.iron, q[0], .9, q[1], ry); q = p(.74, .2); k.cyl(.07, .06, .14, C.red, q[0], .9, q[1], 8); },
    chair(k, x, z, ry = 0, col = C.iron) { const p = at(x, z, ry); let q = p(0, 0); k.cyl(.04, .04, .4, C.steel, q[0], .06, q[1], 6).cyl(.26, .28, .05, C.iron, q[0], .02, q[1], 8).box(.52, .1, .5, col, q[0], .46, q[1], ry); q = p(0, .24); k.box(.5, .55, .08, col, q[0], .6, q[1], ry); },
    plant(k, x, z, s = 1) { k.cyl(.26 * s, .19 * s, .42 * s, C.white, x, 0, z, 9).cyl(.22 * s, .22 * s, .04, C.soil, x, .4 * s, z, 9); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = .22 * s; k.add(new THREE.ConeGeometry(.11 * s, .95 * s, 4), i % 2 ? C.leaf : C.leaf2, x + Math.cos(a) * r, (.82 + (i % 3) * .1) * s, z + Math.sin(a) * r, Math.sin(a) * .5, 0, -Math.cos(a) * .5); } },
    sofa(k, x, z, ry, col, w = 2) { const p = at(x, z, ry); let q = p(0, 0); k.box(w, .32, .85, col, q[0], .12, q[1], ry); q = p(0, -.36); k.box(w, .5, .2, col, q[0], .4, q[1], ry); for (const a of [-1, 1]) { q = p(a * (w / 2 - .09), 0); k.box(.18, .32, .85, col, q[0], .4, q[1], ry); } },
    shelf(k, x, z, w, cols, r, ry = 0) { const p = at(x, z, ry); let q = p(0, 0); k.box(w, 2.1, .42, C.oak2, q[0], 0, q[1], ry); for (let j = 0; j < 4; j++) { let a = -w / 2 + .1; q = p(0, .03); k.box(w - .1, .42, .4, C.dark, q[0], .1 + j * .5, q[1], ry); while (a < w / 2 - .16) { const bw = .07 + r() * .1, bh = .26 + r() * .13; q = p(a + bw / 2, .08); k.box(bw, bh, .34, cols[r() * cols.length | 0], q[0], .12 + j * .5, q[1], ry); a += bw + .015; } } },
    rack(k, g, x, z, ry = 0, h = 2.3) { const p = at(x, z, ry); let q = p(0, 0); k.box(.95, h, .85, C.black, q[0], 0, q[1], ry); for (let i = 0; i < h / .23 - 1; i++) { q = p(0, .43); k.box(.82, .16, .03, C.iron, q[0], .12 + i * .23, q[1], ry); for (let j = 0; j < 3; j++) { q = p(-.3 + j * .12, .45); g.box(.06, .05, .02, ['#59f0c0', '#59f0c0', '#ffd35c', '#5cb8ff'][(i * 3 + j) % 4], q[0], .17 + i * .23, q[1], ry); } } },
    board(k, x, y, w, h, col = C.white) { k.box(w + .12, h + .12, .06, C.steel, x, y - .06, -H + .19).box(w, h, .06, col, x, y, -H + .22); }, // Tafel an der Rückwand
    lamp(k, g, x, z) { k.cyl(.02, .02, .7, C.iron, x, 2.6, z, 4); g.cyl(.16, .3, .22, '#fff0c9', x, 2.4, z, 10); },
  };

  // Ein Raum: Boden, Rückwand (z-) in Abteilungsfarbe, niedrige Seitenwand (x-) aus Glas und Holz. Vier Schichten für die Umstellung.
  V.houseKits = (h, i) => {
    const base = new V.Kit(10 + i), wall = new V.Kit(40 + i), deco = new V.Kit(70 + i), glow = new V.Kit(5), col = h.color, S = H * 2;
    base.box(S, .088, S, mix(C.oak, '#8a6a44', .28), 0, 0, 0).planks(S, S, mix(C.oak, '#ffffff', .18), 0, 0, 0, 9, i % 2 === 0).box(S, .13, .16, col, 0, 0, H - .08).box(.16, .13, S, col, H - .08, 0, 0);
    if (i % 3 !== 1) base.box(4.6, .13, 3.6, mix(col, '#ffffff', .62), -.6, 0, .5);
    wall.box(S, 2.5, .22, col, 0, 0, -H + .11).box(S, .1, .3, C.white, 0, 2.5, -H + .11).box(.16, .9, S - .2, C.white, -H + .08, 0, .1).box(.2, .08, S - .2, C.oak2, -H + .1, .9, .1);
    for (let j = 0; j < 5; j++) wall.box(.12, 1.5, .1, C.steel, -H + .1, .95, -H + .3 + j * (S - .5) / 4); wall.box(.14, .1, S - .2, C.white, -H + .1, 2.42, .1);
    (V.deco[h.id] || (() => {}))(deco, glow, col, deco.r, mix); for (const [x, z] of V.desks) F.desk(deco, glow, x, z, -Math.PI / 2);
    return { base, wall, deco, glow };
  };
  // Derselbe Raum, bevor Macro eingezogen ist: grau, voller Papier und Kartons
  V.paperKit = (h, i) => {
    const k = new V.Kit(200 + i), r = k.r, S = H * 2, g = '#b9b6ae'; k.planks(S, S, '#c4beb2', 0, 0, 0, 12, i % 2 === 0).box(S, 2.1, .2, '#a8a69f', 0, 0, -H + .1).box(.16, .8, S - .2, '#b4b1aa', -H + .08, 0, .1).box(S, .13, .16, h.color, 0, 0, H - .08).box(.16, .13, S, h.color, H - .08, 0, 0);
    for (const [x, z] of [[-2.2, -2.2], [1.8, -1.6]]) { k.box(2, .08, 1, g, x, .8, z); for (const a of [-.9, .9]) k.box(.08, .8, .9, '#8f8c85', x + a, 0, z); for (let j = 0; j < 3; j++) { const n = 3 + r() * 7 | 0; for (let q = 0; q < n; q++) k.box(.5, .05, .36, C.paper, x - .65 + j * .62 + (r() - .5) * .06, .88 + q * .055, z + (r() - .5) * .1, (r() - .5) * .5); } }
    for (let j = 0; j < 7; j++) { const x = -3.4 + r() * 6.6, z = .4 + r() * 3, s = .5 + r() * .35; k.box(s, s * .75, s, C.card, x, .1, z, r() * 3).box(s * .3, .02, s * 1.01, '#a98d62', x, .1 + s * .75, z, r()); }
    for (let j = 0; j < 14; j++) k.box(.36, .015, .26, C.paper, -3.6 + r() * 7.2, .11, -1 + r() * 4.8, r() * 3); for (let j = 0; j < 4; j++) k.box(.7, 1.4, .5, '#8d9499', -3.4 + j * .8, .1, -3.7).box(.2, .05, .04, C.iron, -3.4 + j * .8, .9, -3.42).box(.2, .05, .04, C.iron, -3.4 + j * .8, .45, -3.42); return k;
  };

  V.desks = [[2.7, -2.1], [2.7, .3]]; // zwei Plätze für digitale Mitarbeiter je Abteilung
  V.headAt = [.9, 2.1];               // hier steht die Leitung
  const W = -H + .24;                 // Oberfläche der Rückwand
  V.deco = {
    halle(k, g, col, r, mix) { // Sofaecke, Kaffeebar, Kanalwand
      F.sofa(k, -2.2, -.9, 0, col, 2.4); F.sofa(k, -3.4, .9, Math.PI / 2, mix(col, '#ffffff', .25), 1.8); k.cyl(.62, .62, .08, C.oak2, -1.9, .42, .8, 18).cyl(.07, .1, .42, C.iron, -1.9, 0, .8, 8).cyl(.07, .06, .13, C.white, -2.1, .5, .7, 8).cyl(.07, .06, .13, C.gold, -1.7, .5, .95, 8);
      k.box(2.6, 1, .7, C.oak2, 1.4, 0, -3.7).box(2.7, .08, .8, C.white, 1.4, 1, -3.7).box(.6, .62, .45, C.black, .8, 1.08, -3.75).box(.34, .2, .1, C.steel, .8, 1.2, -3.5); g.box(.1, .06, .02, '#59f0c0', .95, 1.55, -3.52); for (let i = 0; i < 4; i++) k.cyl(.08, .06, .15, [C.white, C.gold, col, C.white][i], 1.5 + i * .24, 1.08, -3.6, 8);
      F.board(k, -2.3, 1.1, 2.6, 1.15); for (let i = 0; i < 4; i++) { k.ball(.09, [col, C.gold, C.blue, C.leaf][i], -3.35, 1.3 + i * .26, W + .03, 1, 1, .4).box(1.1 + (i * 7 % 3) * .35, .09, .02, '#c9ced2', -2.6 + (i * 7 % 3) * .17, 1.26 + i * .26, W + .02); } F.plant(k, -3.7, 3.4, 1.2); F.lamp(k, g, -1.9, .8); },
    post(k, g, col, r) { // Fächerwand, Briefkasten, Pakete
      k.box(4.6, 2.1, .45, C.oak2, -1.6, 0, -3.85); for (let j = 0; j < 4; j++) for (let c = 0; c < 8; c++) { k.box(.48, .38, .05, C.dark, -3.62 + c * .57, .16 + j * .48, -3.62); if (r() > .3) k.box(.34, .22, .1, r() > .75 ? C.red : C.paper, -3.62 + c * .57, .18 + j * .48, -3.58, 0, 0, (r() - .5) * .25); }
      k.box(.8, 1.15, .6, C.gold, -3.3, 0, 1.4).add(new THREE.CylinderGeometry(.4, .4, .6, 14, 1, false, 0, Math.PI), C.gold, -3.3, 1.15, 1.4, Math.PI / 2, 0, Math.PI / 2).box(.5, .06, .04, C.ink, -3.3, .95, 1.71); for (let i = 0; i < 4; i++) { const s = .7 - i * .1; k.box(s + .1, .4, s, C.card, -2.1 + (i % 2) * .1, i * .4, 2.9, i * .3).box(.1, .41, s + .01, C.paper, -2.1 + (i % 2) * .1, i * .4, 2.9, i * .3); }
      F.desk(k, g, -1.4, -.9, 0, 1); F.chair(k, -1.4, .1, 0, col); F.plant(k, 1.6, -3.7); },
    markt(k, g, col, r, mix) { // Zielkurve, Pokal, Kundengespräch
      F.board(k, -2, 1, 3.2, 1.3); [.35, .5, .45, .75, 1.05].forEach((h, i) => k.box(.36, h, .03, i === 4 ? col : mix(col, '#ffffff', .5), -3.2 + i * .6, 1.08, W + .03)); k.tube([[-3.3, 1.6, W + .08], [-2.4, 1.72, W + .08], [-1.6, 1.8, W + .08], [-.7, 2.22, W + .08]], .03, C.ink, 8, 4);
      k.cyl(.7, .7, .08, C.white, -2, .72, .5, 20).cyl(.07, .07, .72, C.steel, -2, 0, .5, 8).cyl(.35, .4, .05, C.steel, -2, 0, .5, 12); F.chair(k, -3.1, .5, -Math.PI / 2, col); F.chair(k, -2, 1.6, 0, col); F.chair(k, -2, -.6, Math.PI, col); k.box(.4, .02, .3, C.paper, -2.1, .8, .4, .3);
      k.box(.9, 1, .6, C.oak2, .9, 0, -3.75).cyl(.1, .22, .12, C.gold, .9, 1, -3.75, 10).cyl(.05, .05, .2, C.gold, .9, 1.1, -3.75, 8).cyl(.24, .1, .36, C.gold, .9, 1.28, -3.75, 12).torus(.14, .03, C.gold, .66, 1.48, -3.75, 0, 0, 10).torus(.14, .03, C.gold, 1.14, 1.48, -3.75, 0, 0, 10); F.plant(k, -3.7, 3.5, 1.1); F.lamp(k, g, -2, .5); },
    geld(k, g, col, r) { // Tresor, Ordner, Rechenplatz
      k.box(1.5, 1.6, 1.2, C.slate, -3.2, 0, -3.4).box(1.2, 1.3, .06, C.iron, -3.2, .15, -2.78).torus(.24, .04, C.steel, -3.2, .85, -2.72).cyl(.07, .07, .1, C.steel, -3.2, .8, -2.74, 8, 1.57); for (let i = 0; i < 3; i++) k.box(.09, .09, .05, C.gold, -3.6, .35 + i * .4, -2.74);
      const f = [col, C.white, C.blue, col, C.gold]; k.box(3.4, 1.9, .42, C.white, -.5, 0, -3.88); for (let j = 0; j < 3; j++) { k.box(3.2, .5, .4, '#d8dcdd', -.5, .1 + j * .6, -3.85); for (let c = 0; c < 14; c++) k.box(.19, .44, .36, f[(c + j * 2) % 5], -1.98 + c * .228, .12 + j * .6, -3.8).box(.09, .14, .01, C.paper, -1.98 + c * .228, .3 + j * .6, -3.61); }
      F.desk(k, g, -1.8, -.3, 0, 1); F.chair(k, -1.8, .7, 0, col); for (let i = 0; i < 3; i++) for (let j = 0; j < 3 + i * 2; j++) k.cyl(.16, .16, .05, C.gold, -3.4 + i * .42, j * .055, 2.2 + (i % 2) * .3, 14); k.box(.7, .5, .7, C.card, -2, 0, 3.2, .3).box(.36, .4, .02, C.paper, -2.1, .3, 3.2, .5, .2).box(.36, .4, .02, C.paper, -1.9, .34, 3.1, -.2, -.1); F.plant(k, 1.9, -3.7); },
    uhr(k, g, col, r, mix) { // große Uhr, Jahresplaner, Garderobe
      k.add(new THREE.CylinderGeometry(.78, .78, .1, 28), C.ink, -3, 1.65, W + .04, Math.PI / 2).add(new THREE.CylinderGeometry(.68, .68, .12, 28), C.white, -3, 1.65, W + .05, Math.PI / 2).box(.05, .42, .03, C.ink, -3, 1.65, W + .13).box(.3, .05, .03, C.red, -2.87, 1.63, W + .13); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; k.box(.04, .1, .02, C.slate, -3 + Math.sin(a) * .56, 1.6 + Math.cos(a) * .56, W + .12, 0, 0, -a); }
      F.board(k, -.2, .95, 2.9, 1.4); k.box(2.9, .26, .03, col, -.2, 2.1, W + .03); for (let j = 0; j < 4; j++) for (let c = 0; c < 9; c++) k.box(.24, .2, .02, (c * 3 + j * 5) % 11 === 0 ? col : (c + j) % 5 === 0 ? C.gold : '#dfe3e6', -1.4 + c * .3, 1.02 + j * .26, W + .03);
      F.desk(k, g, -2, -.6, 0); F.chair(k, -2, .4, 0, col); k.cyl(.04, .06, 1.8, C.oak2, -3.6, 0, 2.6, 6); for (let i = 0; i < 4; i++) k.box(.4, .05, .05, C.oak2, -3.6 + Math.cos(i * 1.57) * .16, 1.6, 2.6 + Math.sin(i * 1.57) * .16, -i * 1.57); k.box(.3, .8, .16, mix(col, '#000000', .2), -3.35, .75, 2.65); F.plant(k, 1.9, -3.7, 1.15); F.plant(k, -1.6, 3.5, .8); },
    werk(k, g, col, r) { // Kanban-Wand und Planungstisch
      F.board(k, -1.4, .85, 5, 1.55); const cc = [C.gold, '#9fd4ff', '#ffb3a1', '#b9e6a8']; for (let c = 0; c < 4; c++) { k.box(1.1, .1, .02, col, -3.2 + c * 1.22, 2.22, W + .03); for (let j = 0; j < 4 - (c % 3); j++) k.box(.95, .24, .03, cc[(c + j) % 4], -3.2 + c * 1.22, 1.88 - j * .31, W + .03, 0, 0, (r() - .5) * .05); }
      k.box(2.8, .1, 1.5, C.oak2, -1.9, .92, .3).box(.12, .92, 1.2, C.iron, -3, 0, .3).box(.12, .92, 1.2, C.iron, -.8, 0, .3).box(1.5, .02, .9, C.paper, -2.1, 1.03, .3, .12); for (let i = 0; i < 4; i++) k.box(.34, .03, .12, cc[i], -2.6 + i * .32, 1.06, .1 + (i % 2) * .4, .12); for (const x of [-2.6, -1.2]) k.cyl(.2, .2, .06, col, x, .68, 1.6, 12).cyl(.03, .03, .68, C.steel, x, 0, 1.6, 6).cyl(.2, .22, .04, C.steel, x, 0, 1.6, 12);
      for (let i = 0; i < 3; i++) k.cyl(.06, .06, .9, C.paper, -3.7 + i * .13, .1, 3.2 + (i % 2) * .1, 8, 0, .08); k.cyl(.25, .22, .5, C.iron, -3.55, 0, 3.25, 10); F.plant(k, 1.7, -3.7); F.lamp(k, g, -1.9, .3); },
    funk(k, g, col, r) { // Besprechungstisch, Leinwand, Telefonzelle
      k.box(3.9, .1, 1.5, C.white, -1.5, .74, -.2).box(.3, .74, .9, C.iron, -2.6, 0, -.2).box(.3, .74, .9, C.iron, -.4, 0, -.2); for (const x of [-2.6, -1.5, -.4]) { F.chair(k, x, 1, 0, col); F.chair(k, x, -1.4, Math.PI, col); } k.cyl(.2, .24, .08, C.black, -1.5, .84, -.2, 14); g.cyl(.05, .05, .1, '#59f0c0', -1.5, .85, -.2, 8);
      k.box(3.4, 1.5, .1, C.black, -1.5, .9, W + .03); g.box(3.2, 1.3, .06, '#274b7d', -1.5, 1, W + .08); const f = ['#f3c7a2', '#d99b6c', '#8f5a3c', '#f7d9bd']; for (let i = 0; i < 4; i++) { const x = -2.7 + i * .8; g.box(.7, .55, .04, ['#d8e8fa', '#fbe3d2', '#dcefdc', '#efe0f4'][i], x, 1.35, W + .13); k.orb(.13, f[i], x, 1.68, W + .17, 1, 1.1, .3).box(.34, .16, .03, [col, C.red, C.leaf, C.gold][i], x, 1.36, W + .17); }
      k.box(1.3, 2.3, 1.3, col, -3.4, 0, 3.2).box(1.05, 1.9, .06, C.white, -3.4, .15, 3.84); g.box(.85, 1.6, .05, '#e6f4ff', -3.4, .3, 3.86); k.cyl(.02, .02, .5, C.ink, 1.2, 1.7, -3.6, 5).ball(.11, C.ink, 1.2, 1.68, -3.6); F.plant(k, 1.9, -3.7, 1.1); },
    schreib(k, g, col, r, mix) { // Zeichentisch, Staffelei, Plakate
      F.board(k, -3.1, .95, 1.5, 1.4, mix(col, '#ffffff', .3)); k.add(new THREE.CylinderGeometry(.42, .42, .03, 20), C.gold, -3.1, 1.65, W + .04, Math.PI / 2).box(1, .1, .02, C.white, -3.1, 1.1, W + .04); F.board(k, -1.2, .95, 1.6, 1.4); for (let i = 0; i < 5; i++) k.box(i ? 1.2 - (i % 3) * .25 : .8, i ? .07 : .16, .02, i ? '#c3cacf' : C.ink, -1.2, 2.05 - i * .2, W + .04); F.board(k, .7, .95, 1.6, 1.4); for (let j = 0; j < 4; j++) for (let c = 0; c < 4; c++) k.box(.32, .2, .02, (j + c) % 3 ? '#e2e8e5' : '#7cc08a', .16 + c * .36, 1.1 + j * .28, W + .04);
      k.box(2.4, .1, 1.4, C.oak2, -1.9, .95, -.4, 0, .16).box(.1, .9, 1, C.iron, -2.9, 0, -.4).box(.1, .9, 1, C.iron, -.9, 0, -.4).box(1.1, .03, .8, C.paper, -2, 1.1, -.4, .1, .16); [C.red, C.gold, C.blue, C.leaf].forEach((c, i) => k.cyl(.035, .035, .34, c, -1.05 + (i % 2) * .08, 1.05, -.6 + i * .07, 6, .2, .1 * i)); F.chair(k, -1.9, .8, 0, col);
      for (const x of [-3.3, -2.3]) k.box(.07, 2, .07, C.oak2, x + .25 * (x < -3 ? 1 : -1), 0, 2.7, 0, -.12, x < -3 ? -.12 : .12); k.box(1.3, 1, .07, C.paper, -2.8, .85, 2.8, 0, -.12).ball(.24, col, -3, 1.4, 2.84, 1, 1, .15).box(.5, .3, .03, C.blue, -2.5, 1.05, 2.87, 0, -.12); F.plant(k, 1.9, -3.7); },
    wurzel(k, g, col, r) { // Bibliothek mit leuchtendem Wissensnetz
      const bk = [C.red, C.blue, C.gold, C.white, col, '#8c2f4c', '#e58a2b', '#2a8f96']; for (const x of [-3.1, -.9, 1.3]) F.shelf(k, x, -3.8, 2.05, bk, r); F.shelf(k, -3.85, .4, 2.6, bk, r, Math.PI / 2);
      const P = [[-1.3, 1.5, .2], [-2.2, 2, .8], [-.5, 2.1, .8], [-1.3, 2.7, .3], [-2.3, 1.2, 1.4], [-.5, 1.1, -.5], [-.3, 1.6, 1.6], [-2.1, 2.7, -.4]]; for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3], [0, 4], [0, 5], [2, 6], [3, 7], [1, 7], [1, 4]]) k.tube([P[a], P[b]], .025, C.white, 1, 4); P.forEach((p, i) => g.ball(i ? .16 : .26, ['#ffe27a', '#8ff0a8', '#7fd4ff'][i % 3], ...p)); k.cyl(.75, .85, .3, C.ink, -1.3, 0, .4, 20); g.cyl(.6, .6, .04, '#8ff0a8', -1.3, .3, .4, 20);
      F.sofa(k, -2.4, 3.2, Math.PI, col, 1.5); F.plant(k, -3.8, 3.6); },
    halla(k, g, col, r) { // Ladestationen für die digitalen Kollegen
      for (let i = 0; i < 4; i++) { const x = -3.3 + i * 1.35; k.box(1.05, 2.1, .5, C.white, x, 0, -3.8).box(.85, 1.7, .1, C.ink, x, .2, -3.55); g.box(.7, .05, .04, i === 2 ? '#ffd35c' : '#59f0c0', x, 1.95, -3.52).box(.05, 1.5, .03, '#7f9cff', x - .36, .3, -3.5).box(.05, 1.5, .03, '#7f9cff', x + .36, .3, -3.5); if (i !== 1) V.robot(k, g, { top: [col, 0, '#d4553a', '#2a8f96'][i] }, x, .12, -3.3); }
      k.cyl(1.15, 1.25, .12, C.ink, -2, 0, .6, 28); g.torus(1.12, .03, '#7f9cff', -2, .13, .6, Math.PI / 2, 0, 36); k.box(1.6, .08, .8, C.white, -2, .88, .6).box(.12, .8, .6, C.steel, -2.6, .12, .6).box(.12, .8, .6, C.steel, -1.4, .12, .6); for (const x of [-2.5, -2, -1.5]) { k.box(.4, .3, .04, C.black, x, 1, .5); g.box(.34, .23, .02, C.screen, x, 1.03, .53); }
      for (let i = 0; i < 3; i++) k.box(.55, .42, .55, C.card, -3.5 + (i % 2) * .5, i > 1 ? .42 : 0, 3 + (i % 2) * .15, i * .4); F.plant(k, 2.1, -3.7); },
    tor(k, g, col, r) { // Schleuse, Schlüsselwand, Kameras
      for (const x of [-3.1, -1.9, -.7]) { k.box(.28, 1, 1.3, C.steel, x, 0, .2).box(.3, .06, 1.32, C.iron, x, 1, .2); g.box(.12, .03, .5, x > -1 ? '#ff7a5c' : '#59f0c0', x, 1.06, .45); } for (const x of [-2.5, -1.3]) k.box(.85, .5, .04, '#bfe3ee', x, .4, .2, x > -2 ? .5 : 0);
      F.board(k, -3.1, 1, 1.7, 1.3, C.oak); for (let j = 0; j < 3; j++) for (let c = 0; c < 5; c++) k.torus(.06, .018, C.gold, -3.75 + c * .32, 2.08 - j * .38, W + .06, 0, 0, 8).box(.03, .16, .02, C.gold, -3.75 + c * .32, 1.86 - j * .38, W + .06); k.box(2.8, 1.35, .08, C.black, -.4, .95, W + .02); for (let j = 0; j < 2; j++) for (let c = 0; c < 3; c++) g.box(.84, .56, .04, ['#38566a', '#2e4a5c', '#456b7e'][(j + c) % 3], -1.3 + c * .9, 1.02 + j * .64, W + .07);
      const s = new THREE.CylinderGeometry(.62, .1, .9, 5); k.add(s, C.white, 1.9, 1.5, W + .02, 0, 0, 0, 1, 1, .14).add(s, col, 1.9, 1.5, W + .06, 0, 0, 0, .8, .8, .14).box(.12, .36, .04, C.gold, 1.9, 1.35, W + .14).box(.34, .12, .04, C.gold, 1.9, 1.55, W + .14); for (const x of [-3.9, 3.6]) k.box(.2, .18, .4, C.white, x, 2.62, -3.9, .5, .2).ball(.07, C.black, x + (x < 0 ? .12 : -.12), 2.66, -3.68); k.box(1.5, 1, .7, C.white, -3, 0, 2.9).box(1.6, .08, .8, col, -3, 1, 2.9); F.plant(k, -1.6, 3.6, .8); },
    werft(k, g, col, r) { // Werkbank, Code-Wand, Roboterarm
      k.box(3.1, 1.5, .1, C.black, -2.2, .9, W + .02); const cc = ['#7fd4ff', '#ffd35c', '#8ff0a8', '#ff9d8c']; for (let j = 0; j < 7; j++) { let x = -3.55 + (j % 3) * .22; for (let q = 0; q < 3; q++) { const w = .24 + r() * .5; if (x + w > -.8) break; g.box(w, .07, .03, cc[(j + q) % 4], x + w / 2, 2.2 - j * .18, W + .08); x += w + .1; } }
      F.desk(k, g, -2.3, -.9, 0, 1); F.chair(k, -2.3, .1, 0, col); k.box(2, .9, .9, C.oak2, 0, 0, -3.5).box(2.1, .1, 1, C.iron, 0, .9, -3.5).cyl(.22, .28, .2, col, -.3, 1, -3.5, 12).box(.16, .8, .16, col, -.3, 1.15, -3.5, 0, 0, .25).box(.14, .8, .14, col, -.13, 1.85, -3.5, 0, 0, -1).box(.24, .12, .2, C.iron, .3, 1.98, -3.5).cone(.09, .2, C.steel, .42, 1.76, -3.5, 6);
      k.box(1.1, 1.1, 1.1, C.ink, -3.3, 0, 2.7); g.box(.85, .75, .03, '#ffb35c', -3.3, .2, 3.26); k.cone(.18, .3, C.white, -3.3, .3, 3.05, 5).box(.34, .24, .5, C.gold, .5, 1, -3.3, .3); F.plant(k, 1.9, -3.6); },
    kraft(k, g, col, r) { // Serverreihe, Kabel, Klima
      for (let i = 0; i < 5; i++) F.rack(k, g, -3.4 + i * 1.08, -3.65, 0, 2.2); k.tube([[-3.8, 2.6, -3.7], [-1.5, 2.75, -3.7], [1.6, 2.6, -3.7]], .09, col, 12, 6).tube([[-3.8, 2.75, -3.9], [-1.2, 2.6, -3.9], [1.6, 2.78, -3.9]], .06, C.blue, 12, 6); for (let i = 0; i < 4; i++) k.tube([[-3.4 + i * 1.08, 2.15, -3.7], [-3.3 + i * 1.08, 2.45, -3.7], [-3.1 + i * 1.08, 2.65, -3.7]], .04, [C.red, C.gold, C.blue, C.leaf][i], 5, 5);
      F.desk(k, g, -2, -.4, 0, 1); F.chair(k, -2, .6, 0, col); k.box(1.2, 1.7, .9, C.white, -3.3, 0, 2.9); for (let i = 0; i < 5; i++) k.box(.95, .05, .05, C.steel, -3.3, .4 + i * .18, 3.36); g.box(.3, .12, .03, '#59f0c0', -3.3, 1.45, 3.37); k.cyl(.3, .3, .9, C.red, -1.7, 0, 3.4, 12).cyl(.1, .1, .15, C.iron, -1.7, .9, 3.4, 8); F.plant(k, 2.2, -3.4, .9); },
  };

  // Empfang und KI-Server stehen immer
  V.lobby = (k, g) => { const S = H * 2; k.box(S, .088, S, '#cbb995', 0, 0, 0).planks(S, S, '#e9dcc6', 0, 0, 0, 8, true).box(3.6, .13, 2.2, '#c9d6dc', 0, 0, 2.6); k.box(3.4, 1.05, .8, C.white, -.4, 0, -.9).box(3.6, .08, .95, C.oak2, -.4, 1.05, -.9).box(3.2, .5, .03, '#3b7fd0', -.4, .3, -.48); k.box(.7, .46, .05, C.black, .5, 1.25, -.9); g.box(.62, .38, .02, C.screen, .5, 1.29, -.94);
    k.box(4.4, 1.9, .2, C.oak2, -.4, .1, -3.6); for (let i = 0; i < 3; i++) g.add(new THREE.BoxGeometry(.34, 1, .06), '#ffffff', -1 + i * .55, 1.15, -3.46, 0, 0, -.35); F.sofa(k, -3.2, 1.4, Math.PI / 2, '#3b7fd0', 2); k.cyl(.45, .45, .07, C.white, -2, .4, 1.5, 16).cyl(.05, .05, .4, C.iron, -2, 0, 1.5, 6); F.plant(k, -3.6, -3.4, 1.4); F.plant(k, 3.3, -3.2, 1.5); F.plant(k, 3.5, 3.4, 1.1); F.plant(k, -3.5, 3.6, 1.1); F.lamp(k, g, -.4, -.9); };
  V.atrium = (k, g) => { const S = H * 2; k.box(S, .1, S, '#d8dee1', 0, 0, 0); for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; k.box(.55, .02, .2, '#b7c3c9', Math.cos(a) * 3.3 - .8, .1, Math.sin(a) * 3.3 - .8, -a + 1.57); }
    k.cyl(2.3, 2.5, .3, C.white, -.8, .1, -.8, 32).box(2.7, 5.2, 2.7, '#141b21', -.8, .4, -.8).box(2.8, .1, 2.8, C.steel, -.8, .38, -.8).box(2.8, .12, 2.8, C.steel, -.8, 5.6, -.8); g.torus(2.36, .035, '#6fc3ff', -.8, .42, -.8, Math.PI / 2, 0, 48); for (const [x, z] of [[1, 1], [1, -1], [-1, 1]]) g.box(.05, 5.1, .05, '#6fc3ff', -.8 + x * 1.37, .45, -.8 + z * 1.37);
    k.box(2, .08, 1, C.oak2, 2.25, .9, 2.25, Math.PI / 4); for (const s of [-.8, .8]) k.box(.1, .85, .8, C.iron, 2.25 + s * .707, .08, 2.25 - s * .707, Math.PI / 4); k.box(.42, .02, .3, C.paper, 2, .99, 2.4, .9).box(.42, .02, .3, C.paper, 2.4, .99, 2.1, .6).cyl(.09, .11, .1, C.red, 2.75, .98, 1.85, 10).cyl(.03, .03, .2, C.dark, 2.75, 1.06, 1.85, 6); F.plant(k, -3.6, 3.6, 1.2); F.plant(k, 3.6, -3.6, 1.2); };

  // Digitale Mitarbeiter: kleiner Roboter mit Bildschirmgesicht. Leuchtteile liegen in derselben Farbe im Netz.
  V.robot = (k, g, o, x = 0, y = 0, z = 0) => { const c = o.top; k.orb(.34, C.white, x, y + .5, z, 1, 1.15, .92).box(.44, .06, .5, c, x, y + .42, z).cyl(.2, .26, .1, C.iron, x, y + .04, z, 14); k.orb(.33, C.white, x, y + 1.1, z, 1.12, .86, .95).orb(.27, C.ink, x, y + 1.1, z + .1, 1.08, .76, .9); for (const s of [-1, 1]) { g.orb(.05, '#7ff5e0', x + s * .11, y + 1.13, z + .33, 1, 1.35, .5); k.orb(.1, c, x + s * .42, y + .52, z + .06, .8, 1.5, .8).cyl(.04, .04, .14, C.steel, x + s * .37, y + 1.04, z, 8, 0, 1.57); } g.box(.12, .025, .02, '#7ff5e0', x, y + 1, z + .34); k.cyl(.015, .015, .2, C.steel, x, y + 1.36, z, 5); g.orb(.05, o.dot || '#ffd35c', x, y + 1.6, z); return k; };
  // Ein Mensch: Beine, Oberkörper, Arme, Kopf, Frisur. Ein Netz je Figur, bewegt wird mit Wippen und Drehen.
  V.human = o => {
    const k = new V.Kit(7), { skin, hair, cut, top, leg } = o, sh = mix(top, '#000000', .18); for (const s of [-1, 1]) k.cyl(.11, .1, .42, leg, s * .13, .05, 0, 10).orb(.12, C.ink, s * .13, .06, .05, 1, .55, 1.45).smooth(new THREE.CapsuleGeometry(.075, .3, 4, 8), sh, s * .35, .74, .03, -.12, 0, s * .2).orb(.075, skin, s * .4, .52, .08);
    k.smooth(new THREE.LatheGeometry([[0, 0], [.25, 0], [.29, .1], [.29, .34], [.22, .54], [.1, .6], [0, .6]].map(p => new THREE.Vector2(...p)), 16), top, 0, .44, 0, 0, 0, 0, 1, 1, .82); k.cyl(.075, .085, .12, skin, 0, 1, 0, 10); if (o.blazer) k.add(new THREE.ConeGeometry(.13, .32, 3), C.white, 0, .84, .19, 2.9, 0, 0, 1, 1, .4).box(.045, .22, .02, C.red, 0, .72, .245); else k.torus(.09, .03, sh, 0, 1.03, 0, Math.PI / 2, 0, 14);
    k.orb(.28, skin, 0, 1.33, 0, .96, 1.06, .96).orb(.032, C.ink, .1, 1.35, .255).orb(.032, C.ink, -.1, 1.35, .255).orb(.045, skin, 0, 1.29, .275).add(new THREE.TorusGeometry(.062, .013, 5, 8, Math.PI), '#a8554a', 0, 1.232, .258, .12, 0, Math.PI); for (const s of [-1, 1]) k.orb(.05, skin, s * .27, 1.32, 0, .6, 1, 1).box(.085, .02, .02, hair, s * .1, 1.43, .262, 0, 0, -s * -.16);
    if (cut !== 'glatze') k.orb(.3, hair, 0, 1.41, -.05, 1, .85, 1); else k.torus(.265, .05, hair, 0, 1.33, -.05, Math.PI / 2 + .15, 0, 16, Math.PI).orb(.05, hair, .26, 1.38, -.06).orb(.05, hair, -.26, 1.38, -.06);
    if (cut === 'lang') k.orb(.27, hair, 0, 1.18, -.13, 1.05, 1.35, .6).orb(.1, hair, .25, 1.16, .02, .7, 2.1, 1).orb(.1, hair, -.25, 1.16, .02, .7, 2.1, 1); if (cut === 'dutt') k.orb(.14, hair, 0, 1.68, -.12); if (cut === 'bob') k.orb(.29, hair, 0, 1.27, -.09, 1.08, 1, .85).box(.44, .08, .06, hair, 0, 1.49, .2, 0, .25); if (cut === 'locken') for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; k.orb(.12, hair, Math.cos(a) * .24, 1.5 + (i % 2) * .09 - Math.sin(a) * .04, Math.sin(a) * .22 - .05); }
    if (cut === 'kurz') k.box(.36, .1, .1, hair, .02, 1.53, .16, 0, .3); if (o.beard) k.orb(.2, hair, 0, 1.17, .09, 1.05, .62, .95).add(new THREE.TorusGeometry(.055, .014, 5, 8, Math.PI), '#f2c9b8', 0, 1.215, .276, .12, 0, Math.PI); if (o.glasses) { for (const s of [-1, 1]) k.torus(.066, .012, C.ink, s * .1, 1.35, .275, 0, 0, 14).box(.012, .012, .24, C.ink, s * .24, 1.35, .15, s * .25); k.box(.06, .012, .012, C.ink, 0, 1.36, .285); } if (o.headset) k.torus(.3, .022, C.ink, 0, 1.38, 0, 0, 0, 18, Math.PI).orb(.075, C.ink, .29, 1.33, 0, .6, 1, 1).orb(.075, C.ink, -.29, 1.33, 0, .6, 1, 1).tube([[-.29, 1.28, .04], [-.26, 1.18, .18], [-.12, 1.15, .28]], .012, C.ink, 5, 5);
    return k;
  };
}
