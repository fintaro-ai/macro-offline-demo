// Ein Material für alles Feste: Eckenfarben, Umgebungsverdeckung, Hemisphäre, Randlicht, Fresnel und ein gerechneter Studiohimmel als Spiegelbild.
// Drei Stufen: 1 = Licht je Ecke, ein Schattengriff (altes Handy). 2 = Licht je Pixel, drei Schattengriffe. 3 = dazu Klarlack, fünf Griffe, Bodenspiegel.
// Baut auf MeshLambertMaterial auf, weil Three dann Schatten, Nebel, Instanzen und Tonwerte liefert. Es wird nichts nachgeladen und keine Textur gebraucht.
{
  const T = THREE, C = (r, g, b) => new T.Color(r, g, b), PI = Math.PI;
  const U = { // gemeinsame Werte aller Materialien; V.licht.sync setzt sie aus den Lichtern der Szene
    uL: { value: new T.Vector3(.45, .8, .4) }, uLc: { value: C(.8, .76, .7) }, uHi: { value: C(.55, .6, .66) }, uHo: { value: C(.6, .62, .64) }, uBo: { value: C(.3, .28, .26) }, uRand: { value: C(.35, .5, .7) },
    uP: { value: new T.Vector3(0, 3, 0) }, uPc: { value: C(0, 0, 0) }, uGlut: { value: 2.4 }, uFlaeche: { value: 1.6 }, uGlanz: { value: 1 }, uSpiegel: { value: null }, uSpiegelM: { value: new T.Matrix4() }, uSpiegelY: { value: .1 }, uZeit: { value: 0 },
  };
  const ecke = `
    #include <common>
    #include <fog_pars_vertex>
    #include <shadowmap_pars_vertex>
    attribute vec4 stoff;
    uniform vec3 uP,uPc;
    #if STUFE == 1 // nur hier angemeldet: gleiche Uniforms brauchen in GLSL ES 3 in beiden Shadern dieselbe Genauigkeit
      uniform vec3 uL,uLc,uHi,uBo,uRand;uniform float uGlut;
      varying mediump vec3 vU; varying mediump vec3 vS;
    #else
      centroid varying mediump vec4 vF; centroid varying mediump vec3 vN; centroid varying mediump vec3 vR; varying highp vec3 vP; varying mediump vec3 vO;
    #endif
    void main(){
      vec3 objectNormal=normal;
      #include <defaultnormal_vertex>
      #include <begin_vertex>
      #include <project_vertex>
      vec4 worldPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        worldPosition=instanceMatrix*worldPosition;
      #endif
      worldPosition=modelMatrix*worldPosition;
      #include <shadowmap_vertex>
      #include <fog_vertex>
      vec3 n=normalize(transformNormalByInverseViewMatrix(transformedNormal,viewMatrix));
      #ifdef USE_COLOR_ALPHA
        vec4 f=vec4(color.rgb*color.rgb,color.a);
      #elif defined(USE_COLOR)
        vec4 f=vec4(color,1.);
      #else
        vec4 f=vec4(1.);
      #endif
      #ifdef USE_INSTANCING_COLOR
        f.rgb*=instanceColor;
      #endif
      vec4 s=stoff.w>.5?vec4(.5,0.,0.,0.):stoff; // Netze ohne Stoffangabe: matter Lack
      vec3 zp=uP-worldPosition.xyz; float d2=dot(zp,zp); vec3 o=uPc*max(0.,dot(n,zp)*inversesqrt(d2))/(1.+d2*.35); // Kugellicht des Servers, je Ecke
      #if STUFE == 1
        vec3 v=normalize(cameraPosition-worldPosition.xyz); float k=1.-max(0.,dot(n,v)); k*=k*k; float h=n.y*.5+.5;
        vec3 g=f.rgb*(1.-s.y*.35);
        vU=g*(mix(uBo,uHi,h)*f.a+o)+uRand*(k*h*f.a*.55)+f.rgb*s.z*uGlut; vS=g*uLc*(max(0.,dot(n,uL))*(f.a*.35+.65)*(1.-s.z));
      #else
        vF=f; vN=n; vR=s.xyz; vP=worldPosition.xyz; vO=o;
      #endif
    }`;
  const schatten = `
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
      mediump float schatten(){ vec3 q=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w; q.z+=directionalLightShadows[0].shadowBias; if(!receiveShadow||q.z>1.||q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;
        #if STUFE == 1
          return texture(directionalShadowMap[0],q); // Hardware mischt hier schon 2x2 Texel
        #else
          float p=interleavedGradientNoise(gl_FragCoord.xy)*6.2832; vec2 r=directionalLightShadows[0].shadowRadius/directionalLightShadows[0].shadowMapSize; mediump float a=0.;
          for(int i=0;i<GRIFFE;i++)a+=texture(directionalShadowMap[0],vec3(q.xy+vogelDiskSample(i,GRIFFE,p)*r,q.z)); return a/float(GRIFFE);
        #endif
      }
    #else
      mediump float schatten(){return 1.;}
    #endif`;
  const pixel = `
    #include <common>
    #include <packing>
    #include <fog_pars_fragment>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    uniform vec3 diffuse;uniform float opacity;
    ${schatten}
    #if STUFE == 1
      varying mediump vec3 vU; varying mediump vec3 vS;
      void main(){ gl_FragColor=vec4((vU+vS*schatten())*diffuse,opacity);
    #else
      centroid varying mediump vec4 vF; centroid varying mediump vec3 vN; centroid varying mediump vec3 vR; varying highp vec3 vP; varying mediump vec3 vO;
      uniform mediump vec3 uL,uLc,uHi,uHo,uBo,uRand; uniform mediump float uGlut,uFlaeche,uGlanz;
      #ifdef SPIEGEL
        uniform sampler2D uSpiegel; uniform highp mat4 uSpiegelM; uniform highp float uSpiegelY;
      #endif
      // Studio statt Umgebungsbild: Boden, Horizont, Himmel, eine große Lichtfläche an der Sonnenseite und eine lange Leiste. Rauheit macht alles weicher.
      mediump vec3 studio(mediump vec3 d,mediump float r){ mediump float w=.05+r*.75; mediump vec3 c=mix(uBo,uHo,smoothstep(-w,w,d.y)); c=mix(c,uHi*1.25,smoothstep(0.,.45+r*.5,d.y));
        mediump float f=smoothstep(.86-w*.6,.9+w*.25,dot(d,uL)); mediump float l=max(0.,1.-abs(d.y-.42)/(.07+w*.5))*max(0.,1.-abs(d.x*.8-d.z*.6)/(.5+w)); return c+(uHi*.5+uLc)*(f*uFlaeche/(1.+r*3.))+uRand*(l*1.4/(1.+r*5.)); }
      void main(){
        mediump vec3 n=normalize(vN),v=normalize(cameraPosition-vP);
        #ifdef DOUBLE_SIDED
          n*=gl_FrontFacing?1.:-1.;
        #endif
        mediump float ao=vF.a,rau=clamp(vR.x,.08,1.),met=vR.y,nv=clamp(dot(n,v),0.,1.),nl=dot(n,uL),h=n.y*.5+.5;
        mediump vec3 a=vF.rgb*diffuse,f0=mix(vec3(.04),a,met),b=a*(1.-met*.85);
        mediump float s=nl>0.?schatten():0.; mediump vec3 sonne=uLc*(max(nl,0.)*s*(ao*.3+.7));
        // Mehrfache Reflexion (Jimenez 2016): helle Flächen werden in Ecken nicht grau
        mediump vec3 m=max(vec3(ao),((ao*(2.0404*a-.3324)+(-4.7951*a+.6417))*ao+(2.7552*a+.6903))*ao);
        mediump vec3 c=b*(sonne+mix(uBo,uHi,h)*m+vO);
        // Spiegelanteil: Karis' gerechnete Näherung statt Nachschlagetextur
        mediump vec4 q=rau*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); mediump float g=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; mediump vec2 ab=vec2(-1.04,1.04)*g+q.zw; mediump vec3 F=f0*ab.x+ab.y;
        mediump float so=clamp(pow(nv+ao,exp2(-16.*rau-1.))-1.+ao,0.,1.); // Verdeckung für Spiegelungen (Lagarde 2014)
        mediump vec3 r=reflect(-v,n),e=studio(r,rau);
        #ifdef SPIEGEL
          if(rau<.35&&n.y>.95&&abs(vP.y-uSpiegelY)<.06){ highp vec4 z=uSpiegelM*vec4(vP,1.); mediump vec4 bild=textureLod(uSpiegel,z.xy/z.w,rau*4.); e=mix(e,bild.rgb,bild.a); so=1.; F=max(F,vec3(.05+.6*pow(1.-nv,3.))*(1.-rau*.6)); }
        #endif
        c+=e*F*(so*uGlanz);
        // Glanzpunkt der Sonne, einfache GGX-Näherung mit festem Sichtterm
        mediump vec3 hv=normalize(uL+v); mediump float nh=max(0.,dot(n,hv)),al=rau*rau+.002,d=nh*nh*(al*al-1.)+1.; c+=sonne*F*min(8.,al*al/(d*d*(.35+rau)));
        #if STUFE == 3
          // Klarlack auf glatten Teilen: zweites, scharfes Spiegelbild, nur am Rand stark
          mediump float k=1.-nv; k=.04+.96*k*k*k*k*k; c+=studio(r,.05)*(k*so*(1.-met)*(1.-smoothstep(.3,.5,rau))*.8);
        #endif
        mediump float ra=1.-nv; c+=uRand*(ra*ra*ra*h*ao*.5); // Randlicht hebt Figuren und Möbel vom Boden ab
        c=mix(min(c,vec3(2.5)),vF.rgb*uGlut,vR.z); // Deckel gegen flimmernde Einzelpunkte beim Auflösen von MSAA in HDR
        #ifdef GLAS
          gl_FragColor=vec4(b*.25*mix(uBo,uHi,h)+studio(r,.05)*(.04+.96*ra*ra*ra*ra*ra)*1.4+uRand*ra*ra*.25,clamp(opacity+ra*ra*.55,0.,1.));
        #else
          gl_FragColor=vec4(c,opacity);
        #endif
    #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`;
  const alle = new Set();
  let spiegelAn = false; // eigener Schalter statt uSpiegel.value: im Spiegeldurchgang ist die Textur leer (Alpha 0, also Himmel), das Programm muss trotzdem dasselbe bleiben
  V.stoffMat = (o = {}) => {
    const { spiegel, glas, ...rest } = o, m = new T.MeshLambertMaterial({ vertexColors: true, ...rest }); if (glas) { m.transparent = true; m.depthWrite = false; m.opacity = o.opacity ?? .16; m.side = T.DoubleSide; }
    m.stufe = V.licht.stufe; m.onBeforeCompile = s => { Object.assign(s.uniforms, U); const st = glas ? Math.max(2, m.stufe) : m.stufe, kopf = `#define STUFE ${st}\n#define GRIFFE ${st === 3 ? 5 : 3}\n${glas ? '#define GLAS\n' : ''}${spiegel && m.stufe === 3 && spiegelAn ? '#define SPIEGEL\n' : ''}`; s.vertexShader = kopf + ecke; s.fragmentShader = kopf + pixel; };
    m.customProgramCacheKey = () => `stoff${m.stufe}${glas ? 'g' : ''}${spiegel && spiegelAn ? 's' : ''}`; alle.add(m); m.addEventListener('dispose', () => alle.delete(m)); return m;
  };
  const g = new T.Color();
  V.licht = { stufe: 2, u: U,
    setStufe(n) { this.stufe = n; for (const m of alle) if (m.stufe !== n) { m.stufe = n; m.needsUpdate = true; } },
    // sun: DirectionalLight, hemi: HemisphereLight, orb: PointLight (darf fehlen). Einmal je Stimmungswechsel oder je Bild aufrufen, kostet nichts.
    sync(sun, hemi, orb) { const u = U; u.uL.value.copy(sun.position).sub(sun.target.position).normalize(); u.uLc.value.copy(sun.color).multiplyScalar(sun.intensity / PI); u.uHi.value.copy(hemi.color).multiplyScalar(hemi.intensity / PI); u.uBo.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / PI);
      u.uHo.value.copy(u.uHi.value).lerp(u.uLc.value, .25).multiplyScalar(.95); u.uRand.value.copy(u.uHi.value).lerp(g.set('#7fb8ff'), .35); if (orb) { u.uP.value.copy(orb.position); u.uPc.value.copy(orb.color).multiplyScalar(orb.intensity / PI); } } };

  // Bodenspiegel für Stufe 3: die Szene wird vom gespiegelten Standort klein gezeichnet, die Rauheit wählt die Mip-Stufe (billige Unschärfe).
  // weg: Netze, die nicht ins Spiegelbild gehören (der Boden selbst, Himmel, Bildschirme). bild(scene, cam) vor dem Hauptbild rufen.
  V.Spiegel = class {
    constructor(r, { y = .1, teil = .5, weg = [] } = {}) { this.r = r; this.y = y; this.teil = teil; this.weg = weg; const RT = V.RT(r); this.t = new RT(4, 4, { type: 1016, format: 1023, minFilter: 1008, magFilter: 1006, generateMipmaps: true }); this.c = new T.PerspectiveCamera(); this.c.matrixAutoUpdate = this.c.matrixWorldAutoUpdate = false; this.m = new T.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1); this.x = new T.Matrix4().makeScale(-1, 1, 1); this.h = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); this.p = new T.Vector2(); this.k = new T.Color(); U.uSpiegelY.value = y; this.an(true); }
    hoehe(y) { this.y = U.uSpiegelY.value = y; this.m.elements[13] = 2 * y; } // Bodenhöhe wechseln, etwa beim Blick auf eine andere Plattform: es spiegelt immer genau eine Höhe
    an(ja) { spiegelAn = !!ja; U.uSpiegel.value = ja ? this.t.texture : null; for (const m of alle) m.needsUpdate = true; }
    bild(s, cam) {
      const r = this.r, c = this.c, p = r.getDrawingBufferSize(this.p), w = Math.max(64, p.x * this.teil | 0), h = Math.max(64, p.y * this.teil | 0); if (this.t.width !== w || this.t.height !== h) this.t.setSize(w, h); if (cam.position.y <= this.y) return;
      c.matrixWorldInverse.copy(this.x).multiply(cam.matrixWorldInverse).multiply(this.m); c.matrixWorld.copy(c.matrixWorldInverse).invert(); const P = c.projectionMatrix.copy(cam.projectionMatrix), e = P.elements; e[8] *= -1; // gespiegelter Blick mit gleichem Umlaufsinn, Bildversatz mitgespiegelt
      const v = c.matrixWorldInverse.elements, a = [v[4], v[5], v[6], -(this.y + .01) * 1 - (v[4] * v[12] + v[5] * v[13] + v[6] * v[14])], q = [(Math.sign(a[0]) + e[8]) / e[0], (Math.sign(a[1]) + e[9]) / e[5], -1, (1 + e[10]) / e[14]], k = 2 / (a[0] * q[0] + a[1] * q[1] + a[2] * q[2] + a[3] * q[3]); // schräge vordere Schnittebene: alles unter dem Boden fällt weg
      e[2] = a[0] * k; e[6] = a[1] * k; e[10] = a[2] * k + 1; e[14] = a[3] * k; c.projectionMatrixInverse.copy(P).invert(); U.uSpiegelM.value.multiplyMatrices(this.h, P).multiply(c.matrixWorldInverse);
      const da = this.weg.map(o => o.visible), au = r.shadowMap.autoUpdate, n = r.shadowMap.needsUpdate, bg = s.background, tex = U.uSpiegel.value, al = r.getClearAlpha(); r.getClearColor(this.k); this.weg.forEach(o => { o.visible = false; }); r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; s.background = null; U.uSpiegel.value = null;
      r.setClearColor(0, 0); r.setRenderTarget(this.t); r.clear(); r.render(s, c); r.setRenderTarget(null); r.setClearColor(this.k, al);
      s.background = bg; U.uSpiegel.value = tex; r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = n; this.weg.forEach((o, i) => { o.visible = da[i]; });
    }
    dispose() { this.an(false); this.t.dispose(); }
  };
  // Zeichenziel-Klasse: aus dem Bündel, sonst über die Schattenkarte geholt (das Bündel vom 22.12.2026 führt WebGLRenderTarget nicht aus)
  V.RT = r => { if (T.WebGLRenderTarget) return T.WebGLRenderTarget; if (V.RT.k) return V.RT.k; const s = new T.Scene(), l = new T.DirectionalLight(), m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial()), en = r.shadowMap.enabled, a = r.shadowMap.autoUpdate, n = r.shadowMap.needsUpdate; l.castShadow = m.castShadow = m.receiveShadow = true; l.shadow.mapSize.set(8, 8); s.add(l, m); r.shadowMap.enabled = r.shadowMap.needsUpdate = true; const c = new T.PerspectiveCamera(); c.position.z = 3; r.render(s, c); V.RT.k = l.shadow.map.constructor; l.shadow.map.dispose(); m.geometry.dispose(); m.material.dispose(); r.shadowMap.enabled = en; r.shadowMap.autoUpdate = a; r.shadowMap.needsUpdate = n; return V.RT.k; };
}
