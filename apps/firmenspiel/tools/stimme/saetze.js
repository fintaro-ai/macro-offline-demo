// Sammelt alle festen Sätze, die der Code an die Stimme gibt: node tools/stimme/saetze.js [Ziel.json]
// Ergebnis: [{ k: Schlüssel, p: Person, t: Text, g: Gruppe, h: Paket }], das Wichtigste zuerst (Gruppen k, a, r, s, b, c, t, d, x). Jeder Satz kommt je Person nur einmal vor.
// Der Schlüssel kommt aus js/voice.js selbst (V.voice.schluessel), damit er im Spiel sicher trifft.
const fs = require('fs'), path = require('path'), vm = require('vm'), R = path.join(__dirname, '..', '..'), lies = f => fs.readFileSync(path.join(R, f), 'utf8');

// Daten in derselben Reihenfolge laden wie die Seite, dazu die Regeln ohne Oberfläche
const nichts = () => { }, w = { V: {}, console, URLSearchParams, setTimeout: nichts, clearTimeout: nichts, location: { search: '' }, localStorage: { getItem: () => null, setItem: nichts }, addEventListener: nichts, matchMedia: () => ({ matches: false, addEventListener: nichts }), navigator: {}, performance };
w.window = w.globalThis = w; w.document = { addEventListener: nichts, createElement: () => ({ style: {}, append: nichts }), getElementById: () => null, documentElement: { dataset: {} } }; vm.createContext(w);
const quellen = [...lies('index.html').matchAll(/<script src="((?:data|firmen)\/[^"]+\.js|js\/(?:firmen|state|voice)\.js)"/g)].map(m => m[1]).filter(f => f !== 'data/stimme.js');
for (const f of quellen) try { vm.runInContext(lies(f), w, { filename: f }); } catch (e) { if (/^data|^firmen|firmen\.js|voice\.js/.test(f)) throw e; console.error(`Hinweis: ${f} nur teilweise geladen (${e.message})`); }
const V = w.V, liste = [], da = new Set(), koepfe = () => [...new Set(V.houses.map(h => h.head))], haus = p => V.houses.find(h => h.head === p)?.id || (p === 'kira' ? 'server' : 'empfang');

const rein = (g, h, p, t) => { if (!t || !t.trim() || !V.people[p] && !V.kollegen?.some(k => k.id === p)) return; const k = V.voice.schluessel(p, t); if (da.has(k)) return; da.add(k); liste.push({ k, p, t: V.voice.rein(t), g, h }); };
// Sätze, die fest im Programm stehen. Steht einer nicht mehr so in js/, meldet das Skript ihn, statt still etwas Falsches zu vertonen
const code = fs.readdirSync(path.join(R, 'js'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => lies('js/' + f)).join('\n'), alt = new Set();
const fest = (g, wer, texte, wo) => { for (const t of texte) { if (!t.split(/(?<=[.!?…]) /).every(s => code.includes(s))) { alt.add(t); continue; } for (const p of wer) rein(g, wo || haus(p), p, t); } };

const K = koepfe(), ALLE = [...K, 'clara', 'kira'], jeFirma = f => { for (const x of V.firmen.alle()) { V.firmen.anwenden(x.id); f(x); } V.firmen.anwenden('start'); };

// k) Die KI-Kollegen: was sie bei der Arbeit sagen, was sie fragen, und die festen Sätze der Ansichten rund um sie
const KI = (V.kollegen || []).map(k => k.id), AUF = V.auftraege || [], nk = id => V.kollegen.find(k => k.id === id).name, inK = (g, p, t) => rein(g, 'kollegen', p, t);
for (const k of V.kollegen || []) inK('k', k.id, k.satz);
for (const a of AUF) for (const t of [...a.ich, a.frag?.text, a.frag?.gleich, ...(a.frag?.statt || []).map(s => s.satz), a.ergebnis, a.nein]) inK('k', a.wer, t);
fest('k', KI, ['Ich bin fast fertig.', 'Danke. Ich erledige das.', 'Gut, so machen wir es.', 'Soll ich es machen? Tipp bitte auf eine der beiden Antworten.', 'Ich warte. Es geht nichts hinaus.', 'Mache ich danach. Zuerst brauche ich deine Antwort.', 'Das weiß ich nicht. Ich warte noch auf deine Antwort.']);
fest('k', KI, ['Ich habe gerade Zeit für dich.', 'Ich brauche dein Ja.', 'Ich höre zu.', 'Mache ich.', 'Das ist etwas für mich.', 'Danke. Ich erledige das.', 'Gut, dann nicht.', 'Gut, ich höre auf.', 'Ich warte auf dich.', 'Ich warte. Sag mir, wenn es weitergehen soll.', 'Danke, ich mache weiter.', 'Gerade ist nichts zu tun. Gib mir gern etwas.', 'Das habe ich noch nicht gelernt. Diese Dinge kann ich dir sofort abnehmen:', 'Das habe ich noch nicht gelernt.', 'Abgebrochen. Ich lasse alles, wie es ist.', 'Ich habe an dieser Stelle aufgehört.', 'Danke, das hast du selbst erledigt.', 'Ich lege auf. Tipp einfach wieder, wenn du etwas brauchst.', 'Hier siehst du meinen Bildschirm. Tipp auf Reden, dann sprechen wir, während ich arbeite.'], 'kollegen');
fest('k', ['nova'], ['Das ist dein Haus. In jedem Zimmer kannst du deinen KI-Kollegen zuschauen. Sag unten einfach, was erledigt werden soll.', 'Das ist deine Tafel. Jeder Zettel ist ein Auftrag. Häng einen auf, und eine Biene holt ihn ab.', 'Das ist das Gedächtnis deiner Firma. Frag etwas, und ich zeige dir, woher die Antwort kommt.', 'Hier siehst du deine KI-Kollegen bei der Arbeit. Sag einfach, was du brauchst.', 'Sag mir in einem Satz, was erledigt werden soll. Ich finde den Richtigen dafür.', 'Guten Tag, wir sind schon bei der Arbeit. Tipp auf das Mikrofon und sag, was du brauchst.', 'Schön, dass du da bist. Wir sind schon bei der Arbeit.', 'Dazu steht nichts im Gedächtnis.', 'Das übernehme ich selbst.', 'Gerade ist alles erledigt.', 'Das war die Runde. Gerade braucht niemand etwas von dir.', 'Das war die Runde.'], 'kollegen');
for (const id of KI) { if (id !== 'nova') inK('k', 'nova', `Das übernimmt ${nk(id)}.`); inK('k', 'nova', `${nk(id)} wartet auf dich.`); for (const x of KI) if (x !== id) inK('k', id, `Das kann ${nk(x)} am besten. Ich habe es weitergegeben.`); }
// Antworten aus dem Gedächtnis (js/sicht/wissen.js)
for (const m of (/FRAGEN = \[([\s\S]*?)\n  \];/.exec(lies('js/sicht/wissen.js'))?.[1] || '').matchAll(/(?:\ba: |neu: \['\w+', )'([^']+)'/g)) inK('k', 'nova', m[1]);
// t) Sätze mit dem Namen eines Auftrags darin
for (const a of AUF) { const t = `„${a.titel}“`; for (const x of [`Ich sitze an ${t}.`, `Ich bin fertig mit ${t}.`, `Fertig mit ${t}.`, `Ich habe bei ${t} angehalten.`, `Bei ${t} machst du gerade selbst weiter.`, `Mache ich gleich danach. Vorher bin ich noch an ${t}.`, ...a.ich.map((_, i) => `Ich sitze an ${t}, Schritt ${i + 1} von ${a.ich.length}.`)]) inK('t', a.wer, x); }

// a) Einstieg und Auftrag, Begrüßungen, feste Sätze aus talk.js, stage.js, alarm.js
fest('a', ['clara'], ['Guten Morgen, ich bin Clara vom Empfang.', 'Das ist deine Firma. Jede Abteilung ist ein Bereich von Macro.', 'Gerade kommt ein Auftrag herein. Geh mit ihm durch die Firma!', 'Gerade kommt ein Auftrag herein. Geh mit ihm durch die Firma, dann siehst du, wie alles zusammenhängt.', 'Da bist du ja wieder.', 'Dein Auftrag wartet noch.', 'Zu wem soll ich dich bringen?'], 'start');
jeFirma(f => (f.gruss || []).forEach(t => rein('a', 'start', 'clara', t)));
jeFirma(() => { for (const p of K) rein('a', haus(p), p, `Ich bin ${V.people[p].name.split(' ')[0]}.`); for (const k of V.kapitel || [{ schritte: V.auftrag }]) for (const s of k.schritte) rein('a', s.haus, V.houses.find(h => h.id === s.haus).head, s.sagt); });
jeFirma(() => V.houses.forEach(h => rein('a', h.id, h.head, h.greet)));
fest('a', K, ['Was willst du sehen?', 'Hallo.', 'Schön, dass du vorbeischaust.', 'Komm rein.']);
fest('a', ['kira'], ['Hallo, ich bin KIRA, der KI-Server in deinem Haus.', 'Frag mich, was deine Firma kann, oder zu wem du mit einem Anliegen gehen sollst.', 'Ja?', 'Guten Morgen zusammen. Bitte der Reihe nach, jeder einen Satz.', 'Ich frage in die Runde.']);
for (const x of V.kira) rein('a', 'server', 'kira', x[1]);
fest('a', ALLE, ['Moment, ich überlege kurz.', 'Gute Frage. Einen Augenblick.', 'Warte, das hab ich gleich.', 'Kurz nachdenken.', 'Schau schon mal auf den Bildschirm.', 'Ich zeig es dir gleich dazu.', 'Hier, das passt dazu.']);
fest('a', K, ['Knapp daneben.']);

// b) Bitte und Ergebnis jeder Funktion. Das Ergebnis wird nur gesprochen, wenn es keinen Klickweg gibt
for (const f of V.fns) rein('b', f.house, V.houses.find(h => h.id === f.house).head, f.order);
for (const f of V.fns) if (!V.tours[f.id]) rein('b', f.house, V.houses.find(h => h.id === f.house).head, f.done);

// r) Morgenrunde: Frage und Text spricht, wer fragt. s) Was daraus wird und warum: bei „weiter“ spricht, wer es übernimmt
const vorname = p => V.people[p].name.split(' ')[0];
jeFirma(() => { for (const e of (V.runden || []).flat()) { rein('r', 'runde', e.von, e.titel); rein('r', 'runde', e.von, e.text); } });
jeFirma(() => { for (const e of (V.runden || []).flat()) { for (const x of [e.passt || `${vorname(e.von)} kümmert sich darum.`, e.aendern || `${vorname(e.von)} kümmert sich darum.`, e.grund]) rein('s', 'runde', e.von, x); if (e.an) for (const x of [e.weiter || `${vorname(e.an)} kümmert sich darum.`, e.grund]) rein('s', 'runde', e.an, x); } });
fest('a', ['clara'], ['Guten Morgen, ich bin Clara.', 'Erst ein paar Entscheidungen, dann ein Auftrag, dann Feierabend.'], 'start');
fest('a', ['kira'], ['Das Wichtigste steht oben.', 'Gerade wartet niemand auf dich.']); fest('d', K, ['Mache ich.']);
fest('a', ['kira'], ['Willkommen zurück.', 'Alles ruhig. Dein Auftrag kann weitergehen.', 'Alles ruhig. Sag mir, was du brauchst.']); ['Eine Sache wartet', ...['Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht'].map(n => n + ' Dinge warten')].forEach(x => rein('d', 'server', 'kira', x + ' auf dich.')); for (const h of V.houses) if (h.app) rein('d', 'server', 'kira', `${h.app} ist offen.`);

// c) Klickwege. x) Wege, die gerade neu aufgenommen werden, kommen zuletzt
const NEU = /^(uhr-calendar-events|tor-password-vault|schreib-doc-versions|halle-activity-recap|tor-team-members|markt-finance-receipt-sources-3)$/;
const wegHaus = f => ({ h: f.house, p: V.houses.find(h => h.id === f.house).head });
for (const f of V.fns) { const t = V.tours[f.id]; if (!t) continue; const { h, p } = wegHaus(f); for (const s of [...t.steps, t.end]) { rein(NEU.test(f.id) ? 'x' : 'c', h, p, s.say); if (s.why) rein('c', h, p, s.why); } }

// d) Alarme, freies Benutzen, seltene Meldungen und die ersten Antworten ohne Sprachmodell
const dank = [...lies('js/alarm.js').matchAll(/dank: \[([^\]]+)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1])); fest('d', K, dank);
fest('d', ALLE, ['Das ist unser Macro. Probier aus, was du willst, die Daten sind erfunden.', 'Das ist dein eigenes Macro. Hier arbeitest du mit deinen echten Daten.', 'Macro meldet sich nicht. Schau später noch einmal vorbei, die Übungen gehen trotzdem.', 'Dazu habe ich nichts Passendes. Versuch es mit einem Stichwort wie Mail, Kalender, Angebot, Beleg oder Agent.', 'Hallo! Womit fangen wir an?', 'Servus. Was brauchst du?']);
fest('d', K, ['Die Stelle ist in deinem Macro gerade nicht zu sehen. Ich lege dir frische Beispieldaten hin, oder wir machen in Bildern weiter.', 'Bei uns hast du noch nichts selbst ausprobiert.', 'Wir sind durch.']);
fest('d', ['clara'], ['Macro ist ein Arbeitsplatz für alles: Mails, Chat, Calls, Aufgaben, Dokumente, Kalender und Kunden an einem Ort. Dazu kommen ein Firmenwissen, das mitdenkt, und Agenten, die mitarbeiten.'], 'start');
const art = Object.fromEntries([...(/ART = \{ (post:[^}]+)\}/.exec(code)?.[1] || '').matchAll(/(\w+): '([^']+)'/g)].map(m => [m[1], m[2]]));
for (const h in art) if (V.houses.some(x => x.id === h)) { const p = V.houses.find(x => x.id === h).head; rein('d', h, p, `Das ist jetzt dein echtes Macro: ${art[h]}.`); fest('d', [p], ['In deinem Macro ist dazu gerade nichts da.', 'Ohne deine Freigabe sehe ich deine echten Daten nicht. Die Übung mit den Beispieldaten geht trotzdem.']); }
for (const h of V.houses) { const l = V.fns.filter(f => f.house === h.id), n = x => x.map(f => `„${f.name}“`).join(', '); if (l.length < 3) continue; rein('d', h.id, h.head, `Als Nächstes würde ich dir ${n(l.slice(0, 1))} zeigen.`); rein('d', h.id, h.head, `Am besten fängst du mit ${n(l.slice(0, 3))} an.`); rein('d', h.id, h.head, `Du fragst einmal und siehst es selbst, statt drei Leute anzurufen. Fang mit ${n(l.slice(0, 2))} an, dann merkst du es am schnellsten.`); const o = l.filter(f => f.status !== 'da').slice(0, 3); rein('d', h.id, h.head, o.length ? `Offen sind zum Beispiel ${n(o)}. Ausprobieren kannst du sie hier trotzdem schon.` : 'Bei uns ist alles da, was auf der Liste steht.'); }

if (alt.size) console.error(`${alt.size} feste Sätze stehen nicht mehr so im Code und werden ausgelassen (in tools/stimme/saetze.js anpassen):\n  ` + [...alt].join('\n  '));
const rang = 'karsbctdx'; liste.sort((a, b) => rang.indexOf(a.g) - rang.indexOf(b.g));
const ziel = process.argv[2]; if (ziel) fs.writeFileSync(ziel, JSON.stringify(liste, null, 0).replace(/\},\{/g, '},\n{'));
const z = {}; liste.forEach(s => { z[s.g] = (z[s.g] || 0) + 1; }); console.log(`${liste.length} Sätze`, JSON.stringify(z), `${liste.reduce((n, s) => n + s.t.length, 0)} Zeichen`);
