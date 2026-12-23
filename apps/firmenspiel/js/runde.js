// Morgenrunde: Regeln für die täglichen Entscheidungen, ohne Oberfläche. Jede Bedienrichtung zeigt sie auf ihre Art.
{
  const S = V.S, G = V.G, vor = id => V.people[id].name.split(' ')[0];
  // Nur bei heiklen Karten zählt die sichere Antwort mehr. Sonst sind Ja und Nein gleich viel wert
  const gut = (e, was) => was === e.klug || e.risiko < 3, lohn = (e, was) => gut(e, was) ? 6 : 2;
  const R = V.runde = {
    // Die fünf Punkte des laufenden Tages. S.runde = { tag, los: { id: 'passt' | 'aendern' | 'weiter' } }
    get tag() { return Math.min(V.runden.length - 1, S.runde.tag); }, get liste() { return V.runden[R.tag]; }, get offen() { return R.liste.filter(e => !S.runde.los[e.id]); }, get fertig() { return !R.offen.length; },
    los: e => S.runde.los[e.id] || '', person: e => V.people[e.von], darfWeiter: e => !!e.an,
    // Was auf dem Knopf steht: die Handlung. was: 'passt' | 'aendern' | 'weiter'
    wort: (e, was) => was === 'weiter' ? `An ${vor(e.an)} geben` : was === 'passt' ? e.ja || 'Passt' : e.nein || 'So nicht',
    // Was danach dasteht: { kopf, satz }. Ein anderer Weg ist kein Fehler, darum steht dort nur, was für den Vorschlag spricht
    urteil(e, was) { const klug = was === e.klug; return { kopf: klug ? 'Gut entschieden' : e.risiko > 2 && was === 'passt' ? 'Das war heikel' : e.risiko < 2 && e.klug === 'passt' ? 'Auch gut' : 'Entschieden', satz: klug ? e.grund : `Für „${R.wort(e, e.klug)}“ spricht: ${e.grund}` }; },
    // Was wirklich hinausging, holt niemand zurück. Dann heißt der Knopf ehrlich „Noch einmal üben“
    zurueckWort: (e, was = R.los(e)) => e.raus && was === 'passt' ? 'Noch einmal üben' : 'Rückgängig',
    // Was das Ja einer KI erlaubt: { konto, satz, danach } oder null. Es gilt nur für diesen einen Punkt
    darf: e => e?.art === 'ki' && e.darf ? { konto: e.konto || '', satz: e.darf, danach: e.gilt || 'Erlaubt, nur dieses eine Mal.' } : null,
    // Entscheiden. Rückgabe: { klug, folge, grund, kopf, satz, punkte }
    entscheide(e, was) {
      if (S.runde.los[e.id]) return null; const klug = was === e.klug, punkte = lohn(e, was); S.runde.los[e.id] = was; S.stat[gut(e, was) ? 'yes' : 'wrong']++; G.earn(punkte); G.log(`${e.titel} (${R.wort(e, was)})`);
      if (R.fertig) { S.runde.fertig = (S.runde.fertig || 0) + 1; G.earn(10); } G.schritt(); G.emit('entschieden', e, was, klug); return { klug, punkte, grund: e.grund, ...R.urteil(e, was), folge: e[was] || '', fertig: R.fertig };
    },
    zurueck(e) { const was = S.runde.los[e.id]; if (!was) return; const minus = lohn(e, was) + (R.fertig ? 10 : 0); S.punkte = Math.max(0, S.punkte - minus); if (R.fertig) S.runde.fertig = Math.max(0, S.runde.fertig - 1); const k = gut(e, was) ? 'yes' : 'wrong'; S.stat[k] = Math.max(0, S.stat[k] - 1); delete S.runde.los[e.id]; G.schritt(); G.emit('punkte', -minus); G.emit('entschieden', e, '', false); },
    // Nächster Tag, wenn der Auftrag dieses Tages erledigt ist. Nach Freitag beginnt eine neue Woche.
    naechsterTag() { S.runde = { ...S.runde, tag: (R.tag + 1) % V.runden.length, los: {} }; G.schritt(); G.emit('entschieden', null, '', false); },
    // Zahlen für den Kopf: wie viele klug entschieden wurden
    klug: () => R.liste.filter(e => S.runde.los[e.id] === e.klug).length,
  };
}
