// Das laufende Macro im Spiel. Ein einziger Rahmen mit dem Original-Webclient, der auf das Display der Abteilung gelegt wird.
// Geführt (V.live.weg): die Person sagt, was zu tun ist, geklickt wird im echten Macro. Frei (V.live.frei): einfach benutzen.
{
  const S = V.S, G = V.G, U = V.ui, el = V.el, wait = ms => new Promise(r => setTimeout(r, ms)), T3 = window.THREE;
  const ROUTE = { halle: '#/channels', post: '#/mail', markt: '#/companies', uhr: '#/calendar', werk: '#/tasks', geld: '#/finance', funk: '#/calls', schreib: '#/drive', wurzel: '#/home', halla: '#/agents', tor: '#/passwords', werft: '#/reviews', kraft: '#/activity', empfang: '#/home', server: '#/home', synclogin: '#/settings/synclogin-approvals' };
  const klein = () => Math.min(innerWidth, innerHeight) < 600, schwach = () => (navigator.deviceMemory || 8) < 4 || !!navigator.connection?.saveData, dunkel = () => document.documentElement.dataset.theme === 'dark' || !document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches;
  const eigen = () => { const u = new URLSearchParams(location.search).get('macro') || S.set.macro || ''; return /^https:\/\/[^\s]+$/.test(u) ? u : ''; };
  let putz = 0, fertig = false, platz = null, warten = [], lauf = 0, vorlage = '', gefuehrt = false, kaputt = false, maus = false; const da = m => { const l = warten; warten = []; l.forEach(f => f(m)); }; const hoert = new Set();
  // Wie groß Macro innen ist: am Computer mindestens 640 hoch, sonst passen seine Fenster nicht hinein (dafür wird es etwas kleiner gezeigt).
  // Am Handy bleibt die Höhe den ganzen Weg gleich: Ein längerer Satz oder die Tastatur nimmt nur Ausschnitt weg, sonst rutscht der Knopf unter dem Finger weg.
  let breitZuletzt = 0; const mass = () => {
    const r = gefuehrt && platz?.isConnected ? platz.getBoundingClientRect() : null; if (!r || !r.width) return null; breitZuletzt = innerWidth;
    const h = Math.max(r.height, 120), breite = Math.max(klein() ? 1200 : 1180, Math.round(640 * r.width / h)); return klein() ? { breite, hoehe: Math.max(640, Math.round(breite * h * .9 / r.width)) } : { breite };
  };
  addEventListener('resize', () => { if (gefuehrt && platz && innerWidth !== breitZuletzt) requestAnimationFrame(() => { const l = mass(); if (l) { V.Live.einrichten({ layout: l }); V.Live.neu(); } }); }); // gedreht
  // Rutscht ein Ziel nur ein Stück, bleibt der Ausschnitt am Handy stehen, sonst wandert das Bild unter dem Finger weg
  const imBild = l => { const r = V.Live.rahmen, f = r?.querySelector('iframe'); if (!f) return true; const t = /translate\(([-\d.]+)px, ?([-\d.]+)px\) scale\(([\d.]+)\)/.exec(f.style.transform) || [0, 0, 0, 1], x = +t[1] + (l[0] + l[2] / 2) * t[3], y = +t[2] + (l[1] + l[3] / 2) * t[3]; return x > 30 && y > 30 && x < r.clientWidth - 30 && y < r.clientHeight - 30; };
  // Auf eine bestimmte Meldung der Brücke warten, höchstens ms
  const meldung = (p, ms) => new Promise(ja => { const f = m => { if (p(m)) ende(m); }, ende = m => { hoert.delete(f); clearTimeout(u); ja(m); }, u = setTimeout(() => ende(null), ms); hoert.add(f); });
  let frage = 0;
  // Die Seite „Freigaben“ von SyncLogin gibt es im Paket nur mit dem Schalter demo-tools. Er ändert auch Macros Leiste und bleibt im Speicher des Browsers liegen.
  // Darum läuft Macro dafür als eigener Start, der Merker ist sofort wieder weg, und beim Schließen wird alles entladen. So sehen die anderen Wege aus wie immer
  let tor = false, torWeg = null; const merkerWeg = () => { try { localStorage.removeItem('macro-demo-tools'); } catch (e) { /* ohne Speicher bleibt auch nichts liegen */ } };
  const adresse = () => eigen() || `macro/index.html?demo-reset&demo-locale=de&demo-theme=${dunkel() ? 'dark' : 'light'}&demo-fast&demo-clean&workspace-shell=off${tor ? `&demo-tools${ROUTE.synclogin}` : '#/home'}`;
  // Dateien lädt Macro erst sicher, wenn die Beispieldaten fertig angelegt sind: zuerst zum Drive, von dort zur Datei
  const erst = r => /^#\/(drive|write|artifact|code|canvas|pdf|spreadsheet|md)\/\w/.test(r || '') ? '#/drive' : r;
  // Ohne 3D fährt nichts, der Rahmen liegt sofort in der Bedienlage
  const cam0 = T3 ? new T3.PerspectiveCamera(40, 1, .1, 100) : null, flach = T3 ? [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(p => new T3.Vector3(p[0], p[1], -4)) : null;

  /* ---------- Der Zeiger der Vorführung ---------- */
  const still = matchMedia('(prefers-reduced-motion:reduce)'), naechstesBild = () => new Promise(r => { const u = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(u); r(); }); });
  const STIL = `.vf-z{position:fixed;left:0;top:0;z-index:42;pointer-events:none;will-change:transform;transition:opacity .25s}.vf-z.aus{opacity:0}.vf-z svg{position:absolute;left:-7px;top:-5px;width:46px;height:46px;fill:var(--vf);stroke:#fff;stroke-width:1.6;stroke-linejoin:round;filter:drop-shadow(0 4px 7px rgb(0 0 0/.42));transform-origin:20% 15%;transition:transform .13s}
    .vf-z>i{position:absolute;width:66px;height:66px;margin:-33px;border-radius:50%;border:4px solid var(--vf);opacity:0}.vf-z.druck svg{transform:scale(.8)}.vf-z.druck>i{animation:vfRing .55s ease-out}@keyframes vfRing{0%{opacity:1;transform:scale(.15)}100%{opacity:0;transform:scale(1.15)}}
    .vf-n{position:absolute;left:28px;top:31px;display:flex;gap:7px;padding:6px 12px;border-radius:5px 16px 16px 16px;background:var(--vf);color:var(--vft);font:500 var(--t-klein)/1.25 var(--f);white-space:nowrap;box-shadow:0 5px 14px -4px rgb(0 0 0/.45)}.vf-n small{font:500 var(--t-klein)/1.3 var(--f);opacity:.92}.vf-n small:empty{display:none}.vf-z.links .vf-n{left:auto;right:4px;border-radius:16px 5px 16px 16px}.vf-z.hoch .vf-n{top:auto;bottom:8px}
    .vf-decke{position:absolute;inset:0;z-index:3;cursor:pointer}
    .vf-gr{display:flex;gap:4px;padding:4px;border-radius:28px;background:var(--soft);flex:none}.vf-gr[hidden]{display:none}.vf-gr button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:48px;min-height:48px;padding:0 17px;border:0;border-radius:24px;background:none;color:var(--ink);font:500 var(--t-text)/1.2 var(--f);white-space:nowrap}.vf-gr button{padding:0 14px}.vf-gr .ic{width:21px;height:21px;flex:none}.vf-gr .vf-du{background:var(--key);color:var(--onkey)}.vf-gr button:active{scale:.97}.vf-gr button:focus-visible{outline:3px solid var(--ring);outline-offset:2px}.vf-zur .ic{transform:scaleX(-1)}.vf-gr .vf-t{min-width:88px}.done2.vf-ges{grid-template-columns:1fr auto;align-items:center}.vf-ges .row>.btn{flex:0 0 auto;padding-inline:20px}
    @media(max-width:759px){.foot.vf-f{flex-wrap:wrap}.vf-gr{flex:1 1 100%;order:4}.vf-gr button{min-height:54px;padding:0 9px}.vf-gr .vf-p,.vf-gr .vf-du{flex:1}.vf-gr .vf-t{min-width:76px}.vf-z svg{width:42px;height:42px}.done2.vf-ges{grid-template-columns:1fr}.vf-ges .row>.btn{flex:1 1 150px}}
    @media(prefers-reduced-motion:reduce){.vf-z.druck>i{opacity:1;animation:none}}
    .live-r.wartet{visibility:hidden!important}`;
  { const s = document.createElement('style'); s.textContent = STIL; document.head.append(s); }
  // x und y zählen von 0 bis 1 auf der Fläche (Fenster von Macro oder Bild), so bleibt der Zeiger beim Vergrößern und Drehen am Ziel
  const zeiger = (wer, flaeche) => {
    const k = V.kollegen?.find(x => x.id === wer), farbe = k?.farbe || '#ffae00', [r, g, b] = [1, 3, 5].map(i => parseInt(farbe.slice(i, i + 2), 16)), e = el('div', 'vf-z aus'), name = el('span', 'vf-n', k?.name || V.people[wer]?.name || 'KIRA'), zusatz = el('small'); let lebt = true, uhr = 0, breite = 90, bilder = 0;
    e.setAttribute('aria-hidden', 'true'); e.style.setProperty('--vf', farbe); e.style.setProperty('--vft', (r * .299 + g * .587 + b * .114) > 140 ? '#1a1205' : '#fff'); e.innerHTML = '<i></i><svg viewBox="0 0 24 24"><path d="M4 2.5 20 11l-7 2.2L9.4 20z"/></svg>'; name.append(zusatz); e.append(name); document.body.append(e);
    const z = {
      x: .5, y: .62, setz(x, y) { z.x = x; z.y = y; }, zeig(an) { e.classList.toggle('aus', !an); }, sagt(t) { z.dauer = t; zusatz.textContent = t; }, weg() { lebt = false; clearTimeout(uhr); e.remove(); },
      druck(art) { e.classList.remove('druck'); void e.offsetWidth; e.classList.add('druck'); const t = { right: 'Rechtsklick', dbl: 'Doppelklick', drag: 'gedrückt halten' }[art]; if (t) zusatz.textContent = t; clearTimeout(uhr); uhr = setTimeout(() => { e.classList.remove('druck'); if (t) zusatz.textContent = z.dauer || ''; }, art === 'drag' ? 1100 : 560); if (art === 'dbl') setTimeout(() => { if (lebt) { e.classList.remove('druck'); void e.offsetWidth; e.classList.add('druck'); } }, 170); },
    };
    (function malen() { if (!lebt) return; requestAnimationFrame(malen); const f = flaeche(); if (!f || !f.width) return; const x = f.left + z.x * f.width, y = f.top + z.y * f.height; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (!(++bilder % 12)) breite = name.offsetWidth; e.classList.toggle('links', x + 34 + breite > innerWidth); e.classList.toggle('hoch', y > innerHeight - 90); })(); return z;
  };

  const M = V.live = {
    ROUTE, an: null, letzte: null, tot: false, // tot: Macro hat sich nicht gemeldet, solange die Bühne offen war
    // Läuft Macro schon? Ein eigenes, fremdes Macro kennt die Brücke nicht und gilt als da, sobald es geladen ist
    get laeuft() { return !!V.Live?.geladen && (V.Live.bereit || M.fremd && !!M.oben); }, get da() { return !!V.Live && !!T3; }, get fremd() { return !!eigen(); }, get fenster() { try { const w = V.Live.rahmen?.querySelector('iframe')?.contentWindow; return w && w.document ? w : null; } catch (e) { return null; } },
    // Geführte Aufgaben laufen am Computer im laufenden Macro, am Handy zuerst in Bildern, weil zwei große Programme dort zu viel Speicher brauchen
    darf: () => M.da && !M.fremd && S.set.live !== 'bild' && (S.set.live === 'live' || !klein() && !schwach()),
    einrichten() {
      if (fertig && vorlage === adresse()) return; if (!tor) merkerWeg(); if (V.Live.geladen && V.Live.phase === 'zu') V.Live.entladen(); vorlage = adresse();
      V.Live.einrichten({ url: vorlage, sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads', titel: 'Macro', ladezeit: 45, dauer: .8, ecke: 12, ruhe: 600, ziel: () => platz && platz.isConnected ? platz.getBoundingClientRect() : { left: 8, top: 60, width: innerWidth - 16, height: innerHeight - 160 },
        beiMeldung: m => { if (m.art === 'gerueckt') { if (klein() && !imBild(m.lage)) V.Live.lupe(m.lage); m = { ...m, art: 'gefunden' }; } M.letzte = m; for (const f of [...hoert]) f(m); if (m.art === 'bereit' || m.art === 'ohne' && M.fremd) { if (tor) merkerWeg(); M.oben = true; kaputt = M.tot = false; V.Live.rahmen.classList.remove('wartet'); V.Live.senden({ art: 'geraet', maus }); /* auch nach neuem Laden: geführt wie am Computer, frei wie am eigenen Gerät */ da(m); }
          // Geladen, aber ohne Lebenszeichen, oder nach langer Zeit gar nichts: Das Standbild bleibt stehen, sonst sähe man eine weiße Fläche
          else if (/^(aus|ohne)$/.test(m.art)) { kaputt = M.tot = true; setTimeout(() => { if (kaputt) V.Live.rahmen.classList.add('laedt'); }); da(null); } M.an && M.an(m); }, beiDecke: () => V.Quality?.pause?.(), escSchliesst: false }); fertig = true;
    },
    vor() { if (!M.da || M.oben || klein() || schwach() || S.set.live === 'bild') return; M.einrichten(); V.Live.vorwaermen().catch(() => { }); },
    // Kommt Macro nicht in Gang, geht es nach ms ohne weiter. Meldet es sich später doch noch, steht es in laeuft
    bereit: (ms = 20000) => M.laeuft ? Promise.resolve(true) : new Promise(r => { warten.push(r); setTimeout(() => r(null), ms); }),
    // Noch einmal laden, ohne die Bühne zu schließen
    nochmal() { const f = V.Live?.rahmen?.querySelector('iframe'); if (!f) return false; kaputt = M.tot = false; V.Live.rahmen.classList.add('laedt'); try { const w = f.contentWindow; if (tor || w.location.href === 'about:blank') throw 0; w.location.reload(); } catch (e) { f.src = tor ? vorlage : f.src; } return true; },
    async oeffnen(haus, route, slot, bild, hand) {
      if (torWeg) { const n = lauf; await torWeg; if (n !== lauf) return false; } clearTimeout(putz); tor = route === ROUTE.synclogin && !eigen(); if (V.Live.geladen && V.Live.phase === 'zu' && vorlage && vorlage !== adresse()) V.Live.entladen(); if (!V.Live.geladen) { M.spur = M.frisch = M.oben = kaputt = false; M.sauber = true; } /* neu geladen heißt auch frische Daten */ M.einrichten(); platz = slot; maus = !!hand; const W = V.w, m = W?.h[haus]?.scr?.m, c = document.createElement('div'); void c; if (cam0) { cam0.aspect = innerWidth / innerHeight; cam0.updateProjectionMatrix(); cam0.updateMatrixWorld(); }
      gefuehrt = !!hand; V.Live.einrichten({ layout: mass(), dauer: m ? .8 : .01 });
      const nr = lauf, vorschau = bild && await Promise.race([V.bild(bild), wait(800)]); if (nr !== lauf) return false; /* inzwischen geschlossen: dann nicht doch noch aufgehen */ if (bild && !vorschau) V.bild(bild).then(u => { const i = V.Live.rahmen?.querySelector('img'); if (u && nr === lauf && i && !i.getAttribute('src')) i.src = u; });
      const p = V.Live.oeffnen({ kamera: m ? W.cam : cam0, leinwand: m ? W.canvas : document.documentElement, ecken: m ? () => V.Live.eckenVon(m) : () => flach, route, bild: vorschau, fahren: !!m, lupe: hand && klein() ? false : undefined }); M.fest(V.Live.rahmen); V.Live.rahmen.style.setProperty('--live-c', haus && G.house(haus)?.color || '#5fa3e6'); V.Live.rahmen.style.setProperty('--live-grund', dunkel() ? '#121212' : '#fcfcfc'); p.catch(() => { }); if (kaputt) M.nochmal(); /* solange nichts läuft, zeigt die Bühne ihr Standbild (Z.stand) */ V.Live.rahmen.classList.toggle('wartet', !M.laeuft && !!slot.querySelector?.('.anlauf')); const da2 = await M.bereit(); V.Live.senden({ art: 'geraet', maus }); return da2;
    },
    // Blättert Macro innen zu einer Stelle, schiebt der Browser sonst auch den Rahmen im Spiel mit, und alles liegt daneben
    fest(r) { if (!r || r._fest) return; r._fest = true; r.style.overflow = 'clip'; r.addEventListener('scroll', () => { r.scrollTop = r.scrollLeft = 0; }); },
    // Frische Beispieldaten: die Demo setzt sich selbst zurück und meldet sich neu
    async neu(route) {
      const w = M.fenster; if (!w) return false; const p = new Promise(r => warten.push(r)); V.Live.rahmen.classList.add('laedt'); M.sauber = true;
      // Gleich an der richtigen Stelle starten, dann muss danach niemand mehr die Adresse wechseln
      try { const u = new URL(w.location.href), alt = u.search; u.searchParams.set('demo-reset', ''); if (route) u.hash = route; if (u.search === alt) { w.history.replaceState(null, '', u.href); w.location.reload(); } else w.location.replace(u.href); } catch (e) { return false; }
      const ok = await Promise.race([p, wait(45000).then(() => null)]); V.Live.rahmen.classList.remove('laedt'); return !!ok;
    },
    // Adresse wechseln und warten, bis die Anwendung wirklich dort ist
    async geh(hash) { const p = meldung(m => m.art === 'ort' && m.fertig, 9000); V.Live.geh(hash); return !!await p; },
    // Warten, bis sich nichts mehr umbaut, höchstens ms
    async still(ms, ruhig) { const f = ++frage, p = meldung(m => m.art === 'still' && m.frage === f, ms + 400); V.Live.senden({ art: 'still', frage: f, ms, ruhig }); await p; },
    // Warten, bis ein Element zu sehen ist
    async sicht(at, nth, ms, auchVersteckt) { const ab = performance.now(); for (;;) { const l = await Promise.race([V.Live.lage(at, nth), wait(1500).then(() => null)]); if (l && (l.da || auchVersteckt && l.gibt)) return l; if (performance.now() - ab > ms) return null; await wait(120); } },
    // Jeder geführte Weg hinterlässt Spuren (Filter, neue Aufgaben). Nach dem Schließen legt das Spiel im Hintergrund frische Beispieldaten hin.
    putzen() { clearTimeout(putz); if (M.spur) putz = setTimeout(() => { if (V.Live.phase !== 'zu' || !M.fenster || document.hidden) return; M.spur = false; M.wird = M.neu('#/home').finally(() => { M.wird = null; }); }, 1200); },
    // Die Freigaben von SyncLogin, frei zum Ansehen. Nur im mitgelieferten Beispiel, ein eigenes Macro kennt die Seite nicht
    get kannFreigaben() { return M.da && !M.fremd; },
    freigaben() { if (!M.kannFreigaben) return; V.stage.frei('synclogin'); const b = document.getElementById('stage-t'), s = b?.closest('.bar')?.querySelector('.src'); if (b) b.textContent = 'Freigaben in SyncLogin, als Beispiel'; if (s) s.textContent = 'Alles nur gespielt'; },
    schliessen() {
      lauf++; M.an = null; platz = null; if (tor) { tor = false; merkerWeg(); const p = V.Live.phase !== 'zu' ? V.Live.schliessen() : Promise.resolve(); return torWeg = p.then(async () => { for (let i = 0; i < 60 && V.Live.phase !== 'zu'; i++) await wait(50); V.Live.entladen(); M.oben = false; merkerWeg(); torWeg = null; }); }
      if (M.da) M.putzen(); return M.da && V.Live.phase !== 'zu' ? V.Live.schliessen() : Promise.resolve();
    },

    // Kleine Handgriffe zwischen den Schritten, die in der Aufnahme unsichtbar waren
    taste(key) {
      const w = M.fenster; if (!w) return; const d = w.document, e = d.activeElement || d.body, p = key.split('+'), k = p.pop(), o = { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, ctrlKey: p.includes('Control'), shiftKey: p.includes('Shift'), altKey: p.includes('Alt'), metaKey: p.includes('Meta'), bubbles: true, cancelable: true, composed: true };
      const los = e.dispatchEvent(new w.KeyboardEvent('keydown', o)); if (los) { if (o.ctrlKey && k.toLowerCase() === 'a') d.execCommand('selectAll'); else if (k === 'Backspace' || k === 'Delete') d.execCommand(k === 'Delete' ? 'forwardDelete' : 'delete'); else if (/^(Home|End|Arrow(Left|Right|Up|Down))$/.test(k) && e.isContentEditable) w.getSelection().modify(o.shiftKey ? 'extend' : 'move', /End|Right|Down/.test(k) ? 'forward' : 'backward', /Home|End/.test(k) ? 'lineboundary' : /Left|Right/.test(k) ? 'character' : 'line'); else if (k === 'Enter' && e.isContentEditable) d.execCommand('insertParagraph'); else if (k === 'Enter' && e.form) e.form.requestSubmit?.(); } e.dispatchEvent(new w.KeyboardEvent('keyup', o));
    },
    // Mehrere Handgriffe nacheinander. Kommt einer nicht zustande, hat meist der davor nicht gegriffen (Liste noch im Aufbau): dann diesen einmal wiederholen.
    async reihe(l, n) {
      l = l || []; for (let i = 0; i < l.length; i++) {
        if (n !== lauf) return false; if (await M.tu(l[i], n, i ? 0 : 14000) !== false) continue; /* der erste wartet länger: Listen kommen auf langsamen Geräten nach frischen Daten spät */
        let k = i - 1; while (k >= 0 && !/^(click|dbl|right|type)$/.test(l[k].do)) k--; if (k < 0) k = i; for (; k <= i; k++) if (n !== lauf || await M.tu(l[k], n, 9000) === false) return false;
      } return n === lauf;
    },
    async tu(s, n, geduld) {
      const w = M.fenster; if (!w) return false; if (s.do === 'wait') return wait(s.ms || 800); if (s.do === 'still') return M.still(s.ms || 2500); if (s.do === 'goto') return M.geh(s.hash);
      // „da“ wartet auf ein Element, „kann“ überspringt einen Handgriff ohne Ziel
      if (s.do === 'da') return !!await M.sicht(s.at, s.nth, s.ms || 15000); if (s.kann && !await M.sicht(s.at, s.nth, s.kann === true ? 600 : s.kann)) return; if (s.do === 'key' && !s.at) { M.taste(s.key); return wait(180); } if (s.do === 'text') { if (!w.document.hasFocus()) { const e = w.document.activeElement; w.focus(); e?.focus?.(); await wait(60); } /* kurze Texte Zeichen für Zeichen, damit Listen hinter / und @ aufgehen */ for (const z of s.text.length > 40 ? [s.text] : s.text) { w.LiveBruecke?.setzEin ? w.LiveBruecke.setzEin(z) : w.document.execCommand('insertText', false, z); await wait(18); } return wait(120); }
      if (s.do === 'hover') { const l = await M.sicht(s.at, s.nth, 9000, true); /* manche Knöpfe zeigen sich erst beim Überfahren */ if (l) M.ueber(s.at, s.nth); return wait(200); }
      const g = meldung(m => m.art === 'gefunden' || m.art === 'fehlt', (geduld || 4000) + 5500);
      const p = V.Live.schritt({ at: s.at, nth: s.nth, pos: s.pos, do: s.do, to: s.to, toNth: s.toNth, text: s.text, ring: false, geduld }), a = await g; if (!a || a.art !== 'gefunden') return s.kann ? undefined : false; V.Live.senden({ art: 'tue' }); await Promise.race([p, wait(6000)]); await wait(s.ms || 350); return true;
    },
    ueber(at, nth) { V.Live.senden({ art: 'ueber', at, nth }); },

    // Alles herrichten, was ein Weg vor seinem ersten Schritt braucht: frische Beispieldaten, richtige Stelle, unsichtbare Handgriffe.
    // bis > 0 spult die ersten Schritte schnell vor. Ergebnis: true | 'weg' | { fehlt, grund }
    async richten(t, ui, n, bis = 0) {
      const lebt = () => n === lauf, start = t.start || '#/home', offen = V.Live.phase === 'offen' && platz === ui.slot && !!M.fenster; if (!offen) { ui.status('Macro startet …'); if (!await M.oeffnen(ui.haus, erst(start), ui.slot, ui.bild, true)) return lebt() ? { fehlt: 0, grund: 'start' } : 'weg'; } if (!lebt()) return 'weg';
      if (M.wird) { ui.status('Frische Beispieldaten …'); await M.wird; if (!lebt()) return 'weg'; } if (M.frisch || M.spur || ui.frisch && !M.sauber) { M.frisch = false; ui.status(offen ? 'Ich spule zurück …' : 'Frische Beispieldaten …'); await M.neu(erst(start)); if (!lebt()) return 'weg'; } M.spur = true; await M.geh(start); if (!lebt()) return 'weg'; const p0 = t.prep?.[0]; if (p0?.do === 'da' && erst(start) !== start && !await M.sicht(p0.at, p0.nth, 12000)) { await M.geh('#/drive'); await M.geh(start); } if (!lebt()) return 'weg'; if (!await M.reihe(t.prep, n)) return lebt() ? { fehlt: 0, grund: 'vor' } : 'weg';
      for (let k = 0; k < bis; k++) { const s = t.steps[k]; ui.stand(k); if (s.hover) { M.ueber(s.hover, s.hoverNth); await wait(200); } if (!await M.reihe([{ ...s, ms: Math.min(s.ms || 350, 1200) }, ...(s.then || [])], n)) return lebt() ? { fehlt: k, grund: 'vor' } : 'weg'; }
      ui.status(''); return true;
    },

    /* Ein geführter Weg. ui: { say, stand(i), miss(), daneben(n), status(text), zeig: Funktion setzen, slot, haus, bild }.
       Dazu, wenn auch vorgeführt werden kann: modus(art, regler) zeichnet die Knöpfe um, vorfuehren() wird hier gesetzt.
       ab = erster Schritt, weiter = das Macro steht schon genau dort. Ergebnis: 'fertig' | 'weg' (abgebrochen) | { fehlt: Schritt } */
    async weg(t, ui, ab = 0, weiter = false) {
      const n = ++lauf, lebt = () => n === lauf; let will = false, wechsel = null; ui.vorfuehren = () => { will = true; wechsel && wechsel(); }; ui.modus && ui.modus('selbst'); if (!weiter) { const r = await M.richten(t, ui, n, ab); if (r !== true) return r; }
      for (let i = ab; i < t.steps.length; i++) {
        const s = t.steps[i]; if (!lebt()) return 'weg'; if (will) return M.zeigen(t, ui, i, true); ui.stand(i); ui.say(s.say); let ring = !!S.set.help || ui.neuling && i === 0, tries = 0, sah = false, weg; const fehlt = new Promise(r => { weg = r; }); let idle = setTimeout(() => zeig(), (ui.geduld?.() || 14) * 1000), frist = 0, hat = false; wechsel = () => { if (!hat) weg({ art: 'vor' }); };
        const zeig = () => { ring = true; V.Live.ring(true, { farbe: '#5fa3e6' }); }; ui.zeig = nur => { if (ring) { if (!nur) V.Live.senden({ art: 'tue' }); } else { zeig(); ui.knopf('Mach du das'); } }; ui.knopf('Wo genau?');
        M.an = m => { if (m.art === 'gefunden') { sah = true; clearTimeout(frist); ui.status(''); V.solver && (V.solver.bei = { i, lage: m.lage, zu: m.zu, sicht: m.sicht }); } if (m.art === 'fehlt') { ui.status('Macro lädt noch …'); frist = setTimeout(() => { if (!sah) weg({ art: 'fehlt' }); }, 9000); } if (m.art === 'daneben') { tries++; ui.miss(); if (tries > 1 && !ring) { zeig(); ui.knopf('Mach du das'); } ui.daneben(tries, s); } if (m.art === 'getan') { hat = true; V.sfx.ok(); } /* der Klick hat Macro neu geladen (Sprache umgestellt): der Schritt ist trotzdem geschafft */ if (m.art === 'bereit' && hat) weg({ art: 'fertig' }); };
        const drueber = s.hover && setInterval(() => { if (!sah) M.ueber(s.hover, s.hoverNth); }, 700); if (s.hover) M.ueber(s.hover, s.hoverNth);
        const r = await Promise.race([V.Live.schritt({ at: s.at, nth: s.nth, pos: s.pos, do: s.do, to: s.to, toNth: s.toNth, text: s.text, key: s.key, tippen: true, sperre: true, ring }), fehlt]); wechsel = null; clearTimeout(idle); clearTimeout(frist); clearInterval(drueber); M.an = null; if (!lebt()) return 'weg'; if (r.art === 'vor') { V.Live.stopp(); return M.zeigen(t, ui, i, true); } if (r.art === 'fertig' && hat) V.Live.stopp(); if (r.art !== 'fertig') { if (r.art === 'abbruch') return 'weg'; V.Live.stopp(); ui.status(''); return { fehlt: i, grund: r.art }; }
        await M.reihe(s.then, n); if (!lebt()) return 'weg'; await wait(Math.min(s.ms || 700, 2500));
      }
      ui.stand(t.steps.length); if (t.end.at) V.Live.schritt({ at: t.end.at, nth: t.end.nth, do: 'schau', ring: true }); ui.say(t.end.say); return 'fertig';
    },

    /* Vorführung: Ein KI-Kollege klickt den Weg selbst, man schaut zu. ui wie bei weg(), dazu
         wer    Kennung aus V.kollegen oder 'kira', steht auf dem Zeiger
         tempo  0.5 | 1 | 2
         modus('zeigt', R)  zeichnet die Knöpfe. R: { pause, tempo, i, n, halt(an), zurueck(), du(), setz(tempo) }, liegt auch in ui.regler
         gezeigt(i)         nach jedem vorgeführten Schritt
         bilder             statt des laufenden Macro: { flaeche, zeig(i), punkt(i), zu(i), tue(i, takt), selbst(i) }, siehe js/stage.js
       „Jetzt du“ macht ab genau diesem Schritt mit weg() weiter. Ergebnis wie weg(). Gelernt ist damit nichts, nur gesehen. */
    async zeigen(t, ui, ab = 0, weiter = false) {
      const n = ++lauf, lebt = () => n === lauf, B = ui.bilder, flaeche = () => (B ? B.flaeche : V.Live.rahmen?.querySelector('iframe'))?.getBoundingClientRect(), Zg = zeiger(ui.wer || 'kira', flaeche);
      const R = ui.regler = { pause: false, tempo: +ui.tempo || 1, i: ab, n: t.steps.length, wunsch: '', aus: false }, malen = () => { Zg.sagt(R.pause ? 'angehalten' : ''); ui.modus && ui.modus('zeigt', R); }, stopp = () => R.aus || !lebt() || !!R.wunsch;
      R.halt = an => { R.pause = an === undefined ? !R.pause : !!an; if (R.pause) V.voice?.hush?.(); malen(); }; R.zurueck = () => { R.wunsch = 'zurueck'; R.pause = false; malen(); }; R.du = () => { R.wunsch = 'du'; R.pause = false; malen(); }; R.setz = v => { R.tempo = v; malen(); };
      // Zeit läuft nur, solange nicht angehalten ist, und schneller oder langsamer nach dem gewählten Tempo. false = jemand hat etwas anderes gewünscht
      const warte = async ms => { let ist = 0, vor = performance.now(); while (ist < ms || R.pause) { if (stopp()) return false; await wait(40); const j = performance.now(); if (!R.pause) ist += Math.min(j - vor, 250) * R.tempo; vor = j; } return !stopp(); };
      const lies = async s => { if (!await warte(Math.max(1300, Math.min(6000, 600 + s.length * 42)))) return false; for (let k = 0; k < 140 && S.set.voice && V.voice?.state === 'speak'; k++) if (!await warte(100 * R.tempo)) return false; return !stopp(); };
      const fliege = async z => { const r = flaeche() || { width: 1, height: 1 }, x = Zg.x, y = Zg.y, d = Math.hypot((z.x - x) * r.width, (z.y - y) * r.height), ms = still.matches || d < 3 ? 1 : Math.max(380, Math.min(1200, 340 + d * .9)); let w = 0, vor = performance.now(); while (w < 1) { await naechstesBild(); if (stopp()) return false; const j = performance.now(); if (!R.pause) w = Math.min(1, w + Math.min(j - vor, 120) * R.tempo / ms); vor = j; const e = w < .5 ? 4 * w ** 3 : 1 - (2 - 2 * w) ** 3 / 2; Zg.setz(x + (z.x - x) * e, y + (z.y - y) * e - Math.sin(Math.PI * e) * Math.min(.045, d / 9000)); } return true; };
      const bis = p => Promise.race([p, (async () => { while (!stopp()) await wait(80); return 'stopp'; })()]), takt = s => Math.round(Math.max(12, Math.min(70, 4600 / (s.text || ' ').length)) / R.tempo);
      // Am Handy geht der Ausschnitt mit dem Zeiger mit, sonst sieht man das ganze Fenster
      const nah = (p, sicht) => { if (klein()) V.Live.lupe([Math.max(0, Math.min(sicht[0] - 330, p[0] - 165)), Math.max(0, p[1] - 70), 330, 140]); };
      const vorher = async z => { const l = lies(z.s.say); if (!await warte(z.s.say.length > 60 ? 700 : 350) || !await fliege(z) || !await l || !await warte(120)) return false; for (let k = 0; k < 3 && Math.abs(z.x - Zg.x) + Math.abs(z.y - Zg.y) > .004; k++) if (!await fliege(z)) return false; Zg.druck(z.s.do); V.sfx.tap(); await wait(150); return true; };
      const inMacro = async i => {
        const s = t.steps[i], z = { x: .5, y: .5, s }, zu = s.to ? { x: .5, y: .5 } : null; let da, ende, frist = 0, hat = false; const gefunden = new Promise(r => { da = r; }), schluss = new Promise(r => { ende = r; });
        M.an = m => { if (m.art === 'gefunden') { clearTimeout(frist); ui.status(''); const [w, h] = m.sicht, p = m.punkt || [m.lage[2] / 2, m.lage[3] / 2], q = [m.lage[0] + p[0], m.lage[1] + p[1]]; z.x = q[0] / w; z.y = q[1] / h; if (zu && m.zu) { zu.x = (m.zu[0] + m.zu[2] / 2) / w; zu.y = (m.zu[1] + m.zu[3] / 2) / h; zu.p = [m.zu[0] + m.zu[2] / 2, m.zu[1] + m.zu[3] / 2]; } if (!hat) nah(q, m.sicht); z.sicht = m.sicht; da(true); } if (m.art === 'fehlt') { ui.status('Macro lädt noch …'); frist = setTimeout(() => da(false), 9000); } if (m.art === 'getan') hat = true; if (m.art === 'bereit' && hat) ende({ art: 'fertig' }); };
        const auf = () => { clearInterval(drueber); clearTimeout(frist); M.an = null; }, drueber = s.hover && setInterval(() => { if (!z.sicht) M.ueber(s.hover, s.hoverNth); }, 700); if (s.hover) M.ueber(s.hover, s.hoverNth);
        const p = V.Live.schritt({ at: s.at, nth: s.nth, pos: s.pos, do: s.do, to: s.to, toNth: s.toNth, text: s.text, key: s.key, tippen: true, sperre: true, ring: false, takt: takt(s) }), g = await bis(gefunden);
        if (g !== true || !await vorher(z)) { auf(); if (!lebt()) return 'weg'; V.Live.stopp(); ui.status(''); return g === false ? 'fehlt' : 'stopp'; }
        V.Live.senden({ art: 'tue' }); if (zu) { if (zu.p) nah(zu.p, z.sicht); await wait(260); await fliege(zu); } const r = await Promise.race([p, schluss, wait(20000).then(() => null)]); auf(); if (!lebt()) return 'weg'; if (!r || r.art !== 'fertig') { V.Live.stopp(); return 'fehlt'; } if (hat) V.Live.stopp();
        await M.reihe(s.then, n); if (!lebt()) return 'weg'; ui.gezeigt && ui.gezeigt(i); await warte(Math.max(600, Math.min(s.ms || 700, 2500))); return 'ok';
      };
      const inBildern = async i => { const s = t.steps[i], q = await bis(B.zeig(i)); if (q === 'stopp') return lebt() ? 'stopp' : 'weg'; const z = { ...B.punkt(i), s }; if (!await vorher(z)) return lebt() ? 'stopp' : 'weg'; const zu = s.do === 'drag' && B.zu(i); if (zu) await fliege(zu); await B.tue(i, takt(s)); if (!lebt()) return 'weg'; ui.gezeigt && ui.gezeigt(i); await warte(250); return 'ok'; };
      const vor = async i => { if (B) return true; Zg.zeig(false); let r = await M.richten(t, ui, n, i); if (r.grund === 'vor') { console.info('Vorführung, Vorbereitung noch einmal', ui.fn || '', r.fehlt); r = await M.richten(t, ui, n, i); } if (r === true) Zg.zeig(true); return r; }, tippt = e => { e.preventDefault(); e.stopPropagation(); R.halt(); }, decke = B ? B.fang : el('div', 'vf-decke');
      let i = ab, zweiter = -1; malen(); try {
        if (!weiter) { const r = await vor(i); if (r !== true) return r; } if (!B) V.Live.rahmen.append(decke); decke.addEventListener('click', tippt, true); Zg.zeig(true);
        for (;;) {
          if (!lebt()) return 'weg'; if (R.wunsch === 'du' && i < t.steps.length) { if (B) { B.selbst(i); return 'weg'; } return M.weg(t, ui, i, true); }
          if (R.wunsch === 'zurueck') { R.wunsch = ''; i = Math.max(0, R.i - 1); R.i = i; malen(); const r = await vor(i); if (r !== true) return r; continue; }
          R.i = i; malen(); ui.stand(i);
          if (i < t.steps.length) { if (!B) ui.say(t.steps[i].say); const r = await (B ? inBildern : inMacro)(i); if (r === 'ok') i++; else if (r === 'weg') return 'weg'; else if (r === 'fehlt') { if (zweiter === i) return { fehlt: i, grund: 'fehlt' }; zweiter = i; console.info('Vorführung, zweiter Anlauf', ui.fn || '', i); const q = await vor(i); if (q !== true) return q; } continue; }
          // Am Ziel: der Zeiger ruht auf dem Ergebnis
          const z = {}; if (B) { await B.zeig(i); Object.assign(z, B.punkt(i)); } else { ui.say(t.end.say); if (t.end.at) { M.an = m => { if (m.art === 'gefunden') { z.x = (m.lage[0] + m.lage[2] / 2) / m.sicht[0]; z.y = (m.lage[1] + m.lage[3] / 2) / m.sicht[1]; nah([z.x * m.sicht[0], z.y * m.sicht[1]], m.sicht); } }; V.Live.schritt({ at: t.end.at, nth: t.end.nth, do: 'schau', ring: true }); } }
          const l = lies(t.end.say); await warte(500); if (z.x) await fliege(z); await l; M.an = null; if (!lebt()) return 'weg'; if (R.wunsch === 'zurueck') continue; V.zeit?.merk({ art: 'gezeigt', wer: ui.wer || 'kira', haus: ui.haus, titel: ui.titel || '', satz: t.end.say, fn: ui.fn }); return 'fertig';
        }
      } finally { R.aus = true; decke.removeEventListener('click', tippt, true); if (!B) decke.remove(); Zg.weg(); }
    },
    // Wer führt vor? Wer den Auftrag sonst auch erledigt, sonst der KI-Kollege des Bereichs
    wer: f => V.auftraege?.find(r => r.fn === f.id)?.wer || V.kollegen?.find(k => k.haus === f.house)?.id || { halle: 'nova', werk: 'kiwi', markt: 'luma', wurzel: 'byte', werft: 'byte', geld: 'nova' }[f.house] || 'kira',

    menu(b, { pick }) {
      if (!M.da) return; b.append(el('h3', '', 'Macro auf den Bildschirmen'), pick('m-live', 'Geführte Aufgaben', [['auto', 'Automatisch'], ['live', 'Immer im laufenden Macro'], ['bild', 'In Bildern (sparsam)']], S.set.live || 'auto', v => { S.set.live = v; }));
      const r = el('div', 'row'); r.append(U.btn('Beispieldaten zurücksetzen', 'btn alt', async () => { try { for (const d of await indexedDB.databases?.() || []) if (/macro|demo/i.test(d.name)) indexedDB.deleteDatabase(d.name); } catch (e) { /* dann beim nächsten Öffnen */ } M.oben = false; M.frisch = true; V.Live.entladen(); U.toast('Beim nächsten Öffnen liegen frische Beispieldaten da.'); })); b.append(r);
      if (window.claude) return b.append(el('p', 'small', 'Hier läuft Macro mit erfundenen Daten. Nichts davon verlässt dieses Gerät. Deine echten Daten zeigen dir die Leute im Gespräch, wenn dein Claude mit Macro verbunden ist.'));
      const f = el('form', 'say2'), i = el('input'), g = U.btn('', 'send', () => { }); i.type = 'url'; i.value = S.set.macro || ''; i.placeholder = 'https://macro.deine-firma.at/app'; i.setAttribute('aria-label', 'Adresse deines eigenen Macro'); g.type = 'submit'; g.setAttribute('aria-label', 'Übernehmen'); g.append(U.ic('send')); f.append(i, g); f.onsubmit = e => { e.preventDefault(); const u = i.value.trim(); if (u && !/^https:\/\//.test(u)) return U.toast('Die Adresse muss mit https:// beginnen.'); S.set.macro = u; G.save(); M.oben = false; V.Live.entladen(); U.toast(u ? 'Die Bildschirme öffnen jetzt dein eigenes Macro.' : 'Die Bildschirme zeigen wieder die Demo-Firma.'); };
      b.append(el('p', 'small', 'Hier läuft Macro mit erfundenen Daten. Nichts davon verlässt dieses Gerät, solange du kein eigenes Macro einträgst.'), el('p', 'small', 'Trag die Adresse deines Macro ein. Du meldest dich dort an wie immer. Es muss diese Seite erlauben. SyncLogin ist in diesem Spiel noch nicht angeschlossen.'), f);
    },
  };
}
