// Schweben: Himmel und Wolkenmeer. Klassisches Skript, braucht nur das globale THREE (Bündel r187 des Spiels genügt, keine weiteren Ausfuhren nötig).
//
//   const himmel = new Schweben.Himmel({ stufe: 1, meer: -15 });   // 0 = schwaches Handy, 1 = Handy/Büro-PC, 2 = Grafikkarte
//   scene.add(himmel.gruppe);
//   himmel.setStimmung('tag', true);                                // 'morgen' | 'tag' | 'abend' | 'nacht' oder himmel.setStunde(17.5)
//   himmel.setPlattformen([{ x, z, r, y, farbe }]);                 // Schatten und Triebwerkslicht auf den Wolken
//   je Bild: himmel.update(dt, camera); himmel.anwenden({ sonne, hemi, nebel });
//
// Zwei Zeichenaufrufe, beide deckend (kein Mischen). Das Rauschen liegt fertig in EINER 256er-Textur mit Mipmaps,
// der Shader rechnet kein Rauschen mehr. Texturzugriffe je Pixel im Meer: Stufe 0 = 3, Stufe 1 = 4, Stufe 2 = 6 (nachts 8); in der Kuppel 0, 5, 8.
// Eigener Code, keine Übernahme aus fremden Shadern.
window.Schweben = window.Schweben || {};
{
  const T = THREE, S = window.Schweben;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

  // Das Spielbündel führt DataTexture und die Zahlenkonstanten nicht aus. Beides ist über Texture und feste Werte erreichbar.
  const WIEDERHOLEN = 1000, RAND = 1001, LINEAR = 1006, MIPMAP = 1008;
  S.datenTextur = (data, w, h, { wdh = false, mip = false, aniso = 1 } = {}) => {
    const t = new T.Texture({ data, width: w, height: h }); t.isDataTexture = true; t.flipY = false; t.unpackAlignment = 1;
    t.wrapS = t.wrapT = wdh ? WIEDERHOLEN : RAND; t.magFilter = LINEAR; t.minFilter = mip ? MIPMAP : LINEAR; t.generateMipmaps = mip; t.anisotropy = aniso; t.needsUpdate = true; return t;
  };

  // Kachelbares Rauschen auf der CPU: gleich auf jedem Gerät, überlebt einen Kontextverlust. Einmalig, unter Volllast 75 bis 100 ms gemessen.
  // R,G = Steigung der Höhe (für das Licht), B = Höhe (Kuppeln auf Kuppeln, wie Blumenkohl), A = weiche Bedeckung.
  const STEIG = 9;
  S.rauschen = (n = 256, seed = 7) => {
    let s = seed | 0; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const H = new Float32Array(n * n), C = new Float32Array(n * n);
    const kuppeln = (f, amp) => { // größte Kuppel aus den neun Nachbarzellen
      const px = new Float32Array(f * f), py = new Float32Array(f * f), pa = new Float32Array(f * f); for (let i = 0; i < f * f; i++) { px[i] = .15 + rnd() * .7; py[i] = .15 + rnd() * .7; pa[i] = .62 + rnd() * .38; }
      for (let y = 0; y < n; y++) { const v = y / n * f, cy = v | 0, fy = v - cy; for (let x = 0; x < n; x++) { const u = x / n * f, cx = u | 0, fx = u - cx; let m = 0;
        for (let j = -1; j <= 1; j++) { const yy = (cy + j + f) % f; for (let i = -1; i <= 1; i++) { const k = yy * f + (cx + i + f) % f, dx = i + px[k] - fx, dy = j + py[k] - fy, h = pa[k] * (1 - (dx * dx + dy * dy) * 1.15); if (h > m) m = h; } } H[y * n + x] += m * amp; } }
    };
    const weich = (f, amp) => { const g = new Float32Array(f * f).map(rnd), q = t => t * t * (3 - 2 * t); for (let y = 0; y < n; y++) { const v = y / n * f, cy = v | 0, ty = q(v - cy), y1 = (cy + 1) % f; for (let x = 0; x < n; x++) { const u = x / n * f, cx = u | 0, tx = q(u - cx), x1 = (cx + 1) % f, a = g[cy * f + cx], b = g[cy * f + x1], c = g[y1 * f + cx], d = g[y1 * f + x1]; C[y * n + x] += (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty) * amp; } } };
    kuppeln(5, .6); kuppeln(11, .29); kuppeln(23, .11); weich(3, .5); weich(6, .3); weich(13, .2);
    const norm = a => { let lo = 1e9, hi = -1e9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } const k = 1 / (hi - lo); for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k; }; norm(H); norm(C);
    const out = new Uint8Array(n * n * 4), b = v => Math.round(clamp(v) * 255);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, gx = (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) * n / 2, gy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * n / 2; out[i * 4] = b(gx / STEIG / 2 + .5); out[i * 4 + 1] = b(gy / STEIG / 2 + .5); out[i * 4 + 2] = b(H[i]); out[i * 4 + 3] = b(C[i]); }
    return out;
  };

  // Farbtafeln. zenit/horizont/glut: Himmel. licht/schatten/tal/tief: Wolken von oben nach unten. sonne/hemi/boden: Licht für die Spielwelt.
  // dir = Sonne am Himmel (abends von hinten, das macht die Stimmung), schein = Lichtrichtung für die Räume (abends von vorn links, sonst sind alle Vorderseiten schwarz).
  S.stimmungen = {
    nacht:  { zenit: '#0a1230', horizont: '#33477c', glut: '#6f8fe0', licht: '#8ea6e2', schatten: '#34437a', tal: '#222e5c', tief: '#0b1330', sonne: '#a9c0ff', staerke: .7, hemi: '#7f93cf', boden: '#4a4f78', hemiStaerke: 1.75, glutKraft: .35, sterne: 1, leuchten: 1, dir: [-.42, .6, -.45], schein: [-.3, .8, .4] },
    morgen: { zenit: '#5a92da', horizont: '#ffe0cb', glut: '#ffc089', licht: '#fff4e8', schatten: '#b5b9e0', tal: '#98a5d8', tief: '#6b93cb', sonne: '#ffe2bd', staerke: 1.9, hemi: '#dfe9ff', boden: '#c9bccb', hemiStaerke: 1.55, glutKraft: .9, sterne: 0, leuchten: .3, dir: [.72, .34, .32], schein: [.72, .42, .32] },
    tag:    { zenit: '#3a8ade', horizont: '#d9eef9', glut: '#fff2d2', licht: '#ffffff', schatten: '#a6c6ea', tal: '#82aee0', tief: '#4791cf', sonne: '#fff3dc', staerke: 2.5, hemi: '#eef8ff', boden: '#b7c8de', hemiStaerke: 1.7, glutKraft: .5, sterne: 0, leuchten: .12, dir: [.46, .8, .37], schein: [.46, .8, .37] },
    abend:  { zenit: '#37428a', horizont: '#ffb68f', glut: '#ff8d50', licht: '#ffd3ad', schatten: '#8b7ab8', tal: '#695fa0', tief: '#454985', sonne: '#ffbd8c', staerke: 1.6, hemi: '#bdb6e4', boden: '#a07f92', hemiStaerke: 1.75, glutKraft: 1.15, sterne: .12, leuchten: .7, dir: [-.74, .2, -.5], schein: [-.62, .5, .34] },
  };
  const UHR = [[0, 'nacht'], [5, 'nacht'], [7, 'morgen'], [10, 'tag'], [16, 'tag'], [19, 'abend'], [20.5, 'abend'], [22, 'nacht'], [24, 'nacht']];

  // Gemeinsamer Teil: Himmel, Wolken, Glas und Nebel fragen dieselbe Funktion, deshalb gibt es nirgends eine Naht am Horizont.
  S.GLSL_HIMMEL = `
    uniform vec3 hZenit,hHorizont,hGlut,hRichtung; uniform float hGlutKraft;
    vec3 himmelFarbe(vec3 d){
      float y=max(d.y,0.),s=max(dot(d,hRichtung),0.),s2=s*s,s8=s2*s2*s2*s2;
      vec3 c=mix(hHorizont,hZenit,1.-exp(-y*3.6));
      return c+hGlut*hGlutKraft*(s8*.22+s8*s8*s8*s8*.4)*(1.-y*.7);
    }`;
  const HOEHE = `
    uniform mediump sampler2D hRausch; uniform vec2 hWind; uniform float hHub;
    // Höhe der Wolken in 0..1,2. Eckpunkt- und Bildpunktstufe rechnen dasselbe.
    float bedeckung(float c,float g){return smoothstep(.3,.52,c+(g-.5)*.42);} // der Rand folgt den Kuppeln, dadurch keine weichen Nebelflecken
    float hoehe(float b,float g,float d){return b*(.3+.7*g+.16*(d-.5));}
    vec2 uvGross(vec2 p){return (p+hWind)/148.;}
    vec2 uvKlein(vec2 p){p+=hWind*1.35;return vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8)/47.;}
    vec2 uvDecke(vec2 p){return (p+hWind*.7)/390.+.31;}`;

  const MEER_VS = `${HOEHE}
    varying highp vec3 vW;
    void main(){
      vec3 p=position;
      #if STUFE>0
        float g=textureLod(hRausch,uvGross(p.xz),2.).b,b=bedeckung(textureLod(hRausch,uvDecke(p.xz),0.).a,g),d=textureLod(hRausch,uvKlein(p.xz),3.).b;
        p.y+=hoehe(b,g,d)*hHub;
      #endif
      vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
    }`;
  const MEER_FS = `${S.GLSL_HIMMEL}${HOEHE}
    varying highp vec3 vW;
    uniform mediump sampler2D hKarte;
    uniform vec3 hLicht,hSchatten,hTal,hTief; uniform float hKarteM,hNah,hFern,hLeuchten,hNacht,hSchattenKraft,hBelichtung;
    void main(){
      vec2 p=vW.xz; vec4 g=texture2D(hRausch,uvGross(p)),k=texture2D(hRausch,uvKlein(p));
      #if STUFE>0
        float b=bedeckung(texture2D(hRausch,uvDecke(p)).a,g.b);
      #else
        float b=bedeckung(g.a+.08,g.b);
      #endif
      float h=hoehe(b,g.b,k.b);
      // Steigungen beider Lagen addieren, die kleine Lage zurückdrehen
      vec2 a=(g.xy-.5)*${(2 * STEIG).toFixed(1)}*.7/148.,c=(k.xy-.5)*${(2 * STEIG).toFixed(1)}*.1/47.; c=vec2(c.x*.8+c.y*.6,-c.x*.6+c.y*.8);
      vec3 n=normalize(vec3(-(a+c)*b*hHub*1.9,1.).xzy);
      float l=clamp(.6+(dot(n,hRichtung)-hRichtung.y)*.95,0.,1.); // bezogen auf die flache Decke: Licht- und Schattenseite bleiben bei jedem Sonnenstand sichtbar
      #if STUFE>1
        // Selbstschatten: ein Blick Richtung Sonne genügt
        vec2 q=p+hRichtung.xz/max(hRichtung.y,.3)*5.; float hs=hoehe(b,texture2D(hRausch,uvGross(q)).b,.5);
        l*=1.-smoothstep(.0,.26,hs-h)*.6;
      #endif
      float ton=l*.72+smoothstep(.25,.95,h)*.4; // Dreiklang Tal, Schatten, Licht
      vec3 col=mix(hTal,hSchatten,smoothstep(.12,.5,ton)); col=mix(col,hLicht,smoothstep(.44,.95,ton));
      // Löcher: Tiefe, auf Stufe 2 mit einer zweiten, versetzten Lage darunter und nachts mit Lichtern einer Stadt
      vec3 v=vW-cameraPosition; float dist=length(v); v/=dist; vec3 tief=hTief;
      #if STUFE>1
        vec2 u=p+v.xz/max(-v.y,.12)*26.; tief=mix(hTief,hTal,smoothstep(.45,.95,texture2D(hRausch,u/210.+hWind/600.).b)*.75);
        if(hNacht>.01){float s=texture2D(hRausch,u/8.).b*texture2D(hRausch,u/230.).a;tief+=vec3(1.,.72,.38)*smoothstep(.45,.68,s)*1.7*hNacht;}
      #endif
      col=mix(tief,col,smoothstep(.04,.3,h));
      // Lichtkarte: Schatten der Plattformen und Schein der Triebwerke
      vec4 m=texture2D(hKarte,p*hKarteM+.5); vec3 e=m.rgb*m.rgb; float em=max(e.r,max(e.g,e.b));
      col*=1.-m.a*hSchattenKraft; col=col*(1.-em*.4)+e*mix(.4,.75,hLeuchten)*(.35+.65*h);
      col=mix(col,himmelFarbe(normalize(vec3(v.x,0.,v.z))),smoothstep(hNah,hFern,dist));
      gl_FragColor=vec4(col*hBelichtung,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  const HIMMEL_VS = `varying highp vec3 vD; void main(){vD=position;vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=q.xyww;}`; // Tiefe genau 1: wird nur dort gerechnet, wo nichts davor steht
  const HIMMEL_FS = `${S.GLSL_HIMMEL}
    varying highp vec3 vD; uniform mediump sampler2D hRausch; uniform vec3 hLicht,hSchatten; uniform vec2 hWind; uniform float hSterne,hNacht,hBelichtung;
    float wuerfel(ivec2 p){uint n=uint(p.x*1973+p.y*9277+26699);n=(n<<13u)^n;n=n*(n*n*15731u+789221u)+1376312589u;return float(n&0x7fffffffu)/2147483647.;} // Ganzzahl statt sin(): gleich auf jedem Chip
    float turm(float w,float f,float v,float hoch,float ab){return ab+hoch*textureLod(hRausch,vec2(w*f+hWind.x*.00008,v),0.).b*smoothstep(.25,.75,textureLod(hRausch,vec2(w*f*.5,v+.3),1.).a)+.012*textureLod(hRausch,vec2(w*f*5.,v+.1),0.).b;}
    void main(){
      vec3 d=normalize(vD); float y=d.y; vec3 c=himmelFarbe(d);
      if(hSterne>.01&&y>0.){highp vec2 q=d.xz/(1.+y)*85.;vec2 f=fract(q)-.5;ivec2 i=ivec2(floor(q));float r=wuerfel(i);
        c+=vec3(.85,.92,1.)*step(.955,r)*smoothstep(.34,.04,length(f+vec2(wuerfel(i+7)-.5,wuerfel(i+31)-.5)*.5))*(.35+.65*wuerfel(i+91))*smoothstep(.02,.3,y)*hSterne;}
      #if STUFE>0
        // Federwolken hoch oben, Wolkenbank am Horizont
        vec2 u=d.xz/(max(y,0.)+.16); float a=texture2D(hRausch,u*.11+hWind*.00012).a,s=texture2D(hRausch,vec2(u.x*.9+u.y*.35,u.y*.22-u.x*.1)*.8+hWind*.0002).b;
        c=mix(c,mix(c,hLicht,.75),smoothstep(.52,.9,a*.75+s*.42)*smoothstep(.03,.3,y)*.7);
        float w=atan(d.x,d.z)*.15915494;
        // Türme: grobe Form mal feine Kuppeln, nach unten in den Dunst verlaufend
        vec3 dunst=himmelFarbe(vec3(d.x,0.,d.z));
        #if STUFE>1
          float t2=turm(w,2.,.71,.2,.0); c=mix(c,mix(dunst,mix(hSchatten,hLicht,.55+.45*smoothstep(t2-.05,t2,y)),smoothstep(-.02,.12,y)*.6),smoothstep(t2+.003,t2-.003,y));
        #endif
        float t1=turm(w,4.,.13,.12,-.012); c=mix(c,mix(dunst,mix(hSchatten,hLicht,smoothstep(t1-.045,t1,y)),smoothstep(-.02,.07,y)*.9),smoothstep(t1+.002,t1-.002,y));
      #endif
      float sc=dot(d,hRichtung); c+=mix(hGlut*1.4,vec3(.95,.97,1.),hNacht)*smoothstep(mix(.99925,.9996,hNacht),mix(.99965,.9997,hNacht),sc);
      // Streuung gegen Farbstufen im Verlauf
      highp float r=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      gl_FragColor=vec4(c*hBelichtung,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(r-.5)/255.;
    }`;

  S.Himmel = class {
    constructor({ stufe = 1, meer = -15, hub = 11, radius = 520, wind = [1.1, .45], textur = null, aniso = 4 } = {}) {
      this.stufe = stufe; this.meerY = meer; this.wind = wind; this.zeit = 0; this.plattformen = []; this.karteN = 64; this.radius = radius; this.karteR = 110; this.kartenRichtung = new T.Vector3();
      this.rausch = textur || S.datenTextur(S.rauschen(256), 256, 256, { wdh: true, mip: true, aniso: stufe > 1 ? aniso : stufe ? 2 : 1 });
      this.karteD = new Uint8Array(this.karteN ** 2 * 4); this.karte = S.datenTextur(this.karteD, this.karteN, this.karteN);
      const farbe = () => ({ value: new T.Color() }), zahl = v => ({ value: v });
      const u = this.u = { hZenit: farbe(), hHorizont: farbe(), hGlut: farbe(), hLicht: farbe(), hSchatten: farbe(), hTal: farbe(), hTief: farbe(), hRichtung: { value: new T.Vector3(0, 1, 0) }, hGlutKraft: zahl(1), hSterne: zahl(0), hNacht: zahl(0), hLeuchten: zahl(0), hSchattenKraft: zahl(.4), hBelichtung: zahl(1), // mit Tonkurve und Belichtung 1,1 aus shader-post.js etwa .8 setzen, sonst wird das Weiß flau
       
        hRausch: { value: this.rausch }, hKarte: { value: this.karte }, hKarteM: zahl(1 / (2 * this.karteR)), hWind: { value: new T.Vector2() }, hHub: zahl(hub), hNah: zahl(150), hFern: zahl(390) };
      const mat = (vs, fs, o = {}) => { const m = new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, defines: { STUFE: stufe }, fog: false, ...o }); m.uniforms = u; return m; }; // u wird geteilt, nicht kopiert
      this.gruppe = new T.Group();
      this.meer = new T.Mesh(this.netz(stufe, radius), mat(MEER_VS, MEER_FS)); this.meer.position.y = meer; this.meer.frustumCulled = false; this.meer.renderOrder = 90;
      this.kuppel = new T.Mesh(new T.SphereGeometry(1, 24, 12), mat(HIMMEL_VS, HIMMEL_FS, { side: T.BackSide, depthWrite: false })); this.kuppel.frustumCulled = false; this.kuppel.renderOrder = 95;
      for (const m of [this.meer, this.kuppel]) { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; m.matrixAutoUpdate = false; m.updateMatrix(); } this.gruppe.add(this.meer, this.kuppel);
      this.licht = { richtung: new T.Vector3(), sonne: new T.Color(), staerke: 1, hemi: new T.Color(), boden: new T.Color(), hemiStaerke: 1, nebel: new T.Color(), leuchten: 0 };
      this.ist = null; this.ziel = null; this.c = new T.Color(); this.setStimmung('tag', true);
    }
    netz(stufe, R) { // Gitter, innen fein (Stufe 2: 2,3 m), außen grob. Stufe 0 ist eine flache Platte aus zwei Dreiecken.
      const n = [1, 80, 128][stufe], pos = [], idx = [], f = s => stufe ? R * (.28 * s + .72 * s ** 3) : R * s;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(f(i / n * 2 - 1), 0, f(j / n * 2 - 1)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
    }
    setStufe(n) { // im laufenden Spiel umschalten: neues Netz, beide Programme werden neu übersetzt, also hinter einer Überblendung oder beim Kamerawechsel tun
      if (n === this.stufe) return; this.stufe = n; this.meer.geometry.dispose(); this.meer.geometry = this.netz(n, this.radius); for (const m of [this.meer, this.kuppel]) { m.material.defines.STUFE = n; m.material.needsUpdate = true; }
    }
    mischen(a, b, t) { const o = {}; for (const k in a) o[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : a[k].isColor ? a[k].clone().lerp(b[k], t) : a[k].map((v, i) => v + (b[k][i] - v) * t); return o; }
    tafel(n) { const o = {}; for (const [k, v] of Object.entries(S.stimmungen[n])) o[k] = typeof v === 'string' ? new T.Color(v) : v; return o; }
    setStimmung(name, sofort) { this.ziel = this.tafel(name); if (sofort || !this.ist) { this.ist = this.ziel; this.schreiben(); } }
    setStunde(h, sofort = true) { h = ((h % 24) + 24) % 24; let i = 0; while (UHR[i + 1][0] < h) i++; const [a, na] = UHR[i], [b, nb] = UHR[i + 1], t = clamp((h - a) / (b - a)); this.ziel = this.mischen(this.tafel(na), this.tafel(nb), t * t * (3 - 2 * t)); if (sofort) { this.ist = this.ziel; this.schreiben(); } }
    schreiben() { // Ist-Werte in die Shader und in die Lichtwerte für das Spiel
      const s = this.ist, u = this.u, L = this.licht; for (const [k, n] of [['hZenit', 'zenit'], ['hHorizont', 'horizont'], ['hGlut', 'glut'], ['hLicht', 'licht'], ['hSchatten', 'schatten'], ['hTal', 'tal'], ['hTief', 'tief']]) u[k].value.copy(s[n]);
      u.hRichtung.value.set(...s.dir).normalize(); u.hGlutKraft.value = s.glutKraft; u.hSterne.value = s.sterne; u.hLeuchten.value = s.leuchten; u.hNacht.value = clamp((s.sterne - .2) / .8); u.hSchattenKraft.value = .2 + .4 * clamp(s.staerke / 2.5);
      L.richtung.set(...s.schein).normalize(); L.sonne.copy(s.sonne); L.staerke = s.staerke; L.hemi.copy(s.hemi); L.boden.copy(s.boden); L.hemiStaerke = s.hemiStaerke; L.nebel.copy(s.horizont); L.leuchten = s.leuchten;
      if (this.kartenRichtung.distanceToSquared(u.hRichtung.value) > .008) this.karteMalen();
    }
    anwenden({ sonne, hemi, nebel, abstand = 65 }) { const L = this.licht; if (sonne) { sonne.color.copy(L.sonne); sonne.intensity = L.staerke; sonne.position.copy(L.richtung).multiplyScalar(abstand); if (sonne.target) sonne.position.add(sonne.target.position); } if (hemi) { hemi.color.copy(L.hemi); hemi.groundColor.copy(L.boden); hemi.intensity = L.hemiStaerke; } if (nebel) { nebel.color.copy(L.nebel); nebel.near = this.u.hNah.value; nebel.far = this.u.hFern.value * 1.15; } }
    setPlattformen(liste) { this.plattformen = liste.map(p => ({ y: 0, r: 5, kraft: 1, schatten: 1, ...p, farbe: new T.Color(p.farbe || '#7fd4ff') })); this.karteMalen(); }
    karteMalen() { // 64 x 64 Punkte, nur bei Änderung: Schatten (A) und farbiger Schein (RGB, als Wurzel gespeichert)
      const n = this.karteN, R = this.karteR, D = this.karteD, d = this.u.hRichtung.value; this.kartenRichtung.copy(d); const F = new Float32Array(n * n * 4);
      for (const p of this.plattformen) { const hoch = p.y - this.meerY, k = hoch / Math.max(d.y, .35), sx = p.x - d.x * k, sz = p.z - d.z * k, rs = p.r * 1.05, rg = p.r * 1.25 + 2;
        const zu = (cx, cz, r, f) => { const m = r * 2.2, s = 2 * R / n, i0 = Math.max(0, Math.floor((cx - m + R) / s)), i1 = Math.min(n - 1, Math.ceil((cx + m + R) / s)), j0 = Math.max(0, Math.floor((cz - m + R) / s)), j1 = Math.min(n - 1, Math.ceil((cz + m + R) / s)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + .5) * s - R - cx, z = (j + .5) * s - R - cz; f((j * n + i) * 4, Math.exp(-(x * x + z * z) / (r * r) * 1.1)); } };
        zu(sx, sz, rs, (o, w) => { F[o + 3] = 1 - (1 - F[o + 3]) * (1 - w * p.schatten); }); zu(p.x, p.z, rg, (o, w) => { F[o] += p.farbe.r * w * p.kraft; F[o + 1] += p.farbe.g * w * p.kraft; F[o + 2] += p.farbe.b * w * p.kraft; }); }
      for (let i = 0; i < D.length; i++) D[i] = Math.round((i % 4 === 3 ? clamp(F[i]) : Math.sqrt(clamp(F[i]))) * 255); this.karte.needsUpdate = true;
    }
    update(dt, cam, ruhig) {
      if (!ruhig) this.zeit += dt; this.u.hWind.value.set(this.zeit * this.wind[0], this.zeit * this.wind[1]);
      if (this.ist !== this.ziel) { this.ist = this.mischen(this.ist, this.ziel, 1 - Math.exp(-dt * 1.8)); this.rest = (this.rest || 0) + dt; if (this.rest > 4) { this.ist = this.ziel; this.rest = 0; } this.schreiben(); }
      if (cam) { const fern = cam.far * .93, h = Math.max(1, cam.position.y - this.meerY); this.u.hFern.value = fern; this.u.hNah.value = Math.min(fern * .75, Math.max(fern * .24, h * 1.35)); }
    }
    dispose() { this.gruppe.removeFromParent(); for (const m of [this.meer, this.kuppel]) { m.geometry.dispose(); m.material.dispose(); } this.rausch.dispose(); this.karte.dispose(); }
  };
}
