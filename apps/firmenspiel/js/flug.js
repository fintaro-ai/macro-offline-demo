// Fliegen: Die eigene Figur hebt ab und fliegt frei durch die Firma. Tasten WASD oder Pfeile, am Handy den Finger ziehen. Wer nah genug ist, lässt sich mit einem Tipp ansprechen.
// Unterwegs hängen Funken in der Luft, jeder bringt einen Punkt und kommt nach einer Weile wieder.
{
  const S = V.S, G = V.G, U = V.ui, T = V.talk, Z = V.stage, el = V.el, $ = id => document.getElementById(id), MAXV = 15, body = document.body;
  let W, you, an = false, st = null, nah = null, knopf, stick, tip = false, t = 0, vy = 0, v = { x: 0, z: 0 }, funken = [], netz, o, hoert = false;
  const hoehe = (x, z) => { const id = W.inHouse(x, z); return id ? V.place[id].y + (id === 'server' ? 1.3 : 1.9) : Math.max(1.6, W.ground(x, z) + 1.6); };
  const taste = (...n) => n.some(k => W.keys.has(k));

  const F = V.flug = {
    get an() { return an; },
    init() {
      W = V.w; you = W?.fig.find(f => f.you); $('b-flug').hidden = !you; if (!you) return; $('sprich')?.remove(); $('stick')?.remove(); funken = [];
      $('b-flug').onclick = () => { V.sfx.start(); F.schalte(!an); }; knopf = U.btn('', 'pin sprich', () => { const n = nah; if (!n) return; F.schalte(false, true); T.open(n); }); knopf.hidden = true; knopf.id = 'sprich'; body.append(knopf); stick = el('div', ''); stick.id = 'stick'; stick.append(el('i')); stick.hidden = true; body.append(stick);
      if (!hoert) { hoert = true; addEventListener('keydown', e => { if (e.target.closest?.('input,textarea,select,[role=dialog]') || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; const k = e.key.toLowerCase(); if (k === 'f') F.schalte(!an); else if (an && (k === 'e' || k === 'enter') && nah && !e.target.closest('button')) knopf.click(); else if (an && k === 'escape') F.schalte(false); }); }
      const g = new THREE.OctahedronGeometry(.34, 0); netz = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff' }), 26); netz.frustumCulled = false; netz.raycast = () => { }; o = new THREE.Object3D(); const r = V.rng(5), c = new THREE.Color(), P = Object.entries(V.place);
      for (let i = 0; i < 26; i++) { const [id, p] = P[i % P.length], [, q] = P[(i * 5 + 3) % P.length], m = i < 14 ? .5 + r() * .16 : .3 + r() * .4, x = p.x + (q.x - p.x) * m * .5 + (r() - .5) * 5, z = p.z + (q.z - p.z) * m * .5 + (r() - .5) * 5; funken.push({ x, z, y: hoehe(x, z) + .9 + r() * .4, w: 0, s: 1 }); netz.setColorAt(i, c.set(W.farbe(id)).lerp(new THREE.Color('#ffd27a'), .45)); } W.s.add(netz); netz.visible = false;
    },
    schalte(x, still) {
      if (x === an || x && (!V.w || V.w !== W || !you || body.classList.contains('title') || V.weg.film || Z.open)) return; an = x; $('b-flug').setAttribute('aria-pressed', an); body.classList.toggle('fliegt', an); netz.visible = an; you.fl = null; st = null; stick.hidden = true; knopf.hidden = true; nah = null; v.x = v.z = 0; W.keys.clear();
      if (an) { U.view && U.close(); you.path = []; you.frei = true; you.y = Math.max(you.y, W.ground(you.x, you.z)); vy = 5; W.focused = null; W.steuer = F.zug; W.blick = 'flug'; V.Sound?.whoosh?.(); V.sfx.build && V.sfx.pop(); if (!tip) { tip = true; U.toast(matchMedia('(pointer: coarse)').matches ? 'Zieh den Finger dorthin, wohin du fliegen willst.' : 'Flieg mit W, A, S und D oder den Pfeiltasten. F beendet den Flug.'); } }
      else { you.frei = false; W.steuer = null; W.blick = null; const id = W.inHouse(you.x, you.z); if (!id) { const n = F.naechste(); const g = W.gate(n); if (!still) W.go(you, g.x, g.z, g.r); } else you.act = 'idle'; if (!still) W.overview(); }
    },
    naechste() { let b = 'empfang', d = 1e9; for (const id in V.place) { const p = V.place[id], q = Math.hypot(p.x - you.x, p.z - you.z); if (q < d) { d = q; b = id; } } return b; },
    zug(a) { if (!a) { st = null; stick.hidden = true; return; } const L = Math.hypot(a.dx, a.dy), k = Math.min(1, L / 62); st = L > 6 ? { x: a.dx / L * k, y: a.dy / L * k } : null; stick.hidden = false; stick.style.transform = `translate(${a.x}px,${a.y}px)`; stick.firstChild.style.transform = `translate(${(L ? a.dx / L : 0) * Math.min(L, 46)}px,${(L ? a.dy / L : 0) * Math.min(L, 46)}px)`; },
    tick(d) {
      if (!an) return; if (U.view || Z.open || body.classList.contains('title')) { F.schalte(false, true); return; } t += d; let x = (taste('d', 'arrowright') ? 1 : 0) - (taste('a', 'arrowleft') ? 1 : 0), y = (taste('s', 'arrowdown') ? 1 : 0) - (taste('w', 'arrowup') ? 1 : 0); const L = Math.hypot(x, y); if (L) { x /= L; y /= L; } else if (st) { x = st.x; y = st.y; }
      const a = W.cur.yaw, wx = (Math.cos(a) * x + Math.sin(a) * y) * MAXV, wz = (-Math.sin(a) * x + Math.cos(a) * y) * MAXV, k = 1 - Math.exp(-d * (x || y ? 3.4 : 2.2)); v.x += (wx - v.x) * k; v.z += (wz - v.z) * k; you.x += v.x * d; you.z += v.z * d; const R = Math.hypot(you.x, you.z); if (R > 47) { you.x *= 47 / R; you.z *= 47 / R; }
      const sp = Math.hypot(v.x, v.z), ziel = hoehe(you.x, you.z) + (sp > 3 ? .35 : 0) + (W.calm ? 0 : Math.sin(t * 2.1) * .1); vy += ((ziel - you.y) * 9 - vy * 5) * Math.min(.05, d); you.y += vy * Math.min(.05, d); if (sp > .6) you.r += V.turn(you.r, Math.atan2(v.x, v.z)) * Math.min(1, d * 7); you.tempo = Math.min(1, sp / 9); you.neig = 0;
      const p = W.tall, to = W.to; Object.assign(to, { x: you.x + v.x * .28, y: you.y + .8, z: you.z + v.z * .28, dist: W.fit(p ? 15 : 25, p ? 21 : 15.5), pitch: (p ? 33 : 25) * Math.PI / 180, yaw: Math.PI / 6 });
      // Wer steht in Reichweite?
      let b = null, bd = 4.6; const B = V.game.leben(); for (const id of [...V.houses.map(h => h.id), 'empfang', 'server']) { if (id === 'server') { const q = V.place.server, e = Math.hypot(you.x - q.x - 1, you.z - q.z - 1); if (e < bd - .8) { bd = e; b = { id, x: q.x, y: q.y + 3, z: q.z }; } continue; } const f = B.fig[G.house(id)?.head || 'clara']; if (!f || !f.m.visible) continue; const e = Math.hypot(f.x - you.x, f.z - you.z); if (e < bd) { bd = e; b = { id, x: f.x, y: f.y + 3.3, z: f.z }; } }
      if ((b?.id || null) !== nah) { nah = b?.id || null; knopf.hidden = !nah; if (nah) { const n = nah === 'server' ? 'KIRA' : V.people[G.house(nah)?.head || 'clara'].name.split(' ')[0]; knopf.replaceChildren(U.face(nah === 'server' ? 'kira' : G.house(nah)?.head || 'clara'), el('span', 'tx', `Mit ${n} reden`)); V.sfx.tap(); } }
      funken.forEach((f, i) => { if (f.w > 0) { f.w -= d; f.s = f.w > 0 ? 0 : .01; } else if (f.s < 1) f.s = Math.min(1, f.s + d * 2); if (f.s > .5 && Math.hypot(f.x - you.x, f.z - you.z) < 1.5 && Math.abs(f.y - you.y - 1) < 2.4) { f.w = 45; f.s = 0; G.earn(1); G.save(true); U.hud(); V.sfx.ok(); } o.position.set(f.x, f.y + (W.calm ? 0 : Math.sin(t * 2 + i) * .14), f.z); o.rotation.set(0, W.calm ? i : t * 1.6 + i, 0); o.scale.set(f.s, f.s * 1.35, f.s); o.updateMatrix(); netz.setMatrixAt(i, o.matrix); }); netz.instanceMatrix.needsUpdate = true;
    },
  };

  // Düsenstrahl aus den Schuhen: ein Vorrat aus weichen Lichtpunkten, ein Zeichenaufruf für alle Fliegenden
  V.Strahl = class {
    constructor(w, n = 150) { this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-999); this.c = new Float32Array(n * 4); this.l = new Float32Array(n); this.v = new Float32Array(n * 3); this.f = new Float32Array(n * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 4)); const m = this.netz = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.05, map: w.gt || w.glowTex(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true })); m.frustumCulled = false; m.raycast = () => { }; m.renderOrder = 95; m.visible = false; w.s.add(m); this.k = new THREE.Color(); }
    aus(x, y, z, farbe, vx, vy, vz) { const i = this.i = (this.i + 1) % this.n, j = i * 3; this.p.set([x, y, z], j); this.v.set([vx, vy, vz], j); this.k.set(farbe); this.f.set([this.k.r, this.k.g, this.k.b], j); this.l[i] = 1; this.lebt = true; }
    update(d) { if (!this.lebt) return; let da = false; for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) continue; const j = i * 3, l = this.l[i] = this.l[i] - d * 1.7; if (l <= 0) { this.p[j + 1] = -999; continue; } da = true; for (let k = 0; k < 3; k++) { this.p[j + k] += this.v[j + k] * d; this.c[i * 4 + k] = this.f[j + k] * 1.6; } this.c[i * 4 + 3] = l * l; } this.lebt = da; this.netz.visible = da; const a = this.netz.geometry.attributes; a.position.needsUpdate = a.color.needsUpdate = true; }
  };
}
