// V.drei: die gemeinsame kleine 3D-Bühne für alle 3D-Stile. Beschreibung und Beispiele stehen in DREI-D.md, eine Probeseite in tools/pruefen/drei.html.
// Zweck: Wer wissen will, wer gerade woran sitzt, sieht es an Haltung, Licht und Bildschirm schneller als in einer Liste, und kommt mit zwei Tipps an die Arbeit heran.
// Grundsätze: höchstens ein Grafikkontext, gezeichnet wird nur, wenn sich etwas ändert, alles wird wieder freigegeben, Farben kommen aus V.thema.
//
//   const b = V.drei.auf(host, { stil: 'weich', licht: 'tag', kamera: { art: 'schraeg', ziel: [0, 0, 0], weit: 22 } });
//   b.netz(V.drei.form.kasten(8, .4, 6, .1), b.stoff({ farbe: '#e8e4da' }), [{ p: [0, -.2, 0] }]);
//   b.platz('luma', { x: 0, z: 0, r: .6 });      // Schreibtisch, Stuhl, Bildschirm mit laufender Arbeit und die Figur dazu
//   b.zu();
{
  const T = window.THREE, { sin, cos, tan, abs, min, max, sqrt, exp, PI, round, hypot } = Math, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const klemm = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, misch = (a, b, t) => a + (b - a) * t, dreh = (a, b) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; }, uhr = () => performance.now();
  const ruhig = matchMedia('(prefers-reduced-motion:reduce)'), GELB = '#ffae00', GRUEN = '#2fa866', NR = { weich: 1, comic: 2, klotz: 3, knete: 4, glas: 5 }, Q = () => V.Quality || {};
  // Größe des Kopfes je Stil: aus der Ferne muss man Gesichter noch erkennen. feld: Öffnungswinkel, fps: 12 Bilder wie im Trickfilm, linie: Tusche in Bildpunkten
  const STIL = { weich: { kopf: 1.24, fase: .05 }, comic: { kopf: 1.34, fase: .02, linie: 2.4 }, klotz: { kopf: 1.12, fase: .035 }, knete: { kopf: 1.3, fase: .08, fps: 12 }, glas: { kopf: 1.16, fase: .04 } };

  /* ---------- 1. Farben aus V.thema, hell und dunkel ---------- */
  let pinsel; const probe = css => { pinsel ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 1; return c.getContext('2d', { willReadFrequently: true }); })(); pinsel.clearRect(0, 0, 1, 1); pinsel.fillStyle = '#888'; pinsel.fillStyle = css; pinsel.fillRect(0, 0, 1, 1); const d = pinsel.getImageData(0, 0, 1, 1).data; return '#' + [d[0], d[1], d[2]].map(x => x.toString(16).padStart(2, '0')).join(''); };
  const farben = host => {
    const s = el('i'); s.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'; (host || document.body).append(s); const l = v => { s.style.color = `var(--${v})`; return probe(getComputedStyle(s).color); };
    const f = { grund: l('page'), flaeche: l('panel'), papier: l('paper'), schrift: l('ink'), leise: l('mute'), linie: l('line'), taste: l('key'), akzent: l('gold'), gelb: GELB, gruen: GRUEN }; s.remove(); const c = parseInt(f.grund.slice(1), 16); f.dunkel = ((c >> 16) * .3 + (c >> 8 & 255) * .59 + (c & 255) * .11) < 92; f.thema = document.documentElement.dataset.thema || 'macro'; return f;
  };
  const F = (a, b, t) => { const c = new T.Color(a); return b === undefined ? c : c.lerp(new T.Color(b), t); };

  // Vier Lichtstimmungen, je hell und dunkel: Richtung der Sonne, Sonne, Himmel, Boden, Rand, Hintergrund oben, unten
  const LICHT = {
    tag: [{ d: [.5, .86, .42], s: '#fff4e2', sk: .74, h: '#dfeaff', hk: .5, b: '#c9b9a8', bk: .3, r: '#ffffff', o: '#b9d4f4', u: '#eef3f8' }, { d: [.42, .8, .5], s: '#b9ccff', sk: .5, h: '#7d92d8', hk: .4, b: '#3f3a5c', bk: .34, r: '#9db8ff', o: '#0d1430', u: '#26315a' }],
    warm: [{ d: [-.62, .6, .5], s: '#ffd9a8', sk: .86, h: '#ffe9d6', hk: .42, b: '#c79a84', bk: .32, r: '#ffe3bd', o: '#f6c9a0', u: '#fdeedd' }, { d: [-.55, .55, .6], s: '#ffb56b', sk: .62, h: '#8a7fc0', hk: .34, b: '#5a3b3a', bk: .36, r: '#ffc58a', o: '#1b1430', u: '#4a2c3c' }],
    nacht: [{ d: [.35, .8, .5], s: '#c5d4ff', sk: .52, h: '#8da2e6', hk: .42, b: '#4a4470', bk: .36, r: '#b8ccff', o: '#101a3a', u: '#34406e' }, { d: [.35, .8, .5], s: '#b4c6ff', sk: .5, h: '#7d92d8', hk: .38, b: '#3a3560', bk: .34, r: '#a9c0ff', o: '#0a1024', u: '#222c52' }],
    studio: [{ d: [.35, .9, .55], s: '#ffffff', sk: .7, h: '#f4f6fa', hk: .52, b: '#cfcac4', bk: .34, r: '#ffffff', o: '', u: '' }, { d: [.35, .9, .55], s: '#ffffff', sk: .56, h: '#aab4cc', hk: .36, b: '#4a4a55', bk: .34, r: '#dfe8ff', o: '', u: '' }],
  };

  /* ---------- 2. Licht je Stil: eine Funktion für alle festen Dinge und für die Figuren ---------- */
  const GL = `
  uniform mediump vec3 dL,dLc,dHi,dBo,dRand,dTinte; uniform mediump vec4 dW; // dW: Schattenton, Raster in Bildpunkten, Kraft des Musters, frei
  #if STIL == 4
    uniform sampler2D dKnete; mediump vec3 dNo;
  #endif
  mediump vec3 dStudio(mediump vec3 d,mediump float r){ mediump float w=.06+r*.7; mediump vec3 c=mix(dBo,dHi,smoothstep(-w,w,d.y)); c+=dLc*smoothstep(.8-w*.6,.92+w*.2,dot(d,dL))*(1.5/(1.+r*4.)); mediump float l=max(0.,1.-abs(d.y-.45)/(.09+w*.5))*max(0.,1.-abs(d.x*.8-d.z*.6)/(.6+w)); return c+dRand*(l*.7/(1.+r*4.)); }
  mediump vec3 dSchulter(mediump vec3 c){ mediump vec3 k=max(c-.72,0.); return min(c,.72)+.28*(1.-exp(-k/.28)); } // helle Stellen laufen weich aus statt abzureißen
  // a: Farbe, n: Richtung der Fläche, v: zum Auge, s: Schatten, m: rau, Glanz, frei, o: Ort für Muster
  mediump vec3 dLicht(mediump vec3 a,mediump vec3 n,mediump vec3 v,mediump float s,mediump vec3 m,highp vec3 o){
    #if STIL == 4 // Fingerspuren: ein kleines Rauschbild, von der Seite gelesen, auf die die Fläche am meisten zeigt
      { mediump vec3 q=abs(dNo); highp vec2 u=q.y>q.x&&q.y>q.z?o.xz:q.x>q.z?o.zy:o.xy; mediump vec2 g=(texture2D(dKnete,u*.55).xy-.5)*1.1+(texture2D(dKnete,u*2.3+.37).xy-.5)*.55; g*=dW.z; mediump vec3 k=vec3(g.x,g.y,g.x*.6-g.y*.6); n=normalize(n+k-n*dot(k,n)); }
    #endif
    mediump float nl=dot(n,dL),h=n.y*.5+.5,nv=clamp(dot(n,v),0.,1.),r=1.-nv,g; mediump vec3 c,u=mix(dBo,dHi,h*h*(3.-2.*h)),hv=normalize(dL+v); mediump float nh=max(dot(n,hv),0.);
    #if STIL == 1 // weich: Licht läuft um die Kanten, Rand hebt sich ab
      g=clamp(nl*.74+.26,0.,1.); g*=mix(1.,s,smoothstep(-.1,.15,nl)); c=a*(dLc*g+u); c+=(a*.6+.08)*dRand*(r*r*r*(.25+.75*h)*.55); c+=dLc*(pow(nh,mix(70.,8.,m.x))*m.y*.5*s);
    #elif STIL == 2 // comic: drei Töne, im Schatten ein Punktraster wie im Druck
      g=nl>0.?nl*s:nl; mediump float e=max(fwidth(g),.012),x=smoothstep(.16-e,.16+e,g),y=smoothstep(-.34-e,-.34+e,g); mediump vec3 hell=a*(dLc*.82+u*.92),mitte=a*mix(dTinte,vec3(1.),.36)*(dLc*.46+u*.86); c=mix(mitte*mix(dTinte,vec3(1.),.55),mitte,y); c=mix(c,hell,x);
      { highp vec2 q=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/dW.y; mediump float d=length(fract(q)-.5),t=.36*(1.-x)*(1.-.35*y); c*=1.-.16*dW.z*smoothstep(t+.07,t-.07,d)*(1.-x); }
      c+=dLc*(smoothstep(.5-.02,.5+.02,pow(nh,mix(90.,14.,m.x)))*m.y*.7*s); c=mix(c,c*1.12+dRand*.1,smoothstep(.62,.66,r)*x);
    #elif STIL == 3 // klotz: glattes Material, klare Flächen, Spiegelbild eines Studios
      c=a*(dLc*(max(nl,0.)*s*1.12)+u*.95); mediump float f=.045+.95*r*r*r*r*r; c+=dStudio(reflect(-v,n),m.x)*(f*(.35+m.y)); highp float gg=m.x*m.x+.03,d=nh*nh*(gg*gg-1.)+1.; c+=dLc*(min(6.,gg*gg/(d*d))*.05*(.4+m.y)*s*step(0.,nl));
    #elif STIL == 4 // knete: Licht dringt etwas ein, matter Glanz
      g=clamp(nl*.8+.2,0.,1.)*mix(1.,s,smoothstep(-.1,.15,nl)); c=a*(dLc*g*1.06+u*.98); mediump float k=1.-abs(nl*1.8-.1); c+=a*a*vec3(.34,.1,.04)*max(k,0.)*.5*dLc; c+=dLc*(pow(nh,14.)*(.07+m.y*.16)*s); c+=a*dRand*(r*r*.16);
    #else // glas: innen Licht, an den Kanten hell
      g=clamp(nl*.6+.4,0.,1.)*mix(1.,s,.7); mediump float f=.05+.95*r*r*r*r; { mediump vec3 innen=dStudio(refract(-v,n,.72),.5); c=a*(dLc*g*.68+u*.76)+(a*.85+.1)*innen*.62; } c+=dStudio(reflect(-v,n),m.x*.35)*f*(.8+m.y)+(a*.6+dRand*.4)*(r*r*r*.8); c+=dLc*(smoothstep(.985,.997,nh)*.55*s);
    #endif
    return c; }`;
  const BEULE = p => `{ highp vec3 q=${p}.xyz; ${p}.xyz+=dBeule*vec3(sin(q.y*3.1+q.z*2.3)+sin(q.z*5.3+1.),sin(q.x*2.7+q.z*3.3)*.6,sin(q.x*3.7+q.y*2.9)+sin(q.y*4.9+2.)); }`;
  const ECKE = `
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  varying mediump vec3 vN,vF; varying highp vec3 vP,vO;
  #if STIL == 4
    varying mediump vec3 vNo; uniform highp float dBeule;
  #endif
  void main(){
    vec3 objectNormal=normal;
    #include <defaultnormal_vertex>
    vec4 worldPosition=vec4(position,1.); vO=position;
    #ifdef USE_INSTANCING
      worldPosition=instanceMatrix*worldPosition; vO=vO+vec3(instanceMatrix[3])*.37;
    #endif
    worldPosition=modelMatrix*worldPosition;
    #if STIL == 4 // von Hand geformt: alles ist ein klein wenig krumm
      ${BEULE('worldPosition')}
    #endif
    vec4 mvPosition=viewMatrix*worldPosition; gl_Position=projectionMatrix*mvPosition;
    #include <shadowmap_vertex>
    #include <fog_vertex>
    vN=transformNormalByInverseViewMatrix(transformedNormal,viewMatrix); vP=worldPosition.xyz; vF=vec3(1.);
    #if STIL == 4
      vNo=normal;
    #endif
    #ifdef USE_COLOR
      vF=color;
    #endif
    #ifdef USE_INSTANCING_COLOR
      #ifdef EINFARB
        vF*=instanceColor;
      #else
        vF=mix(vF,instanceColor,step(.95,min(vF.r,min(vF.g,vF.b)))); // Ecken in reinem Weiß nehmen die Farbe des Stücks an
      #endif
    #endif
  }`;
  const PIXEL = `
  #include <common>
  #include <packing>
  #include <fog_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  uniform vec3 diffuse; uniform float opacity; uniform mediump vec4 mA; varying mediump vec3 vN,vF; varying highp vec3 vP,vO;
  ${GL}
  #if STIL == 4
    varying mediump vec3 vNo;
  #endif
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
    mediump float dSchatten(){ vec3 q=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w; q.z+=directionalLightShadows[0].shadowBias; if(!receiveShadow||q.z>1.||q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;
      #if STIL == 2
        return smoothstep(.35,.65,texture(directionalShadowMap[0],q));
      #else
        vec2 r=directionalLightShadows[0].shadowRadius/directionalLightShadows[0].shadowMapSize; highp vec3 w=vec3(r,0.); return (texture(directionalShadowMap[0],q+vec3(w.x,w.y,0.))+texture(directionalShadowMap[0],q+vec3(-w.x,w.y,0.))+texture(directionalShadowMap[0],q+vec3(w.x,-w.y,0.))+texture(directionalShadowMap[0],q-vec3(w.x,w.y,0.)))*.25;
      #endif
    }
  #else
    mediump float dSchatten(){return 1.;}
  #endif
  void main(){
    mediump vec3 n=normalize(vN),v=normalize(cameraPosition-vP);
    #ifdef DOUBLE_SIDED
      n*=gl_FrontFacing?1.:-1.;
    #endif
    #if STIL == 4
      dNo=vNo;
    #endif
    mediump vec3 a=vF*diffuse,c=dLicht(a,n,v,mix(1.,dSchatten(),dW.x),mA.xyz,vO); c=mix(c,a*1.25,mA.w); mediump float al=opacity;
    #ifdef KLAR
      mediump float r=1.-clamp(dot(n,v),0.,1.); al=clamp(opacity+r*r*r*.7,0.,1.);
    #endif
    gl_FragColor=vec4(dSchulter(c),al);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

  // Rauschbild für Knete: Steigung einer hügeligen Fläche mit Rillen wie von Fingern, einmal gerechnet, kachelt
  let kneteBild; const kneteTex = () => { if (!kneteBild) { const n = 128, H = new Float32Array(n * n), r = V.rng(11), P = Array.from({ length: 26 }, () => [r() * n, r() * n, 7 + r() * 15, r() * PI, r()]); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let h = 0; for (const [px, py, s, w, a] of P) { let dx = abs(x - px), dy = abs(y - py); const sx = (x - px + 1.5 * n) % n - n / 2, sy = (y - py + 1.5 * n) % n - n / 2; dx = min(dx, n - dx); dy = min(dy, n - dy); const q = (dx * dx + dy * dy) / (s * s); if (q < 6) { const e = exp(-q); h += e * (a > .5 ? .9 : -.8); if (a > .6) h += e * .1 * sin(hypot(sx + cos(w) * s * 1.7, sy + sin(w) * s * 1.7) * 1.7); } } H[y * n + x] = h + (r() - .5) * .05; }
      const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, g = (a, b) => H[(b + n) % n * n + (a + n) % n]; d[i] = klemm(128 + (g(x - 1, y) - g(x + 1, y)) * 210, 0, 255); d[i + 1] = klemm(128 + (g(x, y - 1) - g(x, y + 1)) * 210, 0, 255); d[i + 2] = 128; d[i + 3] = 255; } kneteBild = [d, n]; }
    const t = new T.Texture({ data: kneteBild[0], width: kneteBild[1], height: kneteBild[1] }); t.isDataTexture = true; t.flipY = false; t.wrapS = t.wrapT = 1000; t.magFilter = 1006; t.minFilter = 1008; t.generateMipmaps = true; t.needsUpdate = true; return t; };

  /* ---------- 3. Formen und Möbel. Maße in Metern, Boden bei 0, Vorderseite zeigt nach +z ---------- */
  // Kanten für die Tuschelinie: gemittelte Richtung je Punkt, sonst reißt die Linie an Ecken auf
  const naht = g => { if (g.attributes.aus) return g; const p = g.attributes.position, n = g.attributes.normal, m = new Map(), a = new Float32Array(p.count * 3), k = i => `${round(p.getX(i) * 500)},${round(p.getY(i) * 500)},${round(p.getZ(i) * 500)}`; for (let i = 0; i < p.count; i++) { const s = k(i), q = m.get(s) || [0, 0, 0]; q[0] += n.getX(i); q[1] += n.getY(i); q[2] += n.getZ(i); m.set(s, q); } for (let i = 0; i < p.count; i++) { const q = m.get(k(i)), l = hypot(...q) || 1; a[i * 3] = q[0] / l; a[i * 3 + 1] = q[1] / l; a[i * 3 + 2] = q[2] / l; } g.setAttribute('aus', new T.BufferAttribute(a, 3)); return g; };
  const ausKit = k => { const g = new T.BufferGeometry(); for (const [n, a] of [['position', k.pos], ['normal', k.nor], ['color', k.col]]) g.setAttribute(n, new T.Float32BufferAttribute(a, 3)); return g; };
  const HOLZ = '#d9b184', HOLZ2 = '#b98a5a', HELL = '#f3f0ea', GRAU = '#8d97a6', DUNKEL = '#2b3240', LAUB = '#5f9e4a', LAUB2 = '#7db55f', TOPF = '#c9714a', KLEID = '#ffffff';
  // KLEID (reines Weiß) nimmt die Farbe des einzelnen Stücks an: liste: [{ p, c: '#d08a12' }]
  const form = {
    // Kasten mit runden Kanten. r: Rundung, n: Feinheit 1 bis 3 (108, 300, 588 Dreiecke), r 0 = 12 Dreiecke. Unterkante liegt bei y 0, mitte: true zentriert
    kasten(w, h, d, r = .06, n = 1, mitte) {
      if (!r) { const g = new T.BoxGeometry(w, h, d); return mitte ? g : g.translate(0, h / 2, 0); } const s = n * 2 + 1, g = new T.BoxGeometry(1, 1, 1, s, s, s), p = g.attributes.position, m = g.attributes.normal, H = [w / 2, h / 2, d / 2]; r = min(r, ...H);
      for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], q = v.map((x, j) => { const k = round((x + .5) * s), u = k <= n ? 0 : 1; return [(u ? 1 : -1) * (H[j] - r), k <= n ? k / n - 1 : (k - n - 1) / n]; }), a = [0, 1, 2].map(j => q[j][1]), l = hypot(...a.map(x => tan(x * PI / 4))) || 1, e = a.map(x => tan(x * PI / 4) / l); p.setXYZ(i, ...e.map((x, j) => q[j][0] + x * r)); m.setXYZ(i, ...e); }
      g.deleteAttribute('uv'); return mitte ? g : g.translate(0, h / 2, 0); },
    // Fünf Ecken und mehr: liegende Scheibe mit abgeschrägtem Rand
    scheibe(r, h = .2, n = 32, fase = .05) { const f = min(fase, h * .45); return new T.LatheGeometry([[0, 0], [r - f, 0], [r, f], [r, h - f], [r - f, h], [0, h]].map(q => new T.Vector2(...q)), n); },
    rohr(r1, r2, h, n = 16) { return new T.CylinderGeometry(r1, r2, h, n).translate(0, h / 2, 0); }, kugel(r, n = 16) { return new T.SphereGeometry(r, n, round(n * .7)); }, ebene(w, d) { return new T.PlaneGeometry(w, d).rotateX(-PI / 2); },
    // Klotz mit eckigen Steckern obenauf, nx mal nz Felder zu je .5 m
    klotz(nx = 2, nz = 1, h = .5, f = .5) { const k = new V.Kit(1); mitFase(.03, () => { k.add(V.Kit.B, KLEID, 0, h / 2, 0, 0, 0, 0, nx * f - .02, h, nz * f - .02, 0); for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) k.add(V.Kit.B, KLEID, (x - (nx - 1) / 2) * f, h + f * .09, (z - (nz - 1) / 2) * f, 0, 0, 0, f * .52, f * .18, f * .52, 0); }); return ausKit(k); },
    // Beliebige Teile zu einem Stück: form.bau(k => k.box(w, h, d, farbe, x, y, z, ry).cyl(r1, r2, h, farbe, x, y, z)) mit V.Kit aus js/build.js
    bau(f, fase = .04) { const k = new V.Kit(1); mitFase(fase, () => f(k)); return ausKit(k); }, naht,
  };
  const mitFase = (x, f) => { const a = V.fase; V.fase = x; try { f(); } finally { V.fase = a; } };
  const laub = (k, r, c, x, y, z, n) => k.smooth(new T.IcosahedronGeometry(r, n), c, x, y, z, 0, x * 9, 0, 1, 1.15, 1);
  // Jedes Möbel: Funktion (k: V.Kit, stil). Eigene lassen sich dazuschreiben: V.drei.moebel.theke = k => k.box(…)
  const moebel = {
    tisch: k => k.box(1.5, .06, .75, HOLZ, 0, .7, 0).box(.07, .7, .62, HELL, -.66, 0, 0).box(.07, .7, .62, HELL, .66, 0, 0).box(1.24, .3, .04, HELL, 0, .38, -.28),
    stuhl: k => k.box(.46, .08, .44, KLEID, 0, .42, 0).box(.44, .46, .07, KLEID, 0, .54, -.23).cyl(.03, .03, .34, GRAU, 0, .09, 0, 8).box(.5, .05, .09, DUNKEL, 0, .04, 0).box(.09, .05, .5, DUNKEL, 0, .04, 0),
    monitor: k => k.box(.9, .58, .05, DUNKEL, 0, .13, 0).box(.08, .16, .06, GRAU, 0, 0, -.03).box(.3, .025, .18, GRAU, 0, 0, 0), // Bildfläche: Mitte y .42, z .028, .84 × .525
    tasten: k => k.box(.46, .025, .15, HELL, 0, 0, 0).box(.07, .03, .1, HELL, .34, 0, 0), tasse: k => k.cyl(.045, .04, .1, KLEID, 0, 0, 0, 12), buch: k => k.box(.24, .04, .32, KLEID, 0, 0, 0).box(.22, .035, .3, HELL, .01, .04, .01, .2),
    pflanze: (k, st) => { k.cyl(.17, .12, .26, TOPF, 0, 0, 0, st === 'klotz' ? 4 : 12); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = i ? .13 : 0, f = i % 2 ? LAUB : LAUB2, y = .42 + (i % 3) * .13; st === 'klotz' ? k.box(.2, .2, .2, f, cos(a) * r, y - .1, sin(a) * r, 0) : laub(k, .15 - i * .006, f, cos(a) * r, y, sin(a) * r, 1); } return k; },
    baum: (k, st) => { k.cyl(.07, .1, .7, HOLZ2, 0, 0, 0, st === 'klotz' ? 4 : 8); if (st === 'klotz') return k.box(.95, .5, .95, LAUB, 0, .65, 0).box(.7, .4, .7, LAUB2, 0, 1.15, 0).box(.36, .3, .36, LAUB, 0, 1.55, 0); laub(k, .5, LAUB, 0, 1.15, 0, 2); laub(k, .36, LAUB2, .24, 1.5, .1, 2); laub(k, .32, LAUB, -.24, 1.42, -.08, 2); return k; }, lampe: k => k.cyl(.14, .16, .04, DUNKEL, 0, 0, 0, 16).cyl(.02, .02, 1.45, GRAU, 0, .04, 0, 8).cone(.22, .26, '#ffe2a6', 0, 1.42, 0, 16),
    regal: k => { k.box(1.1, 1.5, .05, HOLZ2, 0, 0, -.15); for (const x of [-.55, .55]) k.box(.05, 1.5, .32, HOLZ, x, 0, 0); for (let i = 0; i < 4; i++) { k.box(1.1, .05, .32, HOLZ, 0, i * .48, 0); if (i < 3) for (let j = 0; j < 6; j++) if ((i * 7 + j * 5) % 6) k.box(.09, .28 + (i * j % 3) * .04, .2, ['#c2456b', '#2f72c4', '#dd9322', '#3b8f5a', '#7a4fb0', HELL][(i * 2 + j) % 6], -.42 + j * .14, .05 + i * .48, 0); } return k; },
    sofa: k => k.box(1.6, .36, .7, KLEID, 0, .1, 0).box(1.6, .46, .2, KLEID, 0, .38, -.27).box(.2, .3, .7, KLEID, -.76, .36, 0).box(.2, .3, .7, KLEID, .76, .36, 0).box(.62, .12, .5, HELL, -.33, .44, .06).box(.62, .12, .5, HELL, .33, .44, .06), runder: k => k.cyl(.62, .62, .06, HOLZ, 0, .7, 0, 24).cyl(.06, .06, .68, GRAU, 0, .03, 0, 10).cyl(.3, .32, .04, GRAU, 0, 0, 0, 20),
  };

  /* ---------- 4. Blockfiguren für den Stil klotz: dieselben Gelenke wie V.Crowd, aber Kästen statt Rundungen. Eigener Entwurf ---------- */
  const klotzNetz = {}, klotzFigur = (robo, lod) => klotzNetz[`${robo}${lod}`] ||= (() => {
    const k = new V.Kit(1), aB = [], aX = [], W = 32 * PI / 180, S = sin(W), C = -cos(W); let n0 = 0; const cuts = V.Crowd.cuts, nur = (...l) => l.reduce((a, c) => a | 1 << cuts.indexOf(c), 0), rn = lod > 1 ? 0 : .03;
    const t = (b, slot, x, y, z, w, h, d, rz = 0, mask = 0, item = 0, ao = 1) => { mitFase(rn, () => k.add(V.Kit.B, '#fff', x, y, z, 0, 0, rz, w, h, d, 0)); const n1 = k.pos.length / 3; for (; n0 < n1; n0++) { aB.push(b, b, 255, slot); aX.push(ao * 255 | 0, item, 0, mask); } };
    for (const s of [1, -1]) { const o = s > 0 ? 0 : 3, A = q => [s * (.19 + S * q), 1.105 + C * q]; const u = A(.105), f = A(.33), h = A(.475); if (robo) { t(3 + o, 2, ...u, 0, .11, .2, .11, s * W); t(4 + o, 7, ...f, 0, .13, .2, .13, s * W); t(5 + o, 2, ...h, 0, .1, .11, .1, s * W); } else { t(3 + o, 2, ...u, 0, .135, .27, .15, s * W); t(4 + o, 2, ...f, 0, .12, .2, .13, s * W); t(5 + o, 0, ...h, 0, .1, .1, .11, s * W); t(9 + o, 3, s * .102, .53, 0, .165, .32, .18); t(10 + o, 3, s * .116, .24, 0, .15, .3, .165); t(11 + o, 4, s * .125, .05, .035, .17, .1, .28); } }
    if (robo) { t(1, 7, 0, 1.0, 0, .38, .34, .3); t(0, 7, 0, .8, 0, .3, .12, .24); t(0, 8, 0, .715, 0, .22, .03, .17); t(1, 6, 0, 1.2, 0, .1, .1, .1); t(2, 7, 0, 1.405, -.01, .44, .34, .35); t(2, 10, 0, 1.4, .172, .35, .25, .03); t(2, 2, .235, 1.4, 0, .04, .13, .13); t(2, 2, -.235, 1.4, 0, .04, .13, .13); t(2, 6, 0, 1.61, 0, .025, .1, .025); t(2, 8, 0, 1.675, 0, .06, .06, .06); }
    else { t(1, 2, 0, 1.05, 0, .4, .25, .26); t(0, 2, 0, .82, 0, .38, .24, .25); t(0, 3, 0, .67, 0, .36, .12, .235); t(1, 0, 0, 1.215, 0, .14, .1, .14); t(2, 1, 0, 1.44, 0, .4, .36, .36); t(2, 0, 0, 1.415, .19, .05, .05, .05);
      const viel = nur('kurz', 'seite', 'lang', 'bob', 'dutt', 'zopf', 'locken', 'afro', 'tuch'), lang = nur('lang', 'tuch', 'bob', 'zopf'); t(2, 5, 0, 1.65, -.015, .44, .1, .42, 0, viel); t(2, 5, 0, 1.5, -.195, .44, .3, .07, 0, viel); for (const s of [1, -1]) { t(2, 5, s * .212, 1.56, -.05, .045, .16, .3, 0, viel); t(2, 5, s * .215, 1.36, -.07, .05, .34, .24, 0, lang); t(2, 5, s * .212, 1.42, -.08, .035, .1, .24, 0, nur('glatze')); }
      t(2, 5, 0, 1.3, -.2, .42, .34, .08, 0, lang); t(2, 5, 0, 1.42, -.19, .42, .1, .04, 0, nur('glatze')); t(2, 5, 0, 1.755, -.06, .17, .14, .17, 0, nur('dutt')); t(2, 5, 0, 1.73, -.02, .4, .1, .36, 0, nur('locken', 'afro')); t(2, 5, 0, 1.58, -.02, .52, .22, .46, 0, nur('afro')); t(2, 5, -.06, 1.655, .185, .3, .07, .05, 0, nur('kurz', 'seite', 'locken', 'bob')); }
    if (lod < 2) { t(2, 6, .08, 1.447, .186, .1, .015, .02, 0, 0, 1); for (const s of [1, -1]) { t(2, 6, s * .08, 1.505, .186, .115, .014, .02, 0, 0, 1); t(2, 6, s * .08, 1.415, .186, .115, .014, .02, 0, 0, 1); t(2, 6, s * .13, 1.46, .186, .014, .1, .02, 0, 0, 1); t(2, 6, s * .03, 1.46, .186, .014, .1, .02, 0, 0, 1); t(2, 6, s * .235, 1.43, 0, .05, .12, .12, 0, 0, 2); } t(2, 6, 0, 1.7, 0, .5, .03, .05, 0, 0, 2); }
    t(15, 6, 0, 0, 0, .07, .15, .02, 0, 0, 3); t(15, 7, 0, 0, 0, .09, .1, .09, 0, 0, 4);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(k.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(k.pos.length / 3 * 4).map((_, i) => i % 4 < 3 ? round(klemm(k.nor[(i >> 2) * 3 + i % 4], -1, 1) * 127) : 0), 4, true)); g.setAttribute('aB', new T.BufferAttribute(new Uint8Array(aB), 4)); g.setAttribute('aX', new T.BufferAttribute(new Uint16Array(aX), 4)); return g;
  })();
  // Merkmale der Frisur stehen in aX.w als Bitmuster, bei V.Crowd ist der Wert 0
  const MASKE = 'if (aX.w > .5 && ((int(aX.w + .5) >> int(a.x + .5)) & 1) == 0) cP = vec3(TX(45).w, TX(46).w, TX(47).w);';

  /* ---------- 5. Viele gleiche Dinge in einem Zeichenaufruf ---------- */
  const BLEIBT = new Set(['tisch', 'stuhl', 'monitor', 'tasten', 'tasse', 'buch']), m4 = T && new T.Matrix4(), o3 = T && new T.Object3D(), c3 = T && new T.Color(), v3 = T && new T.Vector3(), LEER = T && new T.Matrix4().makeScale(0, 0, 0);
  class Netz {
    constructor(b, geo, stoff, liste = [], o = {}) { this.b = b; b.netze.add(this); this.tief = new Map(); this.geo = geo; this.stoff = stoff; this.o = o; this.l = []; this.frei = []; this.gr = new T.Group(); this.gr.name = o.name || 'netz'; b.szene.add(this.gr); this.bau(max(1, o.platz || liste.length)); for (const x of liste) this.dazu(x); }
    bau(n) { const alt = this.m, b = this.b, m = this.m = new T.InstancedMesh(this.geo, this.stoff, n); m.count = 0; m.castShadow = this.o.schatten !== false && !this.stoff.transparent; m.receiveShadow = true; if (this.o.farbig || this.l.some(x => x?.c)) this.farbig = true; if (this.farbig) m.setColorAt(0, c3.set('#fff')); m.renderOrder = this.o.folge || 0; this.gr.add(m); if (this.kante) { this.gr.remove(this.kante); this.kante.dispose(); this.kante = null; }
      if (b.tusche && this.o.linie !== false && !this.stoff.transparent) { naht(this.geo); const k = this.kante = new T.InstancedMesh(this.geo, b.tusche, n); k.instanceMatrix = m.instanceMatrix; k.count = 0; this.gr.add(k); } if (alt) { this.gr.remove(alt); alt.dispose(); this.l.forEach((x, i) => this.male(i)); } this.max = n; }
    // Ein Stück mehr: { p: [x, y, z], r: Drehung um die Hochachse oder [x, y, z], s: Größe oder [x, y, z], c: Farbe } → Nummer
    dazu(x) { const i = this.frei.length ? this.frei.pop() : this.l.length; if (x.c && !this.farbig) { this.farbig = true; this.l[i] = x; this.bau(max(this.max, i + 1)); } if (i >= this.max) { this.l[i] = x; this.bau(this.max * 2); } this.l[i] = x; this.male(i); return i; }
    setz(i, x) { if (!this.l[i]) return; Object.assign(this.l[i], x); this.male(i); }
    nimm(i) { if (!this.l[i]) return; this.l[i] = null; this.tief.delete(i); this.frei.push(i); this.m.setMatrixAt(i, LEER); this.m.instanceMatrix.needsUpdate = true; this.b.neu(true); }
    lage(x, tief = 0) { const p = x.p || [0, 0, 0], r = x.r || 0, s = x.s ?? 1; o3.position.set(p[0], p[1], p[2]); Array.isArray(r) ? o3.rotation.set(r[0], r[1], r[2], 'YXZ') : o3.rotation.set(0, r, 0, 'YXZ'); Array.isArray(s) ? o3.scale.set(s[0], s[1], s[2]) : o3.scale.setScalar(s); if (tief) o3.scale.y *= max(.002, 1 - tief); o3.updateMatrix(); return o3.matrix; }
    male(i) { const x = this.l[i], m = this.m; if (!x) m.setMatrixAt(i, LEER); else { m.setMatrixAt(i, this.lage(x, this.tief.get(i))); if (this.farbig) { m.setColorAt(i, c3.set(x.c || '#ffffff')); m.instanceColor.needsUpdate = true; } }
      m.count = max(m.count, i + 1); if (this.kante) this.kante.count = m.count; m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; if (this.kante) this.kante.boundingSphere = null; this.b.neu(this.o.schatten !== false); }
    weg() { this.b.netze.delete(this); this.gr.parent?.remove(this.gr); this.m.dispose(); this.kante?.dispose(); this.b.neu(true); }
  }

  /* ---------- 6. Kamera: Daumen, zwei Finger, Maus, Rad, Tasten ---------- */
  class Blick {
    constructor(b, o = {}) {
      this.b = b; this.art = o.art || 'schraeg'; this.cam = new T.PerspectiveCamera(o.feld || { schraeg: 24, frei: 32, ich: 62 }[this.art], 1, .1, 600); const z = o.ziel || [0, this.art === 'ich' ? 1.6 : 0, 0], w = o.weit ?? 22; // bei 'ich' ist ziel der Ort der Augen
      this.soll = { x: z[0], y: z[1], z: z[2], weit: this.art === 'ich' ? 0 : w, dreh: o.dreh ?? .7, neig: o.neig ?? (this.art === 'ich' ? 0 : .8) }; this.ist = { ...this.soll }; this.heim = { ...this.soll }; this.nah = o.nah ?? 5; this.fern = o.fern ?? max(w * 1.35, this.nah * 2); this.neigung = o.neigung || (this.art === 'ich' ? [-.9, .9] : this.art === 'frei' ? [.05, 1.5] : [.3, 1.25]); this.drehung = o.drehung || null; this.feld = o.grenzen || null;
      this.v = { x: 0, z: 0, d: 0, n: 0 }; this.f = null; this.w = this.h = 1; this.off = [0, 0]; this.zieht = false; this.stapel = []; this.stufe = 1; this.rast = null; this.auf = this.art !== 'ich' && o.auf || null; this.luft = o.luft; this.beruehrt = false;
    }
    // „weit“ ist für ein Querformat gedacht. Im Hochformat rückt die Kamera von selbst zurück, damit gleich viel zu sehen ist
    get passt() { const r = this.b.rand, a = max(60, this.w - r.links - r.rechts) / max(60, this.h - r.oben - r.unten), k = this.w / this.h; return max(1, 1.3 / a) * max(1, a / k * .92) ** .5; }
    masse(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; this.rand(); }
    // kamera.auf: [Punkte] stellt die Übersicht so ein, dass alles ins freie Feld passt, auch nach dem Drehen des Handys
    rand() { const r = this.b.rand; this.off = [(r.links - r.rechts) / 2, (r.oben - r.unten) / 2]; this.cam.setViewOffset(this.w, this.h, -this.off[0], -this.off[1], this.w, this.h); this.cam.updateProjectionMatrix(); if (this.auf) { const p = this.passe(typeof this.auf === 'function' ? this.auf(this.b) : this.auf, { dreh: this.heim.dreh, neig: this.heim.neig, luft: this.luft }); this.heim = { ...p }; this.fern = max(p.weit * 1.2, this.nah * 2); if (!this.beruehrt) { this.ist = { ...p }; this.soll = { ...p }; } } this.setz(); }
    ort(p) { const w = this.art === 'ich' ? 0 : p.weit * this.passt, n = cos(p.neig); return [p.x + sin(p.dreh) * n * w, p.y + sin(p.neig) * w, p.z + cos(p.dreh) * n * w]; } // wo die Kamera steht
    setz(p = this.ist) { const c = this.cam, w = this.art === 'ich' ? 0 : p.weit * this.passt; c.position.set(...this.ort(p)); c.rotation.set(-p.neig, p.dreh, 0, 'YXZ'); const a = max(.05, w * .08), e = max(120, w * 5); if (abs(c.near / a - 1) > .2 || abs(c.far / e - 1) > .2) { c.near = a; c.far = e; c.updateProjectionMatrix(); } c.updateMatrixWorld(true); }
    get px() { return 2 * max(.5, this.ist.weit) * this.passt * tan(this.cam.fov * PI / 360) / this.h; } // Meter je Bildpunkt beim Ziel
    grenz(p, weich) { const g = (x, a, b) => x < a ? weich ? a + (x - a) * .3 : a : x > b ? weich ? b + (x - b) * .3 : b : x; if (this.art !== 'ich') p.weit = g(p.weit, this.nah, this.fern); p.neig = klemm(p.neig, this.neigung[0], this.neigung[1]); if (this.drehung) p.dreh = g(p.dreh, this.drehung[0], this.drehung[1]); if (this.feld) { p.x = g(p.x, this.feld.x[0], this.feld.x[1]); p.z = g(p.z, this.feld.z[0], this.feld.z[1]); } return p; }
    schieb(dx, dy) { this.b.dabei = null; const p = this.soll, s = this.px, c = cos(p.dreh), n = sin(p.dreh), t = dy * s / max(.35, sin(p.neig)); p.x -= c * dx * s + n * t; p.z -= -n * dx * s + c * t; }
    drehe(dx, dy) { this.b.dabei = null; const p = this.soll, k = this.art === 'ich' ? .0032 : .0055; p.dreh -= dx * k; p.neig += dy * k * (this.art === 'ich' ? -1 : 1); }
    zoom(f, x, y) { this.b.dabei = null; const p = this.soll; if (this.art === 'ich') { this.geh(0, (1 - f) * 3); return; } const a = p.weit, roh = a * f, w = klemm(roh, this.nah * .8, this.fern * 1.12), k = 1 - w / a; if (x !== undefined && abs(k) > 1e-4) this.schieb(-(x - this.w / 2 - this.off[0]) * k, -(y - this.h / 2 - this.off[1]) * k); p.weit = w; return roh; }
    geh(r, v) { const p = this.soll, c = cos(p.dreh), n = sin(p.dreh); p.x += c * r - n * v; p.z += -n * r - c * v; } // Schritte nach rechts und vorn
    halt() { this.beruehrt = true; this.v.x = this.v.z = this.v.d = this.v.n = 0; if (this.f) { const f = this.f; this.f = null; this.soll = { ...this.ist }; f.ja(false); } }
    // Kamerafahrt. z: { ziel, weit, dreh, neig, auf: [Punkte], stufe }. Abbrechbar durch jede Eingabe, dann löst das Versprechen mit false
    fahr(z, dauer = .75) {
      this.halt(); const p = { ...this.ist }, ort = z.ziel && punkt(z.ziel); if (z.dreh !== undefined) p.dreh = this.ist.dreh + dreh(this.ist.dreh, z.dreh); if (z.neig !== undefined) p.neig = z.neig; if (z.auf) Object.assign(p, this.passe(z.auf, { dreh: p.dreh, neig: p.neig, luft: z.luft })); if (ort) { p.x = ort[0]; p.y = ort[1]; p.z = ort[2]; } if (z.weit !== undefined) p.weit = z.weit; if (this.art === 'ich' && (z.auf || z.weit)) { const w = p.weit * (z.auf ? this.passt : 1), n = cos(p.neig); p.x += sin(p.dreh) * n * w; p.y += sin(p.neig) * w; p.z += cos(p.dreh) * n * w; p.weit = 0; }
      const tief = z.stufe ?? (this.art === 'ich' ? this.stufe : p.weit < this.ist.weit * .8 ? min(3, this.stufe + 1) : p.weit > this.ist.weit * 1.25 && this.stapel.length ? this.stufe - 1 : this.stufe); if (tief > this.stufe) this.stapel.push({ p: { ...this.soll }, stufe: this.stufe, frei: this.b.freiFuer }); else while (this.stapel.length && this.stapel[this.stapel.length - 1].stufe >= tief) this.stapel.pop(); this.stufen(tief); this.b.freiraum(p, tief < 2 ? null : z.frei || (z.auf ? [z.auf.map(punkt).reduce((a, q) => a.map((v, i) => v + q[i] / z.auf.length), [0, 0, 0])] : ort && ort[1] > .3 ? [ort] : null));
      if (ruhig.matches || dauer <= 0) { this.ist = { ...p }; this.soll = { ...p }; this.setz(); this.b.neu(); return Promise.resolve(true); } return new Promise(ja => { this.f = { a: { ...this.ist }, b: p, t: 0, dauer: min(1.2, dauer), ja }; this.b.neu(); });
    }
    stufen(n) { if (n === this.stufe) return; this.stufe = n; this.b.sag('stufe', n); }
    zurueck(dauer = .6) { const s = this.stapel.pop(); this.b.dabei = null; if (!s) { if (this.stufe === 1) return this.fahr({ ...{ weit: this.heim.weit, dreh: this.heim.dreh, neig: this.heim.neig }, ziel: [this.heim.x, this.heim.y, this.heim.z], stufe: 1 }, dauer).then(() => false); this.stufen(1); return Promise.resolve(false); } const st = s.stufe; this.stapel.length = min(this.stapel.length, st - 1); return this.fahr({ ziel: [s.p.x, s.p.y, s.p.z], weit: s.p.weit, dreh: s.p.dreh, neig: s.p.neig, stufe: st, frei: s.frei }, dauer); }
    // Ausschnitt so wählen, dass alle Punkte ins freie Feld passen
    passe(l, o = {}) { const d = o.dreh ?? this.ist.dreh, n = o.neig ?? this.ist.neig, R = [cos(d), 0, -sin(d)], V3 = [sin(d) * cos(n), sin(n), cos(d) * cos(n)], U = [-sin(d) * sin(n), cos(n), -cos(d) * sin(n)], r = this.b.rand, th = tan(this.cam.fov * PI / 360), ty = th * max(60, this.h - r.oben - r.unten) / this.h, tx = th * max(60, this.w - r.links - r.rechts) / this.h, k = o.luft ?? 1.08, P = l.map(punkt), dot = (a, p) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2]; let c = [0, 1, 2].map(i => (min(...P.map(p => p[i])) + max(...P.map(p => p[i]))) / 2), w = 1;
      for (let i = 0; i < 6; i++) { w = .1; let a = [9e9, -9e9], b = [9e9, -9e9]; for (const p of P) { const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], x = dot(R, q), y = dot(U, q), z = dot(V3, q); w = max(w, z + abs(x) * k / tx, z + abs(y) * k / ty); } for (const p of P) { const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], z = w - dot(V3, q), x = dot(R, q) / z, y = dot(U, q) / z; a = [min(a[0], x), max(a[1], x)]; b = [min(b[0], y), max(b[1], y)]; } const mx = (a[0] + a[1]) / 2 * w, my = (b[0] + b[1]) / 2 * w; c = c.map((v, j) => v + R[j] * mx + U[j] * my); if (abs(mx) + abs(my) < w * .002) break; }
      return { x: c[0], y: c[1], z: c[2], weit: w / this.passt, dreh: d, neig: n }; }
    // Nach dem Loslassen: läuft die Bewegung in der Nähe eines Ziels aus, rastet sie dort ein
    los() { this.zieht = false; const p = this.soll; this.grenz(p); if (this.rast && this.art !== 'ich') { const ex = p.x + this.v.x / 4.5, ez = p.z + this.v.z / 4.5; let best = null, d0 = 1e9; for (const r of this.rast) { const q = punkt(r.p), d = hypot(q[0] - ex, q[2] - ez); if (d < (r.r ?? 2) && d < d0) { d0 = d; best = r; } } if (best) { const q = punkt(best.p); this.v.x = this.v.z = 0; p.x = q[0]; p.z = q[2]; if (best.weit) p.weit = best.weit; this.sanft = 7; if (this.zuletzt !== best) { this.zuletzt = best; best.f?.(best); } } } this.b.neu(); }
    schritt(d) { // → true, solange sich etwas bewegt
      const a = this.ist, s = this.soll, v = this.v; if (this.f) { const f = this.f; f.t = min(1, f.t + d / f.dauer); const e = f.t < .5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2; for (const k of ['x', 'y', 'z', 'dreh', 'neig']) a[k] = misch(f.a[k], f.b[k], e); a.weit = f.a.weit > 0 && f.b.weit > 0 ? f.a.weit * (f.b.weit / f.a.weit) ** e : misch(f.a.weit, f.b.weit, e); if (f.t >= 1) { this.ist = { ...f.b }; this.soll = { ...f.b }; this.f = null; f.ja(true); } this.setz(); return true; }
      if (!this.zieht && (abs(v.x) + abs(v.z) + abs(v.d) + abs(v.n) > .002)) { s.x += v.x * d; s.z += v.z * d; s.dreh += v.d * d; s.neig += v.n * d; const k = exp(-4.5 * d); v.x *= k; v.z *= k; v.d *= k; v.n *= k; this.grenz(s); } const q = 1 - exp(-(this.zieht ? 38 : this.sanft || 13) * d); let m = 0; for (const k of ['x', 'y', 'z', 'weit', 'dreh', 'neig']) { const x = s[k] - a[k]; m = max(m, abs(x) / (k === 'dreh' || k === 'neig' ? 1 : max(4, a.weit) * .5)); a[k] += x * q; } if (m < 2e-4) { if (m) { this.ist = { ...s }; this.setz(); } this.sanft = 0; return this.zieht || abs(v.x) + abs(v.z) + abs(v.d) + abs(v.n) > .002; } this.setz(); return true;
    }
  }
  const punkt = p => Array.isArray(p) ? p : typeof p === 'function' ? punkt(p()) : p.mitte ? punkt(p.mitte()) : p.ziel ? punkt(p.ziel) : [p.x, p.y || 0, p.z];

  /* ---------- 7. Figuren ---------- */
  // Haltung → Bewegung in V.Crowd, am Platz sitzend (1) oder daneben stehend (0)
  const POSE = { tippen: ['type', 1], klicken: ['click', 1], lesen: ['read', 1], telefon: ['phone', 0], reden: ['talk', 0], zeigen: ['show', 0], melden: ['raise', 0], winken: ['wave', 0], trinken: ['coffee', 0], stehen: ['idle', 0], sitzen: ['sit', 1], jubeln: ['cheer', 0], gehen: ['walk', 0] };
  class Leute {
    constructor(b) { this.b = b; this.l = []; const st = b.g.stufe, q = st >= 4 ? 2 : st >= 2 ? 1 : 0; this.paare = []; this.bereit = V.Crowd.warm(q).then(() => { if (b.tot) return; const c = this.crowd = new V.Crowd(b.szene, { max: b.o.leute || 48, quality: q, calm: ruhig.matches, shadow: b.farben.dunkel ? .62 : .42 }); this.kleide(c); for (const f of this.l) f.rein(); b.neu(); }); }
    kleide(c) { // Licht des Stils statt des eingebauten, größere Köpfe, Tuschelinie, Blockfiguren
      const b = this.b, S = STIL[b.stil], nr = NR[b.stil], mk = c.mk; const stoff = (m, linie) => { const f = m.onBeforeCompile; m.defines.STIL = nr; m.defines.KOPF = S.kopf.toFixed(3); m.customProgramCacheKey = () => `dreifigur${nr}${c.quality}${linie ? 'l' : ''}`;
        m.onBeforeCompile = (s, r) => { f(s, r); Object.assign(s.uniforms, b.u); s.vertexShader = s.vertexShader.replace('vec4 q = vec4(p, 1.);', 'if (aB.x > 1.5 && aB.x < 2.5) p = vec3(0., 1.25, 0.) + (p - vec3(0., 1.25, 0.)) * KOPF; vec4 q = vec4(p, 1.);'); if (b.stil === 'klotz') s.vertexShader = s.vertexShader.replace('if (slot == 5) {', 'if (slot > 90) {').replace('int c = slot < 2', MASKE + ' int c = slot < 2');
          if (linie) { s.vertexShader = 'uniform highp vec3 uT;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vec4 dn = projectionMatrix * (viewMatrix * vec4(cN, 0.)); gl_Position.xy += normalize(dn.xy + vec2(1e-6)) * uT.xy * gl_Position.w * clamp(uT.z / gl_Position.w, .3, 1.35) * .85; if (aX.y > .5 && aX.y < 1.5) gl_Position = vec4(2., 2., 2., 1.);'); s.fragmentShader = `uniform vec3 uF;\n#include <common>\n#include <fog_pars_fragment>\nvoid main(){gl_FragColor=vec4(uF,1.);\n#include <colorspace_fragment>\n#include <fog_fragment>\n}`; }
          else s.fragmentShader = s.fragmentShader.replace('void main() {', GL + '\nvoid main() {').replace('#include <opaque_fragment>', '{ vec3 wn = transformNormalByInverseViewMatrix(normal, viewMatrix), wv = transformDirectionByInverseViewMatrix(normalize(vViewPosition), viewMatrix); \n#if STIL == 4\n dNo = wn;\n#endif\n float gl = vS.x > 6.5 && vS.x < 7.5 ? .5 : .1; outgoingLight = dSchulter(dLicht(diffuseColor.rgb, wn, wv, 1., vec3(.45, gl, 0.), vP * 1.6) + totalEmissiveRadiance + vD * vG.w * .3); }\n#include <opaque_fragment>'); }; };
      c.mk = (lod, robo) => { const m = mk(lod, robo); stoff(m.material); if (b.stil === 'klotz') m.geometry = klotzFigur(robo, lod); if (S.linie) { const k = mk(lod, robo); k.geometry = V.Crowd.info[robo ? 'robot' : 'human']?.[min(2, lod + 1)] || m.geometry; if (lod) k.geometry = m.geometry; k.material.side = T.BackSide; // ganz nah kommt die Linie mit dem gröberen Netz aus
        k.name = 'tusche'; stoff(k.material, true); this.paare.push([m, k]); } return m; };
    }
    schritt(t, d) { // → true, wenn jemand sichtbar lebt
      const c = this.crowd; if (!c) return false; for (const f of this.l) f.schritt(d); c.update(t, this.b.kamera, this.b.h * this.b.pr * this.b.fein); for (const [m, k] of this.paare) { k.count = m.count; k.visible = m.visible; } return c.blob.count > 0; }
    zu() { const c = this.crowd; for (const [, k] of this.paare) { this.b.szene.remove(k); k.dispose(); } c?.dispose(); this.l.length = 0; }
  }
  // Eine Person oder ein KI-Kollege. Position und Haltung lassen sich setzen, sonst folgt sie V.status
  class Wer {
    constructor(L, id, o = {}) {
      const b = this.b = L.b; this.L = L; this.id = id; const k = V.kollegen?.find(x => x.id === id), p = V.people?.[id], h = V.houses?.find(x => x.head === id); this.ki = !!(k || p?.robot || o.ki); this.name = o.name || k?.name || p?.name || id; this.farbe = o.farbe || k?.farbe || h?.color || p?.look?.top || '#3b7fd0';
      this.look = o.look || (k ? { robot: 1, top: k.farbe } : p?.look ? { ...p.look, robot: p.robot } : { top: this.farbe }); this.p = { x: o.x || 0, y: o.y || 0, z: o.z || 0, r: o.r || 0 }; this.sitz = o.sitz === true ? .46 : o.sitz || 0; this.tisch = o.tisch || .74; this.steh = o.steh || [.78, -.12]; this.ziel = null; this.weg2 = []; this.tut = ''; this.pose = o.haltung || 'stehen'; this.groesse = o.groesse || 1; this.sieht = o.blick || null; this.folgt = o.folgt !== false && !o.haltung; this.x = this.p.x; this.y = this.p.y; this.z = this.p.z; this.r = this.p.r; this.da = true; L.l.push(this); if (L.crowd) this.rein(); if (this.folgt) b.folge(this);
    }
    rein() { if (this.fig || this.raus) return; this.fig = this.L.crowd.add(this.look, { x: this.x, y: this.y, z: this.z, r: this.r, scale: this.groesse, robot: this.ki }); if (!this.fig) { console.warn('V.drei: zu viele Figuren, leute erhöhen'); return; } const p = this.pose; this.pose = ''; this.stell(p, true); this.b.marken.neu(); }
    // Wohin mit den Füßen: am Platz sitzend oder daneben stehend
    ort(sitzt) { const p = this.p; if (!this.sitz || sitzt) return p; const [a, c] = this.steh; return { x: p.x + cos(p.r) * a + sin(p.r) * c, y: p.y, z: p.z - sin(p.r) * a + cos(p.r) * c, r: p.r }; }
    // Tätigkeit aus V.tun ('tippt', 'wartet' …) oder direkt eine Haltung ('tippen', 'melden' …)
    haltung(tut) { if (tut === this.tut) return; this.tut = tut; this.stell(tut === 'klickt' ? 'klicken' : V.tun?.[tut]?.pose || tut); }
    stell(p, gleich) {
      if (p === this.pose) return; this.pose = p; this.da = p !== 'weg'; const f = this.fig; this.zeig(); if (!f || !this.da) return; const [anim, sitzt] = POSE[p] || POSE.stehen, o = this.ort(sitzt); this.zurKamera = !sitzt && ['melden', 'winken', 'jubeln', 'reden'].includes(p); if (this.sass !== !!sitzt) { this.sass = !!sitzt; this.b.nachruecken(this); }
      if (this.weg2.length && !gleich) return; // unterwegs: die neue Haltung gilt nach der Ankunft
      const an = () => { f.set({ anim: this.sitz || p !== 'sitzen' ? anim : 'idle', seat: sitzt && this.sitz ? this.sitz : 0, sitzt: !!(sitzt && this.sitz), desk: this.tisch, talk: p === 'reden', mood: p === 'melden' ? .2 : p === 'jubeln' ? .6 : 0 }); f.lookAt = sitzt && p !== 'lesen' ? this.sieht : null; this.x = o.x; this.z = o.z; if (sitzt || !this.zurKamera) this.r = o.r; };
      if (gleich || ruhig.matches || hypot(o.x - this.x, o.z - this.z) < .15) return an(); this.geht([[o.x, o.z]], 1.3).then(ok => ok && this.nach());
    }
    zeig() { if (this.fig) this.fig.visible = this.da && !this.imWeg; this.b.marken?.neu(); this.b.neu(); }
    nach() { const p = this.pose; this.pose = ''; this.stell(p); }
    // Hingehen: hin(x, z, r) oder hin([[x, z], …], r). Dort bleibt die Figur stehen, heim() führt zurück an den Platz. Rückgabe: Versprechen
    hin(x, z, r) { const l = Array.isArray(x) ? x : [[x, z]], e = l[l.length - 1], rr = Array.isArray(x) ? z : r; this.platz ||= { ...this.p, sitz: this.sitz }; this.p = { ...this.p, x: e[0], z: e[1], r: rr ?? this.p.r }; this.sitz = 0; return this.geht(l, 1.5).then(ok => { if (ok) this.nach(); return ok; }); }
    heim(weg = []) { const h = this.platz; if (!h) return Promise.resolve(true); this.platz = null; this.p = { x: h.x, y: h.y, z: h.z, r: h.r }; this.sitz = h.sitz; const o = this.ort((POSE[this.pose] || [0, 0])[1]); return this.geht([...weg, [o.x, o.z]], 1.5).then(ok => { if (ok) this.nach(); return ok; }); }
    geht(l, v) { this.ankunft?.(false); if (ruhig.matches || !this.fig) { const e = l[l.length - 1]; this.x = e[0]; this.z = e[1]; this.b.neu(); return Promise.resolve(true); } this.weg2 = l.map(q => [...q]); this.tempo = v; this.fig.set({ anim: 'walk', seat: 0, sitzt: false, talk: 0, lookAt: null }); this.b.neu(); return new Promise(ja => { this.ankunft = ok => { this.ankunft = null; ja(ok); }; }); }
    setz(x, y, z, r) { Object.assign(this.p, { x, y, z }); if (r !== undefined) this.p.r = r; const o = this.ort((POSE[this.pose] || [0, 0])[1]); this.x = o.x; this.y = y; this.z = o.z; this.r = o.r; this.b.neu(); }
    schau(ziel) { this.sieht = ziel; if (this.fig) this.fig.lookAt = ziel; } redet(an) { if (this.fig) this.fig.talk = !!an; this.b.neu(); } sagt(an) { this.redet(an); }
    schritt(d) { const f = this.fig; if (!f) return; if (this.weg2.length) { const [x, z] = this.weg2[0], dx = x - this.x, dz = z - this.z, l = hypot(dx, dz), s = this.tempo * d; this.r += dreh(this.r, Math.atan2(dx, dz)) * (1 - exp(-12 * d)); if (l <= s) { this.x = x; this.z = z; this.weg2.shift(); if (!this.weg2.length) this.ankunft?.(true); } else { this.x += dx / l * s; this.z += dz / l * s; } } else if (this.zurKamera) this.r += dreh(this.r, this.b.blick.ist.dreh) * (1 - exp(-7 * d)); f.x = this.x; f.y = this.y; f.z = this.z; f.r = this.r; }
    kopf() { return [this.x, this.y + (this.fig ? 1.78 + this.fig.p[1] : 1.78) * this.groesse + .12, this.z]; } mitte() { return [this.x, this.y + .85 * this.groesse, this.z]; }
    kasten() { return [[this.x - .4, this.y, this.z - .4], [this.x + .4, this.y + 1.85 * this.groesse, this.z + .4]]; }
    weg() { this.raus = true; this.ankunft?.(false); this.fig?.remove(); this.fig = null; const i = this.L.l.indexOf(this); if (i >= 0) this.L.l.splice(i, 1); this.b.marken.neu(); this.b.neu(); }
  }

  /* ---------- 8. Bildschirme: eine Textur für alle. Vier große Felder für die nächsten, 32 kleine für den Rest. Höchstens ein Feld je Bild wird neu gemalt ---------- */
  const GW = 512, GH = 320, KW = 128, KH = 80, AT = 1024, GROSS = 4, KLEIN = 32;
  const gross = i => [i % 2 * GW, (i >> 1) * GH], kleinF = i => [i % 8 * KW, 2 * GH + (i >> 3) * KH];
  const ruheBild = (c, w, h, t, farbe, dunkel) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, dunkel ? '#1c2438' : '#eaf0f8'); g.addColorStop(1, dunkel ? '#10151f' : '#d3deed'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = farbe; c.globalAlpha = .9; c.beginPath(); c.arc(w / 2, h * .4, h * .13, 0, 7); c.fill(); c.globalAlpha = 1; c.fillStyle = dunkel ? '#fff' : '#1a2230'; c.font = `600 ${h * .1}px system-ui,sans-serif`; c.textAlign = 'center'; c.fillText(t, w / 2, h * .72); c.textAlign = 'left'; };
  class Schirme {
    constructor(b) {
      this.b = b; this.l = []; this.gr = Array(GROSS).fill(null); this.kl = Array(KLEIN).fill(null); this.c = document.createElement('canvas'); this.c.width = GW; this.c.height = GH; this.x = this.c.getContext('2d', { alpha: false }); this.k = document.createElement('canvas'); this.k.width = KW; this.k.height = KH; this.y = this.k.getContext('2d', { alpha: false }); this.y.imageSmoothingQuality = 'high'; this.s1 = { image: this.c }; this.s2 = { image: this.k };
      const RT = T.WebGLRenderTarget || V.RT(b.r); this.rt = new RT(AT, AT, { depthBuffer: false, generateMipmaps: false, minFilter: 1006, magFilter: 1006 }); this.netz = null; this.zahl = 0; this.gemalt = 0; this.auf();
      this.mat = new T.ShaderMaterial({ uniforms: { t: { value: this.rt.texture }, uZ: b.u.uZ, uF: b.nebel.uF, uN: b.nebel.uN, uS: { value: NR[b.stil] }, dBeule: b.u.dBeule }, vertexShader: `uniform highp float dBeule; attribute vec4 aT; attribute vec4 aM; varying highp vec2 vU; varying highp vec4 vT; varying mediump vec4 vM; varying highp float vD;
        void main(){ vU=uv; vT=aT; vM=aM; vec4 p=modelMatrix*instanceMatrix*vec4(position,1.); ${b.stil === 'knete' ? BEULE('p') : ''} p=viewMatrix*p; vD=-p.z; gl_Position=projectionMatrix*p; }`,
        fragmentShader: `uniform sampler2D t; uniform highp float uZ; uniform vec3 uF; uniform highp vec2 uN; uniform float uS; varying highp vec2 vU; varying highp vec4 vT; varying mediump vec4 vM; varying highp float vD;
        vec3 feld(highp vec2 o,highp vec2 g,highp vec2 u){ u=clamp(u,.004,.996); return texture2D(t,o+vec2(u.x,1.-u.y)*g).rgb; }
        vec3 lies(highp vec2 u){ return mix(feld(vT.xy,vec2(${KW / AT},${KH / AT}),u),vT.z<0.?vec3(0.):feld(vT.zw,vec2(${GW / AT},${GH / AT}),u),vM.x); }
        void main(){ highp vec2 dx=dFdx(vU)*.375,dy=dFdy(vU)*.375; vec3 c=(lies(vU+dx*.33+dy)+lies(vU-dx+dy*.33)+lies(vU-dx*.33-dy)+lies(vU+dx-dy*.33))*.25; c=c*vM.y;
          highp vec2 q=abs(vU-.5)*vec2(1.6,1.),e=fwidth(q); float r=max(q.x-.8,q.y-.5); // Rand: gelb, wenn jemand auf dich wartet
          float rand=smoothstep(-.035-e.y,-.035+e.y,r); c=mix(c,vec3(1.,.682,0.),rand*vM.z*(.8+.2*sin(uZ*4.)));
          if(uS<4.5) c+=.05*smoothstep(.0,.5,vU.x*.6+vU.y-.95)*(1.-rand); gl_FragColor=vec4(mix(c,uF,smoothstep(uN.x,uN.y,vD)),1.); }` });
    }
    auf() { const r = this.b.r, a = r.getClearAlpha(), k = r.getClearColor(new T.Color()); r.initRenderTarget(this.rt); r.setRenderTarget(this.rt); r.setClearColor('#0d1220', 1); r.clear(true, false, false); r.setRenderTarget(null); r.setClearColor(k, a); for (const s of this.l) { s.alt = ''; s.dran = 0; } }
    bau(n) { const alt = this.netz, g = new T.PlaneGeometry(1, 1); this.aT = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.aM = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aT', this.aT); g.setAttribute('aM', this.aM); const m = this.netz = new T.InstancedMesh(g, this.mat, n); m.count = 0; m.frustumCulled = false; this.max = n; this.b.szene.add(m); if (alt) { this.b.szene.remove(alt); alt.geometry.dispose(); alt.dispose(); this.l.forEach(s => this.lege(s)); } }
    dazu(quelle, o) { if (!this.netz) this.bau(8); if (this.l.length >= this.max) this.bau(this.max * 2); const s = new Schirm(this, quelle, o); s.i = this.l.length; this.l.push(s); s.kl = this.kl.indexOf(null); if (s.kl >= 0) this.kl[s.kl] = s; this.lege(s); this.b.neu(); return s; }
    lege(s) { const o = s.o; o3.position.set(o.x || 0, o.y || 0, o.z || 0); Array.isArray(o.r) ? o3.rotation.set(o.r[0], o.r[1], o.r[2], 'YXZ') : o3.rotation.set(o.neig || 0, o.r || 0, 0, 'YXZ'); o3.scale.set(o.b, o.h, 1); o3.updateMatrix(); s.m.copy(o3.matrix); this.netz.setMatrixAt(s.i, s.an ? o3.matrix : LEER); this.netz.count = max(this.netz.count, s.i + 1); this.netz.instanceMatrix.needsUpdate = true; this.attr(s); }
    attr(s) { const k = kleinF(max(0, s.kl)), g = s.gr >= 0 ? gross(s.gr) : null, a = this.aT.array, i = s.i * 4; a[i] = k[0] / AT; a[i + 1] = k[1] / AT; a[i + 2] = g ? g[0] / AT : -1; a[i + 3] = g ? g[1] / AT : 0; this.aT.needsUpdate = true; const m = this.aM.array; m[i] = s.mix; m[i + 1] = s.hell; m[i + 2] = s.ruf ? 1 : 0; this.aM.needsUpdate = true; }
    // Je Bild: Größe im Bild messen, die vier größten bekommen ein großes Feld, ein fälliger Schirm wird gemalt. → wann der nächste fällig ist
    schritt(j, d) {
      if (!this.l.length) return 1e9; const b = this.b, H = b.h * b.pr; for (const s of this.l) { const e = s.ecken(); s.px = !s.an || !e ? 0 : e[4]; } const vorn = this.l.filter(s => s.px > KW * 1.05).sort((a, c) => (c.px + (c.gr >= 0 ? 24 : 0)) - (a.px + (a.gr >= 0 ? 24 : 0))).slice(0, GROSS); void H;
      for (const s of this.l) if (s.gr >= 0 && !vorn.includes(s)) { this.gr[s.gr] = null; s.gr = -1; s.mix = 0; s.voll = false; this.attr(s); } for (const s of vorn) if (s.gr < 0) { const f = this.gr.indexOf(null); if (f < 0) continue; this.gr[f] = s; s.gr = f; s.voll = false; s.mix = 0; s.dran = 0; this.attr(s); }
      let naechst = null, n = 1e9; for (const s of this.l) { const ziel = s.gr >= 0 && s.voll ? 1 : 0; if (s.mix !== ziel) { s.mix = ruhig.matches ? ziel : klemm(s.mix + Math.sign(ziel - s.mix) * d * 6); this.attr(s); n = -1; } if (s.an && (s.px > 0 || !s.alt)) { if (s.dran < n) n = s.dran; if (s.dran <= j && (!naechst || s.wichtig > naechst.wichtig)) naechst = s; } }
      if (naechst) this.male(naechst, j); return n;
    }
    male(s, j) { const b = this.b, st = b.g.stufe, takt = s.gr >= 0 ? st < 2 ? 700 : 240 : 2600; s.dran = j + takt * (.9 + (s.i % 5) * .05); const x = this.x, neu = s.zeichen(); if (neu === s.alt && (s.gr < 0 || s.voll)) return; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; let ok = false; x.save(); try { ok = s.mal(x, GW, GH) !== false; } catch (e) { if (!s.fehler) console.error(e); s.fehler = true; } x.restore(); if (!ok) { s.dran = j + 220; if (s.alt) return; ruheBild(x, GW, GH, s.name, s.farbe, b.farben.dunkel); }
      if (s.gr >= 0) { const [gx, gy] = gross(s.gr); b.r.copyTextureToTexture(this.s1, this.rt.texture, null, { x: gx, y: gy, z: 0 }); s.voll = true; } if (s.kl >= 0) { this.y.drawImage(this.c, 0, 0, KW * 2, KH * 2, 0, 0, KW, KH); this.y.drawImage(this.c, 0, 0, KW, KH); const [kx, ky] = kleinF(s.kl); b.r.copyTextureToTexture(this.s2, this.rt.texture, null, { x: kx, y: ky, z: 0 }); } if (ok) s.alt = neu; this.gemalt++; }
    zu() { this.rt.dispose(); this.mat.dispose(); if (this.netz) { this.netz.geometry.dispose(); this.netz.dispose(); } this.c.width = this.k.width = 1; for (const s of this.l) if (s.id) s.maler?.weg?.(); }
  }
  // quelle: Kennung einer Person oder eines KI-Kollegen (dann malt V.fenster.maler die laufende Arbeit) oder { mal(ctx, b, h), marke() } für eigenen Inhalt. marke() ändert sich nur, wenn neu gemalt werden muss
  class Schirm {
    constructor(S, quelle, o = {}) { this.S = S; this.o = { b: .84, h: .525, ...o }; this.id = typeof quelle === 'string' ? quelle : quelle?.id || ''; this.maler = typeof quelle === 'string' ? V.fenster?.maler?.(quelle, { nr: o.nr }) || null : typeof quelle === 'function' ? { mal: quelle } : quelle; const k = V.kollegen?.find(x => x.id === this.id), p = V.people?.[this.id]; this.name = o.name || k?.name || p?.name?.split(' ')[0] || ''; this.farbe = o.farbe || k?.farbe || p?.look?.top || '#3b7fd0'; this.m = new T.Matrix4(); this.gr = this.kl = -1; this.mix = 0; this.hell = 1; this.an = true; this.ruf = false; this.dran = 0; this.alt = ''; this.px = 0; this.wichtig = 0; }
    zeichen() { return this.maler?.marke ? String(this.maler.marke()) || '-' : String(uhr() / 250 | 0); }
    mal(x, w, h) { if (this.maler) return this.maler.mal(x, w, h); ruheBild(x, w, h, this.name, this.farbe, this.S.b.farben.dunkel); return true; }
    setz(o) { Object.assign(this.o, o); this.S.lege(this); this.S.b.neu(); return this; } neu() { this.dran = 0; this.alt = ''; this.S.b.neu(); }
    zeitpunkt(o) { this.maler?.weg?.(); this.maler = V.fenster?.maler?.(this.id, { nr: this.o.nr, ...o }) || null; this.neu(); } // Rückblick: { quelle: z.quelle } aus V.zeit oder { wann: () => Zeitpunkt }, ohne Angabe wieder live
    warnt(an) { if (this.ruf === !!an) return; this.ruf = !!an; this.S.attr(this); this.S.b.neu(); }
    mitte() { const e = this.m.elements; return [e[12], e[13], e[14]]; } richtung() { const e = this.m.elements, l = hypot(e[8], e[10]) || 1; return { dreh: Math.atan2(e[8] / l, e[10] / l), neig: Math.asin(klemm(e[9] / (hypot(e[8], e[9], e[10]) || 1), -1, 1)) }; }
    raum() { return [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([x, y]) => { v3.set(x, y, 0).applyMatrix4(this.m); return [v3.x, v3.y, v3.z]; }); }
    ecken() { const b = this.S.b, q = this.raum().map(p => b.ins(p)); if (q.some(p => !p)) return null; const x0 = min(...q.map(p => p[0])), x1 = max(...q.map(p => p[0])), y0 = min(...q.map(p => p[1])), y1 = max(...q.map(p => p[1])); if (x1 < 0 || y1 < 0 || x0 > b.w || y0 > b.h) return null; return [x0, y0, x1 - x0, y1 - y0, max(hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) * 1.6) * b.pr]; }
    kasten() { const l = this.raum(); return [[0, 1, 2].map(i => min(...l.map(p => p[i])) - .02), [0, 1, 2].map(i => max(...l.map(p => p[i])) + .02)]; }
    weg() { const S = this.S; if (this.id) this.maler?.weg?.(); this.an = false; if (S.netz) { S.netz.setMatrixAt(this.i, LEER); S.netz.instanceMatrix.needsUpdate = true; } if (this.gr >= 0) S.gr[this.gr] = null; if (this.kl >= 0) S.kl[this.kl] = null; const i = S.l.indexOf(this); S.l.splice(i, 1); S.l.forEach((s, j) => { s.i = j; S.lege(s); }); if (S.netz) S.netz.count = S.l.length; S.b.neu(); }
  }

  /* ---------- 9. Kleine Helfer der Szene: Himmel, Schattenflecken, Lichtteller ---------- */
  const himmelM = b => new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { STIL: NR[b.stil] }, uniforms: { uO: { value: F('#fff') }, uU: { value: F('#fff') }, uA: { value: F('#fff') }, uV: { value: new T.Vector3(1, 1, 1) } }, vertexShader: 'varying highp vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: `varying highp vec2 q; uniform vec3 uO,uU,uA; uniform highp vec3 uV; void main(){ highp vec2 p=q*vec2(uV.x,1.); float y=q.y*.5+.5; vec3 c=mix(uU,uO,smoothstep(.05,1.,y));
      #if STIL == 2
        highp float a=atan(p.x,p.y+1.15); c=mix(c,uA,.10*step(.5,fract(a*3.5))*smoothstep(-.4,.9,q.y)); highp vec2 g=mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/uV.y; float d=length(fract(g)-.5); c*=1.-.07*smoothstep(.07,-.07,d-.42*(1.-y));
      #elif STIL == 4
        c*=1.-.10*dot(p*.5,p*.5); c+=(fract(sin(dot(floor(gl_FragCoord.xy*.5),vec2(12.99,78.23)))*43758.)-.5)*.012;
      #elif STIL == 5
        c=mix(c,uA,.55*exp(-dot(p-vec2(-.6,.5),p-vec2(-.6,.5))*1.6)); c=mix(c,uO,.7*exp(-dot(p-vec2(.8,-.3),p-vec2(.8,-.3))*1.4)); c=mix(c,vec3(1.,.42,.06),.16*exp(-dot(p-vec2(.4,.9),p-vec2(.4,.9))*2.4));
      #else
        c*=1.-.05*dot(p*.5,p*.5);
      #endif
      c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/160.; gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }` }));
  class Flecken { // weiche Schatten am Boden, alle in einem Zeichenaufruf
    constructor(b) { this.b = b; this.l = []; this.m = null; } dazu(x) { const e = { y: .012, r: 0, weich: .45, kraft: .34, ...x }; this.l.push(e); this.neu(); return { setz: q => { Object.assign(e, q); this.neu(); }, weg: () => { this.l.splice(this.l.indexOf(e), 1); this.neu(); } }; }
    neu() { this.dreckig = true; this.b.neu(); }
    schritt() { if (!this.dreckig) return; this.dreckig = false; const n = this.l.length, b = this.b; if (!this.m || this.m.instanceMatrix.count < n) { if (this.m) { b.szene.remove(this.m); this.m.geometry.dispose(); this.m.dispose(); } const c = max(16, n * 1.5 | 0), g = new T.PlaneGeometry(1, 1).rotateX(-PI / 2); g.setAttribute('aF', new T.InstancedBufferAttribute(new Float32Array(c * 4), 4)); this.mat ||= new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uF: { value: F('#1a2140') }, uK: { value: 1 } }, vertexShader: 'attribute vec4 aF; varying highp vec2 q; varying mediump vec4 f; void main(){ f=aF; q=position.xz*2.*(aF.xy+aF.z); gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 uF; uniform float uK; varying highp vec2 q; varying mediump vec4 f; void main(){ float w=f.z; highp vec2 d=abs(q)-f.xy+w*.6; float l=length(max(d,0.))+min(max(d.x,d.y),0.); float a=1.-smoothstep(-w*.6,w*1.4,l); gl_FragColor=vec4(uF,a*a*f.w*uK); }' }); const m = this.m = new T.InstancedMesh(g, this.mat, c); m.frustumCulled = false; m.renderOrder = 1; b.szene.add(m); }
      const m = this.m, a = m.geometry.attributes.aF; this.l.forEach((e, i) => { o3.position.set(e.x, e.y, e.z); o3.rotation.set(0, e.r, 0, 'YXZ'); o3.scale.set(e.b + 2 * e.weich, 1, e.t + 2 * e.weich); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); a.setXYZW(i, e.b / 2, e.t / 2, e.weich, e.kraft); }); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = a.needsUpdate = true; }
    zu() { this.m?.geometry.dispose(); this.m?.dispose(); this.mat?.dispose(); }
  }
  class Marken { // Lichtteller unter Figuren: gelb und pulsierend heißt „du bist dran“, grün „fertig“, in eigener Farbe „KI-Kollege“
    constructor(b) { this.b = b; } neu() { this.dreckig = true; this.b.neu(); }
    schritt() {
      const l = this.b.leute?.l.filter(f => f.fig && f.da && !f.imWeg) || []; if (!l.length && !this.m) return false; if (!this.m) { const g = new T.PlaneGeometry(1, 1).rotateX(-PI / 2), n = this.b.o.leute || 48; g.setAttribute('aF', new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); const m = this.m = new T.InstancedMesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uZ: this.b.u.uZ }, vertexShader: 'attribute vec4 aF; varying highp vec2 q; varying mediump vec4 f; void main(){ f=aF; q=position.xz*2.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'uniform highp float uZ; varying highp vec2 q; varying mediump vec4 f; void main(){ float r=length(q),e=fwidth(r)*1.2,k=f.w,p=k>1.5?fract(uZ*.8):0.; float a=(1.-smoothstep(.6-e,.6+e,r))*(k>1.5?.5:.22); a=max(a,(smoothstep(.52-e,.52+e,r)-smoothstep(.6-e,.6+e,r))*.95); if(k>1.5) a=max(a,(1.-smoothstep(.03,.06+e,abs(r-.6-p*.4)))*(1.-p)); gl_FragColor=vec4(f.rgb,a); }' }), n); m.frustumCulled = false; m.renderOrder = 2; this.b.szene.add(m); }
      const m = this.m, a = m.geometry.attributes.aF; let i = 0, ruf = false; for (const f of l) { const w = f.pose === 'melden' && f.marke !== false, d = f.pose === 'jubeln', t = w || d || f.ki || f.gewaehlt; if (!t || i >= m.instanceMatrix.count) continue; ruf ||= w; const s = (w ? 1.9 : 1.15) * f.groesse; o3.position.set(f.x, f.y + .016, f.z); o3.rotation.set(0, 0, 0); o3.scale.set(s, 1, s); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); c3.set(w || f.gewaehlt ? GELB : d ? GRUEN : f.farbe).convertLinearToSRGB(); a.setXYZW(i, c3.r, c3.g, c3.b, w ? 2 : 1); i++; } m.count = i; m.visible = i > 0; m.instanceMatrix.needsUpdate = a.needsUpdate = true; return ruf; }
    zu() { this.m?.geometry.dispose(); this.m?.material.dispose(); this.m?.dispose(); }
  }

  /* ---------- 10. Die Bühne ---------- */
  let offen = null, letzteWelt = null; { let w = V.w; try { Object.defineProperty(V, 'w', { configurable: true, enumerable: true, get: () => w, set: x => { if (x) letzteWelt = x; w = x; } }); } catch (e) { /* dann ruht die große Welt nur */ } }
  // Die große Welt ruht: Steht sie gerade, zeichnet sie nicht. Schläft sie im Hintergrund, gibt sie ihren Grafikkontext frei und baut sich beim nächsten Besuch neu auf (js/main.js, weltAuf)
  const ruheWelt = () => { const w = V.w; if (w) { w.draw = w.move = () => { }; return () => { delete w.draw; delete w.move; }; } const l = letzteWelt; if (l?.canvas?.isConnected) try { const g = l.r.getContext(); if (!g.isContextLost()) { const halt = e => { if (e.target === l.canvas) { e.stopImmediatePropagation(); e.preventDefault(); } }; addEventListener('webglcontextlost', halt, true); setTimeout(() => removeEventListener('webglcontextlost', halt, true), 1500); l.r.forceContextLoss(); } } catch (e) { /* schon weg */ } letzteWelt = null; return () => { }; };

  class Buehne {
    constructor(host, o) {
      this.host = host; this.o = o; this.T = T; this.stil = NR[o.stil] ? o.stil : 'weich'; this.tot = false; this.zeit = 0; this.pr = 1; this.w = this.h = 1; this.rand = { oben: 0, rechts: 0, unten: 0, links: 0, ...o.rand }; this.ohren = {}; this.takte = new Set(); this.netze = new Set(); this.sinkt = new Map(); this.fein = this.feinMax = 1; this.freiFuer = this.dabei = null; this.schilder = []; this.ziele = []; this.stoffe = new Map(); this.formen = new Map(); this.sammler = {}; this.weckt = ruheWelt(); this.mess = { bilder: 0, js: [], ms: [] }; this.k = 0; this.wach = uhr(); this.aus = new AbortController();
      const q = Q().w || {}; this.g = { stufe: klemm(q.stufe ?? 2, 1, 4), pr: q.pr || min(2, devicePixelRatio || 1), schatten: q.schatten || 1024 }; const g = Q().geraet || {};
      const box = this.box = el('div', `dr dr-${this.stil}`), c = this.canvas = el('canvas', 'dr-c'); c.tabIndex = 0; c.setAttribute('role', 'application'); c.setAttribute('aria-label', o.name || 'Bühne in 3D. Pfeiltasten verschieben, Plus und Minus ändern die Größe, Tabulator springt zu Personen und Dingen.'); this.ebene = el('div', 'dr-s'); this.liste = el('div', 'dr-l'); this.liste.setAttribute('role', 'group'); this.liste.setAttribute('aria-label', o.listenName || 'Alles auf der Bühne'); this.ring = el('i', 'dr-r'); this.ring.hidden = true; box.append(c, this.ring, this.ebene, this.liste); host.append(box);
      if (o.knopf !== false) { const k = this.knopf = el('button', 'dr-z'); k.type = 'button'; k.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>'; k.append(el('span', '', 'Zurück')); k.hidden = true; k.onclick = () => this.zurueck(); box.append(k); }
      const r = this.r = new T.WebGLRenderer({ canvas: c, antialias: o.glatt ?? !g.soft, alpha: o.himmel === 'durchsichtig', powerPreference: g.mobil ? 'default' : 'high-performance', stencil: false }); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NoToneMapping; r.info.autoReset = false; r.setClearColor(0, 0);
      const s = this.szene = new T.Scene(); s.matrixAutoUpdate = false; s.fog = new T.Fog('#fff', 1e4, 2e4); this.nebel = { uF: { value: F('#fff') }, uN: { value: new T.Vector2(1e4, 2e4) } };
      this.u = { dL: { value: new T.Vector3() }, dLc: { value: F('#fff') }, dHi: { value: F('#fff') }, dBo: { value: F('#fff') }, dRand: { value: F('#fff') }, dTinte: { value: F('#fff') }, dW: { value: { x: 1, y: 6, z: 1, w: 0 } }, dBeule: { value: .012 }, uZ: { value: 0 }, uT: { value: new T.Vector3() }, uF: { value: F('#141a2e') } }; if (this.stil === 'knete') this.u.dKnete = { value: this.kneteT = kneteTex() };
      this.sonne = new T.DirectionalLight('#fff', 1); this.hemi = new T.HemisphereLight('#fff', '#888', 1); s.add(this.sonne, this.sonne.target, this.hemi); r.shadowMap.enabled = this.schattig = this.g.stufe >= 2 && o.schatten !== false; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false; if (this.schattig) { this.sonne.castShadow = true; const n = min(2048, this.g.schatten); this.sonne.shadow.mapSize.set(n, n); this.sonne.shadow.radius = .8; this.sonne.shadow.bias = -.0006; this.sonne.shadow.normalBias = .03; }
      if (STIL[this.stil].linie) this.tusche = new T.ShaderMaterial({ side: T.BackSide, uniforms: { uT: this.u.uT, uF: this.u.uF, uG: this.nebel.uF, uN: this.nebel.uN }, vertexShader: 'attribute vec3 aus; uniform highp vec3 uT; varying highp float d; void main(){ vec4 w=vec4(position,1.); vec3 n=aus;\n#ifdef USE_INSTANCING\n w=instanceMatrix*w; n=mat3(instanceMatrix)*n;\n#endif\n w=modelMatrix*w; n=mat3(modelMatrix)*n; vec4 p=projectionMatrix*viewMatrix*w,q=projectionMatrix*(viewMatrix*vec4(n,0.)); d=p.w; p.xy+=normalize(q.xy+vec2(1e-6))*uT.xy*p.w*clamp(uT.z/p.w,.3,1.35); p.z+=.0004*p.w; gl_Position=p; }', fragmentShader: 'uniform vec3 uF,uG; uniform highp vec2 uN; varying highp float d; void main(){ gl_FragColor=vec4(uF,1.);\n#include <colorspace_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,uG,smoothstep(uN.x,uN.y,d)); }' });
      if (o.himmel !== 'durchsichtig') { const h = this.himmel = himmelM(this); h.frustumCulled = false; h.renderOrder = -1000; h.matrixAutoUpdate = false; s.add(h); }
      this.blick = new Blick(this, o.kamera); this.kamera = this.blick.cam; this.flecken = new Flecken(this); this.marken = new Marken(this); this.umfaerben(); this.eingabe(); this.groesse(); this.ro = new ResizeObserver(() => this.groesse()); this.ro.observe(box); const io = this.io = new IntersectionObserver(l => { this.sichtbar = l[l.length - 1].isIntersecting; if (!box.isConnected) this.zu(); else if (this.sichtbar) this.neu(); }); this.sichtbar = true; io.observe(c);
      const sig = { signal: this.aus.signal }; this.mo = new MutationObserver(() => this.umfaerben()); this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-thema', 'class'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.umfaerben(), sig); ruhig.addEventListener('change', () => this.neu(), sig); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.neu(); }, sig);
      c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (this.tot) return; this.weg0 = true; cancelAnimationFrame(this.raf); this.raf = 0; box.classList.add('dr-weg'); this.sag('weg'); clearTimeout(this.wegUhr); this.wegUhr = setTimeout(() => { if (this.weg0 && !this.tot) { this.sag('flach'); o.flach?.(); } }, 5000); }, sig);
      c.addEventListener('webglcontextrestored', () => { if (this.tot) return; this.weg0 = false; clearTimeout(this.wegUhr); box.classList.remove('dr-weg'); this.schirme?.auf(); this.nachSchatten = true; this.sag('wieder'); this.neu(true); }, sig);
      this.fertig = new Promise(ja => { this.istFertig = ja; }); this.los();
    }
    los() { this.neu(true); const f = async () => { await Promise.resolve(); if (this.leute) await this.leute.bereit.catch(e => console.error(e)); if (this.tot) return; this.leute?.schritt(0, 0); try { await this.r.compileAsync(this.szene, this.kamera); } catch (e) { /* wird beim ersten Bild übersetzt */ } if (this.tot) return; this.bereit = true; this.box.classList.add('dr-da'); this.neu(true); this.istFertig(this); }; setTimeout(f, 0); }
    // Ereignisse: 'stufe' (1 Welt, 2 Platz, 3 Bildschirm), 'farben', 'weg', 'wieder', 'flach', 'leer' (Tipp ins Leere), 'groesse' → Abmelden
    hoert(was, f) { (this.ohren[was] ||= new Set()).add(f); return () => this.ohren[was].delete(f); } sag(was, x) { for (const f of [...this.ohren[was] || []]) try { f(x); } catch (e) { console.error(e); } }

    /* Farben und Licht */
    umfaerben() {
      const f = this.farben = farben(this.host), l = LICHT[this.o.licht] || LICHT.tag, x = l[f.dunkel ? 1 : 0], u = this.u, st = this.stil, hell = st === 'comic' ? 1.1 : st === 'klotz' ? 1.12 : 1; this.box.dataset.dunkel = f.dunkel; u.dL.value.set(...x.d).normalize(); u.dLc.value.set(x.s).multiplyScalar(x.sk * hell); u.dHi.value.set(x.h).multiplyScalar(x.hk); u.dBo.value.set(x.b).multiplyScalar(x.bk); u.dRand.value.set(x.r).multiplyScalar(f.dunkel ? .8 : .9); u.dTinte.value.set(f.dunkel ? '#5a66b8' : '#8c86c8'); u.uF.value.set(f.dunkel ? '#05070f' : '#1b2036'); u.dW.value.x = 1; u.dW.value.z = st === 'knete' ? 1 : f.dunkel ? .7 : 1;
      this.sonne.color.set(x.s); this.sonne.intensity = x.sk * PI * hell; this.hemi.color.set(x.h); this.hemi.groundColor.set(x.b); this.hemi.intensity = x.hk * PI; let o = this.o.himmel; o = Array.isArray(o) ? o : typeof o === 'string' && o[0] === '#' ? [o, o] : null; const oben = o ? F(o[0]) : x.o ? F(x.o, f.grund, .25) : F(f.grund), unten = o ? F(o[1]) : x.u ? F(x.u, f.grund, .4) : F(f.flaeche); if (this.himmel) { const h = this.himmel.material.uniforms; h.uO.value.copy(oben); h.uU.value.copy(unten); h.uA.value.set(st === 'comic' ? f.dunkel ? '#6f7fe0' : '#ffffff' : f.akzent); }
      const n = this.o.nebel; if (n) { this.szene.fog.near = n[0]; this.szene.fog.far = n[1]; this.szene.fog.color.copy(unten); this.nebel.uN.value.set(n[0], n[1]); this.nebel.uF.value.copy(unten).convertLinearToSRGB(); } this.himmelFarben = { oben: '#' + oben.getHexString(), unten: '#' + unten.getHexString() }; if (this.flecken.mat) this.flecken.mat.uniforms.uK.value = f.dunkel ? 1.5 : 1; for (const s of this.schirme?.l || []) s.neu(); this.sag('farben', f); this.neu(true);
    }

    /* Material im Stil. o: { farbe, rau 0…1, glanz 0…1, leuchtet 0…1, klar 0…1 (durchsichtig), ecken: Farben stecken in der Form, beide: beidseitig } */
    stoff(o = {}) {
      if (typeof o === 'string') o = { farbe: o }; const k = JSON.stringify(o), da = this.stoffe.get(k); if (da) return da; const nr = NR[this.stil], klar = o.klar ?? 0, m = new T.MeshLambertMaterial({ color: o.farbe || '#ffffff', vertexColors: !!o.ecken, side: o.beide ? T.DoubleSide : 0, transparent: klar > 0, depthWrite: klar < .75, opacity: 1 - klar }), a = { x: o.rau ?? .55, y: o.glanz ?? (this.stil === 'klotz' ? .35 : .15), z: 0, w: o.leuchtet || 0 }; const kopf = `#define STIL ${nr}\n${klar > 0 ? '#define KLAR\n' : ''}${o.ecken ? '' : '#define EINFARB\n'}`;
      m.onBeforeCompile = s => { Object.assign(s.uniforms, this.u); s.uniforms.mA = { value: a }; s.vertexShader = kopf + ECKE; s.fragmentShader = kopf + PIXEL; }; m.customProgramCacheKey = () => `drei${nr}${klar > 0 ? 'k' : ''}${o.ecken ? 'e' : ''}`; m.werte = a; this.stoffe.set(k, m); return m;
    }
    // Form einmal bauen und teilen: b.form('kasten', 1, 2, 1, .1) oder b.form('tisch')
    form(name, ...a) { const k = name + JSON.stringify(a); let g = this.formen.get(k); if (!g) { g = moebel[name] ? form.bau(k => moebel[name](k, this.stil), STIL[this.stil].fase) : form[name](...a); this.formen.set(k, g); } return g; }
    netz(geo, stoff, liste, o) { return new Netz(this, geo, stoff, liste, o); }
    // Möbelstück aus dem Vorrat dazustellen, alle gleichen teilen sich einen Zeichenaufruf: b.stell('pflanze', { p: [1, 0, 2], s: 1.2 })
    stell(name, x) { const n = this.sammler[name] ||= new Netz(this, this.form(name), this.stoff({ ecken: true, rau: .6 }), [], { name, platz: 8, farbig: true }), i = n.dazu(x); return { netz: n, i, setz: q => n.setz(i, q), weg: () => n.nimm(i) }; }
    // Eckige Steckfelder auf einer Fläche, für den Stil klotz: b.noppen(x, z, breite, tiefe, { y, c, f: Abstand })
    noppen(x, z, b, t, o = {}) { const f = o.f || .5, n = this.sammler.noppe ||= new Netz(this, this.form('kasten', 1, 1, 1, 0), this.stoff({ farbe: '#ffffff', rau: .4 }), [], { name: 'noppe', platz: 64, farbig: true, linie: false }), l = [], nx = b / f | 0, nz = t / f | 0; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) l.push(n.dazu({ p: [x + (i - (nx - 1) / 2) * f, o.y || 0, z + (j - (nz - 1) / 2) * f], s: [f * .52, f * .14, f * .52], c: o.c })); return { weg: () => l.forEach(i => n.nimm(i)) }; }
    fleck(x, z, b, t, o) { return this.flecken.dazu({ x, z, b, t, ...o }); }

    /* Figuren, Bildschirme, ganzer Arbeitsplatz */
    wer(id, o) { this.leute ||= new Leute(this); return new Wer(this.leute, id, o); }
    folge(f) { this.folgt ||= new Set(); this.folgt.add(f); const zieh = () => { this.wegStatus.los = 0; if (this.tot) return; const m = new Map(V.status.alle().map(x => [x.id, x])); for (const x of this.folgt) { if (x.raus) { this.folgt.delete(x); continue; } const s = m.get(x.id); if (s) { x.status = s; x.haltung(s.tut); x.schirm?.warnt(s.tut === 'wartet'); } } this.sag('stand', m); }; if (!V.status?.auf) return; this.wegStatus ||= Object.assign(V.status.auf(() => { this.wegStatus.los ||= setTimeout(zieh, 60); }), { los: 0 }); this.wegStatus.los ||= setTimeout(zieh, 0); }
    schirm(id, o) { this.schirme ||= new Schirme(this); return this.schirme.dazu(id, o); }
    // Schreibtisch, Stuhl, Bildschirm und Mensch an einer Stelle. r: Blickrichtung der Person. Der Bildschirm steht etwas schräg: Von der Seite sieht man Gesicht und Bildschirm zugleich. spiegel: Kamera kommt von der anderen Seite. → { figur, schirm, blick() für b.fahr, weg() }
    platz(id, o = {}) {
      const r = o.r || 0, y = o.y || 0, sp = o.spiegel ? -1 : 1, mr = r + PI + .56 * sp, c = cos(r), s = sin(r), P = (a, h, t) => [o.x + c * a + s * t, y + h, o.z - s * a + c * t], teile = [], farbe = o.farbe || V.kollegen?.find(k => k.id === id)?.farbe || V.houses?.find(h => h.head === id)?.color || '#8d97a6', st = (n, p, x = {}) => teile.push(this.stell(n, { p, r, ...x }));
      st('tisch', P(0, 0, .72)); st('stuhl', P(0, 0, -.02), { c: farbe }); st('monitor', P(-.2 * sp, .76, .92), { r: mr }); st('tasten', P(0, .76, .56), { r: r + PI + .1 * sp }); if (o.kram !== false) { st('tasse', P(-.62 * sp, .76, .56), { c: farbe }); if ((id.length + id.charCodeAt(0)) % 2) st('buch', P(.54 * sp, .76, .66), { c: farbe }); } const f1 = this.fleck(...[0, 2].map(i => P(0, 0, .72)[i]), 1.4, .62, { y: y + .012, r, kraft: .3 }), f2 = this.fleck(...[0, 2].map(i => P(0, 0, -.02)[i]), .4, .4, { y: y + .012, r, kraft: .26, weich: .25 });
      const m = P(-.2 * sp, .76 + .42, .92).map((v, i) => i === 1 ? v : v + (i ? cos(mr) : sin(mr)) * .03), schirm = o.schirm === false ? null : this.schirm(id, { b: .84, h: .525, x: m[0], y: m[1], z: m[2], r: mr }), figur = o.figur === false ? null : this.wer(id, { x: o.x, y, z: o.z, r, sitz: .46, blick: m, ...o.wer }); if (figur) figur.schirm = schirm;
      return { figur, schirm, id, farbe, blick: (q = {}) => { const an = !!figur?.sitz && !!POSE[figur.pose]?.[1], f = figur ? figur.ort(an) : { x: o.x, z: o.z }, k = figur?.groesse || 1, e = schirm ? schirm.raum() : [P(-.6, 1.3, .92), P(.6, 1.3, .92)]; return { dreh: r + PI + (q.seite ?? 1.42) * sp, neig: q.neig ?? .3, auf: [[f.x - .28, y + .3, f.z - .28], [f.x + .28, y + .3, f.z + .28], [f.x - .28, y + (an ? 1.72 : 2.05) * k, f.z], [f.x + .28, y + (an ? 1.72 : 2.05) * k, f.z], P(-.7, .3, .9), P(.7, .3, .9), ...e], frei: [[f.x, y + (an ? 1.25 : 1.5) * k, f.z], [f.x, y + .95 * k, f.z], ...e], stufe: 2, ...q }; }, weg: () => { for (const t of teile) t.weg(); f1.weg(); f2.weg(); schirm?.weg(); figur?.weg(); } };
    }

    /* Schilder: DOM an einem Ort. o: { vorrang, ab: nur bis zu dieser Entfernung, hoch: Abstand in px, amRand: bleibt am Rand sichtbar, immer } */
    schild(e, ort, o = {}) { const s = { e, ort, o, an: true, x: 0, y: 0, dy: 0, w: 0, h: 0, sicht: false, weg: () => { const i = this.schilder.indexOf(s); if (i >= 0) this.schilder.splice(i, 1); this.so?.unobserve(e); e.remove(); }, setz: p => { s.ort = p; this.legen = true; this.neu(); }, zeig: an => { s.an = !!an; this.legen = true; this.neu(); }, neu: () => { s.w = 0; this.legen = true; this.neu(); } }; e.classList.add('dr-schild', 'dr-aus'); this.so ||= new ResizeObserver(l => { for (const x of l) { const t = this.schilder.find(q => q.e === x.target); if (t) { t.w = t.e.offsetWidth; t.h = t.e.offsetHeight; } } this.legen = true; this.neu(); }); this.ebene.append(e); this.so.observe(e); this.schilder.push(s); this.legen = true; this.neu(); return s; }
    ordnen(d) {
      { const eng = this.w < 520 && this.blick.stufe < 2 && this.schilder.reduce((n, s) => n + (s.an && s.sicht), 0) > (this.eng ? 6 : 8); if (eng !== !!this.eng) { this.eng = eng; this.box.toggleAttribute('data-eng', eng); } } // viele Schilder auf dem Handy: kleinere
      const c = this.kamera, w = this.w, h = this.h, r = this.rand, fest = [], L = [], cam = c.position; for (const s of this.schilder) { if (!s.an) { this.blende(s, false); continue; } const p = punkt(s.ort?.kopf ? s.ort.kopf() : s.ort), q = this.ins(p), t = hypot(p[0] - cam.x, p[1] - cam.y, p[2] - cam.z); s.t = t; const ab = s.o.ab ? s.o.ab * this.blick.passt : this.blick.stufe > 1 && !s.o.immer && !s.o.amRand && (s.o.vorrang || 0) < 5 ? this.blick.ist.weit * this.blick.passt * 1.7 + 2 : 0; if (!q || ab && t > ab || s.ort?.da === false || s.ort?.imWeg) { if (!(s.o.amRand && q === null)) { this.blende(s, false); continue; } } s.px = q || [w / 2, -99]; const aussen = !q || q[0] < r.links - 20 || q[0] > w - r.rechts + 20 || q[1] < r.oben - 10 || q[1] > h - r.unten + 40; if (aussen && !s.o.amRand) { this.blende(s, false); continue; } s.aussen = aussen; L.push(s); }
      L.sort((a, b) => (b.o.vorrang || 0) - (a.o.vorrang || 0) || (b.sicht - a.sicht) * 1.5 + (a.t - b.t) * .2); const m = 6, frei = (x, y, s) => !fest.some(f => x - s.w / 2 < f[2] + m && x + s.w / 2 > f[0] - m && y - s.h < f[3] + m && y > f[1] - m);
      for (const s of L) { if (!s.w) { s.w = s.e.offsetWidth; s.h = s.e.offsetHeight; if (!s.w) continue; } const x0 = klemm(s.px[0], r.links + s.w / 2 + 8, max(r.links + s.w / 2 + 8, w - r.rechts - s.w / 2 - 8)), y0 = klemm(s.px[1] - (s.o.hoch ?? 10), r.oben + s.h + 8, h - r.unten - 8); let ok = null; for (const [ax, ay] of [[0, 0], [0, -1], [.55, -.5], [-.55, -.5], [0, -2], [0, 1.15]]) { const x = x0 + ax * s.w, y = y0 + ay * (s.h + 8); if (y - s.h < r.oben + 2 || x - s.w / 2 < r.links + 2 || x + s.w / 2 > w - r.rechts - 2) continue; if (frei(x, y, s)) { ok = [x, y]; break; } } if (!ok && s.o.immer) ok = [x0, y0]; if (!ok) { this.blende(s, false); continue; } fest.push([ok[0] - s.w / 2, ok[1] - s.h, ok[0] + s.w / 2, ok[1]]); const dx = ok[0] - s.px[0], dy = ok[1] - s.px[1], k = s.sicht && d ? 1 - exp(-14 * d) : 1; s.vx = misch(s.vx ?? dx, dx, k); s.vy = misch(s.vy ?? dy, dy, k); if (k < 1 && abs(s.vx - dx) + abs(s.vy - dy) > .5) this.legen = true; const x = s.px[0] + s.vx, y = s.px[1] + s.vy; if (abs(x - s.x) + abs(y - s.y) > .05 || !s.sicht) { s.x = x; s.y = y; s.e.style.transform = `translate3d(${(x - s.w / 2).toFixed(1)}px,${(y - s.h).toFixed(1)}px,0)`; } { const l = hypot(s.vx, s.vy + (s.o.hoch ?? 10)); const st = l > 16 && s.vy < 0 && !s.aussen; if (st) { s.e.style.setProperty('--st', (hypot(s.vx, s.vy) - 2).toFixed(0)); s.e.style.setProperty('--sw', Math.atan2(s.vx, -s.vy).toFixed(3) + 'rad'); } s.e.toggleAttribute('data-stiel', st); } s.e.toggleAttribute('data-rand', s.aussen); const zi = 1000 - min(900, s.t | 0) + (s.o.vorrang || 0) * 10; if (zi !== s.zi) s.e.style.zIndex = s.zi = zi; this.blende(s, true); }
    }
    blende(s, an) { if (s.sicht === an) return; s.sicht = an; if (!an) s.vx = s.vy = undefined; s.e.classList.toggle('dr-aus', !an); if (an) s.e.removeAttribute('aria-hidden'); else s.e.setAttribute('aria-hidden', 'true'); }

    /* Antippen. ding: Figur, Bildschirm, Platz, Netz-Stück { netz, i }, Three-Objekt, Kasten [[min], [max]] oder Funktion dafür. o: { name, vorrang } */
    tipp(ding, f, o = {}) { const z = { ding, f, o, vorrang: o.vorrang ?? (ding instanceof Schirm ? 3 : ding instanceof Wer ? 2 : 1), an: true }, k = z.k = el('button', '', o.name || ding.name || 'Ding'); k.type = 'button'; k.onclick = e => { e.stopPropagation(); this.loese(z); }; k.onfocus = () => { if (!k.matches(':focus-visible')) return; this.fokus = z; const q = this.feldVon(z); if (q && (q[0] < this.rand.links || q[1] < this.rand.oben || q[0] + q[2] > this.w - this.rand.rechts || q[1] + q[3] > this.h - this.rand.unten)) { const c = z.box; this.blick.soll.x = (c[0][0] + c[1][0]) / 2; this.blick.soll.z = (c[0][2] + c[1][2]) / 2; } this.neu(); }; k.onblur = () => { if (this.fokus === z) { this.fokus = null; this.ring.hidden = true; } }; this.liste.append(k); this.ziele.push(z); return { weg: () => { const i = this.ziele.indexOf(z); if (i >= 0) this.ziele.splice(i, 1); k.remove(); if (this.fokus === z) this.ring.hidden = true; }, name: n => { if (k.textContent !== n) k.textContent = n; }, an: j => { z.an = !!j; k.hidden = !j; }, feld: () => this.feldVon(z), knopf: k }; }
    loese(z) { this.wach = uhr(); try { z.f(z.ding); } catch (e) { console.error(e); } this.neu(); }
    kastenVon(z) { const d = z.ding; if (typeof d === 'function') return d(); if (Array.isArray(d)) return d; if (d.kasten) return d.kasten(); if (d.figur) return d.figur.kasten(); if (d.netz && d.i !== undefined) { const g = d.netz.geo; g.boundingBox || g.computeBoundingBox(); const m = new T.Matrix4(); d.netz.m.getMatrixAt(d.i, m); return huelle(g.boundingBox, m); } if (d.isObject3D) { let a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; d.updateWorldMatrix(true, true); d.traverse(m => { if (!m.geometry) return; m.geometry.boundingBox || m.geometry.computeBoundingBox(); const q = huelle(m.geometry.boundingBox, m.matrixWorld); a = a.map((x, i) => min(x, q[0][i])); b = b.map((x, i) => max(x, q[1][i])); }); return [a, b]; } return null; }
    // Feld in Bildpunkten [x, y, b, h] oder null
    feldVon(z) { const k = z.box = this.kastenVon(z); if (!k) return null; let x0 = 9e9, y0 = 9e9, x1 = -9e9, y1 = -9e9; for (let i = 0; i < 8; i++) { const q = this.ins([k[i & 1][0], k[i >> 1 & 1][1], k[i >> 2][2]]); if (!q) return null; x0 = min(x0, q[0]); x1 = max(x1, q[0]); y0 = min(y0, q[1]); y1 = max(y1, q[1]); } return [x0, y0, x1 - x0, y1 - y0]; }
    treffer(x, y) { // Strahl gegen Kästen, kleine Dinge bekommen mindestens 44 px. Personen und Bildschirme gewinnen gegen Räume dahinter
      const [o, d] = this.strahl(x, y); let best = null, bw = -1e9; for (const z of this.ziele) { if (!z.an || z.ding.da === false || z.ding.imWeg) continue; const q = this.feldVon(z); if (!q) continue; const mx = max(0, 44 - q[2]) / 2, my = max(0, 44 - q[3]) / 2; if (x < q[0] - mx || x > q[0] + q[2] + mx || y < q[1] - my || y > q[1] + q[3] + my) continue; let t0 = -1e9, t1 = 1e9; for (let i = 0; i < 3; i++) { const a = (z.box[0][i] - o[i]) / (d[i] || 1e-9), b = (z.box[1][i] - o[i]) / (d[i] || 1e-9); t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)); } const trifft = t1 >= max(0, t0), neben = trifft ? 0 : hypot(x - q[0] - q[2] / 2, y - q[1] - q[3] / 2); if (!trifft && q[2] > 60 && q[3] > 60) continue; const t = trifft ? t0 : hypot(z.box[0][0] - o[0], z.box[0][1] - o[1], z.box[0][2] - o[2]), w = z.vorrang * 1e4 - t * 10 - neben * 4; if (w > bw) { bw = w; best = z; } } return best; }
    strahl(x, y) { const c = this.kamera; v3.set(x / this.w * 2 - 1, 1 - y / this.h * 2, .5).unproject(c).sub(c.position).normalize(); return [[c.position.x, c.position.y, c.position.z], [v3.x, v3.y, v3.z]]; }
    boden(x, y, hoehe = 0) { const [o, d] = this.strahl(x, y), t = (hoehe - o[1]) / d[1]; return t > 0 ? [o[0] + d[0] * t, hoehe, o[2] + d[2] * t] : null; }
    ins(p) { const c = this.kamera; v3.set(p[0], p[1], p[2]).applyMatrix4(c.matrixWorldInverse); if (v3.z > -c.near) return null; v3.applyMatrix4(c.projectionMatrix); return [(v3.x + 1) / 2 * this.w, (1 - v3.y) / 2 * this.h]; } // Ort in der Welt → Bildpunkte

    /* Kamera */
    fahr(z, dauer) { const l = this.blick.fahr(z.blick ? z.blick() : z, dauer); this.dabei = z.blick && this.stufe === 2 ? z : null; return l; }
    // Steht jemand auf oder setzt sich, während du dabei bist, rückt die Kamera nach. Nur, solange du sie nicht selbst bewegt hast
    nachruecken(f) { const z = this.dabei; if (z?.figur !== f || this.stufe !== 2 || !this.blick) return; if (this.blick.f) return void setTimeout(() => !this.tot && this.nachruecken(f), 500); this.blick.fahr(z.blick(), .9); }
    // Freie Sicht: Was zwischen Kamera und Ziel steht (Wände, Regale, Pflanzen), sinkt in den Boden, und wer im Weg steht, wird ausgeblendet. Beim Zurückgehen ist alles wieder da.
    // punkte: was man sehen soll. Aus mit frei: false an der Bühne oder { bleibt: true } am Netz. Nie versenkt wird, was näher als 90 cm am Ziel steht
    freiraum(p, punkte) {
      if (this.o.frei === false) return; this.freiFuer = punkte || null; const weg = new Map(), c = this.blick.ort(p), l = (punkte || []).map(punkt).map(q => { const w = hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]); return [q, 1 - .9 / max(.91, w)]; });
      if (l.length) for (const n of this.netze) { if (n.o.bleibt || BLEIBT.has(n.o.name)) continue; const g = n.geo; g.boundingBox || g.computeBoundingBox(); const q = g.boundingBox; n.l.forEach((x, i) => { if (!x || x.bleibt) return; m4.copy(n.lage(x)).invert(); const a = v3.set(...c).applyMatrix4(m4).toArray(); for (const [z, bis] of l) { v3.set(...z).applyMatrix4(m4); const b = [v3.x, v3.y, v3.z]; let t0 = 0, t1 = bis; for (let j = 0; j < 3; j++) { const k = 'xyz'[j], d = b[j] - a[j] || 1e-9, u = (q.min[k] - a[j]) / d, v = (q.max[k] - a[j]) / d; t0 = max(t0, min(u, v)); t1 = min(t1, max(u, v)); } if (t1 > t0) { weg.set(n, (weg.get(n) || new Set()).add(i)); return; } } }); }
      for (const n of this.netze) for (const i of new Set([...weg.get(n) || [], ...n.tief.keys()])) this.sinkt.set(n.gr.id + '/' + i, { n, i, ziel: weg.get(n)?.has(i) ? 1 : 0 });
      for (const f of this.leute?.l || []) { const im = l.some(([q]) => { const bis = this.stufe > 2 ? .98 : 1 - 1.5 / max(1.51, hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2])), dx = q[0] - c[0], dz = q[2] - c[2], k = klemm(((f.x - c[0]) * dx + (f.z - c[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1), y = c[1] + (q[1] - c[1]) * k; return k > .02 && k < bis && hypot(c[0] + dx * k - f.x, c[2] + dz * k - f.z) < .34 * f.groesse && y > f.y && y < f.y + 1.8 * f.groesse; }); if (!!f.imWeg !== im) { f.imWeg = im; f.zeig(); } } this.neu();
    }
    sinken(d) { if (!this.sinkt.size) return false; for (const [k, s] of this.sinkt) { const t = s.n.tief, a = t.get(s.i) || 0, e = ruhig.matches ? s.ziel : klemm(a + Math.sign(s.ziel - a) * d * 3.6); e ? t.set(s.i, e) : t.delete(s.i); if (s.n.l[s.i]) s.n.male(s.i); if (e === s.ziel) this.sinkt.delete(k); } return true; }
    // Wächter über die Dreiecke: Sind es zu viele für dieses Gerät, nehmen weiter entfernte Figuren früher das gröbere Netz
    sparen() { const n = this.r.info.render.triangles, g = this.o.dreiecke || (Q().geraet?.mobil || this.g.stufe < 3 ? 1.15e5 : 3.2e5), w = this.blick.ist.weit; if (!this.leute?.crowd) return; if (abs(Math.log(max(.1, w) / max(.1, this.feinW || .1))) > .2) { this.feinW = w; this.feinMax = 1; } if (n > g && this.fein > .2) { this.fein = this.feinMax = this.fein * .8; this.soll = true; } else if (n < g * .6 && this.fein < this.feinMax) this.fein = min(this.feinMax, this.fein * 1.12); } raste(l) { this.blick.rast = l; } heim(dauer) { this.dabei = null; this.blick.stapel.length = 0; const h = this.blick.heim; return this.blick.fahr({ ziel: [h.x, h.y, h.z], weit: h.weit, dreh: h.dreh, neig: h.neig, stufe: 1 }, dauer); }
    get stufe() { return this.blick.stufe; } get kannZurueck() { const B = this.blick; return B.stufe > 1 || !!this.nahe || B.art !== 'ich' && B.soll.weit < B.heim.weit * .7; } // gibt es ein Zurück?
    zurueck() { this.nahe?.zu(); return this.blick.zurueck(); }
    raender(r) { Object.assign(this.rand, r); this.blick.rand(); this.legen = true; this.neu(); } // Platz, den Leisten der Ansicht brauchen, in px
    // Vor einen Bildschirm fahren, bis er das Feld füllt
    vorSchirm(s, dauer) { const r = s.richtung(); this.dabei = null; return this.blick.fahr({ dreh: r.dreh, neig: r.neig, auf: s.raum(), luft: 1.02, stufe: 3, frei: [...s.raum(), s.mitte()] }, dauer); }

    // Stufe 3: heranfahren und dann denselben Schreibtisch gestochen scharf als Fenster zeigen, mit Zeitkapsel, Ja und Nein, Selbst machen. Zurück führt an den Platz
    async nah(id) {
      const s = id instanceof Schirm ? id : this.schirme?.l.find(x => x.id === id), kenn = s?.id || id; if (this.nahe || !kenn) return; let fst = null, ort = null, zu = false; const n = this.nahe = { voll: false, zu: still => { if (zu) return; zu = true; if (this.nahe === n) this.nahe = null; const f = fst; fst = null; if (f) { try { f.gross(false); } catch (e) { /* war schon zu */ } f.weg(); } ort?.remove(); if (!still) this.neu(); } };
      if (s) await this.vorSchirm(s, .55); if (this.tot || this.nahe !== n) return; if (!V.fenster?.stapel) return n.zu(); ort = el('div', 'dr-l'); this.box.append(ort); fst = V.fenster.stapel(kenn, { zeit: true, gross: an => { if (!an && this.nahe === n) { this.nahe = null; setTimeout(() => n.zu(), 0); this.neu(); this.blick.zurueck(); } } }); ort.append(fst.el); fst.gross(true); n.voll = true; this.sag('nah', kenn);
    }

    /* Eingabe */
    eingabe() {
      const c = this.canvas, B = this.blick, f = new Map(), sig = { signal: this.aus.signal }, sn = { ...sig, passive: false }; let spur = [], start = null, zwei = null, zu = false, zuletzt = 0; const ort = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, schiebt = e => B.art === 'schraeg' ? !(e.button === 2 || e.shiftKey) : e.button === 2 || e.shiftKey;
      const paar = () => { const [a, b] = [...f.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: hypot(a.x - b.x, a.y - b.y) || 1, w: Math.atan2(b.y - a.y, b.x - a.x) }; };
      c.addEventListener('pointerdown', e => { if (f.size > 1) return; this.wach = uhr(); try { c.setPointerCapture(e.pointerId); } catch (x) { /* schon weg */ } const [x, y] = ort(e); B.halt(); B.sanft = 0; f.set(e.pointerId, { x, y }); if (f.size === 1) { start = { x, y, t: uhr(), schub: schiebt(e), weg: false }; spur = [[uhr(), x, y]]; zwei = null; } else { start = null; zwei = { ...paar(), roh: B.soll.weit, an: B.soll.weit }; } c.focus({ preventScroll: true }); this.neu(); }, sig);
      c.addEventListener('pointermove', e => { const p = f.get(e.pointerId), [x, y] = ort(e); if (!p) { if (e.pointerType === 'mouse' && uhr() - zuletzt > 60) { zuletzt = uhr(); const z = this.treffer(x, y); if (z !== this.ueber) { this.ueber = z; c.style.cursor = z ? 'pointer' : 'grab'; this.sag('ueber', z?.ding || null); } } return; } const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y; this.wach = uhr();
        if (f.size === 1 && start) { if (!start.weg && hypot(x - start.x, y - start.y) < (e.pointerType === 'mouse' ? 4 : 9)) return; if (!start.weg) { start.weg = true; B.zieht = true; } const ax = start.neu ? dx : x - start.x, ay = start.neu ? dy : y - start.y; start.neu = true; start.schub ? B.schieb(ax, ay) : B.drehe(ax, ay); B.grenz(B.soll, false); spur.push([uhr(), x, y]); if (spur.length > 8) spur.shift(); }
        else if (f.size === 2 && zwei) { const q = paar(); B.zieht = true; zwei.roh *= zwei.d / q.d; B.schieb(q.x - zwei.x, q.y - zwei.y); B.zoom(zwei.d / q.d, q.x, q.y); { const w = dreh(zwei.w, q.w); if (abs(w) < 1) { zwei.dreht = (zwei.dreht || 0) + w; if (zwei.frei) B.soll.dreh += w; else if (abs(zwei.dreht) > .2) zwei.frei = true; } } zu = zwei.roh > zwei.an * 1.45; Object.assign(zwei, q); } this.neu(); }, sn);
      const ende = e => { const p = f.get(e.pointerId); if (!p) return; f.delete(e.pointerId); this.wach = uhr(); if (zwei) { if (!f.size) { zwei = null; if (zu && this.stufe > 1) { zu = false; B.zieht = false; this.zurueck(); return; } zu = false; B.los(); } return; } if (!start) { if (!f.size) B.los(); return; } const s = start; start = null; if (e.type === 'pointercancel') return B.los();
        if (!s.weg) { if (uhr() - s.t < 700) { const z = this.treffer(p.x, p.y); if (z) this.loese(z); else { if (B.art === 'ich') { const q = this.boden(p.x, p.y, B.heim.y - 1.6); if (q && hypot(q[0] - B.ist.x, q[2] - B.ist.z) < 14) B.fahr({ ziel: [q[0], B.ist.y, q[2]] }, .7); } this.sag('leer', { x: p.x, y: p.y }); } } B.los(); return; } const j = uhr(), l = spur.filter(q => j - q[0] < 90); if (l.length > 1 && !ruhig.matches) { const a = l[0], t = max(.012, (j - a[0]) / 1000), vx = (p.x - a[1]) / t, vy = (p.y - a[2]) / t, q = { ...B.soll }; if (s.schub) { B.schieb(vx, vy); B.v.x = klemm(B.soll.x - q.x, -60, 60) * .8; B.v.z = klemm(B.soll.z - q.z, -60, 60) * .8; } else { B.drehe(vx, vy); B.v.d = klemm(B.soll.dreh - q.dreh, -6, 6) * .6; B.v.n = klemm(B.soll.neig - q.neig, -3, 3) * .5; } B.soll = q; } B.los(); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(t, ende, sig); c.addEventListener('contextmenu', e => e.preventDefault(), sig); for (const t of ['gesturestart', 'gesturechange', 'touchmove']) c.addEventListener(t, e => e.preventDefault(), sn);
      c.addEventListener('wheel', e => { e.preventDefault(); this.wach = uhr(); const [x, y] = ort(e), k = e.deltaMode ? 24 : 1; B.halt(); if (this.stufe > 1 && !e.ctrlKey && e.deltaY > 0 && B.soll.weit * exp(e.deltaY * k * .0016) > B.fern * 1.05) return void this.zurueck(); B.zoom(exp(klemm(e.deltaY * k, -160, 160) * (e.ctrlKey ? .01 : .0016)), x, y); B.grenz(B.soll); this.neu(); }, sn);
      // Escape geht eine Stufe zurück, egal wo der Fokus steht. Offene Dialoge und Schreibfelder gehen vor
      addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || !this.kannZurueck || this.gedeckt || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,[contenteditable]')) return; e.preventDefault(); e.stopImmediatePropagation(); this.zurueck(); }, { ...sig, capture: true });
      this.box.addEventListener('keydown', e => { if (e.target !== c || e.ctrlKey || e.metaKey || e.altKey) return; const s = this.h * .16, w = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s], a: [s, 0], d: [-s, 0], w: [0, s], s: [0, -s] }[e.key]; this.wach = uhr(); if (w) { B.halt(); B.art === 'ich' ? w[0] ? B.soll.dreh += w[0] / s * .3 : B.geh(0, w[1] / s * .8) : B.schieb(...w); } else if (e.key === '+' || e.key === '=') B.zoom(.8); else if (e.key === '-') B.zoom(1.25); else if (e.key === 'q' || e.key === 'Q') B.soll.dreh -= .35; else if (e.key === 'e' || e.key === 'E') B.soll.dreh += .35; else if (e.key === 'Home' || e.key === '0') this.heim(); else return; e.preventDefault(); B.grenz(B.soll); this.neu(); }, sig);
    }

    /* Größe und Bildtakt */
    groesse() { const r = this.box.getBoundingClientRect(), w = round(r.width), h = round(r.height); if (w < 2 || h < 2) return; const q = Q().w; if (q && q !== this.letztesQ) { this.letztesQ = q; this.g.pr = q.pr || this.g.pr; } const k = [1, .86, .74, .62][this.k], pr = klemm(this.g.pr * k, .5, 2); if (w === this.w && h === this.h && pr === this.pr) return; this.w = w; this.h = h; this.pr = pr; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.blick.masse(w, h); const S = STIL[this.stil]; if (S.linie) this.u.uT.value.set(S.linie * 2 / w, S.linie * 2 / h, 24); this.u.dW.value.y = max(3, 4.6 * pr); if (this.himmel) this.himmel.material.uniforms.uV.value.set(w / h, max(4, 7 * pr), 0); this.legen = true; this.sag('groesse', { w, h }); this.neu(); }
    // Ein Bild anfordern. schatten: feste Dinge haben sich geändert
    neu(schatten) { if (schatten) this.nachSchatten = true; this.soll = true; if (!this.raf && !this.tot && !this.weg0 && !document.hidden && this.sichtbar !== false) { this.raf = requestAnimationFrame(t => this.bild(t)); } }
    // f(d, zeit) je Bild. Solange f nicht false zurückgibt, zeichnet die Bühne weiter → Abmelden
    takt(f) { this.takte.add(f); this.neu(); return () => this.takte.delete(f); }
    ruhe(an) { this.still = !!an; if (!an) this.neu(); } // Figuren anhalten, etwa hinter einem großen Blatt
    get gedeckt() { return !!(V.Live?.deckt || V.stage?.open && V.stage.covers || this.nahe?.voll); }
    bild(t) {
      this.raf = 0; if (this.tot || this.weg0) return; if (!this.box.isConnected) return this.zu(); if (document.hidden) return; const nochmal = () => { this.raf ||= requestAnimationFrame(x => this.bild(x)); }; if (this.gedeckt) { clearTimeout(this.schlaf); this.schlaf = setTimeout(() => this.neu(), 300); this.vor = 0; return; }
      const roh = this.vor ? t - this.vor : 16; this.vor = t; this.auf0 = (this.auf0 || 0) + min(100, max(0, roh)); if (roh > 0 && roh < 200) { this.mess.ms.push(roh); if (this.mess.ms.length > 50) this.regle(); } const B = this.blick, bewegt = B.zieht || !!B.f || this.warBewegt, leben = !!this.leute?.l.length && !ruhig.matches && !this.still, fps = STIL[this.stil].fps, jetzt = uhr();
      // Bewegt sich die Kamera oder rechnet die Ansicht mit, gibt es jedes Bild. Atmen und tippen Figuren nur vor sich hin, reichen 30, nach einer Weile ohne Eingabe 20
      const ziel = bewegt || this.soll ? 0 : this.takte.size ? 15 : jetzt - this.wach > 20e3 ? 48 : 31; if (this.auf0 < ziel) return nochmal(); const d = min(.1, this.auf0 / 1000); this.auf0 = 0; const js = uhr(); this.soll = false; this.zeit += leben || this.takte.size ? d : 0; this.u.uZ.value = this.zeit; let weiter = false;
      this.warBewegt = B.schritt(d); if (this.knopf && this.knopf.hidden === this.kannZurueck) this.knopf.hidden = !this.kannZurueck; weiter ||= this.warBewegt; if (this.warBewegt) this.legen = true; for (const f of [...this.takte]) try { if (f(d, this.zeit) !== false) weiter = true; } catch (e) { console.error(e); this.takte.delete(f); }
      if (this.leute?.crowd) { let ld = d; if (fps && leben) { this.stopp = (this.stopp || 0) + d; ld = this.stopp >= 1 / fps - .004 ? this.stopp : 0; if (ld) this.stopp = 0; } if (ld || !leben) { this.lz = (this.lz || 0) + (leben ? ld : 0); if (this.leute.schritt(this.lz, leben ? ld : 0) && leben) weiter = true; if (leben) this.legen = true; } else if (leben) weiter = true; } const ruf = this.marken.schritt(); if (ruf && !ruhig.matches && !this.still) weiter = true;
      this.flecken.schritt(); const faellig = this.schirme?.schritt(jetzt, d) ?? 1e9; if (faellig < 0) weiter = true; if (this.nachSchatten && this.schattig) { this.nachSchatten = false; this.schattenFeld(); this.r.shadowMap.needsUpdate = true; }
      this.r.info.reset(); this.r.render(this.szene, this.kamera); this.mess.bilder++; if (this.schilder.length && this.legen) { this.legen = false; this.ordnen(d); if (this.legen) weiter = true; } if (this.fokus) { const q = this.feldVon(this.fokus); this.ring.hidden = !q; if (q) this.ring.style.cssText = `transform:translate(${q[0] - 6}px,${q[1] - 6}px);width:${q[2] + 12}px;height:${q[3] + 12}px`; } const e = uhr() - js; this.mess.js.push(e); if (this.mess.js.length > 120) this.mess.js.shift();
      this.nahe?.schritt?.(); if (this.sinken(d)) weiter = true; this.sparen(); if (weiter || this.soll) nochmal(); else { this.vor = 0; this.auf0 = 99; if (faellig < 1e9) { clearTimeout(this.schlaf); this.schlaf = setTimeout(() => this.neu(), klemm(faellig - uhr(), 30, 3000)); } }
    }
    schattenFeld() { const s = this.sonne, c = s.shadow.camera; let a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9], n = 0; this.szene.traverse(m => { if (!m.isInstancedMesh || !m.castShadow || !m.visible) return; m.boundingSphere || m.computeBoundingSphere(); const q = m.boundingSphere; if (!(q.radius > 0)) return; n++; a = [min(a[0], q.center.x - q.radius), min(a[1], q.center.y - q.radius), min(a[2], q.center.z - q.radius)]; b = [max(b[0], q.center.x + q.radius), max(b[1], q.center.y + q.radius), max(b[2], q.center.z + q.radius)]; }); if (!n) return; const m = a.map((x, i) => (x + b[i]) / 2), r = min(80, hypot(b[0] - a[0], b[2] - a[2]) / 2 + 1); s.target.position.set(...m); s.target.updateMatrixWorld(); s.position.copy(s.target.position).addScaledVector(this.u.dL.value, r * 2); Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: .5, far: r * 4 }); c.updateProjectionMatrix(); s.updateMatrixWorld(); }
    // Wird es zu langsam, sinkt zuerst die Schärfe. Von Hand gewählte Stufen bleiben, wie sie sind
    regle() { const l = this.mess.ms.sort((a, b) => a - b), m = l[l.length >> 1]; this.mess.takt = m; this.mess.ms = []; if (Q().hand || !this.bereit || this.festK) return; if (this.vorher) { if (m > this.vorher * .93) { this.k--; this.festK = true; this.groesse(); } this.vorher = 0; if (this.festK) return; } // Hilft weniger Schärfe nicht, bremst etwas anderes, etwa der Stromsparmodus. Dann bleibt das Bild scharf
      const soll = 1000 / (Q().hz || 60); if (m > soll * 1.6 && m > 20) { this.gut = 0; if (++this.lahm >= 2 && this.k < 3) { this.lahm = 0; this.vorher = m; this.k++; this.groesse(); } } else { this.lahm = 0; if (m < soll * 1.15 && ++this.gut > 14 && this.k > 0 && !this.hoch) { this.hoch = true; this.k--; this.groesse(); } } }
    mass() { const i = this.r.info, m = this.mess.js.slice().sort((a, b) => a - b), rt = this.schirme ? AT * AT * 4 : 0, sh = this.schattig ? this.sonne.shadow.mapSize.x ** 2 * 4 : 0; return { stil: this.stil, stufe: this.g.stufe, pr: this.pr, aufrufe: i.render.calls, dreiecke: i.render.triangles, texturen: i.memory.textures, geometrien: i.memory.geometries, programme: i.programs?.length, mb: +((rt + sh + (this.leute?.crowd ? 64 * 60 * 16 * 1.4 + 1.3e6 : 0) + (this.kneteT ? 87e3 : 0)) / 1048576).toFixed(1), js: +(m[m.length >> 1] || 0).toFixed(2), js95: +(m[m.length * .95 | 0] || 0).toFixed(2), bilder: this.mess.bilder, gemalt: this.schirme?.gemalt || 0 }; }

    /* Aufräumen: danach ist nichts mehr da, auch der Grafikkontext nicht */
    zu() {
      if (this.tot) return; this.tot = true; if (offen === this) offen = null; cancelAnimationFrame(this.raf); clearTimeout(this.schlaf); clearTimeout(this.wegUhr); this.aus.abort(); this.ro.disconnect(); this.io.disconnect(); this.mo.disconnect(); this.so?.disconnect(); if (this.wegStatus) { clearTimeout(this.wegStatus.los); this.wegStatus(); } this.nahe?.zu(true); this.blick.halt(); for (const f of this.leute?.l || []) f.ankunft?.(false);
      const geo = new Set(), mat = new Set(); this.szene.traverse(m => { if (m.geometry) geo.add(m.geometry); for (const x of [m.material].flat()) if (x) mat.add(x); m.customDepthMaterial && mat.add(m.customDepthMaterial); if (m.isInstancedMesh) m.dispose(); }); this.leute?.zu(); this.schirme?.zu(); this.flecken.zu(); this.marken.zu(); for (const g of [...geo, ...this.formen.values()]) g.dispose(); for (const m of [...mat, ...this.stoffe.values()]) m.dispose(); this.tusche?.dispose(); this.kneteT?.dispose(); this.sonne.shadow?.map?.dispose(); this.szene.clear();
      try { this.r.dispose(); this.r.forceContextLoss(); } catch (e) { /* schon weg */ } this.canvas.width = this.canvas.height = 1; this.box.remove(); this.schilder.length = this.ziele.length = 0; this.takte.clear(); this.formen.clear(); this.stoffe.clear(); this.ohren = {}; this.weckt(); this.istFertig(this);
    }
  }
  const huelle = (q, m) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < 8; i++) { v3.set(i & 1 ? q.max.x : q.min.x, i & 2 ? q.max.y : q.min.y, i & 4 ? q.max.z : q.min.z).applyMatrix4(m); const p = [v3.x, v3.y, v3.z]; for (let j = 0; j < 3; j++) { a[j] = min(a[j], p[j]); b[j] = max(b[j], p[j]); } } return [a, b]; };

  let geht; const kann = () => geht ??= (() => { if (!T) return false; const g = Q().geraet; if (g) return !!g.webgl2; try { const c = document.createElement('canvas'), x = c.getContext('webgl2'); if (!x) return false; x.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch (e) { return false; } })();
  V.drei = {
    get kann() { return kann() && Q().w?.stufe !== 0; }, get offen() { return offen; }, stile: Object.keys(NR), form, moebel, farben, GELB, GRUEN, Buehne,
    misch: (a, b, t) => '#' + F(a, b, t).getHexString(), // zwei Farben mischen → '#rrggbb'
    // Bühne öffnen. Eine schon offene wird geschlossen. null, wenn das Gerät kein 3D zeigt: dann stellt die Ansicht dieselben Inhalte flach dar
    auf(host, o = {}) { if (!V.drei.kann) return null; offen?.zu(); try { return offen = new Buehne(host, o); } catch (e) { console.error(e); geht = false; return null; } },
    // Vorab laden, etwa solange die Auswahl offen ist: Figurennetze entstehen in kleinen Häppchen
    vorab: () => kann() ? V.Crowd.warm((Q().w?.stufe || 2) >= 4 ? 2 : (Q().w?.stufe || 2) >= 2 ? 1 : 0) : Promise.resolve(null),
  };
}
