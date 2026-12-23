// Schlanke Nachbearbeitung: Szene -> kleines Leuchten -> EIN Schlussdurchgang (Leuchten, Tonwerte, Farbe, Vignette, Entstreifung, auf Wunsch FXAA).
// Stufe 1 zeichnet direkt auf die Leinwand (Tonwerte im Material), Stufe 2 und 3 über ein HDR-Ziel. Farbsaum gibt es absichtlich nicht.
{
  const T = THREE, HALF = 1016, R11 = 35899, RGB = 1022, RGBA = 1023, LIN = 1006;
  const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', kopf = 'varying highp vec2 u;uniform sampler2D a;uniform highp vec2 t;';
  const F = {
    // Erste Verkleinerung auf ein Viertel: vier Griffe zwischen die Texel lesen alle 16 Bildpunkte. Karis-Gewicht gegen Flimmern, weiche Schwelle.
    hell: `uniform mediump float schwelle,knie;mediump vec3 h(highp vec2 p){mediump vec3 c=min(texture2D(a,p).rgb,vec3(24.));mediump float m=max(c.r,max(c.g,c.b)),s=clamp(m-schwelle+knie,0.,2.*knie);s=s*s/(4.*knie+1e-4);return c*(max(s,m-schwelle)/max(m,1e-4));}
      void main(){mediump vec3 s=vec3(0.);mediump float w=0.;for(int i=0;i<4;i++){mediump vec3 c=h(u+t*(vec2(i&1,i>>1)*2.-1.));mediump float k=1./(1.+max(c.r,max(c.g,c.b)));s+=c*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`,
    // Dual Filter (Bjørge, Arm 2015): 5 Griffe hinunter, 8 hinauf
    ab: 'void main(){mediump vec3 c=texture2D(a,u).rgb*4.;c+=texture2D(a,u-t).rgb+texture2D(a,u+t).rgb+texture2D(a,u+vec2(t.x,-t.y)).rgb+texture2D(a,u+vec2(-t.x,t.y)).rgb;gl_FragColor=vec4(c*.125,1.);}',
    auf: 'uniform mediump float kraft;void main(){mediump vec3 c=texture2D(a,u+vec2(-t.x*2.,0.)).rgb+texture2D(a,u+vec2(t.x*2.,0.)).rgb+texture2D(a,u+vec2(0.,t.y*2.)).rgb+texture2D(a,u+vec2(0.,-t.y*2.)).rgb;c+=2.*(texture2D(a,u+t).rgb+texture2D(a,u-t).rgb+texture2D(a,u+vec2(t.x,-t.y)).rgb+texture2D(a,u+vec2(-t.x,t.y)).rgb);gl_FragColor=vec4(c*(kraft/12.),1.);}',
    ende: `uniform sampler2D b;uniform mediump float leuchten,vig,satt,kontrast,kippM,kippB,kippR;uniform mediump vec3 licht,schatten;
      #include <tonemapping_pars_fragment>
      mediump vec3 ton(mediump vec3 c){
        #if TON == 7
          return NeutralToneMapping(c);
        #elif TON == 6
          return AgXToneMapping(c);
        #elif TON == 4
          return ACESFilmicToneMapping(c);
        #else
          return clamp(c*toneMappingExposure,0.,1.);
        #endif
      }
      mediump vec3 srgb(mediump vec3 c){return mix(1.055*pow(c,vec3(.41666))-.055,c*12.92,vec3(lessThanEqual(c,vec3(.0031308))));}
      #if FXAA == 1
        // FXAA im selben Durchgang: Helligkeit wird für die Kantensuche billig zusammengedrückt, gemischt wird in HDR mit Karis-Gewicht
        mediump float hl(mediump vec3 c){mediump float l=dot(c,vec3(.299,.587,.114));return sqrt(l/(1.+l));} mediump vec4 kw(mediump vec3 c){mediump float k=1./(1.+max(c.r,max(c.g,c.b)));return vec4(c*k,k);}
        mediump vec3 bild(){mediump vec3 m=texture2D(a,u).rgb;mediump float M=hl(m),A=hl(texture2D(a,u+t*vec2(-1.,-1.)).rgb),B=hl(texture2D(a,u+t*vec2(1.,-1.)).rgb),C=hl(texture2D(a,u+t*vec2(-1.,1.)).rgb),D=hl(texture2D(a,u+t).rgb),lo=min(M,min(min(A,B),min(C,D))),hi=max(M,max(max(A,B),max(C,D)));
          if(hi-lo<max(.04,hi*.12))return m; mediump vec2 d=vec2((C+D)-(A+B),(A+C)-(B+D));d=clamp(d/(min(abs(d.x),abs(d.y))+max((A+B+C+D)*.03125,.0078)),-8.,8.);highp vec2 q=d*t;
          mediump vec4 x=kw(texture2D(a,u-q*.1667).rgb)+kw(texture2D(a,u+q*.1667).rgb),y=x*.5+.25*(kw(texture2D(a,u-q*.5).rgb)+kw(texture2D(a,u+q*.5).rgb));mediump float l=hl(y.rgb/y.a);return l<lo||l>hi?x.rgb/x.a:y.rgb/y.a;}
      #elif defined(KIPP)
        // Tilt-Shift nur auf Stufe 3: acht Griffe, Radius wächst mit dem Abstand vom scharfen Band
        mediump vec3 bild(){mediump float r=smoothstep(kippB,kippB+.42,abs(u.y-kippM))*kippR;mediump vec3 m=texture2D(a,u).rgb;if(r<.4)return m;mediump float p=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;mediump vec4 s=vec4(m/(1.+m.g),1./(1.+m.g));
          for(int i=0;i<8;i++){mediump float f=float(i),q=sqrt((f+.5)/8.)*r,w=f*2.39996+p;mediump vec3 c=texture2D(a,u+vec2(cos(w),sin(w))*q*t).rgb;s+=vec4(c,1.)/(1.+c.g);}return s.rgb/s.a;}
      #else
        #define bild() texture2D(a,u).rgb
      #endif
      void main(){mediump vec3 c=bild();
        #ifdef LEUCHTEN
          c+=texture2D(b,u).rgb*leuchten;
        #endif
        mediump vec2 q=u-.5;c*=1.-vig*smoothstep(.12,.62,dot(q,q)*1.6); c=ton(c);
        mediump float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,satt)*mix(schatten,licht,smoothstep(0.,.7,l));c=clamp((c-.18)*kontrast+.18,0.,1.); // Farbe: Schatten kühl, Lichter warm
        c=srgb(c);c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; // gegen Streifen in Verläufen
        
        #if FXAA == 2
          gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114)));
        #else
          gl_FragColor=vec4(c,1.); // Alpha muss 1 sein, sonst hellt die Seite die Leinwand auf
        #endif
      }`,
    // FXAA als eigener zweiter Durchgang auf dem fertigen Bild, Helligkeit liegt im Alpha
    fxaa: `void main(){mediump vec4 m=texture2D(a,u);mediump float A=texture2D(a,u+t*vec2(-1.,-1.)).a,B=texture2D(a,u+t*vec2(1.,-1.)).a,C=texture2D(a,u+t*vec2(-1.,1.)).a,D=texture2D(a,u+t).a,lo=min(m.a,min(min(A,B),min(C,D))),hi=max(m.a,max(max(A,B),max(C,D)));
      if(hi-lo<max(.0312,hi*.11)){gl_FragColor=vec4(m.rgb,1.);return;}mediump vec2 d=vec2((C+D)-(A+B),(A+C)-(B+D));d=clamp(d/(min(abs(d.x),abs(d.y))+max((A+B+C+D)*.03125,.0078)),-8.,8.);highp vec2 q=d*t;
      mediump vec4 x=.5*(texture2D(a,u-q*.1667)+texture2D(a,u+q*.1667)),y=x*.5+.25*(texture2D(a,u-q*.5)+texture2D(a,u+q*.5));gl_FragColor=vec4(y.a<lo||y.a>hi?x.rgb:y.rgb,1.);}`,
  };
  V.Post = class {
    // stufe: 1 direkt, 2 mittel, 3 stark. msaa: 0, 2, 4. fxaa: 0 aus, 1 im Schlussdurchgang, 2 eigener Durchgang. ton: 7 Khronos Neutral, 6 AgX, 4 ACES.
    constructor(r, o = {}) {
      this.r = r; const gl = this.gl = r.getContext(); this.o = { stufe: 2, msaa: 4, fxaa: 0, ton: 7, schwelle: 1.35, knie: .2, leuchten: .4, vig: .16, satt: 1, kontrast: 1.03, belichtung: 1.1, licht: '#fffdf9', schatten: '#f4f7ff', kipp: false, kippM: .5, kippB: .16, kippR: 5, ...o };
      // 4 Byte je Bildpunkt statt 8: reicht für HDR ohne Alpha. Ohne EXT_color_buffer_float (0,03 % der Geräte) geht es in RGBA16F oder zuletzt RGBA8.
      this.typ = gl.getExtension('EXT_color_buffer_float') ? { type: R11, format: RGB } : gl.getExtension('EXT_color_buffer_half_float') ? { type: HALF, format: RGBA } : { type: 1009, format: RGBA };
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2)); // ein Dreieck statt zwei: keine Naht über die Diagonale
      this.q = new T.Mesh(g); this.q.frustumCulled = false; this.sz = new T.Scene(); this.sz.add(this.q); this.cam = new T.PerspectiveCamera(); this.p = new T.Vector2(); this.m = {}; this.ziel = null; this.kette = []; this.w = this.h = 0; const f = v => ({ value: v }); this.treuU = { tAn: f(0), tB: f(1), tK: f(1), tL: f(new T.Color()), tS: f(new T.Color()) }; this.setze({});
    }
    mat(n, uni = {}, def = {}) { return this.m[n] ||= new T.ShaderMaterial({ name: 'post-' + n, vertexShader: vs, fragmentShader: kopf + F[n], defines: def, uniforms: { a: { value: null }, t: { value: new T.Vector2() }, ...uni }, depthTest: false, depthWrite: false, toneMapped: false, blending: n === 'auf' ? T.AdditiveBlending : 0 }); }
    setze(o) { // Werte ändern; Stufe, MSAA, FXAA und Tonkurve bauen neu
      const O = Object.assign(this.o, o); if (O.fxaa === 1) O.kipp = false; this.r.toneMapping = O.stufe === 1 ? O.ton : 0; this.r.toneMappingExposure = O.belichtung; const q = this.treuU; q.tAn.value = O.stufe > 1 && O.ton === 7 ? 1 : 0; q.tB.value = O.belichtung; q.tK.value = O.kontrast; q.tL.value.set(O.licht); q.tS.value.set(O.schatten); if (O.stufe === 1) return this.frei(); const v = x => ({ value: x });
      this.m.ende?.dispose(); delete this.m.ende; this.mat('ende', { b: v(null), leuchten: v(O.leuchten * (O.stufe === 3 ? .5 : .75)), vig: v(O.vig), satt: v(O.satt), kontrast: v(O.kontrast), licht: v(new T.Color(O.licht)), schatten: v(new T.Color(O.schatten)), toneMappingExposure: v(O.belichtung), kippM: v(O.kippM), kippB: v(O.kippB), kippR: v(O.kippR) }, { TON: O.ton, FXAA: O.fxaa, ...(O.leuchten > 0 ? { LEUCHTEN: 1 } : {}), ...(O.kipp && O.stufe === 3 ? { KIPP: 1 } : {}) });
      this.mat('hell', { schwelle: v(1), knie: v(.3) }); this.m.hell.uniforms.schwelle.value = O.schwelle; this.m.hell.uniforms.knie.value = O.knie; this.w = 0;
    }
    frei() { this.ziel?.dispose(); this.bunt?.dispose(); this.kette.forEach(t => t.dispose()); this.ziel = this.bunt = null; this.kette = []; this.w = 0; }
    groesse(w, h) { // Ziele anlegen: Szene voll, Leuchten ab einem Viertel
      this.frei(); this.w = w; this.h = h; const RT = V.RT(this.r), O = this.o, z = (a, b, x = {}) => new RT(a, b, { ...this.typ, minFilter: LIN, magFilter: LIN, depthBuffer: false, generateMipmaps: false, ...x });
      this.ziel = z(w, h, { depthBuffer: true, samples: O.fxaa ? 0 : Math.min(O.msaa, this.gl.getParameter(this.gl.MAX_SAMPLES)), resolveDepthBuffer: false }); if (O.fxaa === 2) this.bunt = z(w, h, { type: 1009, format: RGBA });
      if (O.leuchten > 0) for (let i = 0, a = w / 4, b = h / 4; i < (O.stufe === 3 ? 5 : 3); i++, a /= 2, b /= 2) this.kette.push(z(Math.max(2, a | 0), Math.max(2, b | 0)));
    }
    zug(n, von, nach, fx = 1) { const m = this.m[n] || this.mat(n, n === 'auf' ? { kraft: { value: 1 } } : {}), u = m.uniforms; u.a.value = von.texture; u.t.value.set(fx / von.width, fx / von.height); this.q.material = m; this.r.setRenderTarget(nach); this.r.render(this.sz, this.cam); }
    wegwerfen(t) { // Kachel-GPUs: MSAA-Farbe und Tiefe nach dem Auflösen nicht in den Speicher schreiben. Three 0.187 tut das nur im Oculus-Browser.
      const gl = this.gl, p = this.r.properties.get(t), ms = p.__webglMultisampledFramebuffer, s = this.r.state; if (ms) { s.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); s.bindFramebuffer(gl.READ_FRAMEBUFFER, null); } else if (t.depthBuffer) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    }
    render(s, cam) {
      const r = this.r, O = this.o; if (O.stufe === 1) { r.setRenderTarget(null); r.render(s, cam); return; }
      const p = r.getDrawingBufferSize(this.p); if (p.x !== this.w || p.y !== this.h) this.groesse(p.x, p.y);
      r.setRenderTarget(this.ziel); r.render(s, cam); this.wegwerfen(this.ziel);
      const ac = r.autoClear, sm = r.shadowMap.autoUpdate, sn = r.shadowMap.needsUpdate, K = this.kette; r.autoClear = false; r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
      if (K.length) { this.zug('hell', this.ziel, K[0], 1); for (let i = 1; i < K.length; i++) this.zug('ab', K[i - 1], K[i], 1); for (let i = K.length - 1; i > 0; i--) this.zug('auf', K[i], K[i - 1], .5); this.m.ende.uniforms.b.value = K[0].texture; }
      this.zug('ende', this.ziel, this.bunt); if (this.bunt) this.zug('fxaa', this.bunt, null); r.autoClear = ac; r.shadowMap.autoUpdate = sm; r.shadowMap.needsUpdate = sn;
    }
    dispose() { this.frei(); for (const n in this.m) this.m[n].dispose(); this.q.geometry.dispose(); }
  };
  // Farbtreue Bildschirme: rechnet Tonkurve und Farbkorrektur vorweg zurück, damit die Oberfläche auf den Displays ihre echten Farben behält.
  // mat: MeshBasicMaterial mit map. Hellstes Weiß ist rund 244 statt 252, sonst würde es in das Leuchten laufen.
  V.treu = (mat, post) => { mat.toneMapped = false; mat.onBeforeCompile = s => { Object.assign(s.uniforms, post.treuU); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float tAn,tB,tK;uniform vec3 tL,tS;
      vec3 treu(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722));c=(c-.18)/tK+.18;c=max(c/mix(tS,tL,smoothstep(0.,.7,l)),0.);float n=max(c.r,max(c.g,c.b));if(n>.93){c*=.93/n;n=.93;}if(n>.76){float p=.0576/(1.-n)+.52;c=(n+(c-n)*(.15*(p-n)+1.))*p/n;}float x=max(0.,min(c.r,min(c.g,c.b)));return(c+(x<.04?.4*sqrt(x)-x:.04))/tB;}`)
      .replace('#include <opaque_fragment>', 'if(tAn>.5)outgoingLight=treu(outgoingLight);\n#include <opaque_fragment>'); }; mat.customProgramCacheKey = () => 'treu'; mat.needsUpdate = true; return mat; };
}
// Post zum Anfassen: Brief, Briefkasten und Paket für jede 3D-Ansicht. Der Zustand steckt in der Form: Siegel oder Aufkleber = von welchem Kunden,
// Fahne oben = es ist Post da, so viele Briefe schauen heraus. Zeichen kommen aus V.logo.bild, also ohne Bilddatei.
//   V.postModell.brief({ kunde: 'donautal', farbe: '#dd9322' }) → { g, rand, setze(kunde, farbe) }   liegt flach, 1,7 × 1,15 m, Vorderseite nach oben
//   V.postModell.kasten({ neu: 2 }) → { g, setze(n) }   1,9 m hoch, Schlitz nach vorne (+z)      V.postModell.paket({ kunde: 'wachau' }) → { g, setze(kunde) }
//   o.netz(kit) baut das Netz mit eigenem Material, o.bild(textur) das Material des Zeichens, o.frisch() liefert den Kunden bei jedem Erscheinen neu
{
  const T = THREE, PAPIER = '#fffaf0'; let stoff, lager = {};
  const netz = (k, o) => { if (o.netz) return o.netz(k); return k.mesh(stoff ||= new T.MeshLambertMaterial({ vertexColors: true })); };
  const textur = id => lager[id] ||= (() => { const t = new T.CanvasTexture(V.logo ? V.logo.bild(id, 128, { rund: 0 }) : document.createElement('canvas')); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; })();
  // Dreieckige Lasche als dünnes Prisma: a, b, c sind Punkte [x, z], h die Höhe über dem Tisch. Von Hand, weil vendor/three nur die gebrauchten Teile enthält
  const lasche = (k, f, h, a, b, c, d = .022) => { if ((b[1] - a[1]) * (c[0] - a[0]) < (b[0] - a[0]) * (c[1] - a[1])) [b, c] = [c, b]; const p = [], P = (q, y) => p.push(q[0], y, q[1]), g = new T.BufferGeometry(); P(a, h + d); P(b, h + d); P(c, h + d); for (const [u, v] of [[a, b], [b, c], [c, a]]) { P(u, h); P(v, h); P(v, h + d); P(u, h); P(v, h + d); P(u, h + d); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.slice(), 3)); return k.add(g, f, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0); };
  const zeichen = (id, r, o, rund) => { const g = rund ? new T.CircleGeometry(r, 28) : new T.PlaneGeometry(r * 2, r * 2), t = textur(id), m = new T.Mesh(g, o.bild ? o.bild(t) : new T.MeshBasicMaterial({ map: t })); m.castShadow = false; m.zeige = x => { const n = textur(x); if (m.material.map !== n) { m.material.map = n; m.material.needsUpdate = true; } }; return m; };

  V.postModell = {
    brief(o = {}) {
      const g = new T.Group(), k = new V.Kit(3), W = .85, D = .575; k.box(1.7, .08, 1.15, PAPIER, 0, 0, 0);
      lasche(k, '#efe4cb', .082, [-W, -D], [-W, D], [-.08, 0]); lasche(k, '#efe4cb', .082, [W, D], [W, -D], [.08, 0]); lasche(k, '#fbf3e0', .096, [-W, D], [W, D], [0, -.06]); lasche(k, '#e6d5b1', .114, [W, -D], [-W, -D], [0, .2]); k.cyl(.262, .262, .03, '#ffffff', 0, .132, .13, 28);
      const rand = new T.Mesh(new T.BoxGeometry(1.86, .06, 1.31), new T.MeshBasicMaterial({ color: o.farbe || '#ffb54a' })), siegel = zeichen(o.kunde || 'mail', .225, o, true); rand.position.y = .03; siegel.rotation.x = -Math.PI / 2; siegel.position.set(0, .166, .13); g.add(netz(k, o), rand, siegel);
      const b = { g, rand, setze(kunde, farbe) { if (kunde) siegel.zeige(kunde); if (farbe) rand.material.color.set(farbe); } };
      if (o.frisch) { let an = true; Object.defineProperty(g, 'visible', { get: () => an, set: x => { if (x && !an) b.setze(o.frisch()); an = x; } }); b.setze(o.frisch()); } return b;
    },
    kasten(o = {}) {
      const g = new T.Group(), k = new V.Kit(5), f = o.farbe || '#ffb000', dunkel = '#5b4312'; k.cyl(.07, .07, 1, '#55626c', 0, 0, 0, 10).cyl(.3, .34, .06, '#39444d', 0, 0, 0, 16).box(.78, .56, .5, f, 0, .98, 0).add(new T.CylinderGeometry(.25, .25, .78, 20, 1, false, 0, Math.PI), f, 0, 1.54, 0, 0, 0, Math.PI / 2, 1, 1, 1, 0);
      k.box(.86, .05, .56, '#fff3d6', 0, 1.5, 0).box(.5, .07, .02, dunkel, 0, 1.36, .252).box(.6, .03, .1, '#fff3d6', 0, 1.44, .29); const fahne = new T.Group(), fk = new V.Kit(6); fk.box(.04, .46, .05, '#c42b2b', 0, 0, 0).box(.04, .17, .26, '#c42b2b', 0, .3, .13); fahne.add(netz(fk, o)); fahne.position.set(.42, 1.36, .05);
      const briefe = [0, 1, 2].map(i => { const b = new V.Kit(7); b.box(.42, .3, .018, PAPIER, 0, 0, 0).add(new T.CylinderGeometry(.15, .15, .01, 3), '#e6d5b1', 0, .21, .012, Math.PI / 2, 0, 0, 1.3, 1, .6, 0); const m = netz(b, o); m.position.set((i - 1) * .04, 1.3 + i * .035, .5 + i * .015); m.rotation.set(-1.2, (i - 1) * .1, 0, 'YXZ'); return m; }); g.add(netz(k, o), fahne, ...briefe);
      const s = { g, setze(n) { briefe.forEach((b, i) => { b.visible = i < n; }); fahne.rotation.x = n > 0 ? 0 : Math.PI / 2; } }; s.setze(o.neu || 0); return s;
    },
    paket(o = {}) {
      const g = new T.Group(), k = new V.Kit(8), w = .9, h = .62, d = .7; k.box(w, h, d, '#cfa878', 0, 0, 0).box(.15, h + .008, d + .008, '#ecd9b4', 0, 0, 0).box(w + .006, .02, .012, '#a88353', 0, h - .012, 0).box(.46, .34, .01, '#ffffff', -.0, .13, d / 2 + .006); const z = zeichen(o.kunde || 'mail', .13, o); z.position.set(0, .3, d / 2 + .014); g.add(netz(k, o), z); return { g, setze: z.zeige };
    },
  };
}
