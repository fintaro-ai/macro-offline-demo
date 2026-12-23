// V.Quality: erkennt das Gerät, wählt eine von fünf Stufen und regelt im Betrieb nach. Ohne Abhängigkeiten, klassisches Skript.
//
//   const Q = V.Quality; await Q.start({ anwenden: (w, grund) => welt.stufe(w), breite: () => innerWidth, hoehe: () => innerHeight });
//   if (Q.w.stufe === 0) zeigeStandbild(); else baueWelt(Q.w);
//   requestAnimationFrame(function bild(t) { requestAnimationFrame(bild); const d = Q.takt(t); if (!d) return; bewege(d); Q.vor(gl); renderer.render(szene, kamera); Q.nach(); });
//
// w.stoff und w.nachbearbeitung passen zu V.licht.setStufe (1 bis 3) und V.Post. Nach Drehen oder Größenwechsel Q.neuGross(), hinter Fenstern Q.halt(true).
// w.pr ist das Pixelverhältnis für renderer.setPixelRatio, alles andere in w sind Zahlen und Schalter aus der Tabelle STUFEN.
(function (root) {
  'use strict';
  const V = root.V = root.V || {}, uhr = () => root.performance.now(), klemm = (x, a, b) => Math.min(b, Math.max(a, x)), VERSION = 1, SCHLUESSEL = 'kira-stufe';

  // Fünf fertige Stufen. mpx = Obergrenze der gerechneten Bildpunkte in Millionen, schwere = Preis je Bildpunkt gegenüber Stufe 2.
  const STUFEN = [
    { stufe: 0, name: 'Notlauf',  mpx: 0,   dprMax: 0,    dprMin: 0,   ziel: 0,   schwere: 0,   aa: false, schatten: 0,    schattenFilter: 'aus',     figurSchatten: 'aus',   figurKarte: 0,    nachbearbeitung: false, msaa: 0, bloom: 0, ao: false, spiegel: false, partikel: 0,    figuren: 0,  figurDreiecke: 0,    schirm: 512,  schirmHz: 0,  aniso: 1,  glas: 'aus',      stoff: 0 },
    { stufe: 1, name: 'Sparsam',  mpx: .8,  dprMax: 1.25, dprMin: .7,  ziel: 30,  schwere: .7,  aa: true,  schatten: 1024, schattenFilter: 'einfach', figurSchatten: 'fleck', figurKarte: 0,    nachbearbeitung: false, msaa: 0, bloom: 0, ao: false, spiegel: false, partikel: 40,   figuren: 18, figurDreiecke: 900,  schirm: 512,  schirmHz: 0,  aniso: 2,  glas: 'flach',    stoff: 1 },
    { stufe: 2, name: 'Mittel',   mpx: 1.6, dprMax: 1.75, dprMin: .8,  ziel: 60,  schwere: 1,   aa: true,  schatten: 2048, schattenFilter: 'pcf',     figurSchatten: 'fleck', figurKarte: 0,    nachbearbeitung: false, msaa: 0, bloom: 0, ao: false, spiegel: false, partikel: 150,  figuren: 28, figurDreiecke: 1800, schirm: 768,  schirmHz: 5,  aniso: 4,  glas: 'fresnel',  stoff: 2 },
    { stufe: 3, name: 'Hoch',     mpx: 3.2, dprMax: 2,    dprMin: .9,  ziel: 60,  schwere: 1.8, aa: true,  schatten: 2048, schattenFilter: 'pcf',     figurSchatten: 'karte', figurKarte: 1024, nachbearbeitung: true,  msaa: 4, bloom: 4, ao: false, spiegel: false, partikel: 400,  figuren: 45, figurDreiecke: 4700, schirm: 1024, schirmHz: 15, aniso: 8,  glas: 'fresnel',  stoff: 2 },
    { stufe: 4, name: 'Ultra',    mpx: 5.5, dprMax: 2,    dprMin: 1,   ziel: 120, schwere: 2.5, aa: false, schatten: 4096, schattenFilter: 'pcf',     figurSchatten: 'karte', figurKarte: 2048, nachbearbeitung: true,  msaa: 4, bloom: 5, ao: true,  spiegel: true,  partikel: 1200, figuren: 64, figurDreiecke: 4700, schirm: 1024, schirmHz: 30, aniso: 16, glas: 'brechung', stoff: 3 },
  ];
  const SKALA = [1, .9, .8, .71, .63]; // Anteil je Kante, in Bildpunkten 100, 81, 64, 50 und 40 Prozent
  const HZ = [165, 144, 120, 100, 90, 75, 60, 50, 48, 40, 30];

  // Bekannte Grafikchips, grob nach den GFXBench-Werten aus detect-gpu 6.0.36 sortiert. Nur Startwert, der Messlauf korrigiert um höchstens eine Stufe.
  const SOFT = /swiftshader|llvmpipe|softpipe|lavapipe|basic render|software|gdi generic|virgl|svga3d/i;
  const CHIPS = [
    [1, /adreno \(tm\) (2|3|4|5)\d\d\b|adreno \(tm\) 6(05|08|1[0-2])\b|mali-(4|t\d)|mali-g(31|51|52)\b|powervr|vivante|videocore|tegra|[^u]hd graphics(?! ?\d{3}\b)|hd graphics (4\d\d|50\d)\b|uhd graphics 6(00|05|10)\b|intel.*(gma|965|945)|paravirtual/i],
    [2, /adreno \(tm\) 6(1[3-9]|20)\b|mali-g(57|68|71|72|76)\b|uhd graphics|hd graphics (5[1-3]|6[1-3])\d\b|radeon.*vega ?[23]\b|geforce (gt ?\d|mx|[6-9]\d\dm)|radeon (hd|r[2-7])/i],
    [4, /geforce (rtx|gtx (9[78]0|10[678]0|16[5-9]0))|radeon.*rx (5[67]00|[6-9]\d{3})|\barc.*(a[57]|b[5-9])\d0|apple m\d|quadro rtx|rtx (a|pro)/i],
    [3, /adreno \(tm\) (6[2-9]\d|[78]\d\d)|adreno.*x\d|mali-g(77|78|[67]\d\d)|immortalis|xclipse|iris|\barc\b|radeon|geforce|quadro|intel.*graphics/i],
  ];

  const Q = V.Quality = {
    STUFEN, w: null, geraet: null, hz: 60, grund: '', log: [],

    // --- 1. Erkennen -------------------------------------------------------------------------------------------------------------
    geraetLesen() {
      const n = root.navigator || {}, d = root.document, mm = q => { try { return root.matchMedia(q).matches; } catch (e) { return false; } }, ua = n.userAgent || '';
      const ipad = /Macintosh/.test(ua) && n.maxTouchPoints > 1, g = { webgl2: false, soft: false, gpu: '', fox: /Firefox\//.test(ua), apple: /iPhone|iPad|iPod/.test(ua) || ipad, mobil: !!(n.userAgentData && n.userAgentData.mobile) || /Android|iPhone|iPad|iPod|Mobile/.test(ua) || ipad,
        kerne: n.hardwareConcurrency || 0, speicher: n.deviceMemory || 0, sparen: !!(n.connection && n.connection.saveData) || mm('(prefers-reduced-data: reduce)'), ruhig: mm('(prefers-reduced-motion: reduce)'), maxTex: 0, chip: 0, timer: false };
      try {
        const c = d.createElement('canvas'); c.width = c.height = 4; const o = { antialias: false, depth: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }; let gl = c.getContext('webgl2', o);
        if (!gl) { const c2 = d.createElement('canvas'); gl = c2.getContext('webgl2', { ...o, failIfMajorPerformanceCaveat: false }); g.soft = !!gl; } // nur mit Leistungswarnung: Software oder gesperrter Treiber
        if (gl) { g.webgl2 = true; const e = !g.fox && gl.getExtension('WEBGL_debug_renderer_info'); g.gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); g.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE); g.timer = !!gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (SOFT.test(g.gpu)) g.soft = true; this._gl = gl; }
      } catch (e) { /* ohne WebGL bleibt es bei Stufe 0 */ }
      // Firefox meldet nur grobe Sammelnamen (eine RTX heißt dort GTX 980), Safari immer „Apple GPU“: dort zählt allein die Messung.
      if (g.webgl2 && !g.soft && !g.fox && !/^apple gpu$/i.test(g.gpu)) for (const [k, re] of CHIPS) if (re.test(g.gpu)) { g.chip = k; break; }
      return this.geraet = g;
    },

    // Bildtakt messen, solange die Seite noch nichts zeichnet. 33 ms hier heißt: der Browser drosselt (Stromsparen, fremder Rahmen ohne Berührung, Hitze), nicht die Grafik.
    taktLesen(n = 14) {
      return new Promise(ok => { const a = []; let l = 0, i = 0; const zu = setTimeout(() => ok(0), 900), f = t => { if (l) a.push(t - l); l = t; if (++i <= n) return root.requestAnimationFrame(f); clearTimeout(zu); a.sort((x, y) => x - y); ok(a[a.length >> 1]); }; root.requestAnimationFrame(f); });
    },

    // Kurzer Messlauf: rechnet volle Flächen mit etwa dem Preis der Spielgrafik (Licht, fünf Schattenproben) und zwingt den Chip mit readPixels zum Fertigwerden.
    // Addiert wird, damit Kachel-Chips verdeckte Flächen nicht einfach weglassen. Ergebnis: Millisekunden je Million Bildpunkte.
    messlauf(gl, grenze = 160) {
      const S = 256, bau = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram(), vs = bau(gl.VERTEX_SHADER, '#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);v=p;gl_Position=vec4(p,0.,1.);}');
      const fs = bau(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float;in vec2 v;out vec4 o;uniform sampler2D t;uniform float z;
        void main(){vec3 n=normalize(vec3(v,1.+z)),c=vec3(0.);float s=0.,a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;
        for(int i=0;i<5;i++){float r=sqrt((float(i)+.5)/5.),b=float(i)*2.4+a;s+=step(.5,texture(t,v*.5+.5+vec2(cos(b),sin(b))*r*.02).r);}
        for(int i=0;i<3;i++){vec3 l=normalize(vec3(float(i)-1.,.7,.5+z)-vec3(v,0.)*.1);c+=max(dot(n,l),0.)*vec3(.3,.25,.2)/(1.+dot(v-l.xy,v-l.xy));}
        o=vec4(c*(.4+s*.12)*.004,1.);}`);
      const tex = gl.createTexture(), rt = gl.createTexture(), fb = gl.createFramebuffer(), px = new Uint8Array(4), bild = new Uint8Array(64 * 64 * 4).map((_, i) => (i * 2654435761 >>> 24));
      try {
        gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return 0; gl.useProgram(p);
        gl.bindTexture(gl.TEXTURE_2D, rt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rt, 0);
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, bild); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.viewport(0, 0, S, S); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const uz = gl.getUniformLocation(p, 'z');
        const lauf = k => { const a = uhr(); for (let i = 0; i < k; i++) { gl.uniform1f(uz, i * .001); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return uhr() - a; };
        const t0 = uhr(); lauf(1); let k = 1, a = lauf(1); while (a < 12 && k < 2048 && uhr() - t0 < grenze * .6) { k *= 2; a = lauf(k); } // verdoppeln, bis die grobe Uhr (bis 1 ms) nicht mehr stört
        if (k < 4) return a / k / (S * S / 1e6); const kurz = Math.max(1, k >> 2); let b = lauf(kurz); if (uhr() - t0 < grenze) { a = Math.min(a, lauf(k)); b = Math.min(b, lauf(kurz)); }
        return Math.max(.001, (a - b) / (k - kurz)) / (S * S / 1e6); // Differenz zweier Längen: der feste Weg hin und zurück fällt heraus
      } catch (e) { return 0; } finally { gl.deleteTexture(tex); gl.deleteTexture(rt); gl.deleteFramebuffer(fb); gl.deleteShader(vs); gl.deleteShader(fs); gl.deleteProgram(p); }
    },

    // Reine Rechnung: aus Gerät, Messwert (ms je Million Bildpunkte) und Fläche die Startstufe
    waehlen(g, ms, fl) {
      if (!g.webgl2) return 0; const decke = this.decke(g); if (g.soft) return ms && ms * STUFEN[1].mpx * .7 > 250 ? 0 : 1; if (!ms) return Math.min(decke, g.chip || (g.mobil ? 1 : 2));
      let s = 1; for (let i = 2; i <= decke; i++) { const w = STUFEN[i], px = Math.min(w.mpx, fl.b * fl.h / 1e6 * Math.min(fl.dpr, w.dprMax) ** 2), budget = 1000 / Math.min(60, w.ziel) * (g.mobil ? .4 : .5); if (ms * px * w.schwere * 1.6 <= budget) s = i; else break; } // 1,6 = mittlere Überdeckung
      if (g.chip) s = klemm(s, g.chip - 1, g.chip + 1); return Math.min(decke, g.mobil ? Math.min(s, 2) : s); // am Handy nie höher als Mittel anfangen, hoch geht es im Betrieb
    },
    decke(g) { return g.mobil ? (g.speicher && g.speicher <= 2 ? 1 : g.speicher && g.speicher <= 4 ? 2 : 3) : g.speicher && g.speicher <= 4 ? 3 : 4; },

    // --- 2. Start ------------------------------------------------------------------------------------------------------------------
    async start(o = {}) {
      this.o = { anwenden: () => { }, vorbereiten: null, breite: () => root.innerWidth, hoehe: () => root.innerHeight, dpr: () => root.devicePixelRatio || 1, speichern: true, ...o }; const g = this.geraet = o.geraet || this.geraetLesen(), st = this._laden(), fest = o.stufe ?? this._ausAdresse();
      const roh = o.hz ? 1000 / o.hz : await this.taktLesen(); this._taktSetzen(roh || 1000 / 60);
      let s, k = 0; const alt = st && st.gpu === g.gpu && st.v === VERSION && Date.now() - st.t < 12096e5;
      if (fest != null) { s = g.webgl2 ? klemm(+fest, 0, 4) : 0; this.hand = true; this.grund = 'von Hand'; }
      else if (alt) { s = st.stufe; k = st.k; this.hand = !!st.hand; this.grund = 'gemerkt'; if (st.offen) { s = Math.max(g.webgl2 ? 1 : 0, s - 1); k = 0; this.grund = 'letzter Lauf brach ab'; } }
      else { g.ms = o.ms ?? (g.webgl2 && this._gl ? this.messlauf(this._gl) : 0); s = this.waehlen(g, g.ms, { b: this.o.breite(), h: this.o.hoehe(), dpr: this.o.dpr() }); k = g.soft ? 2 : 0; this.grund = g.soft ? 'Software-Grafik' : 'gemessen'; }
      if (this._gl) { const e = this._gl.getExtension('WEBGL_lose_context'); e && e.loseContext(); this._gl = null; } // Probe-Kontext sofort freigeben, Safari zählt mit
      this.stufe = Math.min(s, g.webgl2 ? 4 : 0); this.k = klemm(k | 0, 0, 4); this.oben = this.hand ? this.stufe : this.decke(g); this._leeren(); this._merken(true); this._lauschen(); this._anwenden(this.grund); return this.w;
    },
    setze(s) { // Schalter im Menü: Zahl 0 bis 4 oder 'auto'
      this.standbild = false; if (s === 'auto') { this.hand = false; this.oben = this.decke(this.geraet); this.sperre = {}; this._merken(); return; } this.hand = true; this.stufe = this.oben = this.geraet.webgl2 ? klemm(+s, 0, 4) : 0; this.k = 0; this._anwenden('von Hand'); this._merken();
    },

    // --- 3. Im Betrieb ---------------------------------------------------------------------------------------------------------------
    takt(t) { // aus requestAnimationFrame: Sekunden seit dem letzten gezeichneten Bild, oder 0, wenn dieses Bild ausfällt
      if (this._halt || !this.stufe) return 0; const roh = t - this._roh; this._roh = t; this._lahm = roh > 250 ? this._lahm + 1 : 0; if (!(roh > 0) || roh > 3e3 || this._lahm === 1 || this._lahm === 2) { this._bild = t; this._leeren(4); return .016; } this._r.push(roh); // einzelne Lücken zählen nicht, dauerhaft unter 4 Bildern schon
      const ab = t - this._bild; if (ab < this.soll - this.takt1 * .5) return 0; this._bild = t; if (this._warte > 0 && t < this._warteBis) { this._warte--; this._r.length = 0; } else { this._b.push(ab); this._summe += ab; if (this._b.length >= 45 || (this._summe > 1500 && this._b.length >= 6)) this._fenster(); } return Math.min(.1, ab / 1e3);
    },
    vor(gl) { // direkt vor renderer.render
      this._c0 = uhr(); if (!gl || !this.geraet.timer) return; const e = this._te === undefined ? (this._te = gl.getExtension('EXT_disjoint_timer_query_webgl2')) : this._te; if (!e) return; this._tg = gl;
      while (this._q.length) { const q = this._q[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break; this._q.shift(); if (!gl.getParameter(e.GPU_DISJOINT_EXT)) this._g.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
      if (this._q.length < 4) { this._akt = gl.createQuery(); gl.beginQuery(e.TIME_ELAPSED_EXT, this._akt); }
    },
    nach() { if (this._akt) { this._tg.endQuery(this._te.TIME_ELAPSED_EXT); this._q.push(this._akt); this._akt = null; } this._c.push(uhr() - this._c0); },
    halt(an) { this._halt = !!an; this._roh = 0; this._leeren(20); }, // ein Fenster deckt die Welt zu: kein Bild, keine Messung
    pause(bilder = 45) { this._leeren(bilder); }, // nach Laden, Umbau, Größenwechsel: diese Bilder zählen nicht
    eingabe() { this._hand = uhr(); if (this.ruhe) { this.ruhe = false; this._zielSetzen(); } },

    _fenster() {
      const s = a => a.slice().sort((x, y) => x - y), q = (a, p) => a.length ? a[Math.min(a.length - 1, a.length * p | 0)] : 0, b = s(this._b), r = s(this._r), c = q(s(this._c), .5), gp = this._g.length > 5 ? q(s(this._g), .5) : 0, soll = this.soll, jetzt = this._roh; const n = this._b.length, dauer = this._summe; this._leeren();
      const mitte = q(b, .5), spaet = b.filter(x => x > soll * 1.5).length / n, langsam = spaet > .12 || q(b, .75) > soll * 1.12 + .4, gut = spaet < .04 && !langsam && c < soll * .6 && gp < soll * .65, m = this.mess = { ms: +mitte.toFixed(1), p75: +q(b, .75).toFixed(1), spaet: +spaet.toFixed(2), cpu: +c.toFixed(1), gpu: +gp.toFixed(1), soll: +soll.toFixed(1) };
      const rm = q(r, .5); if (rm < this.takt1 * .8) { this._taktSetzen(rm); this.gedeckelt = false; this._probe = null; this._sag('Bildtakt ' + this.hz); return; } // schneller als gedacht: Drossel weg oder anderer Monitor
      this._ruhe(jetzt); if (this.hand || !this.stufe || this.standbild) return; // im Standbild sagen kurze Bildabstände nichts über das Gerät
      if (langsam) { this._gut = 0; if (++this._schlecht < (spaet > .5 ? 1 : 2)) return; this._schlecht = 0; this._runter(m, q(b, .1), q(b, .9), jetzt); return; }
      this._schlecht = 0; if (this._probe) { this._probe = null; } this._stabil += dauer; if (this._stabil > 2e4 && !this._sicher) { this._sicher = true; this._merken(); }
      this._gut = gut ? this._gut + 1 : 0; if (this.hitze && this._stabil > 24e4) { this.hitze--; this._stabil = 2e4; this._zielSetzen(); this._sag('abgekühlt'); return; } if (this._gut >= 5) this._hoch(gp, jetzt);
    },
    _runter(m, p10, p90, jetzt) {
      const fest = Math.abs(m.ms / this.soll - 2) < .06 && this.soll < 20 && p90 - p10 < this.soll * .35; // genau doppelt so lang und ohne Streuung
      if (this._versuch && jetzt - this._versuch.t < 3e4) { // zurück auf die Sprosse davor und diese hier sperren: 1, 2, dann 4 Minuten, danach für immer
        const v = this._versuch, zu = key => { const z = this.sperre[key] = this.sperre[key] || { n: 0 }; z.n++; z.bis = z.n > 3 ? Infinity : jetzt + 3e4 * 2 ** z.n; }; zu(v.key); this._versuch = null; [this.stufe, this.k] = v.von;
        if (this.geraet.mobil && this.k < 4) { zu(this.stufe + '/' + this.k); this.k++; } return this._anwenden('Versuch hielt nicht'); } // am Handy noch eine Sprosse Abstand zur Grenze, damit es kühl bleibt
      if (this._stabil > 6e4) { this.hitze = Math.min(2, this.hitze + 1); this.kuehl = jetzt + 9e4; this._stabil = 0; this._zielSetzen(); this._sag('Hitze ' + this.hitze); this.k = Math.min(4, this.k + 2); return this._anwenden('lange gut, jetzt zu langsam: Hitze'); }
      this._stabil = 0; if (m.cpu > this.soll * .6 && this.stufe > 1) { this.stufe--; this._probe = null; return this._anwenden('Rechenkern am Anschlag'); } // weniger Bildpunkte helfen hier nicht
      if (fest) { // überlastet oder vom Browser gedrosselt? Gegenprobe mit kleinerem Bild
        const p = this._probe = this._probe || { von: [this.stufe, this.k], n: 0 }; if (p.n++ >= 2 || (m.gpu && m.gpu < 12)) { [this.stufe, this.k] = p.von; this._probe = null; this.gedeckelt = true; this._taktSetzen(this.soll * 2, true); return this._anwenden('Browser drosselt auf ' + this.hz); } this.k = p.n === 1 ? Math.max(this.k, 2) : 4; return this._anwenden('Gegenprobe'); }
      this._probe = null; const faktor = m.ms / this.soll; if (faktor > 2.6 && this.stufe > 1) { this.stufe--; this.k = 2; return this._anwenden('weit daneben, Stufe runter'); } if (this.k < 4) { this.k = Math.min(4, this.k + (faktor > 1.9 ? 3 : faktor > 1.4 ? 2 : 1)); return this._anwenden('Auflösung runter'); }
      if (this.stufe > 1) { this.stufe--; this.k = 1; return this._anwenden('Stufe runter'); } if (this.zielNot !== 30 && this.soll < 20) { this.zielNot = 30; this._zielSetzen(); return this._anwenden('Ziel 30'); }
      if (!this.standbild && m.ms > 180) { this.standbild = true; this._anwenden('nur bei Änderung zeichnen'); }
    },
    _hoch(gpu, jetzt) {
      if (jetzt < this.kuehl || this.gedeckelt && this.stufe >= 2 && !this.k) return; let s = this.stufe, k = this.k; if (k > 0) k--; else if (s < this.oben && this._gut >= 9 && (gpu ? gpu < this.soll * .35 : s < 3)) { s++; k = 2; } else return; // Ultra im Betrieb nur, wenn die Grafikzeit wirklich gemessen wird, sonst ruckelt jeder Versuch sichtbar
      const key = s + '/' + k, z = this.sperre[key]; if (z && jetzt < z.bis) return; this._versuch = { key, t: jetzt, von: [this.stufe, this.k] }; this._gut = 0; const los = () => { this.stufe = s; this.k = k; this._anwenden(s > this._versuch.von[0] ? 'Stufe hoch' : 'Auflösung hoch'); this._versuch.t = this._roh; };
      if (s !== this.stufe && this.o.vorbereiten) { this._gut = -1e9; Promise.resolve(this.o.vorbereiten(STUFEN[s])).then(() => { this._gut = 0; if (this._versuch && this._versuch.key === key) los(); }, () => { this._gut = 0; this.sperre[key] = { n: 3, bis: Infinity }; }); } else los();
    },
    _ruhe(jetzt) { // niemand tippt seit 25 Sekunden: am Handy und im Akkubetrieb reichen 30 Bilder
      const r = (this.geraet.mobil || this.akku) && uhr() - this._hand > 25e3; if (r !== this.ruhe) { this.ruhe = r; this._zielSetzen(); }
    },
    _taktSetzen(ms, genau) { const hz = 1000 / ms, n = HZ.reduce((a, b) => Math.abs(b - hz) < Math.abs(a - hz) ? b : a); this.hz = Math.abs(n - hz) / n < .06 || genau ? n : Math.round(hz); this.takt1 = 1000 / this.hz; this._zielSetzen(); },
    _zielSetzen() { // Bilder je Sekunde immer als ganzer Teiler des Bildschirmtakts, sonst ruckelt es trotz guter Zahl
      const w = STUFEN[this.stufe] || STUFEN[2]; let z = w.ziel || 30; if (this.geraet && this.geraet.mobil) z = Math.min(z, 60); if (this.ruhe || this.zielNot === 30 || this.akku === 'leer' || this.hitze > 1) z = 30; this.teiler = Math.max(1, Math.floor(this.hz / z + .3)); this.ziel = Math.round(this.hz / this.teiler); this.soll = this.takt1 * this.teiler; if (this.w) this.w.ziel = this.ziel;
    },
    _anwenden(grund) {
      const w = { ...STUFEN[this.stufe] }, g = this.geraet, b = this.o.breite(), h = this.o.hoehe(), skala = SKALA[this.k], voll = Math.min(this.o.dpr(), w.dprMax, Math.sqrt(w.mpx * 1e6 / Math.max(1, b * h)));
      w.pr = this.stufe ? Math.round(Math.max(Math.min(w.dprMin, voll), voll * skala) * 100) / 100 : 0; w.skala = skala; w.standbild = !!this.standbild; w.bewegung = !g.ruhig; w.hitze = this.hitze; if (g.ruhig) { w.partikel = 0; w.schirmHz = 0; } if (g.sparen) w.schirm = 512; if (g.soft) { w.aa = false; w.schatten = 512; w.figuren = 16; w.partikel = 0; } if (g.maxTex) w.schatten = Math.min(w.schatten, g.maxTex);
      this.w = w; this._zielSetzen(); this.grund = grund; this._leeren(24); this._gut = 0; this._sag(grund); this.o.anwenden(w, grund);
    },
    neuGross() { if (this.w) this._anwenden('neue Größe'); }, // nach Drehen des Handys oder Ändern des Fensters
    _leeren(w = 0) { this._b = []; this._r = []; this._c = []; this._g = []; this._summe = 0; if (w) { this._warte = w; this._warteBis = this._roh + w * 45; } },
    _sag(x) { this.log.push(`${((this._roh || 0) / 1e3).toFixed(1)}s ${x}: Stufe ${this.stufe}/${SKALA[this.k]} Ziel ${this.ziel}`); if (this.log.length > 200) this.log.shift(); },
    bericht() { const m = this.mess || {}, g = this.geraet || {}, w = this.w || {}; return `Stufe ${this.stufe} ${w.name} · ${w.pr}x · Ziel ${this.ziel}/${this.hz} Hz · ${m.ms ?? '–'} ms (Rechner ${m.cpu ?? '–'}, Grafik ${m.gpu || '–'}) · ${g.gpu || 'ohne Name'} · ${this.grund}`; },

    // --- 4. Ringsum: merken, Akku, Druck, Kontextverlust ---------------------------------------------------------------------------------
    _ausAdresse() { try { const m = /[?&#]stufe=([0-4])/.exec(root.location.href); return m ? +m[1] : null; } catch (e) { return null; } },
    _laden() { if (!this.o.speichern) return null; try { return JSON.parse(root.localStorage.getItem(SCHLUESSEL)); } catch (e) { return null; } },
    _merken(offen) { if (!this.o || !this.o.speichern) return; try { root.localStorage.setItem(SCHLUESSEL, JSON.stringify({ v: VERSION, gpu: this.geraet.gpu, stufe: this.stufe, k: this.k, hand: this.hand, t: Date.now(), offen: !!offen })); } catch (e) { /* ohne Speicher wird eben jedes Mal gemessen */ } },
    kontextWeg() { // webglcontextlost: beim zweiten Mal in dieser Sitzung eine Stufe tiefer
      this._weg = (this._weg || 0) + 1; if (this._weg > 1 && this.stufe > 1) { this.stufe--; this.oben = this.stufe; this.k = 0; this._merken(); this._anwenden('Kontext verloren'); } },
    _lauschen() {
      if (this._hoert || !root.addEventListener) return; this._hoert = true; const d = root.document; for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) root.addEventListener(e, () => this.eingabe(), { passive: true });
      const weg = () => this._merken(false); root.addEventListener('pagehide', weg); d && d.addEventListener('visibilitychange', () => { if (d.hidden) weg(); this._roh = 0; this._leeren(20); });
      const n = root.navigator || {}; if (n.getBattery) n.getBattery().then(b => { const f = () => { const a = b.charging ? '' : b.level < .2 ? 'leer' : 'ja'; if (a !== this.akku) { this.akku = a; this._zielSetzen(); } }; f(); b.addEventListener('chargingchange', f); b.addEventListener('levelchange', f); }).catch(() => { });
      if (root.PressureObserver) try { new root.PressureObserver(l => { const z = l[l.length - 1].state; if (z === 'critical' && this.stufe > 1 && !this.hand) { this.kuehl = this._roh + 6e4; } }).observe('cpu', { sampleInterval: 2000 }).catch(() => { }); } catch (e) { /* nicht erlaubt */ }
    },
  };
  Object.assign(Q, { stufe: 2, k: 0, oben: 4, sperre: {}, hitze: 0, kuehl: 0, zielNot: 0, akku: '', ruhe: false, gedeckelt: false, standbild: false, hand: false, takt1: 1000 / 60, soll: 1000 / 60, teiler: 1, ziel: 60, _hand: uhr(), _roh: 0, _bild: 0, _lahm: 0, _warte: 0, _warteBis: 0, _q: [], _gut: 0, _schlecht: 0, _stabil: 0 }); Q._leeren();
})(typeof window !== 'undefined' ? window : globalThis);
