// Klangwelt im Browser: V.Sound. Alles entsteht mit WebAudio, es gibt keine Tondateien und keine Abhängigkeiten.
// Einbau: statt js/audio.js laden (nach state.js). V.sfx bleibt als Hülle erhalten, der übrige Code läuft weiter.
// Start erst nach einer Handlung der Person: V.Sound.arm() einmal rufen, der erste Klick oder Tastendruck weckt den Ton.
// Prüfung: V.Sound._make(ctx, {...}) baut denselben Klangweg auf einem OfflineAudioContext (siehe wirkung-ton-pruefung.js).
window.V ||= {};
{
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), hz = n => 440 * 2 ** ((n - 69) / 12), PENTA = [0, 2, 4, 7, 9];
  const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const note = i => 50 + 12 * Math.floor(i / 5) + PENTA[(i % 5 + 5) % 5]; // Stufe der D-Pentatonik als MIDI-Zahl, 0 = D3. Alles klingt dadurch zusammen.

  // Rückmeldung je Anlass: [Stufen, Abstand ms, Stärke, Länge s, Klang]. Wann was klingt, steht in js/gefuehl.js
  const GEFUEHL = { tipp: [[3], 0, .035, .09, 'holz'], hinein: [[0, 3], 90, .085, .36], heraus: [[3, 0], 90, .075, .3], auftrag: [[0, 1], 70, .1, .3], frage: [[3, 3], 120, .12, .11, 'holz'], ja: [[2, 3], 80, .12, .36], nein: [[0], 0, .07, .26], fertig: [[0, 2, 3], 80, .09, .36] };
  // Was im selben Augenblick zusammenkommt, wird ein Klang: Das Wichtigste gewinnt. Zahl = Rang
  const RANG = { hover: 0, tap: 1, pop: 2, coin: 3, ok: 4, hinein: 5, heraus: 5, auftrag: 6, ja: 6, nein: 6, frage: 7, fertig: 7, win: 8 }, HAPTIK = { hinein: 8, heraus: 8, auftrag: 10, ok: 18, ja: 18, nein: 8, frage: [14, 90, 14] };

  // ---------- Sprechweise: aus dem Text werden Silben mit Zeit, Vokal und Mundöffnung ----------
  const VOW = { a: [760, 1250, 2500, 1], e: [430, 1950, 2600, .6], i: [300, 2200, 2950, .35], o: [430, 880, 2400, .7], u: [320, 800, 2250, .32], ä: [560, 1750, 2550, .75], ö: [410, 1450, 2250, .5], ü: [300, 1650, 2150, .3], m: [260, 1050, 2200, .04] };
  const TWO = { ei: 'ai', ai: 'ai', ey: 'ai', ay: 'ai', au: 'au', eu: 'oi', äu: 'oi', oi: 'oi', ie: 'i', ee: 'e', aa: 'a', oo: 'o', ou: 'u' };
  const plan = (text, rate = 1, max = 99) => { // [{t, d, v:[Vokale], open, hiss, up}], Dauer
    const out = []; let t = 0; const beat = 1 / (5.4 * rate);
    for (const m of String(text).toLowerCase().matchAll(/([a-zäöüß]+)|([.!?…:;,])/g)) {
      if (m[2]) { t += /[.!?…:]/.test(m[2]) ? .3 : .15; if (m[2] === '?') for (const s of out.slice(-2)) s.up = 1; if (out.length) out[out.length - 1].last = 1; if (t > max) break; continue; }
      const syl = [...m[1].matchAll(/([^aeiouyäöü]*)([aeiouyäöü]{1,2})/g)]; if (!syl.length) { t += beat * .5; continue; }
      syl.forEach((s, i) => { let v = TWO[s[2]] || s[2][0].replace('y', 'ü'); const d = beat * (i === syl.length - 1 ? 1.12 : .94) * (v.length > 1 ? 1.15 : 1); out.push({ t, d, v: [...v], open: VOW[v[0]][3], hiss: /(sch|ch|[sßfzx])$/.test(s[1]) ? 1 : /[ptkq]$/.test(s[1]) ? .5 : 0 }); t += d; }); t += beat * .16; if (t > max) break;
    }
    return { syl: out, dur: Math.max(.2, t) };
  };
  const mouth = p => s => { // Mundöffnung 0 bis 1 zur Sekunde s: schnell auf (55 ms), langsamer zu
    for (const y of p.syl) { const a = s - y.t; if (a < 0 || a >= y.d) continue; const u = a / y.d; return y.open * Math.min(1, a / .055) * (u < .55 ? 1 : 1 - (u - .55) / .45 * .85); } return 0;
  };

  // ---------- Klangweg: Gruppen -> Summe -> Kompressor -> Ausgleich -> weiche Begrenzung -> Lautstärke ----------
  const CEIL = .84, make = (ac, o = {}) => {
    const low = !!o.low, R = rng(o.seed || 7), max = low ? 18 : 30, G = v => { const g = ac.createGain(); g.gain.value = v; return g; }, sr = ac.sampleRate, F = (type, f, q = .7) => { const l = ac.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; try { l.frequency.automationRate = 'k-rate'; } catch (e) { } return l; }; // Blockrate spart am Handy viel Rechenzeit
    const out = G(o.volume ?? .8), clip = ac.createWaveShaper(), half = G(.5), comp = ac.createDynamicsCompressor(), sum = G(1);
    // Kompressor hebt nach Norm von selbst an: (1 / Verstärkung bei Vollpegel) hoch 0,6. Hier gemessen 5,0 dB, in den Pegeln unten eingerechnet.
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16;
    // Kennlinie: bis 0,5 unverändert, darüber weich, nie über CEIL. Der Ausgang kann damit nicht übersteuern, egal was gleichzeitig klingt.
    const n = 2049, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x), k = .5, y = a < k ? a : k + (CEIL - k) * Math.tanh((a - k) / (CEIL - k)); c[i] = Math.sign(x) * y; } clip.curve = c; clip.oversample = low ? 'none' : '2x';
    sum.connect(comp).connect(half).connect(clip).connect(out).connect(o.to || ac.destination);
    // Vier Gruppen, jede mit eigenem Hallweg. Pegel = Lage im Spiel * Wunsch der Person * Absenkung beim Sprechen und Zuhören
    const wet = G(low ? .5 : .62), bus = {}, st = { amb: 1, room: 1, fx: 1, vox: 1 }, user = { amb: 1, fx: 1, vox: 1 }; let dk = 1, hear = 1; for (const k in st) { bus[k] = G(1); bus[k].rv = G(1); bus[k].connect(sum); }
    const apply = (t, k = .05) => { for (const n in st) { const v = st[n] * user[n === 'room' ? 'amb' : n] * hear * (n === 'amb' || n === 'room' ? dk : 1); glide(bus[n].gain, v, t, k); glide(bus[n].rv.gain, v, t, k); } }, glide = (p, v, t, k) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, k); };
    // Rauschen und Nachhall aus Zufallszahlen
    const nb = ac.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1;
    const rl = low ? .8 : 1.9, ir = ac.createBuffer(low ? 1 : 2, Math.round(sr * rl), sr); for (let ch = 0; ch < ir.numberOfChannels; ch++) { const d = ir.getChannelData(ch); let z = 0; for (let i = 0; i < d.length; i++) { const u = i / d.length, k = .55 * (1 - u) + .06; z += ((R() * 2 - 1) - z) * k; d[i] = z * (1 - u) ** 2 * Math.exp(-5.2 * u) * Math.min(1, i / (sr * .012)); } }
    const rev = ac.createConvolver(); rev.buffer = ir; rev.connect(wet).connect(sum); for (const k in bus) bus[k].rv.connect(rev);
    let ends = []; const last = {}, room = t => { const c = ac.currentTime; let k = 0; ends = ends.filter(e => e[1] > c); for (const e of ends) if (e[0] <= t && e[1] > t) k++; return k < max; }; // gleichzeitige Stimmen begrenzen
    const ready = (name, t, gap) => { if (t - (last[name] ?? -9) < gap) return false; last[name] = t; return true; };
    const send = (node, b, pan = 0, wetness = 0) => { let e = node; if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -.8, .8); node.connect(p); e = p; } e.connect(b); if (wetness) { const g = G(wetness); e.connect(g).connect(b.rv); } };
    const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(Math.max(v * .002, 1e-5), t + Math.max(a + .01, d)); g.gain.linearRampToValueAtTime(0, t + Math.max(a + .01, d) + .012); };
    const tone = (b, f, t, d, v, p = {}) => { if (!room(t)) return; const s = ac.createOscillator(), g = G(0), e = t + Math.max((p.a || .006) + .01, d) + .03; s.type = p.type || 'sine'; s.frequency.setValueAtTime(f, t); p.to && s.frequency.exponentialRampToValueAtTime(p.to, t + (p.glide || d)); p.det && (s.detune.value = p.det); env(g, t, p.a || .006, d, v); let q = s; if (p.lp) q = s.connect(F('lowpass', p.lp)); q.connect(g); send(g, b, p.pan, p.rev); s.start(t); s.stop(e); ends.push([t, e]); };
    const hiss = (b, f, t, d, v, p = {}) => { if (!room(t)) return; const s = ac.createBufferSource(), l = F(p.type || 'bandpass', f, p.q ?? 1), g = G(0), e = t + Math.max((p.a || .003) + .01, d) + .03; s.buffer = nb; s.loop = true; l.frequency.setValueAtTime(f, t); p.to && l.frequency.exponentialRampToValueAtTime(p.to, t + d); env(g, t, p.a || .003, d, v); s.connect(l).connect(g); send(g, b, p.pan, p.rev); s.start(t, R() * 1.8); s.stop(e); ends.push([t, e]); };
    const bell = (b, m, t, d, v, p = {}) => { const f = hz(m); tone(b, f, t, d, v, p); tone(b, f * 2, t, d * .55, v * .28, p); low || tone(b, f * 3.01, t, d * .25, v * .1, p); }; // weicher Glasklang

    // ---------- Umgebung: Luft, Fläche, Büroleben. Wächst mit der Firma (grow 0 bis 1), reagiert auf Nähe (near 0 bis 1) und Tageszeit ----------
    const A = { grow: .2, near: .3, mood: 'day', next: null, life: null, on: false, k: 0 }, moods = { day: [0, 1], dusk: [-2, .75], night: [-5, .55] };
    const chords = [[38, 45, 52, 54, 61], [43, 50, 57, 59, 66], [47, 54, 57, 64, 66], [45, 52, 57, 59, 64]]; let air;
    const airOn = t => { const s = ac.createBufferSource(), l = F('lowpass', 420, .3), g = G(0), w = ac.createOscillator(), wg = G(.0025); s.buffer = nb; s.loop = true; w.frequency.value = .09; w.connect(wg).connect(g.gain); s.connect(l).connect(g).connect(bus.amb); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.009, t + 3); s.start(t); w.start(t); air = { s, w, g }; };
    const side = [-.35, .35].map(p => { const l = F('lowpass', 500, .5), g = G(.35); let e = l; if (ac.createStereoPanner) { const q = ac.createStereoPanner(); q.pan.value = p; e = l.connect(q); } e.connect(bus.amb); e.connect(g).connect(bus.amb.rv); return l; });
    const pad = t => { // ein Akkord: 5,5 s an, 9 s aus. Links und rechts leicht verstimmt, dadurch breit. Weniger Töne und dunkler, solange die Firma klein ist. Am Handy eine Oktave höher, kleine Lautsprecher geben unter 200 Hz nichts wieder
      const [tr, br] = moods[A.mood] || moods.day, ch = chords[A.k++ % 4], n = Math.round(2 + 2 * A.grow), cut = (420 + 1500 * A.grow) * br, v = (.012 + .012 * A.grow) / Math.sqrt(n), e = t + 21; side.forEach((l, j) => { l.frequency.setTargetAtTime(cut, t, 3); l.frequency.setTargetAtTime(cut * .6, t + 10, 3); for (let i = 0; i < n; i++) { if (low && i % 2 !== j) continue; const s = ac.createOscillator(), g = G(0), w = v * (i ? .8 : 1) * (low ? 1.5 : 1), a = t + 5.5 + i * .6; s.type = i ? 'triangle' : 'sine'; s.frequency.value = hz(ch[i] + tr + (o.hoch ? 12 : 0)); s.detune.value = j ? 3 : -3; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(w, a); g.gain.setValueAtTime(w, t + 12); g.gain.linearRampToValueAtTime(0, e - .05); s.connect(g).connect(l); s.start(t); s.stop(e); } }); };
    const life = t => { const v = .25 + .75 * A.near, pan = R() * 1.4 - .7, x = R(); // seltene, leise Bürogeräusche: anfangs Papier, später Tasten und Glas
      if (x > .35 + .55 * A.grow) for (let i = 0; i < 4; i++) hiss(bus.room, 2400 + R() * 2600, t + i * .07 + R() * .04, .06 + R() * .06, .012 * v, { q: .7, a: .015, pan });
      else if (x > .22) { let q = t; for (let i = 0, k = 5 + R() * 8; i < k; i++) { hiss(bus.room, 1900 + R() * 1500, q, .022, .016 * v * (.6 + R() * .4), { q: 1.6, pan }); q += .07 + R() * .11; } }
      else bell(bus.room, note(10 + (R() * 5 | 0)) + (moods[A.mood] || moods.day)[0], t, 1.6, .012 * (.4 + A.grow), { pan, rev: .8, a: .01 }); };
    const tick = (now, ahead = 1.6) => { if (!A.on) return; while (A.next < now + ahead) { pad(Math.max(now, A.next)); A.next += 14; } while (A.life < now + ahead) { life(Math.max(now, A.life)); A.life += 2.2 + R() * 5 * (1.4 - A.near); } };

    // ---------- Stimme als Murmeln: eine Quelle, drei Formanten, alles über Zeitwerte gesteuert (für das Handy billig) ----------
    let voice = null; const base = { airy: [205, 1.16], glassy: [188, 1.13], rounded: [122, 1], buttery: [106, .95] };
    const speak = (id, p, t, q = {}) => {
      hush(t); const x = V.people?.[id] || {}, h = hash(id), b = base[x.voice] || [120 + h % 90, 1 + (h % 13) / 80], mach = x.robot || x.server, f0 = b[0] * (x.pitch || 1) * (1 + (h % 9 - 4) / 100), fs = b[1] * (1 + (h % 7 - 3) / 100), v = (mach ? .13 : .19) * (q.v ?? 1);
      const s = ac.createOscillator(), amp = G(0), tail = F('lowpass', mach ? 4200 : 3000), all = G(1), body = F('lowpass', f0 * 1.8), bg = G(.32), fl = [0, 1, 2].map(i => { const l = F('bandpass', 500 * (i + 1), [4.5, 8, 9][i]), g = G([1.25, .85, .34][i]); s.connect(l).connect(g).connect(amp); return l; });
      s.type = mach ? 'square' : 'sawtooth'; s.connect(body).connect(bg).connect(amp); amp.connect(tail).connect(all); send(all, bus.vox, q.pan, .1);
      const ns = ac.createBufferSource(), nf = F('bandpass', 4300 * fs, .8), na = G(0); ns.buffer = nb; ns.loop = true; ns.connect(nf).connect(na).connect(all); amp.gain.setValueAtTime(0, t); na.gain.setValueAtTime(0, t);
      const step = f => { const m = 69 + 12 * Math.log2(f / 440); let best = 99; for (let i = -10; i < 20; i++) if (Math.abs(note(i) - m) < Math.abs(best - m)) best = note(i); return hz(best); }, N = p.syl.length;
      p.syl.forEach((y, i) => { const a = t + y.t, u = i / Math.max(1, N - 1), pitch = f0 * (1.1 - .2 * u + (((h >> i % 16) & 1) ? .05 : -.04) + (y.up ? .24 : 0) - (y.last && !y.up ? .07 : 0)), f = mach ? step(pitch) : pitch, k = y.hiss ? .045 : .012; // Satzmelodie: fällt ab, steigt bei Fragen, betont im Muster der Person
        mach ? s.frequency.setValueAtTime(f, a) : s.frequency.setTargetAtTime(f, a, .035); y.v.forEach((w, j) => VOW[w].slice(0, 3).forEach((z, r) => fl[r].frequency.setTargetAtTime(z * fs, a + j * y.d * .45, .022)));
        amp.gain.setTargetAtTime(v * (.62 + .38 * y.open), a + k, .014); amp.gain.setTargetAtTime(y.last ? 0 : v * .1, a + y.d * .68, .026); if (y.hiss) { na.gain.setTargetAtTime(v * .16 * y.hiss, a, .006); na.gain.setTargetAtTime(0, a + (y.hiss > .6 ? .06 : .015), .012); } });
      const e = t + p.dur; amp.gain.setTargetAtTime(0, e - .05, .02); na.gain.setTargetAtTime(0, e - .05, .01); s.frequency.setValueAtTime(f0, t); s.start(t); ns.start(t, R()); s.stop(e + .2); ns.stop(e + .2); voice = { id, t, e, all, s, ns, open: mouth(p) }; return { dur: p.dur, id, open: sec => sec < 0 ? 0 : mouth(p)(sec), stop: () => hush(ac.currentTime) };
    };
    const hush = t => { const w = voice; voice = null; if (!w || w.e < t) return; w.all.gain.setValueAtTime(1, t); w.all.gain.linearRampToValueAtTime(0, t + .06); try { w.s.stop(t + .08); w.ns.stop(t + .08); } catch (e) { } };

    const X = {
      ac, out, sum, bus, A, tick, hush, count: () => ends.length, get voice() { return voice; },
      ambient(on, t) { if (on && !A.on) { A.on = true; A.next = t; A.life = t + 4; airOn(t); tick(t); } else if (!on && A.on) { A.on = false; glide(air.g.gain, 0, t, .3); air.s.stop(t + 2); air.w.stop(t + 2); } },
      grow(x) { A.grow = clamp(x, 0, 1); }, mood(m) { A.mood = m; }, near(x, t) { x = clamp(x, 0, 1); if (Math.abs(x - A.near) < .04) return; A.near = x; st.amb = 1.1 - .35 * x; apply(t, .5); },
      duck(db, t, k = .06) { dk = 10 ** (db / 20); apply(t, k); }, still(on, t) { hear = on ? 0 : 1; apply(t, on ? .04 : .35); }, group(n, v, t) { user[n] = v; apply(t); },
      speak: (id, text, t, q = {}) => speak(id, plan(text, (V.people?.[id]?.rate || 1) * (q.rate || 1), q.max ?? 3.2), t, q),
      hm: (id, t, q = {}) => speak(id, { syl: [{ t: 0, d: .2, v: ['m'], open: .04, hiss: 0 }, { t: .2, d: .34, v: ['m'], open: .04, hiss: 0, up: q.up ?? 1 }], dur: .54 }, t, q),
      // ---------- Einzelklänge ----------
      step(t, p = {}) { if (!ready('step', t, .06)) return; const v = p.v ?? 1, f = { holz: 1, stein: 1.5, glas: 2.1 }[p.ground || 'holz'], j = .9 + R() * .25; tone(bus.room, 128 * j * (1 + (f - 1) * .3), t, .055, .05 * v, { to: 66, pan: p.pan, a: .003 }); hiss(bus.room, 1150 * f * j, t, .026, .034 * v, { q: 1.1, pan: p.pan, rev: .12 }); },
      // Anlässe der Oberfläche, nur aus der D-Fünftonleiter: Stufen und Abstand stehen in GEFUEHL. Kleine Lautsprecher bekommen eine Oktave mehr, unter 200 Hz geben sie nichts wieder
      gefuehl(t, art) { const g = GEFUEHL[art], h = o.hoch ? 12 : 0; if (!g || !ready('g-' + art, t, .12)) return; const [st, ab, v, d, klang] = g; st.forEach((i, n) => { const m = note(i) + h, z = t + n * ab / 1000; if (klang === 'holz') { tone(bus.fx, hz(m), z, d, v, { type: 'triangle', a: .003, lp: 1500 }); hiss(bus.fx, 1700, z, .016, v * .4, { q: 1.1 }); } else bell(bus.fx, m, z, n === st.length - 1 ? d * 1.5 : d, v, { rev: .22, a: .008 }); }); },
      tap(t) { X.gefuehl(t, 'tipp'); },
      hover(t) { if (ready('hover', t, .07)) tone(bus.fx, 1174, t, .035, .014, { a: .004 }); },
      ok(t) { X.gefuehl(t, 'ja'); },
      no(t) { if (!ready('no', t, .15)) return; tone(bus.fx, 247, t, .15, .11, { type: 'triangle', lp: 900, a: .008 }); tone(bus.fx, 208, t + .13, .26, .11, { type: 'triangle', lp: 800, a: .008, rev: .1 }); },
      pop(t) { if (ready('pop', t, .05)) tone(bus.fx, 380 + R() * 120, t, .085, .09, { to: 900, a: .004 }); },
      coin(t) { bell(bus.fx, 81, t, .12, .05); bell(bus.fx, 86, t + .06, .3, .06, { rev: .2 }); },
      open(t) { hiss(bus.fx, 500, t, .34, .035, { to: 4200, a: .12, q: .8, rev: .2 }); bell(bus.fx, 62, t, .3, .05, { a: .02 }); bell(bus.fx, 69, t + .09, .3, .05, { a: .02 }); bell(bus.fx, 76, t + .18, .6, .05, { a: .02, rev: .4 }); },
      close(t) { hiss(bus.fx, 2600, t, .22, .026, { to: 420, a: .03, q: .8 }); bell(bus.fx, 69, t, .2, .045); bell(bus.fx, 62, t + .08, .3, .045); },
      whoosh(t, p = {}) { const d = p.d || 1.1; hiss(bus.fx, 240, t, d, .045, { to: 900, a: d * .45, q: .6, pan: p.pan, rev: .15 }); },
      call(t, p = {}) { bell(bus.fx, 74, t, .2, .06, { pan: p.pan, rev: .3 }); bell(bus.fx, 78, t + .11, .2, .05, { pan: p.pan, rev: .3 }); bell(bus.fx, 74, t + .22, .4, .05, { pan: p.pan, rev: .4 }); }, // jemand braucht dich
      mic(t, on) { bell(bus.fx, on ? 69 : 76, t, .1, .07); bell(bus.fx, on ? 76 : 69, t + .07, .16, .07); },
      spark(t, p = {}) { tone(bus.fx, 587, t, 1.15, .035, { to: 1175, a: .3, rev: .4, pan: p.pan }); bell(bus.fx, 86, t + 1.12, .5, .05, { rev: .5 }); },
      win(t, s = 3) { if (!ready('win', t, .3)) return; const l = [0, 2, 3, 5].slice(0, 1 + s), h = o.hoch ? 12 : 0; l.forEach((i, n) => bell(bus.fx, note(i) + h, t + n * .11, n === l.length - 1 ? 1.4 : .6, .11, { rev: .35, a: .008 })); },
      big(t) { [50, 57, 62, 66, 69, 74, 78].forEach((m, i) => bell(bus.fx, m, t + i * .13, 2.2, .085, { rev: .5, pan: (i % 2 ? .3 : -.3) })); tone(bus.fx, 73.4, t + .8, 1.8, .16, { a: .05 }); hiss(bus.fx, 900, t + .7, 1.2, .03, { to: 6000, a: .5, q: .6, rev: .4 }); },
      // Umstellung einer Abteilung, passt auf die Bewegung in world.js build(): 0 bis 0,35 s Papier fort, 0,35 bis 0,95 s Wände, 0,75 s Möbel, 1,2 s Bildschirm
      build(t, i = 0, p = {}) { const r = note(i % 13), q = { pan: (p.pan || 0) * .6 }; for (let j = 0; j < 5; j++) hiss(bus.fx, 2600 + R() * 2600, t + j * .06, .07 + R() * .05, .05, { q: .6, a: .008, ...q }); // Papier
        hiss(bus.fx, 260, t + .3, .8, .07, { to: 2800, a: .5, q: .9, rev: .2, ...q }); tone(bus.fx, hz(r - 12), t + .32, .75, .07, { to: hz(r), a: .25, type: 'triangle', lp: 1200, ...q }); for (const a of [.42, .6, .8]) { tone(bus.fx, 190, t + a, .07, .09, { to: 95, a: .003, ...q }); hiss(bus.fx, 1500, t + a, .02, .05, { q: 1.2, ...q }); } // Wände rasten ein
        for (let j = 0; j < 5; j++) bell(bus.fx, note(i % 13 + j), t + .78 + j * .085, .32, .06, { rev: .25, ...q }); // Möbel
        const e = t + 1.26; tone(bus.fx, 98, e, .4, .14, { to: 48, a: .005 }); for (const m of [r, r + 7, r + 12, r + 14]) bell(bus.fx, m, e, 1.5, .06, { a: .015, rev: .5, ...q }); }, // Bildschirm an, der Raum steht
      think(t) { bell(bus.fx, 66, t, .5, .022, { a: .05, rev: .5 }); bell(bus.fx, 69, t + .45, .6, .02, { a: .05, rev: .5 }); },
    }; return X;
  };

  // ---------- Bedienung im Spiel ----------
  let E = null, ac = null, mute = !!V.S?.set?.mute, vol = .8, listen = false, asleep = false, timer = 0, thinkT = 0, thinkN = 0, amb = true, ask = null, grown = null, tag = null; const part = {}, cue = [], say = (k, t) => cue.forEach(f => f(k, t));
  const now = () => ac.currentTime + .005, live = () => E && ac.state === 'running' && !mute, touch = matchMedia?.('(pointer: coarse)').matches, buzz = p => { if (V.Sound.haptik && !mute && touch) try { navigator.vibrate?.(p); } catch (e) { } }; if (touch) vol = 1; // kleine Lautsprecher brauchen den vollen Pegel
  const level = (k = .04) => { if (!E) return; const g = E.out.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(mute ? 0 : vol, t, k); };
  const wake = () => { if (ask) return; const ev = ['click', 'pointerup', 'touchend', 'keydown']; ask = () => { V.Sound.start(); }; const off = () => { ev.forEach(n => removeEventListener(n, ask, true)); ask = null; }; ev.forEach(n => addEventListener(n, ask, true)); wake.off = off; };
  const play = (name, ...a) => { if (live()) E[name](now(), ...a); };
  // Ein Knopf meldet „tap“, und gleich darauf sagt der KI-Kollege „ja“: Gespielt wird nur eines. Auch wer 160 ms später mit etwas Kleinerem kommt, bleibt still
  let dran = null, laut = { r: -1, t: 0 };
  const eins = (name, los, bebt) => { const r = RANG[name]; if (dran) { if (r > dran.r) dran = { r, los, bebt }; return; } dran = { r, los, bebt }; queueMicrotask(() => { const d = dran, j = performance.now(); dran = null; if (j - laut.t < 160 && d.r <= laut.r && laut.r > 1) return; laut = { r: d.r, t: j }; d.los(); if (d.bebt) buzz(d.bebt); }); };
  V.Sound = {
    // Rückmeldung zu einem Anlass: tipp, hinein, heraus, auftrag, frage, ja, nein, fertig. Ton und auf Android ein kurzes Beben, stumm ist beides aus
    gefuehl(art) { if (art === 'tipp') return V.Sound.tap(); if (art === 'geschafft') return V.Sound.win(3); if (GEFUEHL[art]) eins(art, () => play('gefuehl', art), HAPTIK[art]); },
    haptik: true, get ready() { return !!E && ac.state === 'running'; }, get muted() { return mute; }, get volume() { return vol; }, get context() { return ac; },
    arm() { wake(); }, // wartet auf die erste Handlung der Person
    async start(o = {}) { // nur aus einem Klick oder Tastendruck heraus rufen
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return false; try { ac = new C({ latencyHint: 'interactive' }); } catch (e) { ac = null; return false; }
        const low = o.low ?? ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3); E = make(ac, { low, hoch: touch, volume: mute ? 0 : vol, seed: Date.now() & 65535 }); for (const n in part) E.group(n, part[n], ac.currentTime); if (grown != null) E.grow(grown); if (tag) E.mood(tag); /* vor dem Klick Gesetztes gilt */ if (amb) E.ambient(true, ac.currentTime + .05); timer = setInterval(() => ac.state === 'running' && E.tick(ac.currentTime), 500);
        ac.addEventListener?.('statechange', () => { if (ac.state !== 'running' && !asleep) wake(); }); // iOS: Anruf, Siri, Kopfhörer ab. Der nächste Tipp weckt den Ton wieder
        document.addEventListener('visibilitychange', () => V.Sound.sleep(document.hidden)); }
      if (asleep) return false; if (ac.state !== 'running') try { await ac.resume(); } catch (e) { } if (ac.state === 'running') wake.off?.(); return ac.state === 'running';
    },
    // setVolume(0 bis 1), auch je Gruppe: 'amb' Umgebung, 'fx' Klänge, 'vox' Murmeln
    mute(m = true) { mute = !!m; if (mute) E?.hush(ac.currentTime); level(); }, setVolume(v, group) { v = clamp(+v || 0, 0, 1); if (group) { part[group] = v; E?.group(group, v, now()); } else { vol = v; level(); } },
    sleep(z) { asleep = !!z; if (ac) (z ? ac.suspend() : ac.resume()).catch(() => { }); },
    ambient(on) { amb = !!on; if (E) E.ambient(amb, now()); }, grow(x) { grown = x; return E ? E.grow(x) : 0; }, mood(m) { tag = m; E?.mood(m); }, near: x => E && E.near(x, ac.currentTime), // Wachstum 0 bis 1, Tageszeit, Nähe der Kamera
    speech(on) { E && E.duck(on ? -11 : 0, now(), on ? .06 : .4); }, // echte Stimme spricht: Umgebung leiser
    listen(on) { if (!E || listen === !!on) return; listen = !!on; clearTimeout(thinkT); if (on) { E.hush(now()); play('mic', true); E.still(true, now() + .24); } else { E.still(false, now()); play('mic', false); } }, // Mikrofon offen: alles still, sonst hört das Mikrofon den eigenen Ton (Chrome löscht WebAudio nicht heraus)
    think(on) { clearTimeout(thinkT); thinkN = 0; if (!on) return; const go = () => { if (thinkN++ > 12) return; play('think'); thinkT = setTimeout(go, 1500); }; thinkT = setTimeout(go, 1500); }, // leiser Warteklang nur für KIRA. Bei Menschen stört er: dort überbrücken Geste und hm()
    step: p => { if (live() && !listen) E.step(now(), p); }, tap: () => eins('tap', () => play('tap')), hover: () => play('hover'), pop: () => eins('pop', () => play('pop')), coin: () => eins('coin', () => play('coin')), open: () => play('open'), close: () => play('close'), whoosh: p => play('whoosh', p), spark: p => play('spark', p),
    ok() { eins('ok', () => play('ok'), HAPTIK.ok); }, no() { play('no'); buzz([14, 60, 14]); }, win(s = 3) { eins('win', () => { play('win', s); say('win', 'Erfolgston'); }, s > 2 ? [12, 60, 12, 60, 30] : [12, 60, 30]); }, big() { play('big'); say('big', 'Festliche Klänge'); }, call(p) { play('call', p); say('call', 'Jemand ruft dich'); },
    build(i, p) { play('build', i, p); buzz([20, 280, 14, 160, 14, 380, 34]); say('build', 'Papier raschelt, Wände rasten ein, ein Bildschirm geht an'); },
    // Murmeln für den stummen Modus: gibt { dur, open(sek), stop() } zurück, auch wenn der Ton aus ist, damit Mund und Text gleich laufen
    murmur(id, text, o = {}) { if (live() && !listen) return E.speak(id, text, now(), o); const p = plan(text, (V.people?.[id]?.rate || 1) * (o.rate || 1), o.max ?? 3.2); return { dur: p.dur, id, open: mouth(p), stop() { } }; },
    hm(id, o) { if (live() && !listen) E.hm(id, now(), o); }, hush() { E?.hush(ac.currentTime); },
    // Lippen zu einer echten Stimme ohne Zugriff auf den Ton (Vorlesen des Browsers): aus dem Text geschätzt, dur = bekannte oder geschätzte Dauer
    lips(text, o = {}) { const p = plan(text, o.rate || 1), k = o.dur ? p.dur / o.dur : 1, m = mouth(p); return { dur: p.dur / k, open: s => m(s * k) }; },
    // Lippen zu einer echten Tonquelle (Audio-Element oder Stream-Knoten): Pegel mit schnellem Anstieg und langsamem Abfall
    lipsFrom(node) { const a = node.context.createAnalyser(), d = new Float32Array(512); a.fftSize = 512; a.smoothingTimeConstant = 0; node.connect(a); let y = 0, t0 = performance.now(); return () => { a.getFloatTimeDomainData(d); let s = 0; for (const x of d) s += x * x; const db = 10 * Math.log10(s / d.length + 1e-9), want = clamp((db + 48) / 30, 0, 1), t = performance.now(), dt = (t - t0) / 1e3; t0 = t; y += (want - y) * (1 - Math.exp(-dt / (want > y ? .03 : .11))); return y; }; },
    onCue: f => cue.push(f), _tap: n => E?.out.connect(n), _make: make, _plan: plan, _mouth: mouth,
  };
  const S = V.Sound; // Hülle für den vorhandenen Code
  V.sfx = { start: () => S.start(), mute: m => S.mute(m), sleep: z => S.sleep(z), tap: S.tap, ok: () => S.ok(), no: () => S.no(), pop: S.pop, win: s => S.win(s), coin: S.coin, build: i => S.build(i), big: () => S.big(), step: () => S.step() };
}
