// Bedienrichtungen: dieselbe Firma, dieselben Aufträge, dasselbe Macro, aber ganz verschieden bedient.
// Die Auswahl dazu steht in js/wahl.js. Jede Richtung liegt in js/sicht/<id>.js und css/sicht/<id>.css und meldet sich mit V.sicht.reg({...}) an. Regeln dazu stehen in ENGINE.md.
{
  const $ = id => document.getElementById(id), S = V.S, G = V.G, U = V.ui, el = V.el, body = document.body, defs = {}, folge = [], holt = {};
  let an = '', reihe = Promise.resolve(), host = $('sicht'), alt = 0;
  const klein = () => Math.min(innerWidth, innerHeight) < 600, gl = (() => { let r; return () => r ??= (() => { try { const c = document.createElement('canvas'); return !!(window.THREE && c.getContext('webgl2')); } catch (e) { return false; } })(); })();

  // Farbwelten für alle Ansichten. '' ist das Aussehen von Macro, Werte in css/arbeit.css
  const TH = [['', 'Macro', ['#f5f5f5', '#0d0d0d', '#5fa3e6']], ['warm', 'Warm', ['#f7efe4', '#2a1d10', '#ffae00']], ['garten', 'Garten', ['#eef4ec', '#17613b', '#8fdcab']], ['nacht', 'Nacht', ['#0a1020', '#25345a', '#ffae00']]];
  // Schriftgröße für das ganze Spiel. Die Stufen stehen in css/style.css (--lupe), Macro im Bildschirm bleibt, wie es ist
  const GR = [['', 'Normal'], ['gross', 'Größer'], ['riesig', 'Sehr groß']];
  V.schrift = {
    stufen: GR, anwenden() { const s = S.set.schrift; if (GR.some(g => g[0] === s) && s) document.documentElement.dataset.schrift = s; else delete document.documentElement.dataset.schrift; },
    setze(s) { S.set.schrift = GR.some(g => g[0] === s) ? s : ''; V.G.save(); this.anwenden(); dispatchEvent(new Event('resize')); },
    um(n) { const i = Math.max(0, Math.min(2, GR.findIndex(g => g[0] === (S.set.schrift || '')) + n)); this.setze(GR[i][0]); return GR[i][1]; },
    wahl() { const w = el('div', 'thwahl grwahl'); w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', 'Schriftgröße'); GR.forEach(([id, n], i) => { const b = el('button', 'thk'), a = el('i', '', 'Aa'); b.type = 'button'; b.id = 'schrift-' + (id || 'normal'); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', (S.set.schrift || '') === id); a.style.fontSize = [20, 25, 30][i] + 'px'; b.append(a, el('span', '', n)); b.onclick = () => { V.sfx.tap(); V.schrift.setze(id); for (const x of w.children) x.setAttribute('aria-checked', x === b); }; w.append(b); }); return w; }
  };

  V.thema = {
    alle: TH, setze(id, still) { S.set.thema = TH.some(t => t[0] === id) ? id : ''; if (S.set.thema) document.documentElement.dataset.thema = S.set.thema; else delete document.documentElement.dataset.thema; if (!still) G.save(); },
    wahl() { const w = el('div', 'thwahl'); w.setAttribute('role', 'radiogroup'); w.setAttribute('aria-label', 'Farben'); for (const [id, n, f] of TH) { const b = el('button', 'thk'), i = el('i'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', S.set.thema === id); for (const c of f) { const x = el('b'); x.style.background = c; i.append(x); } b.append(i, el('span', '', n)); b.onclick = () => { V.sfx.tap(); V.thema.setze(id); for (const x of w.children) x.setAttribute('aria-checked', x === b); }; w.append(b); } return w; },
  };

  const R = V.sicht = {
    get an() { return an; }, get def() { return defs[an] || null; }, get host() { return host; }, get bereit() { return reihe; }, alle: () => folge.map(id => defs[id]), kann: id => !!defs[id] && (!defs[id].welt || gl()),
    /* def: { id, name, satz (wofür), bild (img/sicht/…webp), welt: false | 'luft' | 'haus',
              start(host), stopp(), neu(), tick(d), anfang(), zeige(haus) } – alles außer id, name, satz und start darf fehlen */
    reg(def) { const da = defs[def.id]; defs[def.id] = def; if (!da) folge.push(def.id); },
    // Im fertigen Paket kennt die Seite anfangs nur die Angaben einer Ansicht. Ihr Programm kommt erst, wenn man sie öffnet (tools/packen.py)
    vormerken(l) { for (const d of l) if (!defs[d.id]) { defs[d.id] = { ...d, holen: true }; folge.push(d.id); } },
    hole(id) {
      const d = defs[id]; if (!d?.holen) return Promise.resolve(!!d);
      return holt[id] ||= new Promise(ja => { const s = document.createElement('script'); s.src = d.datei; s.onload = () => ja(!defs[id].holen); s.onerror = () => ja(false); document.head.append(s); }).then(ok => { if (!ok) delete holt[id]; return ok; });
    },
    empfohlen() { const w = ['zuschauen', 'tag', 'bruecke', 'luft']; return w.find(R.kann) || folge.find(R.kann) || folge[0]; },
    wahl() { const p = new URLSearchParams(location.search).get('sicht'); return R.kann(p) ? p : R.kann(S.set.sicht) ? S.set.sicht : R.empfohlen(); },
    // Umschalten ohne Neuladen. Der Spielstand bleibt, nur die Oberfläche wechselt.
    // Alles, was die Oberfläche oder die Welt umbaut, läuft nacheinander. So gewinnt immer der letzte Klick
    nacheinander(f) { return reihe = reihe.then(f).catch(e => { console.error(e); return false; }); },
    // von: das angetippte Bild. Darüber liegt die Tür (js/gefuehl.js). Die Zusage hängt nie an ihr, sie gibt der Tür nur zwei Bilder Vorsprung
    wechsle(id, still, von) {
      let tor = null; if (R.kann(id)) try { tor = V.tor?.auf(id, von, still); } catch (e) { console.error(e); }
      const p = R.nacheinander(async () => { if (tor) await tor.vorsprung; return R.tausche(id, still); }); tor?.wenn(p); return p;
    },
    // Hinweise und Alarme bleiben still, wo man zuschaut oder die Ansicht es wünscht
    get ruhig() { const d = defs[an], r = d?.ruhig; return !!d?.gruppe && d.gruppe !== 'welt' || !!(typeof r === 'function' ? r() : r); },
    async tausche(id, still) {
      if (!R.kann(id)) return false; if (id === an) return true;
      if (!await R.hole(id)) { const r = an || id === 'luft' ? false : await R.tausche('luft', still); U.toast('Diese Welt lädt gerade nicht. Prüf die Verbindung und versuch es noch einmal.'); return r; }
      const d = defs[id], vorher = defs[an];
      try {
        V.stage?.close(); U.close(); if (V.flug?.an) V.flug.schalte(false, true); if (vorher) { try { vorher.stopp?.(); } catch (e) { console.error(e); } } host.replaceChildren(); $('toasts')?.replaceChildren(); /* Hinweise der alten Welt gelten hier nicht mehr */ host.hidden = !!d.welt && !d.host; an = id; S.set.sicht = id; body.dataset.sicht = id; body.dataset.welt = d.welt || ''; body.classList.add('wechselt'); G.save();
        if (d.welt) { if (!await V.game.weltAuf(d.welt)) { an = ''; const n = ['bruecke', 'tag'].find(x => defs[x]); if (n) { const r = await R.tausche(n, still); U.toast('Dein Gerät zeigt gerade kein 3D. Hier geht dasselbe ohne.'); return r; } return false; } } else V.game.weltZu();
        d.start?.(host); $('b-sicht')?.setAttribute('aria-label', `Welten. Du bist in: ${d.name}`); U.fit(); U.hud();
      } catch (e) { console.error(e); } finally { body.classList.remove('wechselt'); }
      if (!still && new URLSearchParams(location.search).has('sicht')) try { const u = new URL(location.href); u.searchParams.delete('sicht'); history.replaceState(null, '', u); } catch (e) { /* im Rahmen nicht erlaubt */ }
      return true;
    },
    // dieselbe Ansicht noch einmal von vorn aufbauen, etwa nach einem Wechsel der Firma
    frisch() { const d = defs[an]; if (!d) return; try { d.stopp?.(); } catch (e) { console.error(e); } host.replaceChildren(); d.start?.(host); U.fit(); U.hud(); },
    neu() { defs[an]?.neu?.(); }, tick(d) { defs[an]?.tick?.(d); },
    zeit(t) { if (alt && t - alt < 30 && !defs[an]?.tick) return 0; const d = Math.min(.05, Math.max(0, (t - (alt || t)) / 1000)); alt = t; return d || .001; },
  };
  // Ohne diesen Zuhörer zeigt Safari auf dem iPhone beim Drücken keinen Druckzustand (:active)
  document.addEventListener('touchstart', () => {}, { passive: true });
  // „Firma von oben“ ist die Welt selbst (js/world.js), sie braucht keine eigene Oberfläche
  $('b-sicht').onclick = () => { V.sfx.start(); U.view === 'sicht' ? U.close() : R.blatt(); };
  R.reg({ id: 'luft', name: 'Firma von oben', satz: 'Flieg durch deine Firma über den Wolken.', bild: 'img/sicht/luft.webp', welt: 'luft' });
}
