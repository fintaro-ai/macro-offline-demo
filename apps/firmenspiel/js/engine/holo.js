// Schweben: Hologramm-Rahmen um Displays, Lichtkegel und Triebwerke, Glas für Brücken, Auflösen und Erscheinen, Geisterkörper.
//
//   const rahmen = new Schweben.Rahmen(16); scene.add(rahmen.netz);              // ein Zeichenaufruf für alle Displays
//   rahmen.set(i, displayGruppe.matrixWorld, { w: 4.8, h: 3.07, bogen: .28, farbe: '#d4553a', an: 1 });
//   const kegel = new Schweben.Kegel(48, 1); scene.add(kegel.netz);              // ein Zeichenaufruf für Projektoren UND Triebwerke
//   kegel.set(i, x, y, z, { r0: .9, r1: 2.2, laenge: 6, farbe: '#5fd0ff', art: 'triebwerk' });   // zeigt nach unten
//   const glas = Schweben.glas(himmel);                                          // Material mit Himmelsspiegelung, ohne transmission
//   anim.push(Schweben.wechsel({ alt: [papier], neu: [boden, wand, deko, glut], farbe, unten: 0, oben: 2.8, dauer: 1.8, fertig }));
//   je Bild: rahmen.update(t, tag); kegel.update(t, tag);   tag = 1 hell ... 0 Nacht
//
// Alles vormultipliziert gemischt: am Tag deckend (sonst unsichtbar vor weißen Wolken), nachts Licht addierend. Eigener Code.
window.Schweben = window.Schweben || {};
{
  const T = THREE, S = window.Schweben;
  // Mit HDR-Ziel und Leuchten: Schweben.hdr.value = 2, dann heben sich Hologramme über die Leuchtschwelle. Ohne Nachbearbeitung bei 1 lassen.
  S.hdr = S.hdr || { value: 1 };
  const ende = 'gl_FragColor=vec4(c*hHdr,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  const holo = (vs, fs, u, o = {}) => { const m = new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false, ...o }); m.fragmentShader = 'uniform float hHdr;\n' + fs; u.hHdr = S.hdr; m.uniforms = u; return m; };
  // Zeilen, die nie flimmern: sobald eine Zeile unter etwa zwei Pixel fällt, geht das Muster in seinen Mittelwert über.
  S.GLSL_ZEILEN = 'float zeilen(highp float x){float w=fwidth(x);return mix(.5+.5*cos(x*6.2831853),.5,smoothstep(.22,.5,w));}';
  const instanz = (g, namen, n) => Object.fromEntries(namen.map(([k, s]) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return [k, a]; }));

  // ---------- Rahmen ----------
  const RAND = .75, RAHMEN_VS = `
    attribute vec4 aMass,aLook; attribute vec2 aZust; varying highp vec2 vP; varying vec2 vH; varying vec4 vL; varying vec3 vZ;
    void main(){vec2 h=aMass.xy*.5,p=position.xy*2.*(h+${RAND.toFixed(2)}); vP=p;vH=h;vL=aLook;vZ=vec3(aZust,aMass.w);
      float k=p.x/h.x; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,k*k*aMass.z-.03,1.);}`;
  const RAHMEN_FS = `${S.GLSL_ZEILEN}
    varying highp vec2 vP; varying vec2 vH; varying vec4 vL; varying vec3 vZ; uniform highp float hT; uniform float hTag;
    float kasten(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    void main(){
      vec2 p=vP,q=abs(p); float an=vL.a,aa=max(fwidth(p.y),fwidth(p.x))*.75;
      float d=kasten(p,vH+.2,vZ.z+.2);                                   // Glasplatte, etwas größer als der Bildschirm
      float platte=smoothstep(aa,-aa,d),dicke=max(.022,aa),linie=smoothstep(aa,0.,abs(d+dicke)-dicke);
      vec2 e=smoothstep(vH-.75,vH-.72,q); float ecke=e.x*e.y*smoothstep(aa,0.,abs(d-.12)-max(.03,aa)); // vier Winkel außen
      float griff=smoothstep(aa,-aa,kasten(p+vec2(0.,vH.y+.46),vec2(vH.x*.22,.035),.035));              // Griffleiste wie bei Fenstern im Raum
      float hof=exp(-max(d,0.)*5.5)*(1.-platte);
      float lauf=fract(hT*.11+vZ.x)*1.6-.3, band=exp(-pow((p.y/vH.y*.5+.5-lauf)*7.,2.));              // ein Lichtstreifen, alle neun Sekunden
      float z=zeilen(p.y*7.-hT*.35);
      vec3 weiss=vec3(1.),c; float puls=vZ.y*(.5+.5*sin(hT*4.));                                        // Hinweis: 0,64 Hz, weit unter der Blitzgrenze
      // Tag: Milchglas mit farbiger Kante. Nacht: farbiges Leuchten.
      float aP=platte*mix(.16+.06*z,.46,hTag),aL=max(linie*(.75+.25*band),max(ecke,griff*.85)),aH=hof*(mix(.34,.12,hTag)+puls*.4)*(.7+.3*z);
      vec3 cL=mix(vL.rgb,weiss,mix(.35,.0,hTag)+band*.3);
      float a=max(aL,max(aP,aH)); if(a<.004)discard;
      c=mix(mix(vL.rgb,weiss,aP>aH?mix(.25,.86,hTag):.1),cL,aL);
      // Aufbau: erst eine Linie nach links und rechts, dann öffnet sie sich
      if(an<.999){vec2 o=vec2(smoothstep(0.,.45,an),smoothstep(.35,1.,an))*(vH+${RAND.toFixed(2)})+vec2(0.,.03);a*=step(q.x,o.x)*step(q.y,o.y);float k=smoothstep(.12,0.,abs(q.y-o.y))*(1.-an)*step(q.x,min(o.x,vH.x+.2));a=max(a,k);c=mix(c,mix(weiss,vL.rgb,hTag),k);}
      ${ende} gl_FragColor=vec4(gl_FragColor.rgb*a,a*mix(.45,1.,hTag));
    }`;
  S.Rahmen = class {
    constructor(max = 16) { this.u = { hT: { value: 0 }, hTag: { value: 1 } }; const g = new T.PlaneGeometry(1, 1, 16, 1); this.a = instanz(g, [['aMass', 4], ['aLook', 4], ['aZust', 2]], max);
      this.netz = new T.InstancedMesh(g, holo(RAHMEN_VS, RAHMEN_FS, this.u, { side: T.DoubleSide }), max); this.netz.count = 0; this.netz.frustumCulled = false; this.netz.renderOrder = 2; this.netz.raycast = () => {}; this.c = new T.Color(); }
    set(i, matrix, o) { const n = this.netz, a = this.a; if (i >= n.count) n.count = i + 1; n.setMatrixAt(i, matrix); n.instanceMatrix.needsUpdate = true; if (!o) return;
      this.c.set(o.farbe || '#3b8fe8'); a.aMass.setXYZW(i, o.w, o.h, o.bogen || 0, o.ecke ?? .16); a.aLook.setXYZW(i, this.c.r, this.c.g, this.c.b, o.an ?? 1); a.aZust.setXY(i, (i * .37) % 1, o.hinweis ? 1 : 0); for (const k in a) a[k].needsUpdate = true; }
    setAn(i, v) { this.a.aLook.setW(i, v); this.a.aLook.needsUpdate = true; }
    setHinweis(i, v) { this.a.aZust.setY(i, v ? 1 : 0); this.a.aZust.needsUpdate = true; }
    update(t, tag = 1) { this.u.hT.value = t % 3600; this.u.hTag.value = tag; }
  };
  S.oeffnung = an => { const s = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }; return [Math.max(.001, s(0, .45, an)), Math.max(.001, s(.35, 1, an))]; }; // Bildschirmnetz im selben Takt skalieren

  // ---------- Kegel: Projektor (0) und Triebwerk (1) ----------
  const KEGEL_VS = `
    attribute vec4 aForm,aLook; varying vec4 vL; varying highp vec3 vK; varying vec2 vC; varying float vS;
    void main(){ float y=position.y,deckel=step(1.5,y); if(deckel>.5)y=0.; float r=mix(aForm.x,aForm.y,aForm.w>.5?y*(2.-y):y);
      vec4 m=modelViewMatrix*instanceMatrix*vec4(position.x*r,-y*aForm.z,position.z*r,1.);
      vec3 n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*vec3(position.x,(aForm.y-aForm.x)/aForm.z,position.z)); vS=abs(dot(n,normalize(m.xyz)));
      vL=aLook; vK=vec3(y,aForm.z,aForm.w); vC=mix(vec2(-9.),position.xz,deckel); gl_Position=projectionMatrix*m; }`;
  const KEGEL_FS = `${S.GLSL_ZEILEN}
    varying vec4 vL; varying highp vec3 vK; varying vec2 vC; varying float vS; uniform highp float hT; uniform float hTag;
    void main(){ float y=vK.x,a,w;
      if(vC.x>-5.){float r=length(vC);a=(1.-smoothstep(.25,1.,r))*step(.5,vK.z);w=1.-smoothstep(.05,.5,r);}               // Düse: heller Fleck unter der Plattform
      else{ float weich=vS*vS*(3.-2.*vS);                                                                              // Kanten des Kegels verschwinden zum Rand hin
        if(vK.z>.5){float f=1.-y,ring=fract(y*vK.y*.42-hT*.55); a=weich*(f*f*.42+smoothstep(.72,1.,ring)*smoothstep(1.,.985,ring)*f*.55);w=f*f*.35;}
        else{a=weich*mix(.34,.1,y)*(.72+.28*zeilen(y*vK.y*3.+hT*.6));w=.25;} }
      a=clamp(a*vL.a*mix(.6,1.,hTag),0.,1.); if(a<.004)discard; vec3 c=mix(vL.rgb,vec3(1.),w*mix(1.,.35,hTag));
      ${ende} gl_FragColor=vec4(gl_FragColor.rgb*a,a*mix(.1,.9,hTag)); }`;
  S.Kegel = class {
    constructor(max = 32, stufe = 1) { const n = [12, 18, 28][stufe], pos = [], idx = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); for (let k = 0; k <= 2; k++) pos.push(x, k / 2, z); } for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 3; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const m = pos.length / 3; pos.push(0, 2, 0); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a), 2, Math.sin(a)); if (i) idx.push(m, m + i, m + i + 1); } // y = 2 kennzeichnet den Deckel
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.a = instanz(g, [['aForm', 4], ['aLook', 4]], max); this.u = { hT: { value: 0 }, hTag: { value: 1 } };
      this.netz = new T.InstancedMesh(g, holo(KEGEL_VS, KEGEL_FS, this.u, { side: T.DoubleSide }), max); this.netz.count = 0; this.netz.frustumCulled = false; this.netz.renderOrder = 1; this.netz.raycast = () => {}; this.o = new T.Object3D(); this.c = new T.Color(); }
    set(i, x, y, z, o = {}) { const n = this.netz, q = this.o; if (i >= n.count) n.count = i + 1; q.position.set(x, y, z); q.rotation.set(...(o.dreh || [0, 0, 0])); q.updateMatrix(); n.setMatrixAt(i, q.matrix); this.c.set(o.farbe || '#5fd0ff');
      this.a.aForm.setXYZW(i, o.r0 ?? .8, o.r1 ?? 1.8, o.laenge ?? 5, o.art === 'triebwerk' ? 1 : 0); this.a.aLook.setXYZW(i, this.c.r, this.c.g, this.c.b, o.kraft ?? 1); n.instanceMatrix.needsUpdate = this.a.aForm.needsUpdate = this.a.aLook.needsUpdate = true; }
    setKraft(i, v) { this.a.aLook.setW(i, v); this.a.aLook.needsUpdate = true; }
    update(t, tag = 1) { this.u.hT.value = t % 3600; this.u.hTag.value = tag; }
  };

  // ---------- Glas ----------
  // Spiegelt den gerechneten Himmel statt eines zweiten Bilddurchlaufs (transmission rendert die ganze Szene noch einmal). Eckfarbe = Tönung.
  S.glas = (himmel, { deckung = .16, seite = T.DoubleSide } = {}) => { const u = { ...himmel.u, /* Glas leuchtet nicht mit */ gDeck: { value: deckung } };
    return holo(`varying vec3 vN,vC;varying highp vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;
      #ifdef USE_COLOR
        vC=color;
      #else
        vC=vec3(.75,.92,1.);
      #endif
      gl_Position=projectionMatrix*viewMatrix*w;}`,
    `${S.GLSL_HIMMEL} varying vec3 vN,vC;varying highp vec3 vW;uniform float gDeck;
      void main(){vec3 v=normalize(vW-cameraPosition),n=normalize(vN);float k=dot(n,v);if(k>0.){n=-n;k=-k;}float f=1.+k,f2=f*f;f=.05+.95*f2*f2*f;vec3 r=reflect(v,n);
        float s=max(dot(r,hRichtung),0.);s*=s;s*=s;s*=s;s*=s;s*=s;s*=s;vec3 c=himmelFarbe(vec3(r.x,abs(r.y),r.z))+hGlut*s*2.5;float a=clamp(gDeck+f+s,0.,1.);c=mix(vC,c,clamp((f+s)/a,0.,1.));
        ${ende} gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`, u, { side: seite, vertexColors: true }); };

  // ---------- Auflösen und Erscheinen ----------
  // Ergänzt ein vorhandenes Material (Lambert, Basic, Standard oder ein eigenes, das die Bausteine common, project_vertex und tonemapping_fragment enthält). Alt und Neu benutzen dasselbe Muster gegenläufig: jeder Punkt gehört immer genau einem der beiden.
  const aufKoerper = `highp vec3 aZ=floor((vAuf+vec3(.137,.071,.193))/.34); /* krummer Versatz, sonst flimmern Wände, die genau auf einer Blockgrenze liegen */ uvec3 aU=uvec3(ivec3(aZ)+4096);uint aN=aU.x*1597334673u^aU.y*3812015801u^aU.z*2798796415u;aN*=1597334677u;
      float aA=aWeg*(1.+aStreu+.12)-aStreu*float(aN>>16u)/65535.-clamp((vAuf.y-aHoehe.x)/(aHoehe.y-aHoehe.x),0.,1.)-.02;if(aA*aSinn<0.)discard;`;
  S.aufloesbar = (basis, { farbe = '#6fd8ff', unten = 0, oben = 3, erscheinen = true, streu = .3 } = {}) => {
    const m = basis.clone(); if (basis.isShaderMaterial) m.uniforms = { ...basis.uniforms }; // clone() kopiert Uniforms, geteilte Werte gingen sonst verloren
    m.uniforms2 = { aWeg: { value: 0 }, aSinn: { value: erscheinen ? 1 : -1 }, aStreu: { value: streu }, aHoehe: { value: new T.Vector2(unten, oben) }, aFarbe: { value: new T.Color(farbe) } };
    m.onBeforeCompile = (s, r) => { basis.onBeforeCompile(s, r); Object.assign(s.uniforms, m.uniforms2); // eigene Eingriffe des Ausgangsmaterials bleiben erhalten
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying highp vec3 vAuf;').replace('#include <project_vertex>', '#include <project_vertex>\nvAuf=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying highp vec3 vAuf;uniform highp float aWeg,aSinn,aStreu;uniform highp vec2 aHoehe;uniform vec3 aFarbe;').replace(/void main\s*\(\s*\)\s*\{/g, h => h + '\n' + aufKoerper + '\n')
        .replace('#include <tonemapping_fragment>', 'float aK=(1.-smoothstep(0.,.2,abs(aA)))*step(.001,aWeg)*step(aWeg,.999);gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(aFarbe*1.3,vec3(1.),aK*aK*.75),aK*.92);\n#include <tonemapping_fragment>'); };
    m.customProgramCacheKey = () => basis.customProgramCacheKey() + '|schweben-aufloesen'; return m; // gleicher Schlüssel: ein Programm für alle Abteilungen
  };
  S.wechsel = ({ alt = [], neu = [], farbe, unten = 0, oben = 3, dauer = 1.8, fertig, ruhig = false }) => {
    if (ruhig) { alt.forEach(m => { m.visible = false; }); neu.forEach(m => { m.visible = true; }); fertig && fertig(); return () => true; }
    const satz = [], tausch = (liste, erscheinen) => liste.forEach(m => { const a = S.aufloesbar(m.material, { farbe, unten, oben, erscheinen }); satz.push({ m, alt: m.material, a, schatten: m.castShadow, erscheinen }); m.material = a; m.visible = true; if (erscheinen) m.castShadow = false; });
    tausch(alt, false); tausch(neu, true); let t = 0, aus = false;
    return d => { if (aus) return true; t += d / dauer; const x = Math.min(1, t), k = x * x * (3 - 2 * x); for (const s of satz) { s.a.uniforms2.aWeg.value = k; s.m.castShadow = s.erscheinen ? s.schatten && x > .55 : s.schatten && x < .45; }
      if (t < 1) return false; aus = true; for (const s of satz) { s.m.material = s.alt; s.m.castShadow = s.schatten; s.a.dispose(); if (!s.erscheinen) s.m.visible = false; } fertig && fertig(); return true; }; // zurück zum normalen Material: discard kostet auf Handys die frühe Tiefenprüfung
  };
  S.vorwaermen = (renderer, szene, kamera, materialien) => { // vor dem ersten Einsatz übersetzen, sonst hakt die erste Umstellung. Netze mit Eckfarben und Schattenempfang wie im Spiel.
    // Drei und vier Farbwerte je Ecke ergeben verschiedene Programme. Netze mit eingerechneter Umgebungsverdeckung haben vier und kommen oft erst während der Umstellung an.
    const netze = [3, 4].map(z => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, -999, 0, 0, -999, 0, 0, -999, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('color', new T.Float32BufferAttribute(new Array(3 * z).fill(1), z)); return g; });
    const gr = new T.Group(); materialien.forEach(b => { for (const r of [true, false]) for (const g of netze) { const m = new T.Mesh(g, S.aufloesbar(b)); m.receiveShadow = r; gr.add(m); } }); szene.add(gr); const p = renderer.compileAsync ? renderer.compileAsync(szene, kamera) : Promise.resolve(renderer.compile(szene, kamera)); return p.then(() => { szene.remove(gr); }); // Materialien nicht freigeben, sonst wird das Programm wieder gelöscht
  };

  // ---------- Geisterkörper ----------
  // Vorschau einer Abteilung, die noch nicht umgestellt ist, oder ein Modell über dem Tisch. Erst nur Tiefe, dann Farbe: genau eine gemischte Lage je Pixel.
  S.geist = (geometrie, { farbe = '#4fb8ff', zeit = { value: 0 }, tag = { value: 1 } } = {}) => { const g = new T.Group(), u = { hT: zeit, hTag: tag, gF: { value: new T.Color(farbe) } };
    const vs = 'varying vec3 vN,vV;varying highp float vY;void main(){vec4 w=modelMatrix*vec4(position,1.);vY=w.y;vN=mat3(modelMatrix)*normal;vV=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}';
    const tiefe = new T.Mesh(geometrie, new T.MeshBasicMaterial({ colorWrite: false })), bild = new T.Mesh(geometrie, holo(vs, `${S.GLSL_ZEILEN} varying vec3 vN,vV;varying highp float vY;uniform vec3 gF;uniform highp float hT;uniform float hTag;
      void main(){vec3 n=normalize(vN);float k=1.-abs(dot(n,normalize(vV)));k*=k;float z=zeilen(vY*8.-hT*.4),l=.5+.5*n.y,a=clamp(.2+.2*l+.55*k+.14*(z-.5),0.,1.);vec3 c=mix(gF*mix(1.,.8,hTag),vec3(1.),clamp(k*.55+l*.25,0.,1.)*mix(1.,.6,hTag));
      ${ende} gl_FragColor=vec4(gl_FragColor.rgb*a,a*mix(.5,1.,hTag));}`, u));
    tiefe.renderOrder = 3; tiefe.material.transparent = true; bild.renderOrder = 4; bild.uniforms = u; for (const m of [tiefe, bild]) m.castShadow = m.receiveShadow = false; g.add(tiefe, bild); return g; };
}
