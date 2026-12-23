// Schweben: Datenströme entlang von Kurven. EIN Zeichenaufruf für alle Ströme, Pakete, Funken und Pulse zusammen.
//
//   const strom = new Schweben.Strom({ stufe: 1, max: 48 });
//   scene.add(strom.netz);
//   const i = strom.add({ von: [x,y,z], nach: [x,y,z], bogen: 7, farbe: '#3b8fe8', breite: .7, menge: .5, tempo: 5 });
//   strom.setMenge(i, .9);                 // mehr Betrieb = mehr Pakete auf dem Band (0 bis 1)
//   strom.puls(i, () => { ... });          // ein heller Punkt läuft einmal durch, dann der Rückruf (ersetzt V.World.spark)
//   je Bild: strom.update(dt, camera, hoeheInPixeln); strom.setTag(1 - himmel.licht.leuchten);
//   strom.punkt(i, t, ziel) und strom.richtung(i, t, ziel): Gleiter und Drohnen auf derselben Bahn führen.
//
// Jeder Strom ist eine Instanz eines schmalen Bandes. Die Kurve (kubische Bezier) rechnet die Eckpunktstufe, die Pakete malt der Bildpunktshader.
// Bewegt wird allein über die Uhr: im Ruhezustand fließen keine Daten zur Grafikkarte. Eigener Code.
window.Schweben = window.Schweben || {};
{
  const T = THREE, S = window.Schweben, ABSTAND = 5; // Meter zwischen zwei Paketplätzen
  const VS = `
    attribute vec4 a0,a1,a2,a3,a4,a5; attribute vec2 a6; // P0+Länge, P1+Phase, P2+Startzeit, P3+Tempo, Farbe+Menge, Breite+Puls(Start,Dauer)+Art, Zufall
    uniform highp float sZeit; uniform float sPx,sMin;
    varying highp vec2 vX; varying vec2 vQ; varying vec4 vF; varying vec3 vI;
    void main(){
      float t=position.x,w=a5.x,len=a0.w,art=a5.w; highp float weg=a1.w+(sZeit-a2.w)*a3.w; float kraft=1.;
      if(art>.5){float u=fract(a6.x+weg/len*(.55+.6*a6.y)); kraft=step(a6.y,a4.w*1.2)*smoothstep(0.,.12,u)*smoothstep(1.,.88,u); t=clamp(u+(position.x-.5)*min(.7/len,.1),0.,1.);}
      float q=1.-t; vec3 p=q*q*q*a0.xyz+3.*q*q*t*a1.xyz+3.*q*t*t*a2.xyz+t*t*t*a3.xyz;
      vec3 d=q*q*(a1.xyz-a0.xyz)+2.*q*t*(a2.xyz-a1.xyz)+t*t*(a3.xyz-a2.xyz);
      if(art>.5){float a=a6.y*40.+sZeit*(.5+a6.x);p+=vec3(cos(a),sin(a*1.3),sin(a))*w*(.35+.5*a6.x);w*=.2;}
      vec4 m=modelViewMatrix*vec4(p,1.); vec3 s=cross(mat3(modelViewMatrix)*d,m.xyz); s/=max(length(s),1e-4);
      // Mindestbreite in Pixeln: dünne Bänder werden aus der Ferne blasser statt zu flimmern
      kraft*=smoothstep(5.,16.,-m.z); // dicht vor der Kamera ausblenden: spart Fläche und verdeckt niemanden
      float px=w*sPx/max(-m.z,.1),f=max(1.,sMin*(art>.5?.4:1.)/px); m.xyz+=s*position.y*w*.5*f;
      highp float runde=${(ABSTAND * 64).toFixed(1)}; vX=vec2((t*len-mod(weg,runde))/${ABSTAND.toFixed(1)},t*len);
      vQ=vec2(t,position.y); vF=vec4(a4.rgb,a4.w);
      float pt=(sZeit-a5.y)/max(a5.z,.01); vI=vec3(kraft/f,pt>0.&&pt<1.?pt*len:-99.,art>.5?-1.-position.x:a6.x);
      gl_Position=projectionMatrix*m;
      if(kraft<.004) gl_Position=vec4(2.,2.,2.,1.); // unsichtbare Funken gar nicht erst zeichnen
    }`;
  const FS = `
    varying highp vec2 vX; varying vec2 vQ; varying vec4 vF; varying vec3 vI; uniform float sTag,hHdr;
    float wuerfel(int n){uint k=uint(n)*747796405u+2891336453u;k=((k>>((k>>28u)+4u))^k)*277803737u;k=(k>>22u)^k;return float(k&65535u)/65535.;}
    void main(){
      float v=vQ.y,v2=v*v,kern,hof;
      if(vI.z<-.5){float u=(-vI.z-1.)*2.-1.;kern=max(0.,1.-u*u)*max(0.,1.-v2);hof=0.;}
      else{
        float f=fract(vX.x); int id=int(floor(vX.x))&63; float da=step(wuerfel(id+int(vI.z*4096.)),vF.w*.95+.05);
        float f2=f*f,schweif=f2*f2*smoothstep(1.,.955,f)*da, enden=smoothstep(0.,.05,vQ.x)*smoothstep(1.,.95,vQ.x);
        float g=(vX.y-vI.y)*.8,puls=exp(-g*g);
        float linie=smoothstep(.3,.1,abs(v))*(.2+.3*vF.w);
        kern=max(linie,schweif*smoothstep(.62*f+.06,.16*f,abs(v)));kern=max(kern,puls*smoothstep(.95,.35,abs(v)))*enden;
        hof=(schweif*.6+puls*.8+.07)*(1.-v2)*(1.-v2)*enden;
      }
      kern*=vI.x;hof*=vI.x;
      // Tag: satter Kern mit hellem Saum. Nacht: heller Kern mit farbigem Saum. So ist der Strom vor weißen Wolken und vor dunklem Himmel lesbar.
      vec3 nacht=mix(vF.rgb*1.15,vec3(1.),kern*kern*.75),tag=mix(vec3(1.),vF.rgb*.92,smoothstep(.08,.4,kern));
      float a=clamp(kern+hof*mix(1.,.55,sTag),0.,1.);
      if(a<.004)discard;
      gl_FragColor=vec4(mix(nacht,tag,sTag)*hHdr,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a*mix(.25,.95,sTag)); // vormultipliziert: 0 = Licht addieren, 1 = decken
    }`;

  S.Strom = class {
    constructor({ stufe = 1, max = 48 } = {}) {
      this.max = max; this.funken = [0, 6, 16][stufe]; this.je = 1 + this.funken; const seg = [12, 20, 32][stufe], pos = [], idx = [];
      for (let i = 0; i <= seg; i++) pos.push(i / seg, -1, 0, i / seg, 1, 0); for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = this.g = new T.BufferGeometry(); g.isInstancedBufferGeometry = true; g.type = 'InstancedBufferGeometry'; g.instanceCount = 0; // dasselbe, was THREE.InstancedBufferGeometry tut; im Spielbündel fehlt der Name
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const n = max * this.je; this.a = [];
      for (let k = 0; k < 7; k++) { const b = new T.InstancedBufferAttribute(new Float32Array(n * (k < 6 ? 4 : 2)), k < 6 ? 4 : 2); b.setUsage(T.DynamicDrawUsage); g.setAttribute('a' + k, b); this.a.push(b); }
      this.u = { sZeit: { value: 0 }, sPx: { value: 800 }, sMin: { value: 3 }, sTag: { value: 1 }, hHdr: S.hdr = S.hdr || { value: 1 } };
      const m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, premultipliedAlpha: true, depthWrite: false, side: T.DoubleSide, fog: false }); m.uniforms = this.u;
      this.netz = new T.Mesh(g, m); this.netz.frustumCulled = false; this.netz.renderOrder = 5; this.netz.raycast = () => {}; this.liste = []; this.frei = []; this.pulse = [];
    }
    get zeit() { return this.u.sZeit.value; }
    add(o) {
      const i = this.frei.length ? this.frei.pop() : this.liste.length; if (i >= this.max) return -1;
      const v = x => x.isVector3 ? x.clone() : new T.Vector3(...x), a = v(o.von), d = v(o.nach), h = o.bogen ?? Math.min(9, a.distanceTo(d) * .3), hoch = new T.Vector3(0, h * 4 / 3, 0);
      const b = o.b ? v(o.b) : a.clone().lerp(d, .22).add(hoch), c = o.c ? v(o.c) : a.clone().lerp(d, .78).add(hoch); let len = 0; const p = new T.Vector3(), q = a.clone();
      const s = this.liste[i] = { P: [a, b, c, d], farbe: new T.Color(o.farbe || '#3b8fe8'), breite: o.breite ?? .7, menge: o.menge ?? .5, tempo: o.tempo ?? 5, phase: Math.random() * 320, t0: this.zeit, puls: -99, dauer: 1, zufall: Math.random() };
      for (let k = 1; k <= 24; k++) { this.bez(s, k / 24, p); len += p.distanceTo(q); q.copy(p); } s.len = len; this.zeile(i); this.g.instanceCount = this.liste.length * this.je; return i;
    }
    zeile(i) { // eine Kurve neu schreiben: 1 + Funken Instanzen
      const s = this.liste[i], [A, B, C, D] = s ? s.P : []; for (let k = 0; k < this.je; k++) { const n = i * this.je + k, a = this.a;
        if (!s) { a[5].setXYZW(n, 0, -99, 1, 0); a[4].setXYZW(n, 0, 0, 0, 0); for (let q = 0; q < 4; q++) a[q].setXYZW(n, 0, -9999, 0, 1); continue; }
        a[0].setXYZW(n, A.x, A.y, A.z, s.len); a[1].setXYZW(n, B.x, B.y, B.z, s.phase); a[2].setXYZW(n, C.x, C.y, C.z, s.t0); a[3].setXYZW(n, D.x, D.y, D.z, s.tempo);
        a[4].setXYZW(n, s.farbe.r, s.farbe.g, s.farbe.b, s.menge); a[5].setXYZW(n, s.breite, s.puls, s.dauer, k ? 1 : 0); if (k) a[6].setXY(n, (k * .618 + s.zufall) % 1, (k - .5) / this.funken); else a[6].setXY(n, s.zufall, 0); }
      for (const b of this.a) { b.addUpdateRange && b.addUpdateRange(i * this.je * b.itemSize, this.je * b.itemSize); b.needsUpdate = true; }
    }
    setMenge(i, m) { const s = this.liste[i]; if (s && Math.abs(s.menge - m) > .001) { s.menge = m; this.zeile(i); } }
    setTempo(i, v) { const s = this.liste[i]; if (!s) return; s.phase = (s.phase + (this.zeit - s.t0) * s.tempo) % (ABSTAND * 64); s.t0 = this.zeit; s.tempo = v; this.zeile(i); } // ohne Sprung
    setFarbe(i, f) { const s = this.liste[i]; if (s) { s.farbe.set(f); this.zeile(i); } }
    puls(i, fertig, dauer) { const s = this.liste[i]; if (!s) return fertig && fertig(); s.puls = this.zeit; s.dauer = dauer || Math.max(.7, s.len / 16); this.zeile(i); this.pulse.push({ i, bis: this.zeit + s.dauer * .96, fertig }); }
    remove(i) { if (!this.liste[i]) return; this.liste[i] = null; this.frei.push(i); this.zeile(i); }
    setTag(v) { this.u.sTag.value = Math.min(1, Math.max(0, v)); }
    bez(s, t, z) { const q = 1 - t, [a, b, c, d] = s.P, w = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t]; return z.set(a.x * w[0] + b.x * w[1] + c.x * w[2] + d.x * w[3], a.y * w[0] + b.y * w[1] + c.y * w[2] + d.y * w[3], a.z * w[0] + b.z * w[1] + c.z * w[2] + d.z * w[3]); }
    punkt(i, t, z = new T.Vector3()) { return this.bez(this.liste[i], t, z); }
    richtung(i, t, z = new T.Vector3()) { const e = .004, p = this.bez(this.liste[i], Math.min(1, t + e), z), q = this.bez(this.liste[i], Math.max(0, t - e), this._q ||= new T.Vector3()); return p.sub(q).normalize(); }
    update(dt, cam, hoehe) { // hoehe = Zeichenhöhe in echten Pixeln (Höhe mal Pixeldichte)
      this.u.sZeit.value += dt; if (cam) this.u.sPx.value = hoehe * cam.projectionMatrix.elements[5] / 2;
      for (let k = this.pulse.length - 1; k >= 0; k--) if (this.zeit >= this.pulse[k].bis) { const p = this.pulse.splice(k, 1)[0]; p.fertig && p.fertig(); }
      if (this.zeit > 1800 && !this.pulse.length) { const z = this.zeit; for (let i = 0; i < this.liste.length; i++) { const s = this.liste[i]; if (!s) continue; s.phase = (s.phase + (z - s.t0) * s.tempo) % (ABSTAND * 64); s.t0 = 0; s.puls = -99; } this.u.sZeit.value = 0; this.liste.forEach((s, i) => this.zeile(i)); } // Uhr klein halten, sonst ruckelt es nach Stunden
    }
    dispose() { this.netz.removeFromParent(); this.g.dispose(); this.netz.material.dispose(); }
  };
}
