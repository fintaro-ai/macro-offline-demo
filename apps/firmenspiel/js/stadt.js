// Die Stadt über den Wolken rund um die Firma: gedrehte Glastürme auf fernen Inseln, der schwebende KIRA-Turm, Lichtringe unter den Plattformen,
// Wasserfälle, Verkehr, Nebelfetzen und ein Luftschiff. Alles in wenigen Zeichenaufrufen, die Menge folgt der Grafikstufe.
{
  const T = THREE, tau = Math.PI * 2, D = Math.PI / 180, nix = () => { };

  // Türme, Inseln und Lichtkanten in einem Netz. art: 0 Glas, 1 heller Baukörper, 2 Licht, 3 Grün
  class Bau {
    constructor() { this.p = []; this.n = []; this.u = []; this.f = []; this.i = []; this.c = new T.Color(); }
    punkt(x, y, z, nx, ny, nz, u, v, c, art) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.f.push(c.r, c.g, c.b, art); return this.p.length / 3 - 1; }
    // Turm aus einem Umriss: gedreht, verjüngt, mit hellen Rippen. umriss(w) liefert den Radius zum Winkel
    turm(x, y, z, r, h, o = {}) {
      const n = o.seg || 14, m = o.stufen || 9, dreh = o.dreh || 0, eng = o.eng ?? .82, form = o.form || (() => 1), weiss = new T.Color(o.weiss || '#f4f7fc'), glas = new T.Color('#ffffff'), licht = new T.Color(o.farbe || '#ffb54a'), prof = o.profil || (t => 1 + (eng - 1) * t);
      for (let j = 0; j < n; j++) {
        const rippe = o.rippe && j % o.rippe === 0, a0 = j / n * tau, a1 = (j + 1) / n * tau, zelle = [];
        for (let i = 0; i <= m; i++) { const t = i / m, q = dreh * t, s = r * prof(t), yy = y + h * t; for (const a of [a0, a1]) { const R = s * form(a), w = a + q, e = .02, dR = (form(a + e) - form(a - e)) / (2 * e), nx = Math.cos(w) * form(a) + Math.sin(w) * dR, nz = Math.sin(w) * form(a) - Math.cos(w) * dR, L = Math.hypot(nx, nz) || 1; zelle.push(this.punkt(x + Math.cos(w) * R, yy, z + Math.sin(w) * R, nx / L, 0, nz / L, (a === a0 ? j : j + 1) * r * tau / n, h * t, rippe ? weiss : glas, rippe ? 1 : 0)); } }
        for (let i = 0; i < m; i++) { const a = zelle[i * 2], b = zelle[i * 2 + 1], c = zelle[i * 2 + 2], d = zelle[i * 2 + 3]; this.i.push(a, c, b, b, c, d); }
      }
      this.deckel(x, y + h, z, r * prof(1), dreh, n, form, weiss, 1); if (o.krone !== false) this.reif(x, y + h + .05, z, r * prof(1) * 1.03, r * .05 + .05, licht, dreh, n, form); return this;
    }
    deckel(x, y, z, r, q, n, form, c, art, hoch = 1) { const m = this.punkt(x, y, z, 0, hoch, 0, 0, 0, c, art); let v = -1; for (let j = 0; j <= n; j++) { const a = j / n * tau, w = a + q, k = this.punkt(x + Math.cos(w) * r * form(a), y, z + Math.sin(w) * r * form(a), 0, hoch, 0, 0, 0, c, art); if (j) hoch > 0 ? this.i.push(m, k, v) : this.i.push(m, v, k); v = k; } }
    reif(x, y, z, r, d, c, q = 0, n = 24, form = () => 1) { let a = -1, b = -1; for (let j = 0; j <= n; j++) { const w = j / n * tau, R = r * form(w), u = this.punkt(x + Math.cos(w + q) * R, y - d, z + Math.sin(w + q) * R, Math.cos(w), 0, Math.sin(w), 0, 0, c, 2), o = this.punkt(x + Math.cos(w + q) * R, y + d, z + Math.sin(w + q) * R, Math.cos(w), 0, Math.sin(w), 0, 0, c, 2); if (j) this.i.push(a, b, u, u, b, o); a = u; b = o; } }
    // Drehkörper aus [Radius, Höhe, Farbe, Art]
    dreh(x, y, z, prof, n = 20) { for (let i = 0; i + 1 < prof.length; i++) { const [r0, y0, c0, art] = prof[i], [r1, y1] = prof[i + 1], c = this.c.set(c0), L = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r1 - r0) / L, nr = -(y1 - y0) / L; let a = -1, b = -1; for (let j = 0; j <= n; j++) { const w = j / n * tau, X = Math.cos(w), Z = Math.sin(w), s = y1 < y0 ? 1 : -1, u = this.punkt(x + X * r0, y + y0, z + Z * r0, X * nr * s, ny * s, Z * nr * s, 0, 0, c, art), o = this.punkt(x + X * r1, y + y1, z + Z * r1, X * nr * s, ny * s, Z * nr * s, 0, 0, c, art); if (j) this.i.push(a, u, b, b, u, o); a = u; b = o; } } return this; }
    baum(x, y, z, s) { this.dreh(x, y, z, [[0, 2.6 * s, '#7fbf62', 3], [.7 * s, 1.7 * s, '#6fb155', 3], [.55 * s, .7 * s, '#5d9c47', 3], [.08 * s, .5 * s, '#7a5b3c', 1], [.08 * s, 0, '#7a5b3c', 1]], 7); }
    netz(mat) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('farbe', new T.Float32BufferAttribute(this.f, 4)); g.setIndex(this.i); const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = false; m.raycast = nix; return m; }
  }
  const ecke = (n, k) => a => { const q = tau / n, w = ((a % q) + q) % q - q / 2; return (1 - k) + k * Math.cos(q / 2) / Math.cos(w); }, oval = k => a => k / Math.hypot(k * Math.cos(a), Math.sin(a));

  const BAU_VS = `attribute vec4 farbe; varying vec4 vF; varying vec3 vN; varying highp vec3 vP; varying highp vec2 vU;
    void main(){vF=farbe;vU=uv;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
  const BAU_FS = `${Schweben.GLSL_HIMMEL}
    varying vec4 vF; varying vec3 vN; varying highp vec3 vP; varying highp vec2 vU; uniform vec3 hLicht,hSchatten; uniform float hNah,hFern,hLeuchten,hBelichtung,uNah;
    float wurf(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){
      vec3 n=normalize(vN),v=vP-cameraPosition; float d=length(v); v/=d; float l=clamp(dot(n,hRichtung)*.5+.5,0.,1.); vec3 weiss=mix(hSchatten,hLicht,l*l*.85+.15),c;
      if(vF.a<.5){
        vec3 r=reflect(v,n); r.y=abs(r.y)*.7+.04; float s=1.-abs(dot(v,n)),fr=.3+.7*s*s*s;
        c=mix(mix(vec3(.02,.13,.30),hZenit*.5,.35),himmelFarbe(normalize(r))*1.05,fr*(.62+.38*l)); c*=.82+.3*smoothstep(-8.,34.,vP.y); c+=hGlut*pow(max(dot(reflect(v,n),hRichtung),0.),40.)*1.3;
        highp vec2 z=vU*vec2(.55,.42); vec2 f=abs(fract(z)-.5),w=fwidth(z)*1.1+.001;
        float b=mix(1.-smoothstep(.09,.09+w.y,f.y),.18,clamp(w.y*1.6-.3,0.,1.)),m=mix(1.-smoothstep(.05,.05+w.x,f.x),.1,clamp(w.x*1.6-.3,0.,1.));
        c=mix(c,weiss,max(b*.5,m*.2)); float an=step(.52,wurf(floor(z)))*(1.-max(b,m)); c+=vec3(1.,.72,.38)*mix(an,.3,clamp(w.y*1.6-.3,0.,1.))*hLeuchten*1.15;
      }else if(vF.a<1.5)c=vF.rgb*weiss*1.04;
      else if(vF.a<2.5)c=vF.rgb*(1.15+hLeuchten*.9);
      else c=vF.rgb*vF.rgb*mix(hSchatten,hLicht,l)*1.5;
      c=mix(c,himmelFarbe(normalize(vec3(v.x,max(v.y,0.),v.z))),smoothstep(hNah*uNah,hFern*.98,d)*.94);
      gl_FragColor=vec4(c*hBelichtung,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // Verkehr: jede Kapsel fliegt auf einer eigenen Bahn um die Firma, gerechnet im Eckpunkt
  const FLUG_VS = `attribute vec4 bahn; attribute vec4 art; uniform float uZeit; varying vec3 vC; varying float vE; varying highp vec3 vP;
    void main(){float a=bahn.x+uZeit*bahn.w/bahn.y,r=bahn.y+sin(a*3.+bahn.x)*art.w; vec3 m=vec3(cos(a)*r,bahn.z+sin(a*2.+bahn.x*5.)*1.6,sin(a)*r); float s=sign(bahn.w); vec3 t=vec3(-sin(a)*s,0.,cos(a)*s),q=vec3(t.z,0.,-t.x);
      vec3 p=m+(q*position.x+vec3(0.,position.y,0.)+t*position.z)*art.x; vP=p; vE=position.z; vC=mix(vec3(1.,.42,.16),vec3(1.,.97,.9),step(0.,position.z)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
  const FLUG_FS = `${Schweben.GLSL_HIMMEL} varying vec3 vC; varying float vE; varying highp vec3 vP; uniform vec3 hLicht; uniform float hNah,hFern,hLeuchten,hBelichtung;
    void main(){vec3 v=vP-cameraPosition;float d=length(v);v/=d;float e=smoothstep(.35,.8,abs(vE));vec3 c=mix(hLicht*.92,vC*(1.2+hLeuchten),e);c=mix(c,himmelFarbe(vec3(v.x,0.,v.z)),smoothstep(hNah,hFern,d)*.9);gl_FragColor=vec4(c*hBelichtung,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  const FALL_VS = `varying highp vec2 vU; varying highp vec3 vP; void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
  const FALL_FS = `varying highp vec2 vU; varying highp vec3 vP; uniform mediump sampler2D hRausch; uniform vec3 hLicht,hSchatten; uniform float uZeit,hBelichtung;
    void main(){float t=uZeit*.55,y=vU.y; float a=texture2D(hRausch,vec2(vU.x*.32,y*.10-t*.35)).b,b=texture2D(hRausch,vec2(vU.x*.85+.3,y*.16-t*.6)).b,s=a*.6+b*.55; float rand=smoothstep(0.,.22,vU.x)*smoothstep(1.,.78,vU.x),k=smoothstep(.0,.03,y)*smoothstep(1.,.35,y);
      gl_FragColor=vec4(mix(hSchatten,hLicht,smoothstep(.3,.75,s))*hBelichtung*1.06,smoothstep(.22+y*.3,.75+y*.2,s)*rand*k*.95);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  const LICHT_VS = `attribute float kraft; varying vec2 vU; varying float vK; varying vec3 vC; void main(){vU=uv;vK=kraft;vC=instanceColor;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}`;
  const LICHT_FS = `varying vec2 vU; varying float vK; varying vec3 vC; uniform float uZeit,hLeuchten,hBelichtung;
    void main(){ if(vK<.01)discard; float h=1.-vU.y,puls=.82+.18*sin(uZeit*2.4),kante=smoothstep(.93,1.,h),welle=smoothstep(.9,1.,1.-abs(fract(vU.y-uZeit*.35)-.5)*2.)*.35; float a=(pow(h,1.5)*.78+welle*h)*puls+kante; gl_FragColor=vec4(mix(vC*1.35,vec3(1.),kante*.25)*(1.+hLeuchten*.6)*hBelichtung,clamp(a,0.,1.)*vK);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  const DUNST_VS = `attribute vec4 ort; uniform float uZeit; varying vec2 vU; varying float vK; void main(){vU=uv;float w=mod(ort.x+uZeit*ort.w+90.,180.)-90.; vec3 m=vec3(w,ort.y,ort.z); vec4 e=viewMatrix*vec4(m,1.); vK=smoothstep(90.,64.,abs(w))*smoothstep(9.,30.,-e.z); e.xy+=position.xy*vec2(1.,.42)*(15.+mod(ort.x*7.3,11.)); gl_Position=projectionMatrix*e;}`;
  const DUNST_FS = `varying vec2 vU; varying float vK; uniform mediump sampler2D hRausch; uniform vec3 hLicht; uniform float uZeit,hBelichtung; void main(){vec2 p=vU*2.-1.;float r=dot(p,p),n=texture2D(hRausch,vU*.32+vec2(uZeit*.002,vK)).b; float a=smoothstep(1.,.0,r)*smoothstep(.25,.95,n+.35-r*.5)*.5*vK; if(a<.01)discard; gl_FragColor=vec4(hLicht*hBelichtung,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // Das KIRA-Logo als Bild für Turm und Luftschiff
  const logo = (dunkel, fertig) => { const s = document.getElementById('i-word'); if (!s) return; const vb = s.getAttribute('viewBox').split(/\s+/).map(Number), svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="${Math.round(1024)}" height="${Math.round(1024 * vb[3] / vb[2])}">${s.innerHTML.replace(/currentColor/g, dunkel ? '#272f3c' : '#ffffff')}</svg>`, i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * vb[3] / vb[2]); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; fertig(t, vb[3] / vb[2]); }; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); };

  V.Stadt = class {
    constructor(w, place, R) {
      const st = this.st = w.w0.stufe, H = w.himmel, g = this.g = new T.Group(), r = V.rng(11); this.w = w; this.place = place; this.R = R; w.s.add(g); this.zeit = { value: 0 };
      const u = extra => ({ ...H.u, uZeit: this.zeit, uNah: { value: .95 }, ...extra }), mat = (vs, fs, o = {}, e) => { const m = new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, fog: false, ...o }); m.uniforms = u(e); return m; };
      const M = this.mat = mat(BAU_VS, BAU_FS), nah = mat(BAU_VS, BAU_FS, {}, { uNah: { value: 1 } });
      this.skyline(r, st, M); this.turm(nah); this.ringe(); this.faelle(r, st, mat); if (st >= 2) this.verkehr(r, st, mat); if (st >= 2 && !w.calm) this.dunst(r, st, mat); this.schiff(w);
    }
    // Ferne Inseln: hinten dicht und hoch, seitlich lockerer, vorne frei, damit nichts die Firma verdeckt
    skyline(r, st, M) {
      const b = new Bau(), hell = '#f5f8fd', F = ['#ff9f0a', '#5fa3e6', '#f08fb8', '#ffb54a', '#7ad0c4'], n = st >= 3 ? 21 : st >= 2 ? 16 : 11; this.inseln = [];
      const rueck = 210 * D, seg = st >= 3 ? 14 : 12; for (let i = 0; i < n; i++) {
        const reihe = i % 3, sp = (reihe === 0 ? 1.05 : 1.35), a = rueck + ((i / (n - 1)) * 2 - 1) * sp * 1.25 + (r() - .5) * .12, d = [62, 98, 150][reihe] + r() * 16 + Math.abs(a - rueck) * 7, x = Math.sin(a) * d, z = Math.cos(a) * d, s = [.85, 1.25, 1.9][reihe] * (.85 + r() * .4), y = [-9, -6, -3][reihe] + r() * 5, q = 7 * s, f = F[i % 5]; this.inseln.push({ x, y, z, r: q, f, reihe });
        b.dreh(x, y, z, [[0, .02, '#dfe8d6', 1], [q * .82, .02, hell, 1], [q, .05, hell, 1], [q, -.5 * s, f, 2], [q * .985, -.75 * s, hell, 1], [q * .78, -2 * s, '#d5ddeb', 1], [q * .36, -4.6 * s, '#aab6cc', 1], [q * .32, -4.9 * s, f, 2], [q * .3, -5.3 * s, '#6c788f', 1], [0, -5.6 * s, '#6c788f', 1]], st >= 3 ? 24 : 16);
        const m = 3 + (r() * 3 | 0), hoch = [12, 24, 40][reihe] * (.7 + r() * .6) * (1 - Math.min(.45, Math.abs(a - rueck) * .22));
        for (let j = 0; j < m; j++) { const w = j / m * tau + r(), e = j ? q * (.42 + r() * .2) : 0, h = j ? hoch * (.28 + r() * .42) : hoch, br = q * (j ? .15 + r() * .1 : .24), k = (i + j) % 5; b.turm(x + Math.cos(w) * e, y, z + Math.sin(w) * e, br, h, { seg, stufen: st >= 3 ? 8 : 6, farbe: f, rippe: [0, 3, 4, 2, 0][k], dreh: [1.5, .5, 0, -.9, .25][k], eng: [.7, .55, .9, .75, .42][k], form: [ecke(4, .9), ecke(3, .8), oval(.6), ecke(6, 1), ecke(4, .5)][k] }); }
        if (st >= 2) for (let j = 0; j < 3; j++) { const w = r() * tau, e = q * (.66 + r() * .2); b.baum(x + Math.cos(w) * e, y, z + Math.sin(w) * e, .5 + s * .5 * r() + .3); }
      } this.fern = b.netz(M); this.fern.frustumCulled = false; this.g.add(this.fern);
    }
    // Der KIRA-Turm: vier schwebende Glasteile über dem Server, dazwischen Licht, oben das Logo
    turm(M) {
      const P = this.place.server, g = this.tg = new T.Group(); g.position.set(P.x - .8, P.y + 6.2, P.z - .8); this.g.add(g); this.teile = []; const F = ['#ff9f0a', '#7aa2f0', '#f08fb8', '#ff9f0a']; let y = 0; [[1.75, 5.2], [1.55, 4.6], [1.3, 4.1], [1, 5.4]].forEach(([r, h], i) => { const b = new Bau(), e = [1, .92, .9, .18][i]; b.turm(0, 0, 0, r, h, { seg: 24, stufen: 10, dreh: .7, eng: e, form: ecke(3, .75), rippe: 4, farbe: F[i] }); b.deckel(0, 0, 0, r, 0, 24, ecke(3, .75), new T.Color('#e8eef8'), 1, -1); b.reif(0, -.08, 0, r * 1.02, .07, new T.Color(F[i]), 0, 24, ecke(3, .75)); const m = b.netz(M); m.position.y = y; m.rotation.y = i * .7; g.add(m); this.teile.push({ m, y, i }); y += h + .75; }); this.hoch = y;
      const l = new T.Mesh(new T.CylinderGeometry(.05, .05, 34, 6), new T.MeshBasicMaterial({ color: '#ffe3b0', transparent: true, opacity: .55, depthWrite: false })); l.position.y = 20 + y * .5; l.raycast = nix; g.add(l); this.strahl = l;
      const c = this.kranz = new T.Group(); { const m = new T.Mesh(new T.TorusGeometry(3.4, .05, 5, 64, 5.4), new T.MeshBasicMaterial({ color: '#ffb54a' })); m.position.y = 10.6; m.rotation.x = Math.PI / 2 + .1; m.raycast = nix; c.add(m); } g.add(c);
      logo(true, (t, v) => { const m = this.marke = new T.Mesh(new T.PlaneGeometry(7.4, 7.4 * v), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); m.position.y = this.hoch + 2.4; m.renderOrder = 7; m.raycast = nix; g.add(m); logo(false, t2 => { this.zwei = [t, t2]; }); });
    }
    // Lichtvorhang um genau die Plattformen, die gerade etwas von dir brauchen. Alle anderen bleiben ruhig, so zeigt das Licht den Weg.
    ringe() {
      const n = 48, R = this.R + .55, p = [], u = [], x = []; for (let i = 0; i <= n; i++) { const w = i / n * tau, X = Math.cos(w) * R, Z = Math.sin(w) * R; p.push(X, 0, Z, X * 1.05, 1, Z * 1.05); u.push(i / n, 0, i / n, 1); if (i < n) { const a = i * 2; x.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(x); const m = new T.ShaderMaterial({ vertexShader: LICHT_VS, fragmentShader: LICHT_FS, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false }); m.uniforms = { ...this.w.himmel.u, uZeit: this.zeit };
      this.ids = Object.keys(this.place); this.o = new T.Object3D(); this.auf2 = {}; this.lv = new T.InstancedMesh(g, m, this.ids.length); g.setAttribute('kraft', new T.InstancedBufferAttribute(new Float32Array(this.ids.length), 1)); const c = new T.Color(); this.ids.forEach((id, i) => this.lv.setColorAt(i, c.set(this.w.farbe(id)))); this.lv.castShadow = this.lv.receiveShadow = false; this.lv.frustumCulled = false; this.lv.raycast = nix; this.lv.renderOrder = 98; this.lv.visible = false; this.g.add(this.lv);
    }
    // wer: Map von Abteilung auf Stärke 0..1 (1 = Ziel des Auftrags, .6 = jemand bittet um etwas)
    drehe(d) { const o = this.o, w = this.w.ruf || {}, a = this.lv.geometry.attributes.kraft; let da = false, neu = false; this.ids.forEach((id, i) => { const z = w[id] || 0, k0 = this.auf2[id] || 0, k = Math.abs(z - k0) < .004 ? z : k0 + (z - k0) * Math.min(1, d * 4); this.auf2[id] = k; if (k > .01) da = true; if (k === k0 && !(k > .01 && !this.lv.visible)) return; neu = true; const p = this.place[id]; o.position.set(p.x, p.y - .55, p.z); o.scale.set(1, .4 + 3 * k, 1); o.updateMatrix(); this.lv.setMatrixAt(i, o.matrix); a.array[i] = k; }); this.lv.visible = da; if (neu) { this.lv.instanceMatrix.needsUpdate = true; a.needsUpdate = true; } }
    faelle(r, st, mat) { // Wasser stürzt vom Garten und von einigen Inseln in die Wolken
      const p = [], uv = [], idx = [], G = this.place.garten, band = (x, y, z, a, b, h, vor) => { const n = 10, tx = Math.cos(a), tz = -Math.sin(a), nx = Math.sin(a), nz = Math.cos(a), o = p.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, s = Math.min(1, t * 6), yy = y - h * t * t * .55 - h * t * .45, f = vor * Math.sqrt(t), br = b * (1 + t * .55); for (const q of [-.5, .5]) { p.push(x + tx * q * br + nx * f, yy, z + tz * q * br + nz * f); uv.push(q + .5, t); } void s; } for (let i = 0; i < n; i++) { const a = o + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } };
      const am = (P, R, a, b, h) => band(P.x + Math.sin(a) * R, P.y + .1, P.z + Math.cos(a) * R, a, b, h, 1.6); am(G, this.R * .95, 75 * D, 3.2, 17); am(G, this.R * .95, -15 * D, 3.2, 17); this.inseln.filter(i => i.reihe < 2).filter((_, i) => i % (st >= 3 ? 2 : 3) === 0).forEach(i => { const a = Math.atan2(-i.x, -i.z) + (r() - .5) * .9; band(i.x + Math.sin(a) * i.r, i.y, i.z + Math.cos(a) * i.r, a, i.r * .42, 13 + i.y * .6, 2.5); });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = new T.Mesh(g, mat(FALL_VS, FALL_FS, { transparent: true, depthWrite: false, side: T.DoubleSide })); m.frustumCulled = false; m.renderOrder = 96; m.raycast = nix; this.g.add(m);
    }
    verkehr(r, st, mat) {
      const n = st >= 3 ? 72 : 40, k = new T.CapsuleGeometry(.075, 1.7, 2, 5).rotateX(Math.PI / 2), g = k, a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const s = 2 + i % 4, ring = [44, 47, 74, 78, 118, 124][s]; a.set([r() * tau, ring + r() * 1.2, [9, 10.5, 2, 3.6, 15, 17][s] + r() * .5, (s % 2 ? -1 : 1) * (7 + r() * 4)], i * 4); b.set([[.75, .75, 1, 1, 1.5, 1.5][s] * (.8 + r() * .5), 0, 0, 2.5], i * 4); }
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.9, p.getY(i), p.getZ(i)); g.setAttribute('bahn', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('art', new T.InstancedBufferAttribute(b, 4)); const m = new T.InstancedMesh(g, mat(FLUG_VS, FLUG_FS), n); m.frustumCulled = false; m.raycast = nix; this.g.add(m); this.flug = m;
    }
    dunst(r, st, mat) { // Nebelfetzen ziehen zwischen den Plattformen durch, das macht die Höhe spürbar
      const n = st >= 3 ? 26 : 14, g = new T.PlaneGeometry(1, 1), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([r() * 180, -15 + r() * 8.5, -52 + i / n * 96, 1 + r() * 1.3], i * 4); g.setAttribute('ort', new T.InstancedBufferAttribute(a, 4)); const m = new T.InstancedMesh(g, mat(DUNST_VS, DUNST_FS, { transparent: true, depthWrite: false }), n); m.frustumCulled = false; m.renderOrder = 97; m.raycast = nix; this.g.add(m);
    }
    schiff(w) {
      const k = new V.Kit(3), g = new V.Kit(4), G = this.zep = new T.Group(); k.smooth(new T.SphereGeometry(1, 28, 18), '#fbfcff', 0, 0, 0, 0, 0, 0, 2.1, 2.1, 6.4).smooth(new T.SphereGeometry(1, 14, 10), '#2c3748', 0, -2.15, .8, 0, 0, 0, .62, .5, 1.7); for (const [x, y, q] of [[0, 1.2, 0], [0, -1.2, 0], [1.2, 0, 1], [-1.2, 0, 1]]) k.box(q ? 1.9 : .14, q ? .14 : 1.9, 1.5, '#ff9f0a', x, y - (q ? .07 : .95), -5.2); g.torus(2.13, .05, '#ffb54a', 0, 0, .6, 0, 0, 40); G.add(new T.Mesh(w.roh(k), w.mat), g.mesh(w.glowMat)); G.children.forEach(m => { m.castShadow = m.receiveShadow = false; m.raycast = nix; }); this.g.add(G);
      logo(true, (t, v) => { for (const s of [-1, 1]) { const p = new T.PlaneGeometry(4.8, 4.8 * v, 12, 6), q = p.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i); q.setZ(i, 2.1 * Math.sqrt(Math.max(0, 1 - x * x / 41 - y * y / 4.41)) + .04); } const m = new T.Mesh(p, new T.MeshBasicMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.y = s * Math.PI / 2; m.raycast = nix; G.add(m); } });
    }
    update(d, t, frei) { // frei: Überblick oder Titel, dann steht der Turm; bei einem Raum davor oder dahinter weicht er aus
      this.zeit.value = t; const w = this.w, z = frei ? 1 : 0; this.auf = (this.auf ?? 1) + (z - (this.auf ?? 1)) * Math.min(1, d * 7); const a = this.auf; this.tg.visible = a > .2; if (this.tg.visible) { this.tg.scale.set(.2 + .8 * a, a, .2 + .8 * a); for (const e of this.teile) { e.m.rotation.y = e.i * .7 + t * (e.i % 2 ? -.12 : .12); e.m.position.y = e.y + Math.sin(t * .7 + e.i * 1.3) * .16; } this.kranz.children.forEach((m, i) => { m.rotation.z = t * .3; }); if (this.marke) { this.marke.rotation.y = w.cur.yaw; this.marke.position.y = this.hoch + 2.4 + Math.sin(t * .8) * .2; const pr = w.project(this.tg.position.x, this.tg.position.y + this.marke.position.y * a, this.tg.position.z); this.marke.visible = pr.on && pr.y > 74; const q = this.zwei?.[(w.tag ?? 1) < .5 ? 1 : 0]; if (q && this.marke.material.map !== q) this.marke.material.map = q; } this.strahl.material.opacity = .3 + (1 - (w.tag ?? 1)) * .4; }
      this.drehe(w.calm ? 1 : d); const s = t * .035 + 3.4, R = 52; this.zep.position.set(Math.sin(s) * R, 13 + Math.sin(t * .3) * .8, Math.cos(s) * R); this.zep.rotation.y = s + Math.PI / 2;
    }
  };
}
