// Firmen: dieselbe Engine, andere Firma. data/firma.js und data/runde.js sind die Grundfirma. Jede weitere Firma beschreibt in
// firmen/<id>.js nur, was bei ihr anders ist. Umschalten geht ohne Neuladen, jede Firma hat ihren eigenen Spielstand.
{
  const klon = x => JSON.parse(JSON.stringify(x)), grund = { houses: klon(V.houses), people: klon(V.people), kapitel: klon(V.kapitel), runden: klon(V.runden), reihe: [...V.reihe] }, liste = [{ id: 'start', name: 'Handelsfirma', satz: 'Verkauf, Service und Technik unter einem Dach. Der einfachste Einstieg.' }], WAHL = 'chefsache-firma';
  const F = V.firmen = {
    an: 'start', alle: () => liste, get jetzt() { return liste.find(f => f.id === F.an); }, schluessel: k => F.an === 'start' ? k : `${k}-${F.an}`,
    /* def: { id, name, satz,                                     Name und ein Satz für die Auswahl
              gruss: ['…', '…', '…'],                             drei Sätze von Clara zum Einstieg
              bereiche: { werk: { name, kurz, sub, color, greet, frueher, jetzt } },
              leute: { lukas: { name, role, art, look } },         Namen nur ändern, wenn auch die Daten in Macro dazu passen
              kapitel: { kunde: { titel, satz, sub, sagt: ['…', null, …] } },
              entscheidungen: [[…], …],                            je Tag, ersetzt die ersten Punkte der Morgenrunde
              reihe: ['post', …] }                                 Reihenfolge der Bereiche in der Leiste */
    neu(def) { liste.push(def); },
    // Grundfirma wiederherstellen und die Unterschiede darüberlegen. Die Objekte bleiben dieselben, damit alle, die sie halten, den neuen Stand sehen
    anwenden(id) {
      const f = liste.find(x => x.id === id) || liste[0]; F.an = f.id;
      for (const h of V.houses) { for (const k in h) if (!(k in grund.houses.find(g => g.id === h.id))) delete h[k]; Object.assign(h, klon(grund.houses.find(g => g.id === h.id)), f.bereiche?.[h.id]); }
      for (const p in grund.people) { const o = grund.people[p], n = f.leute?.[p] || {}; Object.assign(V.people[p], klon(o), n); if (o.look) V.people[p].look = { ...o.look, ...n.look }; }
      V.kapitel = klon(grund.kapitel); for (const k of V.kapitel) { const n = f.kapitel?.[k.id]; if (!n) continue; const { sagt, ...rest } = n; Object.assign(k, rest); (sagt || []).forEach((t, i) => { if (t && k.schritte[i]) k.schritte[i].sagt = t; }); }
      V.runden = klon(grund.runden); (f.entscheidungen || []).forEach((l, tag) => l.forEach((e, i) => { if (V.runden[tag]) V.runden[tag][i] = klon(e); })); V.reihe.splice(0, V.reihe.length, ...(f.reihe || grund.reihe)); return f;
    },
    // Beim Laden der Seite: gewählte Firma, sonst die aus der Adresse (?firma=…)
    start() { let id = new URLSearchParams(location.search).get('firma'); try { id ||= localStorage.getItem(WAHL); } catch (e) { /* dann die Grundfirma */ } F.anwenden(id || 'start'); },
    wechsle: id => V.sicht.nacheinander(() => F.tausche(id)),
    async tausche(id) {
      if (id === F.an || !liste.some(f => f.id === id)) return; V.weg.fest = false; V.stage.close(); V.G.sofort(); F.anwenden(id); try { localStorage.setItem(WAHL, id); } catch (e) { /* gilt dann nur bis zum Schließen */ } const neu = V.G.neueFirma(), g = F.jetzt.gruss; await V.game.firmaNeu(); V.ui.toast(neu && g ? `${g[1]} ${g[2]}` : F.jetzt.satz, F.jetzt.name);
      if (new URLSearchParams(location.search).has('firma')) try { const u = new URL(location.href); u.searchParams.delete('firma'); history.replaceState(null, '', u); } catch (e) { /* im Rahmen nicht erlaubt */ }
    },
    blatt() {
      const U = V.ui, el = V.el; U.open('firma', '#3b7fd0', b => {
        const l = el('div', 'list'); for (const f of liste) { const x = U.btn('', 'ag', () => { V.sfx.tap(); U.close(); F.wechsle(f.id); }), h = el('span', 'hi'), t = el('span'); h.style.setProperty('--c', f.farbe || '#3b7fd0'); h.append(U.ic(f.zeichen || 'home')); t.append(el('b', '', f.name), el('span', 's', f.satz)); x.append(h, t, el('span', 'small', f.id === F.an ? 'Hier bist du' : '')); if (f.id === F.an) x.setAttribute('aria-current', 'true'); l.append(x); }
        b.append(el('p', 'quote', 'Dasselbe Macro passt zu ganz verschiedenen Firmen. Jede hat ihren eigenen Spielstand.'), l);
      }, { title: 'Welche Firma?', sub: `Gerade: ${F.jetzt.name}` });
    },
  };
}
