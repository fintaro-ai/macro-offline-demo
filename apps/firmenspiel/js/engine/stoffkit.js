// Erweitert V.Kit (nach js/build.js laden): gefaste Kästen, glatte Zylinder, Stoff je Farbe, Teileliste für Lichthöfe.
// Alle Bauanleitungen (V.houseKits, V.human, V.robot ...) bleiben unverändert und bekommen das bessere Aussehen geschenkt.
{
  const P = V.Kit.prototype, UP = 1e-9;
  // Stoff je Farbe: [Rauheit 0..1, Metall 0..1]. Unbekannte Farben sind matter Lack.
  V.stoffe = { '#aab4ba': [.3, .9], '#39444d': [.42, .35], '#1d242a': [.3, 0], '#ffc940': [.32, .55], '#f6f5f1': [.34, 0], '#ffffff': [.34, 0], '#ece6da': [.45, 0], '#dcb98a': [.42, 0], '#c79a63': [.46, 0], '#55626c': [.4, .3],
    '#5b4636': [.6, 0], '#fffdf6': [.85, 0], '#cdb48d': [.9, 0], '#6a4a33': [.95, 0], '#5f9e4a': [.55, 0], '#4a8a3e': [.55, 0], '#12262f': [.25, 0], '#141b21': [.18, .2] };
  V.stoffStandard = [.5, 0];

  // Kasten mit gefasten Kanten: nur 24 Ecken wie ein normaler Kasten, aber 44 Dreiecke. Jede Ecke trägt die Normale ihrer Seite,
  // dadurch läuft das Licht über die Fase weich um die Kante. Das wirkt gerundet und braucht keinen Shader.
  const VX = [], IX = []; {
    const id = (x, y, z, a) => ((x > 0) * 4 + (y > 0) * 2 + (z > 0)) * 3 + a, s = [-1, 1]; for (const x of s) for (const y of s) for (const z of s) for (let a = 0; a < 3; a++) VX.push([x, y, z, a]);
    const tri = (a, b, c) => { const p = [a, b, c].map(i => { const v = VX[i], q = [v[0] * .8, v[1] * .8, v[2] * .8]; q[v[3]] = v[v[3]]; return q; }), u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; n[0] * p[0][0] + n[1] * p[0][1] + n[2] * p[0][2] > 0 ? IX.push(a, b, c) : IX.push(a, c, b); };
    const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    for (const k of s) { quad(id(k, -1, -1, 0), id(k, 1, -1, 0), id(k, 1, 1, 0), id(k, -1, 1, 0)); quad(id(-1, k, -1, 1), id(1, k, -1, 1), id(1, k, 1, 1), id(-1, k, 1, 1)); quad(id(-1, -1, k, 2), id(1, -1, k, 2), id(1, 1, k, 2), id(-1, 1, k, 2)); }
    for (const p of s) for (const q of s) { quad(id(p, q, -1, 0), id(p, q, 1, 0), id(p, q, 1, 1), id(p, q, -1, 1)); quad(id(p, -1, q, 0), id(p, 1, q, 0), id(p, 1, q, 2), id(p, -1, q, 2)); quad(id(-1, p, q, 1), id(1, p, q, 1), id(1, p, q, 2), id(-1, p, q, 2)); }
    for (const x of s) for (const y of s) for (const z of s) tri(id(x, y, z, 0), id(x, y, z, 1), id(x, y, z, 2));
  }
  V.fase = .035; // größte Fase in Metern; 0 schaltet sie ab
  const tmp = new THREE.Vector3(), glatt = g => { const t = g.type, q = g.parameters || {}; return t === 'TorusGeometry' || t === 'TubeGeometry' || t === 'LatheGeometry' || t === 'CylinderGeometry' && (q.radialSegments || 0) >= 8; };
  const push = (k, m, w, h, d, b) => { // Kasten mit Maßen w,h,d und Fase b, danach nur drehen und schieben
    const H = [w / 2, h / 2, d / 2], pt = [], no = [], e = m.elements;
    for (const [x, y, z, a] of VX) { const s = [x, y, z], v = s.map((q, i) => q * (H[i] - (i === a ? 0 : b))); tmp.set(...v).applyMatrix4(m); pt.push([tmp.x, tmp.y, tmp.z]); no.push([e[a * 4] * s[a], e[a * 4 + 1] * s[a], e[a * 4 + 2] * s[a]]); }
    for (const i of IX) { k.pos.push(...pt[i]); k.nor.push(...no[i]); }
  };
  const put = (k, geo, color, x, y, z, rx, ry, rz, sx, sy, sz, jit, weich) => {
    const o = k.o, n0 = k.pos.length / 3, min = Math.min(sx, sy, sz), b = geo === V.Kit.B && V.fase && min >= .045 ? Math.min(V.fase, min * .22) : 0; o.position.set(x, y, z); o.rotation.set(rx, ry, rz); b ? o.scale.set(1, 1, 1) : o.scale.set(sx, sy, sz); o.updateMatrix();
    k.c.set(color); if (jit) k.c.multiplyScalar(1 + (k.r() - .5) * 2 * jit);
    if (b) push(k, o.matrix, sx, sy, sz, b);
    else { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(o.matrix); if (!weich && !glatt(geo)) { g.deleteAttribute('normal'); g.computeVertexNormals(); } const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) { k.pos.push(p[i]); k.nor.push(n[i]); } g.dispose(); }
    const n1 = k.pos.length / 3, s = V.stoffe[color] || V.stoffStandard, st = k.stoff ||= []; for (let i = n0; i < n1; i++) { k.col.push(k.c.r, k.c.g, k.c.b); st.push(s[0], s[1]); } (k.teile ||= []).push([n0, n1]); return k;
  };
  P.add = function (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, jit = .03) { return put(this, geo, color, x, y, z, rx, ry, rz, sx, sy, sz, jit || UP, false); };
  P.smooth = function (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { return put(this, geo, color, x, y, z, rx, ry, rz, sx, sy, sz, 0, true); };

  // Lichthof ohne Nachbearbeitung: ein Zeichenaufruf mit einem weichen Schein je Leuchtteil aus einem glow-Kit.
  // Ersatz für Bloom auf Stufe 1, addiert wird in Anzeigewerten: kraft .12 bei Tag, .35 bei Nacht.
  V.halo = (kit, { weite = .4, kraft = .3, min = .05 } = {}) => {
    const T = THREE, L = [], c = new T.Color(); for (const [a, b] of kit.teile || []) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = a; i < b; i++) for (let j = 0; j < 3; j++) { const v = kit.pos[i * 3 + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; } const h = hi.map((v, j) => (v - lo[j]) / 2); const o = [...h].sort((p, q) => q - p); if (o[0] < min || o[1] > .45) continue; /* große Flächen und Bildschirme bekommen keinen Hof */ L.push([lo.map((v, j) => v + h[j]), h, kit.col.slice(a * 3, a * 3 + 3)]); }
    if (!L.length) return null; const g = new T.PlaneGeometry(2, 2), m = new T.InstancedMesh(g, V.haloMat ||= new T.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending, uniforms: { uKraft: { value: 1 } },
      vertexShader: `attribute vec3 halb;attribute vec3 farbe;attribute vec2 art;varying vec2 q;varying vec2 e;varying vec3 f;varying float w;uniform float uKraft;
        void main(){vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);mat3 m=mat3(modelMatrix);
        e=vec2(dot(abs(r*m),halb),dot(abs(u*m),halb));w=art.x*(.6+min(1.,length(halb)));vec2 s=e+w;q=position.xy*s;f=farbe*art.y*uKraft;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=q;p.z+=length(halb)*.6+.05;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying mediump vec2 q;varying mediump vec2 e;varying mediump vec3 f;varying mediump float w;void main(){mediump vec2 d=max(abs(q)-e*.8,0.);mediump float a=clamp(1.-length(d)/w,0.,1.);gl_FragColor=vec4(f*a*a*a,1.);}` }), L.length), M = new T.Matrix4(), A = [[], [], []];
    L.forEach(([p, h, col], i) => { m.setMatrixAt(i, M.makeTranslation(p[0], p[1], p[2])); A[0].push(...h); A[1].push(...col.map(Math.sqrt)); A[2].push(weite, kraft); }); g.setAttribute('halb', new T.InstancedBufferAttribute(new Float32Array(A[0]), 3)); g.setAttribute('farbe', new T.InstancedBufferAttribute(new Float32Array(A[1]), 3)); g.setAttribute('art', new T.InstancedBufferAttribute(new Float32Array(A[2]), 2)); m.frustumCulled = false; m.renderOrder = 2; return m;
  };
}
