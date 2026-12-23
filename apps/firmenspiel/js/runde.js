// Morgenrunde: Regeln für die täglichen Entscheidungen, ohne Oberfläche. Jede Bedienrichtung zeigt sie auf ihre Art.
{
  const S = V.S, G = V.G;
  const R = V.runde = {
    // Die fünf Punkte des laufenden Tages. S.runde = { tag, los: { id: 'passt' | 'aendern' | 'weiter' } }
    get tag() { return Math.min(V.runden.length - 1, S.runde.tag); }, get liste() { return V.runden[R.tag]; }, get offen() { return R.liste.filter(e => !S.runde.los[e.id]); }, get fertig() { return !R.offen.length; },
    los: e => S.runde.los[e.id] || '', person: e => V.people[e.von], darfWeiter: e => !!e.an,
    // Entscheiden. Rückgabe: { klug, folge, grund, punkte }
    entscheide(e, was) {
      if (S.runde.los[e.id]) return null; const klug = was === e.klug, punkte = klug ? 6 : 2; S.runde.los[e.id] = was; S.stat[klug ? 'yes' : 'wrong']++; G.earn(punkte); G.log(`${e.titel} (${{ passt: 'passt', aendern: 'geändert', weiter: 'weitergegeben' }[was]})`);
      if (R.fertig) { S.runde.fertig = (S.runde.fertig || 0) + 1; G.earn(10); } G.schritt(); G.emit('entschieden', e, was, klug); return { klug, punkte, grund: e.grund, folge: e[was] || '', fertig: R.fertig };
    },
    zurueck(e) { const was = S.runde.los[e.id]; if (!was) return; const klug = was === e.klug, minus = (klug ? 6 : 2) + (R.fertig ? 10 : 0); S.punkte = Math.max(0, S.punkte - minus); if (R.fertig) S.runde.fertig = Math.max(0, S.runde.fertig - 1); const k = klug ? 'yes' : 'wrong'; S.stat[k] = Math.max(0, S.stat[k] - 1); delete S.runde.los[e.id]; G.schritt(); G.emit('punkte', -minus); G.emit('entschieden', e, '', false); },
    // Nächster Tag, wenn der Auftrag dieses Tages erledigt ist. Nach Freitag beginnt eine neue Woche.
    naechsterTag() { S.runde = { ...S.runde, tag: (R.tag + 1) % V.runden.length, los: {} }; G.schritt(); G.emit('entschieden', null, '', false); },
    // Zahlen für den Kopf: wie viele klug entschieden wurden
    klug: () => R.liste.filter(e => S.runde.los[e.id] === e.klug).length,
  };
}
