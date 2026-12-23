// Die App um das Spiel herum: installieren, ohne Netz spielen, neue Fassung, Zurück-Taste, Tastatur und Feinheiten fürs iPhone.
// Zweck: Wer das Spiel wieder öffnen will, hat es mit einem Tipp auf dem Startbildschirm, auch ohne Netz, und verliert dabei nie seinen Stand.
// Läuft nur in der öffentlichen Web-Fassung (tools/web.sh bindet die Datei ein). Ohne Manifest auf der Seite tut sie nichts.
if (document.querySelector('link[rel=manifest]')) {
  const S = V.S, G = V.G, U = V.ui, el = V.el, html = document.documentElement, body = document.body, sw = navigator.serviceWorker, vv = window.visualViewport;
  const ua = navigator.userAgent, pad = /iPad/.test(ua) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1, ios = pad || /iPhone|iPod/.test(ua), android = /Android/.test(ua), huelle = !!window.Capacitor; // huelle: als echte App gebaut (mobil/)
  const fremd = ios && !/Safari\//.test(ua), iosArt = /CriOS|EdgiOS|FxiOS|OPiOS|OPT\//.test(ua) ? 'anders' : 'safari'; // in Apps eingebaute Browser kennen „Zum Home-Bildschirm“ nicht
  const warte = ms => new Promise(r => setTimeout(r, ms)), jetzt = () => Date.now(), mb = n => n < 1e6 ? 'unter 1 MB' : `${Math.round(n / 1e6)} MB`, titel = () => body.classList.contains('title'), TAG = 864e5;
  const M = (() => { let d = {}; try { d = JSON.parse(localStorage.getItem('kira-app')) || {}; } catch (e) { /* ohne Speicher gilt es nur für diesen Besuch */ } return d; })(), merke = x => { Object.assign(M, x); try { localStorage.setItem('kira-app', JSON.stringify(M)); } catch (e) { /* siehe oben */ } };
  const alsApp = matchMedia('(display-mode:standalone),(display-mode:minimal-ui),(display-mode:window-controls-overlay),(display-mode:fullscreen)'), offen = () => alsApp.matches || navigator.standalone === true || huelle;
  html.classList.add('app'); html.classList.toggle('app-ios', ios); html.classList.toggle('app-an', offen());
  const btn = (t, c, f) => U.btn(t, c, f), zeichen = p => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const w = document.createElementNS('http://www.w3.org/2000/svg', 'path'); w.setAttribute('d', p); s.append(w); return s; };
  const TEILEN = 'M12 15.5V3.5M8 7l4-4 4 4M7.5 10.5H6A1.5 1.5 0 0 0 4.5 12v7A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5', DAZU = 'M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5M12 8v8M8 12h8', PUNKTE = 'M6 12h.01M12 12h.01M18 12h.01', HOLEN = 'M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14';

  /* ---------- Eine Karte am unteren Rand. Immer nur eine, nie über einem offenen Blatt, lässt sich immer wegtippen ---------- */
  let karte = null; const schlange = [];
  const tippt = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  const frei = () => !document.hidden && !karte && !U.view && !V.stage.open && !document.querySelector('dialog[open]') && !tippt() && !body.classList.contains('film') && !body.classList.contains('laedt') && !body.classList.contains('wechselt');
  const zeig = o => { if (!schlange.some(x => x.id === o.id) && karte?.id !== o.id) schlange.push(o); };
  const bau = o => {
    const k = el('section', 'ap-k'), t = el('div', 'ap-t'), r = el('div', 'ap-r'), zu = () => { if (karte?.el !== k) return; karte = null; k.classList.add('ap-weg'); setTimeout(() => k.remove(), 220); }, x = btn('', 'x', () => { o.weg?.(); zu(); }); x.append(U.ic('close')); x.setAttribute('aria-label', 'Schließen');
    k.setAttribute('role', 'region'); k.setAttribute('aria-label', o.titel); t.setAttribute('aria-live', 'polite'); t.append(el('b', '', o.titel), el('p', '', o.satz)); if (o.bild) { const i = el('img'); i.src = o.bild; i.alt = ''; i.width = i.height = 52; k.append(i); } else k.append(el('span', 'ap-z', '', U.ic(o.ic || 'spark')));
    for (const [n, c, f] of o.tun) r.append(btn(n, c, () => { V.sfx.tap?.(); zu(); f?.(); })); k.append(t, x, r); body.append(k); karte = { id: o.id, el: k, zu: () => { o.weg?.(); zu(); } }; if (o.dauer) setTimeout(zu, o.dauer);
  };
  setInterval(() => { if (!schlange.length || !frei()) return; const i = schlange.findIndex(o => o.auchTitel || !titel()); if (i < 0) return; if (schlange[i].ruhig && V.arbeit.fragen().length && jetzt() - (schlange[i].seit ||= jetzt()) < 6e4) return; bau(schlange.splice(i, 1)[0]); }, 1200); // eine Frage eines KI-Kollegen geht vor

  /* ---------- Installieren ---------- */
  let anfrage = null; const kann = () => !offen() && (!!anfrage || ios && !fremd), vonHand = () => android && !huelle && !offen() && !anfrage && !M.da; // vonHand: der Browser fragt nicht von selbst (Firefox, oder nach einem Nein), dann hilft nur sein Menü
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); anfrage = e; teileNeu(); });
  addEventListener('appinstalled', () => { anfrage = null; merke({ da: 1, spaeter: 0 }); teileNeu(); dauerhaft(); zeig({ id: 'da', auchTitel: true, ic: 'check', titel: 'KIRA ist installiert', satz: 'Du findest das Spiel jetzt bei deinen anderen Apps.', tun: [['Gut', 'btn']], dauer: 9000 }); });
  alsApp.addEventListener?.('change', () => { html.classList.toggle('app-an', offen()); teileNeu(); });
  const dauerhaft = () => { navigator.storage?.persist?.().catch(() => { }); }; // Bestand nicht bei Platzmangel als Erstes löschen
  const installiere = async () => { if (anfrage) { const a = anfrage; anfrage = null; a.prompt(); try { const w = await a.userChoice; if (w.outcome !== 'accepted') merke({ spaeter: jetzt() + 14 * TAG }); } catch (e) { /* Fenster geschlossen */ } teileNeu(); } else anleitung(); };
  // Bild für Bild fürs iPhone und iPad, gezeichnet statt fotografiert, damit es zu jeder iOS-Fassung passt
  const anleitung = () => U.open('anleitung', '#3b7fd0', b => {
    if (fremd || android && /; wv\)/.test(ua)) { b.append(el('p', 'quote', 'Du siehst das Spiel gerade in einer anderen App. Öffne diese Adresse ' + (ios ? 'in Safari' : 'in deinem Browser') + ', dort geht es.'), btn('Adresse kopieren', 'btn', e => kopiere(e.currentTarget))); return; }
    const l = el('ol', 'ap-schritte'), mal = (art, ...k) => { const m = el('div', 'ap-m ap-' + art); m.setAttribute('aria-hidden', 'true'); m.append(...k); return m; }, zeile = (t, p, an) => { const z = el('span', 'ap-mz' + (an ? ' an' : '')); z.append(el('i', '', t)); if (p) z.append(zeichen(p)); return z; };
    const schritt = (t, s, m) => { const x = el('li'), d = el('div'); d.append(el('b', '', t), el('p', '', s)); x.append(m, d); l.append(x); }, icon = el('img'); icon.src = 'app/zeichen/apfel-180.png'; icon.alt = '';
    // Wo der Knopf liegt: Safari ab Fassung 26 versteckt „Teilen“ am iPhone hinter drei Punkten unten rechts, ältere zeigen es unten in der Mitte. iPad, andere Browser und Android haben ihre Knöpfe oben rechts
    const oben = pad || android || iosArt === 'anders', punkte = android || !oben && +(/Version\/(\d+)/.exec(ua) || [])[1] >= 26, leiste = mal('leiste' + (oben ? ' ap-oben' : ''));
    leiste.append(el('i', 'ap-seite'), el('span', 'ap-tl')); leiste.lastChild.append(zeichen('M14 6l-6 6 6 6'), el('em', '', ''), el('span', 'ap-tip', '', zeichen(punkte ? PUNKTE : TEILEN)));
    if (android) {
      schritt('Tipp auf die drei Punkte', 'Das Menü deines Browsers. Meist liegt es oben rechts, manchmal unten.', leiste);
      schritt('Wähl „App installieren“', 'Manchmal heißt es „Installieren“ oder „Zum Startbildschirm hinzufügen“.', mal('liste', zeile('Lesezeichen'), zeile('App installieren', DAZU, true), zeile('Suchen')));
      schritt('Tipp auf „Installieren“', 'Danach liegt KIRA bei deinen Apps.', mal('fertig', icon, el('i', '', 'KIRA')));
    } else {
      schritt(punkte ? 'Drei Punkte, dann „Teilen“' : 'Tipp auf „Teilen“', punkte ? 'Die drei Punkte liegen unten rechts. Siehst du das Zeichen „Teilen“ schon, nimm gleich das.' : oben ? 'Das Zeichen liegt oben rechts neben der Adresse.' : 'Das Zeichen liegt unten in der Leiste. Siehst du es nicht, tipp zuerst auf die drei Punkte.', leiste);
      schritt('Wähl „Zum Home-Bildschirm“', 'Schieb die Liste dafür nach oben. Fehlt es, tipp auf „Mehr“ oder ganz unten auf „Aktionen bearbeiten“.', mal('liste', zeile('Kopieren'), zeile('Zum Home-Bildschirm', DAZU, true), zeile('Drucken')));
      schritt('Tipp auf „Hinzufügen“', 'Steht dort „Als Web-App öffnen“, lass es an. Danach liegt KIRA bei deinen Apps.', mal('fertig', icon, el('i', '', 'KIRA')));
    }
    b.append(l, el('p', 'small', android ? 'Dein Spielstand bleibt, wenn du im selben Browser installierst.' : 'Öffne die App danach einmal mit Netz. Sie beginnt mit einem eigenen Spielstand, getrennt von Safari.'));
  }, { title: android ? 'Als App installieren' : 'Zum Home-Bildschirm', sub: 'Drei Schritte, dann ist KIRA eine App' });
  // Fragen erst nach dem ersten Erfolg, höchstens dreimal, mit Abstand, und nie wieder, wenn du das willst
  const erfolg = () => { if (!kann() || M.nie || M.da || (M.gefragt || 0) >= 3 || (M.spaeter || 0) > jetzt()) return; setTimeout(() => { if (!kann()) return; zeig({ id: 'app', ruhig: true, bild: 'app/zeichen/zeichen-192.png', titel: 'KIRA als App behalten?', satz: ios ? 'Drei Tipps, dann liegt das Spiel auf deinem Home-Bildschirm und geht auch ohne Netz.' : 'Mit eigenem Zeichen, ohne Adresszeile, und es geht auch ohne Netz.', weg: () => merke({ spaeter: jetzt() + 7 * TAG }), tun: [[ios ? 'So geht es' : 'Installieren', 'btn', installiere], ['Nicht mehr fragen', 'btn alt', () => merke({ nie: 1 })]] }); merke({ gefragt: (M.gefragt || 0) + 1 }); }, 5000); };
  G.on('learned', erfolg).on('entschieden', erfolg); V.arbeit.auf((w, l) => { if (w === 'fertig' && l?.vonDir && !l.ohne) erfolg(); }); V.arbeit.grund = (V.arbeit.grund || 0) + 1; // zählt nicht als Zuschauer

  /* ---------- Teilen ---------- */
  const adresse = () => new URL('./', location.href).href, kopiere = async b => { let ok = false; try { await navigator.clipboard.writeText(adresse()); ok = true; } catch (e) { /* gesperrt: dann von Hand */ } if (ok) U.toast('Die Adresse ist kopiert.'); else { const i = el('input'); i.readOnly = true; i.value = adresse(); i.className = 'search'; i.setAttribute('aria-label', 'Adresse des Spiels'); b.after(i); i.select(); } };
  const teile = async b => { const d = { title: 'KIRA Firmenspiel', text: 'Schau KI-Kollegen beim Arbeiten zu und probier Macro selbst aus.', url: adresse() }; if (!navigator.share) return kopiere(b); try { await navigator.share(d); } catch (e) { if (e.name !== 'AbortError') kopiere(b); } };

  /* ---------- Neue Fassung: ein Hinweis mit einem Knopf, nie ein Neuladen mitten im Spiel ---------- */
  let reg = null, neuGewollt = false, zuletzt = 0, eng = false, versuche = 0; const fassung = document.querySelector('meta[name=kira-fassung]');
  const wechsle = () => { neuGewollt = true; G.sofort(); const w = reg?.waiting; if (w) { U.toast('Einen Moment, die neue Fassung kommt.'); w.postMessage({ art: 'wechsel' }); setTimeout(() => location.reload(), 6000); } else location.reload(); };
  const neueFassung = () => { teileNeu(); zeig({ id: 'neu', auchTitel: true, ic: 'spark', titel: 'Neue Fassung da', satz: 'Dein Stand bleibt erhalten. Es dauert nur einen Augenblick.', tun: [['Jetzt wechseln', 'btn', wechsle], ['Später', 'btn alt']] }); };
  const pruefe = () => { if (!reg || !navigator.onLine || jetzt() - zuletzt < 36e5) return; zuletzt = jetzt(); reg.update().catch(() => { }); };
  const anmelden = async () => {
    if (!sw || huelle || !isSecureContext) return; const erstes = !sw.controller; let vorher = !erstes;
    // Wechselt ein anderes Fenster die Fassung, gehört diese Seite noch zur alten: auch dann nur ein Hinweis
    sw.addEventListener('controllerchange', () => { stand = null; if (neuGewollt) location.reload(); else if (vorher) neueFassung(); vorher = true; });
    sw.addEventListener('message', e => { const m = e.data; if (!m?.kira) return; if (m.art === 'anders') { zuletzt = 0; pruefe(); } if (m.art === 'voll' && !laeuft) U.toast('Der Speicher ist fast voll. Neue Bilder kommen dann nur mit Netz.'); if (m.art === 'platzfehlt') { eng = true; if (reg?.active) zeig({ id: 'eng', ic: 'pause', titel: 'Zu wenig Platz für die neue Fassung', satz: 'Du spielst mit der alten weiter. Mach auf dem Gerät Platz oder entferne unter „Für unterwegs“ ein Paket.', tun: [['Ansehen', 'btn', unterwegs], ['Später', 'btn alt']] }); } });
    try { reg = await sw.register('sw.js', { updateViaCache: 'none' }); } catch (e) { /* gesperrt */ } if (!reg) return; zuletzt = jetzt();
    // Bricht das Einrichten ab (wackliges Netz), höchstens dreimal je Besuch noch einmal. Was schon da ist, bleibt liegen, es geht also jedes Mal weiter
    const kennt = new WeakSet(), folge = w => { if (!w || kennt.has(w)) return; kennt.add(w); let da = false; w.addEventListener('statechange', () => { if (w.state === 'installed') { da = true; if (reg.active && sw.controller) neueFassung(); } if (w.state === 'redundant' && !da && !eng && ++versuche < 4) setTimeout(async () => { if (!navigator.onLine) await new Promise(f => addEventListener('online', f, { once: true })); try { if (reg.active) await reg.update(); else { reg = await sw.register('sw.js', { updateViaCache: 'none' }); hin(); } } catch (e) { /* beim nächsten Besuch wieder */ } }, 12e3 * versuche); }); };
    const hin = () => { folge(reg.installing); reg.addEventListener('updatefound', () => folge(reg.installing)); }; if (reg.waiting && sw.controller) neueFassung(); hin();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pruefe(); });
    // Beim allerersten Besuch kam manches vor dem Service Worker. Einmal nachreichen, damit alles, was du schon gesehen hast, auch ohne Netz da ist. Es liegt noch im Zwischenspeicher des Browsers
    if (erstes) sw.addEventListener('controllerchange', async () => { await warte(2500); for (const u of new Set(performance.getEntriesByType('resource').map(e => e.name))) if (u.startsWith(ort) && /\/(packs|stimme|img)\//.test(u) && !document.hidden) await fetch(u, { priority: 'low' }).then(r => r.blob()).catch(() => { }); }, { once: true });
    sw.ready.then(() => { nachladen(); vorrat(); }).catch(() => { });
  };

  // Kleiner Vorrat im Hintergrund: die Bildschirme der nächsten Aufträge. Sonst sieht man nach einem kurzen ersten Besuch ohne Netz leere Bildschirme, obwohl alles andere geht.
  // Im WLAN alle Aufträge der KI-Kollegen (rund 9 MB), ohne Angabe zum Netz (iPhone, Computer) nur der erste je KI-Kollege (rund 3 MB), im Mobilfunk und beim Datensparen nichts
  const vorrat = async () => {
    const c = navigator.connection, wlan = /wifi|ethernet/.test(c?.type || ''), je = {}, l = new Set(); if (c?.saveData || c?.type === 'cellular' || /2g|3g/.test(c?.effectiveType || '')) return;
    for (const r of V.auftraege) { je[r.wer] = (je[r.wer] || 0) + 1; const t = (wlan || je[r.wer] < 2) && V.tours?.[r.fn]; if (t) for (const s of [...t.steps, t.end]) { const b = V.packs?.[s?.img?.replace(/\.webp$/, '')]?.[0]; if (b) l.add(`packs/${b}.webp`); } }
    await warte(12e3); for (const d of l) { if (!navigator.onLine || eng || laeuft) return; while (document.hidden) await warte(5000); await fetch(d, { priority: 'low' }).then(r => r.blob()).catch(() => { }); await warte(500); }
  };

  /* ---------- Für unterwegs: ganze Pakete auf das Gerät holen, mit Fortschritt und Abbrechen ---------- */
  const PAKET = { bilder: ['Klickwege in Bildern', 'Damit siehst du jedem bei der Arbeit zu und übst alle Wege.'], macro: ['Das laufende Macro', 'Zum freien Ausprobieren, auch im Flugzeug. Am besten im WLAN laden.'], stimme: ['Stimmen', 'Damit deine Leute auch ohne Netz mit dir sprechen.'] };
  let stand = null, laeuft = null; const hoerer = new Set(), melde = () => { for (const f of [...hoerer]) f(); };
  const frageSw = () => new Promise(ja => { const w = sw?.controller; if (!w) return ja(null); const k = new MessageChannel(), u = setTimeout(() => ja(null), 4000); k.port1.onmessage = e => { clearTimeout(u); ja(e.data); }; w.postMessage({ art: 'liste' }, [k.port2]); });
  const ort = new URL('./', location.href).href, marke = n => new URL('.kira/' + n, ort).href, schl = d => new URL(encodeURI(d) + '?f=' + stand.liste[d][0], ort).href;
  const lies = async frisch => { // was liegt schon hier? → stand.p[name] = { alle, fehlt, gross, rest, da, gewollt }
    if (!stand || frisch) { const a = await frageSw(); if (!a) return null; stand = a; } const c = await caches.open(stand.lager), hat = new Set((await c.keys()).map(r => r.url)); stand.p = {}; stand.hat = hat;
    for (const [n, o] of Object.entries(stand.pakete)) { const alle = Object.keys(stand.liste).filter(d => d.startsWith(o) && !/\.txt$/.test(d)), fehlt = alle.filter(d => !hat.has(schl(d))), g = l => l.reduce((s, d) => s + stand.liste[d][1], 0); stand.p[n] = { alle, fehlt, gross: g(alle), rest: g(fehlt), da: !fehlt.length, gewollt: hat.has(marke(n)) }; } stand.macroStartet = stand.macrostart.length > 0 && stand.macrostart.every(d => hat.has(schl(d))); return stand;
  };
  const platz = async n => { try { const e = await navigator.storage.estimate(); return e.quota - e.usage > n * 1.15; } catch (e) { return true; } };
  const lade = async (n, still) => {
    if (laeuft || !await lies()) return false; const p = stand.p[n], ab = new AbortController(), z = laeuft = { n, ab, gross: p.gross, fertig: p.gross - p.rest, fehler: '', still }; melde();
    try {
      if (!await platz(p.rest)) throw Object.assign(new Error(), { name: 'QuotaExceededError' }); const c = await caches.open(stand.lager); await c.put(marke(n), new Response('1')); if (!still) dauerhaft(); const l = [...p.fehlt]; let uhr = 0;
      const einer = async () => {
        for (let d; (d = l.shift());) {
          const g = stand.liste[d][1]; let r, teile, hier = 0;
          for (let mal = 0; ; mal++) try { // eine wacklige Verbindung verzeihen: jede Datei bis zu dreimal
            r = await fetch(new URL(encodeURI(d), ort), { cache: 'no-cache', signal: ab.signal, headers: { 'x-kira-paket': '1' } }); if (!r.ok) throw new Error('Antwort ' + r.status); teile = []; hier = 0;
            for (const s = r.body.getReader(); ;) { const { done, value } = await s.read(); if (done) break; teile.push(value); hier += value.length; z.fertig += value.length; if (jetzt() - uhr > 120) { uhr = jetzt(); melde(); } } if (hier !== g) throw new Error('anders'); break;
          } catch (e) { z.fertig -= hier; if (ab.signal.aborted || mal > 1 || e.message === 'anders') throw e; await warte(600 * (mal + 1)); }
          await c.put(schl(d), new Response(new Blob(teile), { status: 200, headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'content-length': g } }));
        }
      }, viele = ios ? 3 : 4; try { await Promise.all(Array.from({ length: viele }, einer)); } catch (e) { ab.abort(); throw e; }
    } catch (e) { z.fehler = e.name === 'QuotaExceededError' ? 'Auf dem Gerät ist zu wenig Platz frei.' : e.message === 'anders' ? 'Es gibt eine neue Fassung. Lade die Seite neu und versuch es noch einmal.' : z.wollte ? '' : navigator.onLine ? 'Die Verbindung ist abgerissen. Das Geladene bleibt, du kannst weitermachen.' : 'Kein Netz. Das Geladene bleibt, du kannst später weitermachen.'; if (e.message === 'anders') { zuletzt = 0; pruefe(); } }
    laeuft = null; await lies(); stand.fehler = z.fehler && { n, t: z.fehler }; melde(); if (!z.fehler && !z.wollte && !still) U.toast(`„${PAKET[n][0]}“ geht jetzt auch ohne Netz.`); return !z.fehler;
  };
  const wirf = async n => { if (!await lies()) return; const c = await caches.open(stand.lager), o = stand.pakete[n], grund = new Set(stand.grund); await c.delete(marke(n)); for (const d of Object.keys(stand.liste)) if (d.startsWith(o) && !grund.has(d)) await c.delete(schl(d)); await lies(); melde(); };
  // Nach einer neuen Fassung kleine Änderungen von selbst nachholen, große nur anbieten
  const nachladen = async () => { await warte(9000); const c = navigator.connection; if (!navigator.onLine || c?.saveData || c?.type === 'cellular' || !await lies(true)) return; for (const n in stand.p) { const p = stand.p[n]; if (p.gewollt && !p.da && p.rest < 12e6) await lade(n, true); } };
  const unterwegs = () => { let ab; U.open('unterwegs', '#3b7fd0', b => {
    const w = el('div', 'ap-pak'), oben = el('p', 'quote', 'Einen Moment …'); b.append(oben, w); let da = null; ab = () => hoerer.delete(mal);
    const mal = () => {
      if (!da || !stand?.p) return; for (const n in stand.p) {
        const p = stand.p[n], z = da[n], an = laeuft?.n === n, [t, s] = PAKET[n]; z.el.dataset.st = an ? 'laedt' : p.da ? 'da' : 'fehlt'; const ant = an ? Math.min(100, Math.floor(laeuft.fertig / laeuft.gross * 100)) : p.da ? 100 : Math.floor((1 - p.rest / p.gross) * 100);
        z.b.textContent = t; z.s.textContent = an ? `${mb(laeuft.fertig)} von ${mb(laeuft.gross)}` : stand.fehler?.n === n ? stand.fehler.t : p.da ? `Liegt auf deinem Gerät, ${mb(p.gross)}.` : p.gewollt || ant > 4 ? `${s} Noch ${mb(p.rest)} von ${mb(p.gross)}.` : `${s} Braucht ${mb(p.gross)} Platz.`;
        z.m.hidden = !an && (p.da || ant < 5); z.i.style.transform = `scaleX(${ant / 100})`; z.m.setAttribute('aria-valuenow', ant); z.k.textContent = an ? 'Abbrechen' : p.da ? 'Entfernen' : ant > 4 ? 'Weiter laden' : 'Laden'; z.k.className = 'btn' + (an || p.da ? ' alt' : ''); z.k.disabled = !!laeuft && !an; z.k.setAttribute('aria-label', `${t}: ${z.k.textContent}`);
      }
    };
    hoerer.add(mal); lies(true).then(a => {
      if (!w.isConnected) return; if (!a) { oben.textContent = sw && !huelle ? eng ? 'Auf dem Gerät ist zu wenig Platz frei. Mach Platz und lade die Seite dann neu.' : 'Der Speicher wird gerade eingerichtet. Lade die Seite einmal neu, dann geht es.' : huelle ? 'In dieser App liegt schon alles auf deinem Gerät.' : 'Dieser Browser kann nichts auf dem Gerät behalten.'; if (sw && !huelle) b.append(btn('Neu laden', 'btn', () => { G.sofort(); location.reload(); })); return; }
      oben.textContent = 'Das Spiel selbst liegt schon auf deinem Gerät. Hol dir dazu, was du auch ohne Netz haben willst.'; da = {};
      for (const n in a.p) { const e = el('div', 'ap-p'), t = el('div'), m = el('div', 'ap-m2'), z = da[n] = { el: e, b: el('b'), s: el('p'), m, i: el('i'), k: btn('', 'btn', async () => { V.sfx.tap?.(); if (laeuft?.n === n) { laeuft.wollte = true; laeuft.ab.abort(); return; } if (stand.p[n].da) { if (!z.k.dataset.sicher) { z.k.dataset.sicher = 1; z.k.textContent = 'Wirklich entfernen'; setTimeout(() => { delete z.k.dataset.sicher; mal(); }, 4000); return; } delete z.k.dataset.sicher; return wirf(n); } if (!navigator.onLine) return U.toast('Dafür brauchst du kurz Netz.'); lade(n); }) }; m.setAttribute('role', 'progressbar'); m.setAttribute('aria-label', PAKET[n][0]); m.append(z.i); t.append(z.b, z.s); e.append(t, z.k, m); w.append(e); } mal();
      if (ios && !offen()) b.append(el('p', 'small', 'Safari räumt Seiten auf, die du länger nicht öffnest. Auf dem Home-Bildschirm bleibt alles liegen. Hol die Pakete deshalb erst dort.'));
    });
  }, { title: 'Für unterwegs', sub: 'Auch ohne Netz weiterspielen', leave: () => ab?.() }); };

  /* ---------- Ohne Netz ---------- */
  const macroDa = async () => navigator.onLine || !!(await lies())?.macroStartet && (stand.p.macro.da || M.macroLief === stand.liste['macro/index.html'][0]) || /* onLine irrt manchmal, darum einmal wirklich fragen */ fetch('macro/index.html', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(3000) }).then(r => r.ok, () => false), oeffnen = V.live?.oeffnen;
  // Das laufende Macro braucht beim ersten Mal Netz. Fehlt beides, gehen die Klickwege sofort in Bildern weiter statt nach langem Warten
  if (oeffnen) V.live.rat = 'Ohne Netz läuft Macro erst, wenn du es unter „Für unterwegs“ geladen hast.', V.live.oeffnen = async (...a) => { if (!V.live.fremd && sw?.controller && !await macroDa()) { if (a[4]) U.toast(V.live.rat); /* sonst sagt es die Bühne selbst */ return false; } const ok = await oeffnen(...a); if (ok && !V.live.fremd && sw?.controller) lies().then(s => { if (s) merke({ macroLief: s.liste['macro/index.html'][0] }); }); return ok; };
  addEventListener('offline', () => zeig({ id: 'netz', ic: 'pause', titel: 'Kein Netz', satz: 'Das Spiel läuft weiter. Bilder, die du noch nie gesehen hast, fehlen, bis du wieder Netz hast.', tun: [['Gut', 'btn']], dauer: 9000 }));

  /* ---------- Zurück: schließt erst, was offen ist. Android-Taste, Wischen vom Rand und Zurück im Browser ---------- */
  let gerade = 0, ruhe = 0;
  const nochWas = () => !!(karte || U.view || V.stage.open || document.querySelector('dialog[open]'));
  const schliesse = () => {
    if (karte) { karte.zu(); return true; } const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.open) d.close(); return true; }
    // Alle Ansichten schließen mit Escape. Ob dabei etwas zuging, sieht man daran, dass sich die Seite im selben Augenblick ändert
    const a = document.activeElement, host = V.sicht.host, wo = V.stage.open ? document.getElementById('stage') : U.view ? document.getElementById('sheet') : a && a !== body && a.isConnected ? a : host?.firstElementChild || host || body, b = new MutationObserver(() => { }), e = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }); b.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'open', 'data-lage', 'aria-expanded', 'inert'] });
    gerade = 1; wo.dispatchEvent(e); gerade = 0; const n = b.takeRecords().length; b.disconnect(); return n > 0 || e.defaultPrevented;
  };
  const zurueck = weiter => { if (titel()) return; if (schliesse()) { if (nochWas()) weiter(); return; } ruhe = jetzt() + 3000; U.toast(offen() && android ? 'Noch einmal zurück schließt das Spiel.' : 'Noch einmal zurück verlässt das Spiel.'); };
  if (android && window.CloseWatcher) { // Chrome auf Android meldet die Zurück-Taste selbst, ohne Einträge im Verlauf
    let w = null, esc = 0; addEventListener('keydown', e => { if (e.key === 'Escape' && !gerade) esc = jetzt(); }, true); const stelle = () => { if (w || titel() || jetzt() < ruhe) return; try { w = new CloseWatcher(); } catch (e) { return; } w.onclose = () => { w = null; if (jetzt() - esc > 120) zurueck(stelle); }; }; for (const n of ['pointerup', 'keyup']) addEventListener(n, () => setTimeout(stelle, 60), true);
  } else if (!huelle && (android || ios)) { // sonst ein Eintrag im Verlauf, den das Zurückwischen verbraucht
    let da = !!history.state?.kira; const stelle = () => { if (da || titel() || jetzt() < ruhe) return; try { history.pushState({ kira: 1 }, ''); da = true; } catch (e) { /* im Rahmen gesperrt */ } }; for (const n of ['pointerup', 'keyup']) addEventListener(n, () => setTimeout(stelle, 60), true); addEventListener('popstate', () => { if (!da || history.state?.kira) return; da = false; zurueck(stelle); });
  }
  if (huelle) window.Capacitor.Plugins?.App?.addListener?.('backButton', () => { if (jetzt() < ruhe || titel()) window.Capacitor.Plugins.App.exitApp?.(); else zurueck(() => { }); });

  /* ---------- Feinheiten fürs iPhone ---------- */
  if (ios) {
    // Safari vergrößert die Seite bei Feldern unter 16 px. Nur diese Felder bekommen 16 px, sonst ändert sich nichts
    const gross = e => { const t = e.target; if (t?.matches?.('input,textarea,select') && parseFloat(getComputedStyle(t).fontSize) < 16) t.style.fontSize = '16px'; }; for (const n of ['pointerdown', 'focusin']) addEventListener(n, gross, { capture: true, passive: true });
    // Tastatur: Android verkleinert die Seite von selbst (interactive-widget), hier machen wir dasselbe, damit das Feld nie darunter liegt
    const tasten = () => { const h = vv && Math.abs(vv.scale - 1) < .02 && tippt() ? Math.round(innerHeight - vv.height) : 0, an = h > 120; html.style.setProperty('--tast', an ? h + 'px' : '0px'); if (html.classList.contains('tast') !== an) { html.classList.toggle('tast', an); U.fit(); dispatchEvent(new Event('resize')); } if (an && (vv.offsetTop > 1 || scrollY)) scrollTo(0, 0); };
    vv?.addEventListener('resize', tasten); vv?.addEventListener('scroll', tasten); addEventListener('focusout', () => setTimeout(() => { tasten(); if (!tippt() && scrollY) scrollTo(0, 0); }, 80));
  }

  /* ---------- Bildschirm anlassen, solange du zusiehst ---------- */
  let wach = null, tipp = jetzt(), bittet = false; for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { tipp = jetzt(); }, { capture: true, passive: true });
  const wachen = async () => {
    const soll = M.wach !== 0 && !document.hidden && !titel() && jetzt() - tipp < 6e5 && (V.stage.open || V.sicht.def?.gruppe === 'ki' && V.arbeit.alle().some(l => l.phase !== 'fertig' && !l.pause)); // nach zehn Minuten ohne Tipp darf das Gerät schlafen
    if (!soll) { wach?.release().catch(() => { }); wach = null; return; } if (wach || bittet || !navigator.wakeLock) return; bittet = true; try { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } catch (e) { /* Stromsparen geht vor */ } bittet = false;
  };
  setInterval(wachen, 7000); document.addEventListener('visibilitychange', wachen);

  /* ---------- Farbe der Statusleiste wie das Spiel, Zahl am Zeichen, wenn eine Frage wartet ---------- */
  const probe = el('i'); probe.style.cssText = 'position:fixed;width:0;height:0;visibility:hidden;color:var(--page)'; body.append(probe); const farbe = () => { const c = getComputedStyle(probe).color; for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = c; };
  new MutationObserver(farbe).observe(html, { attributes: true, attributeFilter: ['data-theme', 'data-thema'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { document.querySelectorAll('meta[name=theme-color]'); farbe(); }); farbe();
  if (navigator.setAppBadge) document.addEventListener('visibilitychange', () => { if (!offen()) return; const n = document.hidden && S.intro ? V.arbeit.fragen().length : 0; (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => { }); });
  // Verknüpfung oder Link, während die App schon offen ist: Ansicht wechseln statt neu laden
  window.launchQueue?.setConsumer?.(p => { try { const id = p.targetURL && new URL(p.targetURL).searchParams.get('sicht'); if (id && V.sicht.kann(id) && id !== V.sicht.an) V.sicht.wechsle(id); } catch (e) { /* dann bleibt es, wie es ist */ } });

  /* ---------- Fester Platz: im Menü, im Blatt „Ansicht“ und klein auf der Startseite ---------- */
  const teile2 = new Set(), teileNeu = () => { for (const f of [...teile2]) f(); };
  const datum = () => { const d = fassung?.dataset.datum; return d ? new Date(d + 'T12:00').toLocaleDateString('de-AT', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
  const abschnitt = () => {
    const w = el('div', 'ap-teil'), mal = () => { if (w.war && !w.isConnected) return teile2.delete(mal); w.war = w.isConnected; const g = el('div', 'ap-kn'), k = (i, t, s, f) => { const b = btn('', 'kachel', () => { V.sfx.tap?.(); f(b); }), x = el('span'); x.append(el('b', '', t), el('small', '', s)); b.append(typeof i === 'string' && i.startsWith('M') ? zeichen(i) : U.ic(i), x); g.append(b); };
      if (reg?.waiting) k('spark', 'Neue Fassung', 'Jetzt wechseln', wechsle); if (kann() || ios && !offen() || vonHand()) k(DAZU, 'Als App', anfrage ? 'Installieren' : 'So geht es', installiere); if (sw && !huelle) k(HOLEN, 'Für unterwegs', 'Ohne Netz', unterwegs); k(TEILEN, 'Teilen', navigator.share ? 'Spiel weitergeben' : 'Link kopieren', teile);
      const q = el('a', 'kachel', '', zeichen('M8 7l-5 5 5 5m8-10l5 5-5 5'), el('span', '', '', el('b', '', 'Quelltext'), el('small', '', 'und Lizenzen'))); q.href = 'lizenzen.html'; g.append(q);
      const r = el('div', 'set'), l = el('span', '', 'Bildschirm anlassen beim Zuschauen'), s = btn('', 'sw', () => { const an = M.wach === 0; merke({ wach: an ? 1 : 0 }); s.setAttribute('aria-checked', an); wachen(); }); s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', M.wach !== 0); s.setAttribute('aria-label', l.textContent); r.append(l, s);
      w.replaceChildren(el('h3', '', 'App'), g, ...(navigator.wakeLock ? [r] : []), el('p', 'small', `${offen() ? 'KIRA läuft als App. ' : ''}${datum() ? `Fassung vom ${datum()}.` : ''}`)); }; teile2.add(mal); mal(); return w;
  };
  const auf = U.open; U.open = (name, farb, bauen, opt) => auf(name, farb, name !== 'menu' && name !== 'sicht' ? bauen : b => { bauen(b); const a = abschnitt(), h = name === 'menu' ? [...b.children].find(x => x.tagName === 'H3') : null; h ? h.before(a) : b.append(a); }, opt);
  const fuss = el('p', 'ap-fuss'), fussNeu = () => { const l = (t, f) => { const b = btn(t, '', f); fuss.append(b); }; fuss.replaceChildren(); if (kann() || vonHand()) l('Als App', installiere); if (sw && !huelle) l('Für unterwegs', unterwegs); const q = el('a', '', 'Quelltext und Lizenzen'); q.href = 'lizenzen.html'; fuss.append(q); }; teile2.add(fussNeu); fussNeu(); document.querySelector('#intro .card0')?.append(fuss);

  V.app = { get installiert() { return offen(); }, get kann() { return kann(); }, installiere, anleitung, unterwegs, teile, lade, lies, zurueck: () => zurueck(() => { }), schliesse, neueFassung, get laeuft() { return laeuft; }, get wach() { return !!wach; }, merk: M };
  // Erst wenn das Spiel steht, damit der Bestand dem ersten Bild nicht die Leitung wegnimmt
  const los = async () => { await V.sicht.bereit; await warte(600); (window.requestIdleCallback || (f => setTimeout(f, 1)))(anmelden, { timeout: 4000 }); }; if (document.readyState === 'complete') los(); else addEventListener('load', los, { once: true });
}
