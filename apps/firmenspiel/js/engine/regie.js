// Regie der ersten 90 Sekunden als Daten, dazu Federn für Kamera und Oberfläche. Ohne DOM und ohne Three, in Node geprüft (wirkung-regie-pruefung.js).
// Einbau: V.Regie.play(V.Regie.START, haken); im frame(d): V.Regie.tick(d); nach einer Handlung der Person: V.Regie.done('tobias').
window.V ||= {};
{
  // Feder in geschlossener Form, bei jeder Bildrate gleich. dur = gefühlte Dauer in s, bounce 0 = ruhig, .15 = lebendig, nie über .3.
  // Neues Ziel mitten in der Bewegung ist erlaubt: das Tempo o.v bleibt erhalten, nichts ruckt.
  V.feder = (o, ziel, dt, dur = .5, bounce = 0) => {
    const w = 2 * Math.PI / dur, z = 1 - bounce, x = o.x - ziel, v = o.v || 0;
    if (z >= .999) { const e = Math.exp(-w * dt), c = v + w * x; o.x = ziel + (x + c * dt) * e; o.v = (v - c * w * dt) * e; }
    else { const a = z * w, d = w * Math.sqrt(1 - z * z), e = Math.exp(-a * dt), c = Math.cos(d * dt), s = Math.sin(d * dt); o.x = ziel + e * (x * c + (v + a * x) / d * s); o.v = e * (v * c - (v * a + w * w * x) / d * s); }
    return o.x;
  };
  // Schritt: { s: Sekunden bis zum nächsten, cam, say: [Person, Text], snd, act, need: Handlung der Person, hint: Hilfen nach Sekunden, auto: nach so vielen Sekunden geht es von selbst weiter }
  const START = [
    { id: 'anflug',    s: 3.2, cam: ['anflug', 6], snd: ['whoosh', { d: 5 }], act: ['displays'] },                       // drei Displays gehen nacheinander an
    { id: 'gruss',     s: 3.4, say: ['clara', 'Guten Morgen! Ab heute leitest du den Laden.'] },
    { id: 'lage',      s: 3.6, cam: ['reihe', 1.4], say: ['clara', 'Drei Abteilungen arbeiten schon digital. Der Rest liebt Papier.'], act: ['blick', 'uhr'] },
    { id: 'ruf',       s: .4,  cam: ['tobias', 1.2], snd: ['call'], act: ['winken', 'tobias'], say: ['clara', 'Tobias winkt. Geh ruhig hin.'] },
    { id: 'tipp',      need: 'tobias', hint: { 4: 'puls', 9: 'hand' }, auto: 14 },                                         // erste eigene Handlung, spätestens bei Sekunde 12
    { id: 'weg',       s: 2.6, cam: ['folgen', 1], act: ['laufen', 'tobias'] },
    { id: 'bitte',     s: 2.8, cam: ['gespraech', 1], say: ['tobias', 'Theresa Aigner wartet auf Antwort. Der Entwurf liegt schon da.'], snd: ['open'], act: ['display', 'post'] },
    { id: 'handgriff', need: 'mail', hint: { 5: 'puls', 10: 'hand' }, auto: 0, uhr: true },                               // echte Oberfläche: Klickweg post-mail-drafts-ai, drei Klicks und ein Satz. Die Zeit läuft mit
    { id: 'jubel',     s: 3.4, snd: ['win', 3], act: ['jubel', 'post'], say: ['tobias', '{sek} Sekunden. Sonst suche ich so lange nur den Ordner.'] },
    { id: 'papier',    s: 3.2, cam: ['uhr', 1.6], say: ['miriam', 'Und wir? Bei uns wohnen die Urlaubszettel im Karton.'] },
    { id: 'umstellen', need: 'uhr', hint: { 4: 'puls', 9: 'hand' }, auto: 0 },                                            // ein Knopf, die erste Umstellung ist geschenkt
    { id: 'wandel',    s: 2.4, cam: ['naeher', 1.9], snd: ['build', 3], act: ['bauen', 'uhr'] },
    { id: 'freude',    s: 2.6, act: ['jubel', 'uhr'], say: ['miriam', 'Ich sehe den Boden. Der ist ja aus Holz!'] },
    { id: 'ueberblick', s: 3.2, cam: ['ueberblick', 2.4], snd: ['spark'], act: ['licht', 'uhr'], say: ['kira', 'Vier laufen, neun warten. Ich bin KIRA, dein KI-Server.'] },
    { id: 'frage',     s: 1,   say: ['kira', 'Was kostet dich gerade am meisten Zeit?'], act: ['mikro'] },                 // Mikrofon und drei Antworten zum Antippen. Ab hier frei
  ];
  let L = null, i = 0, t = 0, H = {}, shown = null, clock = 0, sek = 0, hold = 0;
  const enter = () => { const c = L[i]; t = 0; shown = new Set(); H.step?.(c.id, i / L.length); if (c.cam) H.cam?.(...c.cam); if (c.snd) H.snd?.(...c.snd); if (c.act) H.act?.(...c.act); hold = c.s || 0;
    if (c.say) { const x = c.say[1].replace('{sek}', String(Math.max(1, Math.round(sek)))), n = H.say?.(c.say[0], x); hold = Math.max(hold, typeof n === 'number' ? n + .25 : x.length / 16); } // say darf die Sprechdauer zurückgeben, sonst gilt Lesezeit: 16 Zeichen je Sekunde
    if (c.uhr) clock = 0; if (c.need) H.need?.(c.need); };
  const next = () => { if (L[i].uhr) sek = clock; if (++i >= L.length) { L = null; H.end?.(false); } else enter(); };
  V.Regie = {
    START, get on() { return !!L; }, get step() { return L ? L[i].id : null; },
    play(list, hooks) { L = list; H = hooks || {}; i = 0; sek = 0; enter(); },
    tick(d) { if (!L) return; d = Math.min(d, .1); const c = L[i]; t += d; if (c.uhr) clock += d; if (!c.need) { if (t >= hold) next(); return; } for (const k in c.hint || {}) if (t >= +k && !shown.has(k)) { shown.add(k); H.hint?.(c.need, c.hint[k]); } if (c.auto && t >= c.auto) { H.auto?.(c.need); next(); } },
    done(name) { // wer schneller ist als die Regie, wird nicht aufgehalten: das Gerede bis zur Handlung fällt weg, was in der Welt passieren muss, passiert trotzdem
      if (!L) return; let j = i; while (j < L.length && !L[j].need) j++; if (j >= L.length || L[j].need !== name) return; while (++i <= j) if (L[i].act) H.act?.(...L[i].act); i = j; if (L[i].uhr && !clock) clock = 1; next(); },
    skip() { if (!L) return; L = null; H.end?.(true); },
  };
}
