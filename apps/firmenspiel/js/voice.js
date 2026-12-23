// Stimme. Sprechen in dieser Reihenfolge: eigene Tondatei (stimme/, Verzeichnis data/stimme.js), sonst die Vorlesestimmen von claude.ai, sonst die beste deutsche Stimme des Geräts.
// Zuhören: Diktat von claude.ai (jede Runde beginnt mit einem Tipp). Der Text steht immer auch auf dem Bildschirm. Gesprochen wird nur, wenn die Person „Mit Stimme“ gewählt hat.
{
  const S = V.S, on = [], wait = ms => new Promise(r => setTimeout(r, ms)), syn = window.speechSynthesis; let tts = null, dict = null, off = false, ruhe = 0, state = 'idle', who = null, cur = null, run = 1, q = [], faehrt = 0, halt = null, lesung = null, mund = null;
  const set = (s, w = null) => { if (s === state && w === who) return; const vor = state; state = s; who = w; if ((s === 'speak') !== (vor === 'speak')) V.Sound?.speech?.(s === 'speak'); on.forEach(f => f(s, w)); };

  // Schlüssel eines Satzes: Person und bereinigter Text. tools/stimme/saetze.js benutzt genau diese beiden Funktionen
  const rein = t => String(t).replace(/[„“”"]/g, '').replace(/\s+/g, ' ').trim();
  const schluessel = (p, t) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of `${p}|${rein(t)}`) { const x = c.codePointAt(0); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return ((b >>> 0) * 1024 + (a >>> 22)).toString(36); };
  const eintrag = (p, t) => V.stimme?.s[schluessel(p, t)];

  // Aus Zeilen werden Teile. Ein Teil ist entweder ganz eine Tondatei oder ganz Text, damit niemand mitten im Satz die Stimme wechselt
  // Fehlt der Satz bei dieser Person, gehört er vielleicht einem der KI-Kollegen: Dann klingt er so wie der, dessen Auftrag es ist
  const stuecke = (p, l, id) => { const r = []; for (let i = 0; i < l.length;) { let j = l.length, e; while (j > i && !(e = eintrag(p, l.slice(i, j).join(' ')))) j--; if (!e) return null; r.push({ id, text: l.slice(i, j).join(' '), e }); i = j; } return r; };
  const folge = (p, l) => { for (const x of [p, ...(V.kollegen || []).map(k => k.id).filter(k => k !== p)]) { const r = stuecke(x, l, p); if (r) return r; } return null; };
  const teile = lines => {
    const l = lines.filter(x => x && x[1] && rein(x[1])).map(([p, t]) => [p, rein(t)]), r = [];
    for (let i = 0; i < l.length;) { const p = l[i][0]; let n = i; while (n < l.length && l[n][0] === p) n++; for (let e; i < n;) { let j = n; while (j > i && !(e = eintrag(p, l.slice(i, j).map(x => x[1]).join(' ')))) j--; if (e) { r.push({ id: p, text: l.slice(i, j).map(x => x[1]).join(' '), e }); i = j; } else { const t = l[i++][1]; r.push(...folge(p, t.replace(/([.!?…]) /g, '$1\u0001').split('\u0001')/* ohne Rückblick im Muster, sonst lädt ein iPhone vor iOS 16.4 die Datei nicht */) || [{ id: p, text: t }]); } } }
    return r;
  };

  // Pakete: je Abteilung zwei Dateien (-g Gespräch, -w Klickwege). Ein Satz spielt, sobald seine Stelle da ist, auch wenn der Rest noch lädt
  const lager = new Map(), fehl = {}, name = i => V.stimme.p[i];
  const laden = i => {
    const g = V.stimme.b[i], d = new Uint8Array(g); let n = 0, aus = null, warten = []; const melde = () => { warten = warten.filter(w => aus ? (w[2](aus), 0) : n >= w[0] ? (w[1](d), 0) : 1); };
    const ganz = (async () => { const r = await fetch(`stimme/${name(i)}`); if (!r.ok) throw new Error('Paket ' + r.status); const dazu = b => { if (n + b.length > g) throw new Error('Paket passt nicht'); d.set(b, n); n += b.length; melde(); }; if (r.body?.getReader) for (const l = r.body.getReader(); ;) { const { done, value } = await l.read(); if (done) break; dazu(value); } else dazu(new Uint8Array(await r.arrayBuffer())); if (n !== g) throw new Error('Paket unvollständig'); return d; })();
    ganz.catch(e => { aus = e; melde(); }); return { ganz, bis: k => new Promise((ja, nein) => { warten.push([k, ja, nein]); melde(); }) };
  };
  const paket = i => {
    let p = lager.get(i); if (p) { lager.delete(i); lager.set(i, p); return p; } if (fehl[i] > performance.now()) { const nein = () => Promise.reject(new Error('Paket fehlt')); return { get ganz() { return nein(); }, bis: nein }; } p = laden(i); p.ganz.catch(() => { lager.delete(i); fehl[i] = performance.now() + 20e3; });
    lager.set(i, p); if (lager.size > 8) lager.delete(lager.keys().next().value); return p;
  };
  const vor = async (...h) => { if (X.active) await lade(...h); };
  const lade = async (...h) => { if (!V.stimme || navigator.connection?.saveData) return; for (const x of h) for (let i = 0; i < V.stimme.p.length; i++) if (x && name(i).split('-')[0] === x) try { await paket(i).ganz; } catch (e) { return; } };

  // Abspielen über denselben AudioContext wie die Klänge (der erste Tipp weckt ihn), sonst über ein <audio>-Element
  let eigen = null, weg = null; const roh = new Map(), laut = () => V.Sound ? Math.min(1, V.Sound.volume * 1.2) : .95;
  const kontext = async () => { const s = V.Sound; let c = s?.context; if (!c) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { c = eigen ||= new C(); } catch (e) { return null; } } if (c.state !== 'running' && !document.hidden) try { await Promise.race([c.resume(), wait(350)]); } catch (e) { } return c.state === 'running' || document.hidden ? c : null; };
  const strecke = c => { if (weg?.c === c) return weg; const g = c.createGain(), a = c.createAnalyser(); a.fftSize = 512; a.smoothingTimeConstant = 0; g.connect(a); a.connect(c.destination); return weg = { c, g, a, d: new Float32Array(512) }; };
  const stueck = async e => { const d = await paket(e[0]).bis(e[1] + e[2]); return d.slice(e[1], e[1] + e[2]).buffer; };
  const puffer = (c, e) => { const k = e[0] + '.' + e[1]; let p = roh.get(k); if (!p) { p = stueck(e).then(b => new Promise((ja, nein) => { const r = c.decodeAudioData(b, ja, nein); r?.then?.(ja, nein); })); p.catch(() => roh.delete(k)); roh.set(k, p); if (roh.size > 4) roh.delete(roh.keys().next().value); } return p; };
  // Spielt einen Teil bis zum Ende. true: gespielt oder abgebrochen, false: geht hier nicht, dann übernimmt die nächste Stimme
  const datei = async (l, my, danach) => {
    const c = await kontext(); if (my !== run) return true;
    if (c) try {
      const b = await Promise.race([puffer(c, l.e), wait(7000)]); if (my !== run) return true; if (!b) return false; if (danach?.e) puffer(c, danach.e).catch(() => { });
      const w = strecke(c), s = c.createBufferSource(), h = c.createGain(); s.buffer = b; h.gain.value = laut(); s.connect(h); h.connect(w.g); mund = null; set('speak', l.id); const t0 = c.currentTime + .02;
      await new Promise(r => { let tot = 0; const u = setInterval(() => { if (c.currentTime > t0 + b.duration + .25) return ende(); if (c.state === 'running' || document.hidden) tot = 0; else if (++tot > 20) ende(); }, 150), ende = () => { clearInterval(u); halt = null; r(); }; s.onended = ende; halt = () => { const t = c.currentTime; try { h.gain.setTargetAtTime(0, t, .012); s.stop(t + .05); } catch (e) { } ende(); }; s.start(t0); }); return true;
    } catch (e) { if (my !== run) return true; console.info('Tondatei', l.id, e?.message || e); }
    // Ohne WebAudio: dasselbe Stück als kleine Datei
    let url; try {
      const b = await Promise.race([stueck(l.e), wait(7000)]); if (my !== run) return true; if (!b) return false; url = URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })); const a = new Audio(url); a.volume = laut(); await a.play(); if (my !== run) { a.pause(); return true; } mund = lippen(l, l.e[3] / 1000); set('speak', l.id);
      await new Promise(r => { const ende = () => { clearTimeout(u); halt = null; r(); }, u = setTimeout(ende, l.e[3] + 1500); a.onended = a.onerror = ende; halt = () => { a.pause(); ende(); }; }); return true;
    } catch (e) { return my !== run; } finally { url && URL.revokeObjectURL(url); }
  };
  const lippen = (l, dur) => { const m = V.Sound?.lips?.(l.text, { rate: person(l.id).rate || 1, dur }), t = performance.now(); return m && (() => m.open((performance.now() - t) / 1000)); };

  // Vorlesestimme von claude.ai für alles, was erst im Gespräch entsteht. Folgende Sätze hängen sich an die laufende Lesung an
  const KI = { luma: { voice: 'glassy', pitch: 1.05 }, echo: { voice: 'buttery' }, kiwi: { voice: 'airy', pitch: 1.12 }, byte: { voice: 'rounded', pitch: .9 } }, person = id => V.people[id] || KI[id] || {};
  const zeile = l => { const x = person(l.id); return { text: l.text, voice: x.voice || 'airy', rate: x.rate || 1, language: 'de', id: l.id }; }, darfTts = () => tts && performance.now() > ruhe;
  const vorlesen = l => new Promise(fertig => {
    const my = run; let offen = 0, klang = false, lang = 0, rest = []; const zu = () => { if (lesung === L) lesung = null; clearTimeout(L.uhr); fertig(rest); };
    const L = lesung = {
      gib(z) {
        const erst = !L.los; L.los = true; offen++; clearTimeout(L.uhr); L.uhr = setTimeout(() => { if (my === run) { try { tts?.stop()?.catch?.(() => { }); } catch (e) { } } zu(); }, 40e3 + (lang += z.reduce((n, x) => n + x.text.length, 0)) * 130); let p; try { p = erst ? tts.speak(z.map(zeile)) : tts.add(z.map(zeile)); } catch (e) { p = Promise.reject(e); }
        Promise.resolve(p).catch(e => { const k = e?.code; if (my !== run) return; if (k === 'not_granted') { off = true; tts = null; q = q.filter(x => x.e); X.changed && X.changed(); } else if (k === 'stopped' && /viewer|interrupted|hidden/.test(e.reason || 'viewer')) { q = []; } else if (/^(rate_limited|unavailable|upstream_error)$/.test(k)) { if (k === 'rate_limited') ruhe = performance.now() + 60e3; else if (k === 'unavailable') tts = null; if (!klang) rest.push(...z); if (!de().length) X.note && X.note('Die Stimmen brauchen eine kurze Pause. Der Text steht hier.'); } }).finally(() => { if (!--offen) zu(); });
      }, klingt(id) { klang = true; const x = l.find(x => x.id === id) || { id, text: '' }; mund = lippen(x); if (my === run) set('speak', id || who); },
    }; set('speak', l[0].id); L.gib(l);
  });

  // Stimmen des Geräts: die beste deutsche, passend zu Frau oder Mann, dazu je Person eine etwas andere Tonhöhe
  const MANN = 'jonas tobias lukas felix paul david max echo byte'.split(' '), M = /markus|viktor|yannick|stefan|conrad|killian|florian|christoph|bernd|kasper|ralf|klaus|hans|martin|jonas|male\b|mann/i, F = /anna|petra|helena|katja|hedda|vicki|marlene|seraphina|amala|louisa|maja|elke|gisela|tanja|ingrid|leni|google deutsch|female|frau/i;
  const de = () => (syn?.getVoices() || []).filter(v => /^de/i.test(v.lang)), note = v => (/natural|neural|premium|online/i.test(v.name) ? 6 : /enhanced|erweitert|verbessert|siri/i.test(v.name) ? 5 : /google/i.test(v.name) ? 4 : /anna|petra|markus|viktor|yannick|helena|katja|conrad/i.test(v.name) ? 3 : 1) - (/espeak|compact|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i.test(v.name) ? 4 : 0) + (/^de.(de|at)/i.test(v.lang) ? .3 : 0);
  const waehle = p => { const m = MANN.includes(p), l = de().sort((a, b) => note(b) - note(a)); if (!l.length) return {}; const g = l.filter(v => (m ? M : F).test(v.name) && !(m ? /female/i : /\bmale/i).test(v.name) && note(v) > note(l[0]) - 2.5), t = g.filter(v => note(v) > note(g[0]) - .5); return { v: t[Object.keys({ ...V.people, ...KI }).indexOf(p) % t.length] || l[0], passt: t.length > 0 }; };
  const geraet = async (l, my) => {
    if (!syn) return false; if (!de().length) await Promise.race([new Promise(r => syn.addEventListener?.('voiceschanged', r, { once: true })), wait(600)]); if (my !== run) return true; const p = person(l.id), u = new SpeechSynthesisUtterance(l.text), { v, passt } = waehle(l.id); u.lang = 'de-DE'; if (v) u.voice = v; u.rate = Math.min(1.1, p.rate || 1); u.pitch = passt ? 1 + ((p.pitch || 1) - 1) * .4 : p.pitch || 1; u.volume = laut(); mund = lippen(l); set('speak', l.id);
    await Promise.race([new Promise(r => { u.onend = u.onerror = r; halt = r; syn.speak(u); }), wait(2500 + l.text.length * 110)]); halt = null; return true;
  };

  // iPhone: Reden soll auch bei Stummschalter am Gehäuse zu hören sein, beim Zuhören entscheidet das System
  const sitzung = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) { } };

  // Eine Rede: Teil für Teil, jeder über den besten Weg, der hier geht
  const fahre = async my => {
    faehrt = my; sitzung('playback'); let zuletzt = ''; while (q.length && my === run) {
      if (q[0].e) { const l = q.shift(); if (zuletzt) await wait(l.id === zuletzt ? 90 : 220); if (my !== run) return; zuletzt = l.id; if (await datei(l, my, q[0])) { vorAus(l.e); continue; } if (my !== run) return; delete l.e; q.unshift(l); }
      else if (darfTts()) { const l = []; while (q.length && !q[0].e) l.push(q.shift()); zuletzt = l[l.length - 1].id; const rest = await vorlesen(l); if (my !== run) return; for (const x of rest) { if (my !== run) return; await geraet(x, my); } }
      else { const l = q.shift(); zuletzt = l.id; if (!off) await geraet(l, my); }
    } if (my === run) { faehrt = 0; mund = null; set('idle'); }
  };
  // Nach dem Satz: den Rest derselben Abteilung und die nächste Station des Auftrags leise holen
  let vorT = 0; const vorAus = e => { clearTimeout(vorT); vorT = setTimeout(() => vor(name(e[0]).split('-')[0], V.weg?.an && V.weg.schritt?.haus), 700); };

  const X = V.voice = {
    get state() { return state; }, get who() { return who; }, on: f => on.push(f), rein, schluessel,
    get canHear() { return !!dict; }, get canSpeak() { return !!V.stimme || !off && !!(tts || syn); }, get active() { return !!S.set.voice && !S.set.mute && X.canSpeak; },
    // Lautstärke der laufenden Stimme von 0 bis 1, für die Münder. Bei fremden Stimmen aus dem Text geschätzt
    pegel() { if (state !== 'speak') return 0; if (mund) return Math.max(0, Math.min(1, mund() || 0)); if (!weg) return 0; let s = 0; weg.a.getFloatTimeDomainData(weg.d); for (const x of weg.d) s += x * x; return Math.max(0, Math.min(1, (10 * Math.log10(s / weg.d.length + 1e-9) + 48) / 34)); },
    // Dauer in Sekunden, wenn alles als Tondatei da ist, sonst 0. vor(haus) lädt die Pakete einer Abteilung im Voraus
    dauer(p, t) { const l = teile([[p, t]]); return l.length && l.every(x => x.e) ? l.reduce((n, x) => n + x.e[3] / 1000 + .09, 0) : 0; }, vor,
    lade,
    init() { const c = window.claude; if (!c?.use) return; c.use('tts').then(X.useTts, () => { }); c.use('dictation').then(X.useDict, () => { }); },
    useTts(t) { if (!t) return; tts = t; t.onLine?.(({ id }) => lesung?.klingt(id)); t.onState?.(({ state: s, reason: r }) => { if (s === 'speaking') lesung?.klingt(who); else if (s === 'idle' && r === 'viewer_stopped' && state === 'speak') X.hush(); }); X.changed && X.changed(); },
    useDict(d) {
      if (!d) return; dict = d; d.onPartial(({ text }) => { if (!cur) return; cur.part = text || ''; cur.beat(); }); d.onFinal(({ text }) => { if (!cur) return; cur.text += (cur.text ? ' ' : '') + (text || '').trim(); cur.part = ''; cur.beat(); });
      d.onState(({ state: s }) => { if (s === 'idle' && cur && cur.live) cur.end(); else if (s === 'listening' && cur) { cur.live = true; set('listen'); } }); X.changed && X.changed();
    },
    // Neue Rede. lines: [[Person, Text], …]. Sie ersetzt die laufende, nur im kurzen Film am Anfang spricht Clara zu Ende
    say(lines) { if (!X.active) return X.hum && X.hum(lines); if (!(V.weg?.film && state === 'speak')) X.hush(); X.more(lines); }, // ohne Stimme nur ein leises Gemurmel
    hum: null,
    more(lines) { // Sätze anhängen, sobald sie da sind
      if (!X.active || cur) return; const l = teile(lines); if (!l.length) return; if (lesung && !q.length && l.every(x => !x.e) && darfTts()) return lesung.gib(l); q.push(...l); if (faehrt !== run || !faehrt) { if (state !== 'speak') set('speak', l[0].id); fahre(run); }
    },
    hush() { run++; faehrt = 0; q = []; const h = halt; halt = null; h && h(); if (lesung) { lesung = null; try { tts?.stop()?.catch?.(() => { }); } catch (e) { } } try { (syn?.speaking || syn?.pending) && syn.cancel(); } catch (e) { } mund = null; if (state === 'speak') set('idle'); },
    // Zuhören, direkt aus dem Klick heraus. Nach kurzer Stille geht das Gesagte von selbst ab.
    hear(live, done) {
      if (!dict || cur) return false; X.hush(); sitzung('auto'); let t; const c = cur = { text: '', part: '', live: false, all: () => (c.text + ' ' + c.part).trim(), beat() { live(c.all()); clearTimeout(t); t = setTimeout(c.end, c.all() ? 1500 : 9000); }, async end() { if (cur !== c || c.over) return; c.over = true; clearTimeout(t); try { await Promise.race([dict.stop(), wait(1500)]); } catch (e) { } cur = null; set('idle'); done(c.drop ? '' : c.all()); } };
      const p = dict.start({ language: 'de' }); set('listen'); c.beat(); Promise.resolve(p).then(() => { c.live = true; }, e => { clearTimeout(t); cur = null; set('idle'); if (e?.code === 'not_granted') { dict = null; X.changed && X.changed(); } done('', e?.code || 'fehler'); }); return true;
    },
    sent() { cur && cur.end(); }, drop() { if (cur) { cur.drop = true; cur.end(); } },
  };

  // Nach jedem Tipp: Wer die Stimmen einschaltet, will sie auch hören. Wer den Ton ausschaltet, will Ruhe. Beim ersten Tipp wird die Gerätestimme freigegeben (iPhone)
  let an = !!S.set.voice, frei = false; addEventListener('click', () => { if (!frei && syn) { frei = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; syn.speak(u); } catch (e) { } } setTimeout(() => { const v = !!S.set.voice; if (v && !an && S.set.mute) { S.set.mute = false; V.sfx?.mute(false); } if (S.set.mute && state === 'speak') X.hush(); an = v; }); }, true);
  addEventListener('load', () => setTimeout(() => { if (V.stimme && (!S.intro || S.set.voice) && !navigator.connection?.saveData) { X.lade('start').then(() => X.lade('kollegen')); } }, 1500));
}
