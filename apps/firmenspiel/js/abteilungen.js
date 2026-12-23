// Echte Abteilungen einer Firma: wer dort arbeitet, welche Bereiche von Macro sie benutzen, was dort anliegt und wie es gerade steht. Daten in data/abteilungen.js.
// Wie viele Abteilungen es gibt, hängt von Branche und Größe ab: Zu fünft hat man drei, mit 80 Leuten rund 17. Was keine eigene Abteilung hat, macht eine andere mit.
// Jede Firma im Spiel merkt sich ihren eigenen Aufbau (V.firmen.schluessel). Regeln zur Schnittstelle stehen in ANSICHTEN.md, die Namen in NAMEN.md.
{
  const S = V.S, MAX = 26, SCHL = () => V.firmen.schluessel('kira-abteilungen'), on = new Set(), roh = id => V.abteilungsliste.find(a => a.id === id), liste = s => (s || '').split(' ').filter(Boolean);
  let E = null, wo = null, B = null, nr = 0; // Einstellung dieser Firma, unter welchem Schlüssel sie gilt, fertig gebauter Aufbau

  /* ---------- Einstellung: Branche, Größe, eigene Namen. Alles Fremde aus dem Speicher wird geprüft ---------- */
  const sauber = n => String(n ?? '').replace(/[^\p{L}\p{N} .,&+()/-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX).trim();
  const vorgabe = () => { const id = Object.keys(V.branchen).find(b => V.branchen[b].firma === V.firmen.an) || 'allgemein'; return { v: 1, branche: id, groesse: V.branchen[id].vor || 'mittel', gewaehlt: false, an: [], aus: [], namen: {} }; };
  const lade = () => {
    const k = SCHL(); if (E && wo === k) return E; wo = k; E = vorgabe(); B = null; let d = null; try { d = JSON.parse(localStorage.getItem(k)); } catch (e) { /* dann gilt die Vorgabe */ } if (!d || typeof d !== 'object') return E;
    if (Object.hasOwn(V.branchen, d.branche)) E.branche = d.branche; if (V.groessen.some(g => g.id === d.groesse)) E.groesse = d.groesse; E.gewaehlt = !!d.gewaehlt; for (const n of ['an', 'aus']) if (Array.isArray(d[n])) E[n] = d[n].filter(id => roh(id) && id !== 'leitung');
    for (const a of V.abteilungsliste) { const n = typeof d.namen?.[a.id] === 'string' ? sauber(d.namen[a.id]) : ''; if (n) E.namen[a.id] = n; } return E;
  };
  const sichern = () => { try { localStorage.setItem(SCHL(), JSON.stringify(E)); } catch (e) { /* gilt dann bis zum Schließen */ } }, neu = () => { B = null; nr++; sichern(); for (const f of [...on]) try { f(); } catch (e) { console.error(e); } };

  /* ---------- Aufbau: welche Abteilungen es eigenständig gibt, wer was mitmacht und wie es dort heißt ---------- */
  const knapp = n => { if (n.length <= 14) return n; const t = n.split(/ und |, /)[0]; if (t.length <= 14) return t; const w = n.slice(0, 15), i = w.lastIndexOf(' '); return i > 3 ? w.slice(0, i) : n.slice(0, 13) + '.'; };
  const plan = () => {
    lade(); if (B) return B; const b = V.branchen[E.branche], g = V.groessen.find(x => x.id === E.groesse), ohne = new Set(liste(b.ohne).filter(id => !E.an.includes(id))), eigen = new Set(['leitung', ...liste(b[g.id]), ...E.an].filter(id => !ohne.has(id) && !E.aus.includes(id)));
    const traeger = id => eigen.has(id) ? id : (b.sonst?.[id] ? liste(b.sonst[id]) : roh(id)?.sonst || []).find(x => eigen.has(x)) || 'leitung', mit = {}; for (const a of V.abteilungsliste) if (!eigen.has(a.id) && !ohne.has(a.id)) (mit[traeger(a.id)] ||= []).push(a.id);
    const heim = p => traeger(b.leute?.[p] || V.heimat[p] || 'leitung'), fest = (id, x) => { const n = b.namen[id], z = n ? [].concat(n) : null; return x === 'satz' ? z?.[2] || roh(id).satz : z ? [z[0], z[1] || knapp(z[0])] : null; };
    // Name: was die Firma selbst sagt, sonst was man in der Branche sagt, sonst was bei dieser Größe gilt, sonst der Name mit der Abteilung, die mitläuft
    const heisst = id => { const a = roh(id), e = E.namen[id], zu = Object.entries(a.zusammen || {}).find(([x]) => mit[id]?.includes(x))?.[1], gn = g.namen[id]; return e ? [e, knapp(e)] : fest(id) || (gn ? [[].concat(gn)[0], [].concat(gn)[1] || knapp([].concat(gn)[0])] : zu ? [zu, zu.length <= 14 ? zu : a.kurz || a.name] : [a.name, a.kurz || a.name]); };
    const einzig = l => [...new Set(l)], reihe = V.abteilungsliste.filter(a => eigen.has(a.id)), alle = reihe.map(a => {
      const teile = [a, ...(mit[a.id] || []).map(roh)], [name, kurz] = heisst(a.id), da = Object.keys(V.heimat).filter(p => heim(p) === a.id), mensch = da.filter(p => !V.kollegen?.some(k => k.id === p)), hilft = einzig(teile.flatMap(t => t.leute)).filter(p => !mensch.includes(p));
      return { ...a, name, kurz, satz: fest(a.id, 'satz'), leute: [...mensch, ...hilft], daheim: mensch, hilft, ki: einzig([...a.ki, ...teile.flatMap(t => t.ki), ...da.filter(p => !mensch.includes(p))]), bereiche: einzig(teile.flatMap(t => t.bereiche)), auftraege: einzig(teile.flatMap(t => t.auftraege)),
        arbeiten: teile.flatMap((t, i) => i && teile.length > 4 ? t.arbeiten.slice(0, 1) : t.arbeiten).filter((x, i, l) => l.findIndex(y => y.satz === x.satz) === i), mit: (mit[a.id] || []).map(id => ({ id, name: heisst(id)[0], kurz: heisst(id)[1], drin: name === a.zusammen?.[id] })),
        gibt: teile.flatMap(t => t.gibt).map(x => ({ an: traeger(x.an), was: x.was })).filter((x, i, l) => x.an !== a.id && l.findIndex(y => y.an === x.an) === i) };
    });
    // Wörter, an denen KIRA eine Abteilung erkennt, längste zuerst
    const falte = t => ` ${String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `, worte = V.abteilungsliste.filter(a => !ohne.has(a.id)).flatMap(a => einzig([...heisst(a.id), E.namen[a.id], a.name, a.kurz, ...a.auch].filter(Boolean).map(w => falte(w).trim())).map(w => [w, traeger(a.id), a.id])).sort((p, q) => q[0].length - p[0].length);
    return B = { alle, nach: new Map(alle.map(a => [a.id, a])), eigen, ohne, traeger, heim, heisst, worte, falte, orte: {}, b, g };
  };

  // Welche Abteilung steckt in einem Satz? [Wort, wer es macht, Kennung selbst]
  const meint = text => { const p = plan(), t = p.falte(text); return p.worte.find(([x]) => t.includes(` ${x} `)) || p.worte.find(([x]) => x.length > 4 && ['s', 'n', 'en', 'e'].some(e => t.includes(` ${x}${e} `))) || null; };

  const D = V.abteilungen = {
    GRUPPEN: { fuehrung: 'Führung', kunden: 'Rund um Kunden', leistung: 'Aufträge erledigen', verwaltung: 'Büro und Verwaltung' },
    // [{ id, name, kurz, gruppe, zeichen, farbe, satz, leute, daheim, hilft, ki, bereiche, auftraege, arbeiten, frage, gibt, mit }] · mit: was diese Abteilung sonst noch macht [{ id, name, kurz, drin }], drin: steckt schon im Namen
    alle: () => plan().alle, von: id => { const p = plan(); return p.nach.get(id) || (roh(id) && !p.ohne.has(id) ? p.nach.get(p.traeger(id)) : null) || null; }, kurz: a => a.kurz || knapp(a.name),
    // Zu wem gehört ein Mensch oder KI-Kollege? Die Hauptabteilung steht vorn. KI-Kollegen helfen in mehreren Abteilungen
    der(wer) { const p = plan(), l = p.alle.filter(a => a.leute.includes(wer) || a.ki.includes(wer)), h = V.heimat[wer] && p.heim(wer); return h ? [...l.filter(a => a.id === h), ...l.filter(a => a.id !== h)] : l; }, heim: wer => V.heimat[wer] ? D.von(plan().heim(wer)) : null,
    // Ein Auftrag zählt in genau einer Abteilung. Unbekannte Aufträge gehören dorthin, wo ihr Bereich in Macro am meisten gebraucht wird
    fuerAuftrag(id) { const p = plan(); if (p.orte[id]) return p.nach.get(p.orte[id]); const r = V.auftraege.find(x => x.id === id); if (!r) return null; const o = V.auftragsort[id], h = V.byId[r.fn]?.house, da = o && p.traeger(o), a = da && (da !== 'leitung' || !p.ohne.has(o)) ? p.nach.get(da) : p.alle.find(x => x.auftraege.includes(id)) || p.alle.find(x => x.bereiche[0] === h) || p.alle.find(x => x.bereiche.includes(h)) || p.alle[0]; p.orte[id] = a.id; return a; },
    // { lage: 'braucht'|'laeuft'|'ruhig', satz, fragen: [Läufe], laeufe: [Läufe], gerade: [Menschen aus V.status, die hier daheim sind] }
    stand(id) { const a = D.von(id); if (!a) return null; const l = V.arbeit.alle().filter(x => D.fuerAuftrag(x.r.id)?.id === a.id), f = l.filter(x => x.phase === 'fragt'); return { lage: f.length ? 'braucht' : l.some(x => x.phase !== 'fertig') ? 'laeuft' : 'ruhig', satz: f.length ? f[0].r.frag.text : l.length ? l[0].satz : a.satz, fragen: f, laeufe: l, get gerade() { return a.daheim.map(p => V.status?.wer?.(p)).filter(Boolean); } }; },
    // Klickwege, die zu den Bereichen der Abteilung gehören. Was dort jeden Tag vorkommt, steht vorn
    wege(id) { const a = D.von(id); if (!a) return []; const vorn = a.arbeiten.map(x => x.fn || V.auftraege.find(r => r.id === x.auftrag)?.fn), l = V.fns.filter(f => V.tours?.[f.id] && (vorn.includes(f.id) || a.bereiche.includes(f.house))), nr = f => { const i = vorn.indexOf(f.id); return i < 0 ? 999 : i; }; return l.sort((x, y) => nr(x) - nr(y)); }, gelernt: id => D.wege(id).filter(f => S.learned[f.id]).length,
    // Was dort jeden Tag vorkommt, fertig zum Anzeigen: { satz, auftrag?, fn, stand: 'da'|'bau'|'plan'|'idee', wort: 'gibt es schon' …, weg: Klickweg vorhanden, los() }
    arbeiten(id) { const a = D.von(id); return a ? a.arbeiten.map(x => { const r = x.auftrag && V.auftraege.find(y => y.id === x.auftrag), f = V.byId[r ? r.fn : x.fn]; return f ? { satz: x.satz, auftrag: r ? r.id : '', fn: f.id, stand: f.status, wort: V.status[f.status], weg: !!V.tours?.[f.id], los: () => r ? V.arbeit.gib(r, undefined, true) : V.game.play(f) } : null; }).filter(Boolean) : []; },
    uebergaben: () => D.alle().flatMap(a => a.gibt.map(x => ({ von: a.id, ...x }))), // [{ von, an, was }]
    // Welche Abteilung ist gemeint? „Zeig mir die Dispo“ → Einsatzplanung, oder wer sie mitmacht
    finde(text) { const w = meint(text); return w ? plan().nach.get(w[1]) : null; },

    /* Aufbau der Firma. auf(f): f() bei jeder Änderung, Rückgabe: abmelden. nr zählt mit jeder Änderung hoch, für alle, die sich Namen merken */
    get nr() { return nr; }, auf(f) { on.add(f); return () => on.delete(f); }, eigen: id => plan().eigen.has(id), heisst: id => plan().heisst(id)[0],
    setz({ branche, groesse } = {}) { lade(); if (branche && Object.hasOwn(V.branchen, branche) && branche !== E.branche) { E.branche = branche; E.an = []; E.aus = []; E.namen = {}; } if (V.groessen.some(g => g.id === groesse) && groesse !== E.groesse) { E.groesse = groesse; E.an = []; E.aus = []; } E.gewaehlt = true; neu(); },
    schalte(id, an) { lade(); if (!roh(id) || id === 'leitung') return; E.an = E.an.filter(x => x !== id); E.aus = E.aus.filter(x => x !== id); B = null; if (plan().eigen.has(id) !== !!an) E[an ? 'an' : 'aus'].push(id); E.gewaehlt = true; neu(); },
    nenne(id, name) { lade(); if (!roh(id)) return ''; const n = sauber(name); delete E.namen[id]; B = null; if (n && n !== plan().heisst(id)[0]) E.namen[id] = n; E.gewaehlt = true; neu(); return D.heisst(id); }, // leerer Name: wieder wie üblich
    zurueck() { E = vorgabe(); wo = SCHL(); neu(); }, versteh: t => versteh(t), blatt: seite => blatt(seite),
    knopf(cls = 'btn alt') { const b = V.el('button', cls, 'So ist meine Firma aufgebaut'); b.type = 'button'; b.onclick = () => { V.sfx.tap(); blatt(); }; return b; }, // für Menüs und Leisten
  };
  // Die eigene Firma in Kürze. gewaehlt: Die Person hat Branche und Größe selbst angegeben
  V.firma = { get branche() { return lade().branche; }, get groesse() { return lade().groesse; }, get gewaehlt() { return lade().gewaehlt; }, get name() { return V.branchen[lade().branche].name; } };

  /* ---------- Ein Satz genügt: „Wir sind eine Tischlerei mit zwölf Leuten“ ---------- */
  const EINS = { ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 }, ZIG = { zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
  const wert = w => { if (/^\d{1,5}$/.test(w)) return +w; if (EINS[w] || ZIG[w]) return EINS[w] || ZIG[w]; const h = w.match(/^(.*?)hundert(.*)$/); if (h) return (EINS[h[1]] || 1) * 100 + (h[2] ? wert(h[2].replace(/^und/, '')) || 0 : 0); const z = Object.keys(ZIG).find(x => w.endsWith('und' + x)); return z && EINS[w.slice(0, -z.length - 3)] ? ZIG[z] + EINS[w.slice(0, -z.length - 3)] : 0; };
  const versteh = text => {
    const t = String(text || '').toLowerCase(), w = t.split(/[^\p{L}\p{N}]+/u).filter(Boolean), r = {}; r.branche = Object.keys(V.branchen).find(b => b !== 'allgemein' && V.branchen[b].worte.test(t)) || (V.branchen.allgemein.worte.test(t) ? 'allgemein' : undefined);
    const i = w.findIndex(x => /^(leute|leuten|mitarbeiter|mitarbeitern|mitarbeiterinnen|mitarbeitende|mitarbeitenden|mann|köpfe|köpfen|personen|angestellte|angestellten|beschäftigte|beschäftigten)$/.test(x)), zu = w.findIndex(x => /^(zweit|dritt|viert|fünft|sechst|siebt|acht|neunt|zehnt)$/.test(x) && w[w.indexOf(x) - 1] === 'zu');
    r.leute = (i > 0 && wert(w[i - 1])) || (zu > 0 && ['zweit', 'dritt', 'viert', 'fünft', 'sechst', 'siebt', 'acht', 'neunt', 'zehnt'].indexOf(w[zu]) + 2) || (/\ballein(e)?\b|nur ich/.test(t) ? 1 : 0) || w.filter(x => x !== 'ein').map(wert).find(Boolean) || 0; if (r.leute) r.groesse = V.groessen.find(g => r.leute <= g.bis).id; return r;
  };
  const kurzfassung = () => { const n = plan().alle.length, g = plan().g; return `${plan().b.name}, ${g.name[0].toLowerCase() + g.name.slice(1)}: ${n} Abteilungen.`; };
  // Ansichten mit KI-Kollegen einmal frisch aufbauen, wie beim Wechsel der Figuren. Laufende Aufträge bleiben
  const auffrischen = () => { const d = V.sicht?.def; if (d?.gruppe === 'ki' && !d.welt) V.sicht.nacheinander(() => V.sicht.frisch()); };
  // Änderung per Stimme: Ist das Blatt offen, sieht man sie dort gleich, sonst baut sich die Ansicht neu auf
  const gezeigt = satz => { V.ui.view === 'aufbau' ? blatt('fertig') : auffrischen(); return satz; }, offen = () => V.ui?.view === 'aufbau', schalteWort = (m, an) => { const w = meint(m[m.length - 1]); if (!w || w[2] === 'leitung') return false; D.schalte(w[2], an); return gezeigt(an ? `Gut. ${D.heisst(w[2])} ist jetzt eine eigene Abteilung.` : `Gut. Das macht jetzt mit: ${D.von(w[2]).name}.`); };
  const anmelden = () => {
    const kann = V.rede?.kann; if (typeof kann !== 'function') return; const alle = Object.values(V.branchen).map(b => b.worte.source).join('|'), LEUTE = '\\b(leuten?|mitarbeiter(n|innen)?|mitarbeitenden?|angestellten?|beschäftigten?|mann)\\b';
    const firma = m => { const x = versteh(m?.input ?? m); if (!x.branche && !x.groesse) { blatt('auswahl'); return 'Was macht ihr, und wie viele seid ihr?'; } D.setz(x); blatt(x.branche && x.groesse ? 'fertig' : 'auswahl'); return x.branche && x.groesse ? kurzfassung() : x.branche ? 'Und wie viele seid ihr?' : 'Und was macht ihr?'; };
    kann({ worte: new RegExp(`(wir sind|ich führe|ich leite|(unser|mein)e? (firma|betrieb) (ist|hat|macht)).*(${alle}|${LEUTE})`, 'i'), tun: firma, beispiel: 'Wir sind eine Tischlerei mit zwölf Leuten' });
    kann({ worte: new RegExp(`^(?!.*(wir haben (kein|auch|ein|eig)|bei uns hei)).*(${alle}|${LEUTE})`, 'i'), wenn: offen, tun: firma, beispiel: 'Malerbetrieb mit zwölf Leuten' });
    kann({ worte: /(wie|so) ist (meine|unsere) firma aufgebaut|abteilungen (ändern|anpassen|einrichten|umbenennen)|(meine|unsere) abteilungen/i, tun() { blatt(); return 'So ist deine Firma aufgebaut.'; }, beispiel: 'Wie ist meine Firma aufgebaut?' });
    kann({ worte: /bei uns hei(?:ß|ss)t (?:die |der |das )?(.+) (\S+?)[.!]?$/i, tun(m) { const w = meint(m[1]), n = m[2]; if (!w) return 'Diese Abteilung kenne ich nicht. Sag mir den Namen, der jetzt dasteht.'; D.nenne(w[2], n[0].toUpperCase() + n.slice(1)); return gezeigt(`Gut, ab jetzt steht da: ${D.heisst(w[2])}.`); }, beispiel: 'Bei uns heißt die Werkstatt Halle' });
    kann({ worte: /wir haben (?:auch )?(?:kein|keine|keinen|keine eigene|keinen eigenen|kein eigenes) (\S.*)$/i, tun: m => schalteWort(m, false), beispiel: 'Wir haben kein Lager' });
    kann({ worte: /wir haben (?:auch )?(?:eine eigene|einen eigenen|ein eigenes|eigene|auch eine|auch einen|auch ein) (\S.*)$/i, tun: m => schalteWort(m, true), beispiel: 'Wir haben einen eigenen Einkauf' });
  };
  V.G?.on('reset', () => { try { localStorage.removeItem(SCHL()); } catch (e) { /* gesperrt */ } wo = null; B = null; nr++; }); // „Von vorn beginnen“ vergisst auch den Aufbau
  if (typeof document !== 'undefined') document.readyState === 'loading' ? addEventListener('DOMContentLoaded', anmelden, { once: true }) : setTimeout(anmelden);

  /* ---------- Blatt „So ist meine Firma aufgebaut“: Branche antippen, Größe antippen, fertig. Oder ein Satz ---------- */
  const STIL = `.ab-s{display:flex;gap:6px;align-items:center;border:1px solid var(--line);border-radius:26px;padding:4px;background:var(--paper)}.ab-s:focus-within{outline:2px solid var(--ring);outline-offset:2px}.ab-s input{flex:1;height:44px;border:0;background:none;outline:0;font-size:16px;padding:0 4px}.ab-s button{width:48px;height:48px;border:0;border-radius:50%;display:grid;place-items:center;flex:none;background:none}.ab-s .ab-m{background:#ffae00;color:#1a0e00}.ab-s .ab-m.hoert{outline:3px solid var(--ring);outline-offset:2px}.ab-s .rk{--d:52px;width:52px;height:52px;margin:2px 4px 2px 2px}.ab-f{display:flex;align-items:center;gap:12px}.ab-f .btn{flex:1}.ab-f .rk{--d:60px;width:60px;height:60px}
.ab-b{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ab-b button{display:flex;align-items:center;gap:10px;min-height:58px;padding:7px 10px;border:2px solid transparent;border-radius:17px;background:var(--soft);text-align:left;font-weight:600;font-size:15.5px;line-height:1.2;hyphens:auto}.ab-b button[aria-checked=true]{border-color:var(--ink);background:var(--paper)}.ab-b .hi{width:36px;height:36px;flex:none}
.ab-q{display:grid;gap:8px}.ab-g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ab-g .btn{flex-direction:column;gap:1px;min-height:58px;padding:6px 4px;border-radius:19px;font-size:16.5px}.ab-g small{font-size:13.5px;font-weight:500}.ab-w{font-weight:650;font-size:16px}
.ab-z{display:grid;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:18px;background:var(--paper)}.ab-z label{display:grid;gap:5px;font-weight:600}.ab-k{color:var(--link);font-size:15px;font-weight:600}.ab-l{display:flex;flex-wrap:wrap;gap:8px}.ab-l .chip{display:inline-flex;align-items:center;gap:7px;min-height:48px;text-align:left}.ab-l .ic{width:17px;height:17px}.ab-l small{color:var(--mute);font-size:14px;font-weight:450}@media(max-height:480px){.ab-q{display:flex;align-items:center;gap:10px}.ab-q .ab-w{flex:0 0 86px;line-height:1.2}.ab-q .ab-g{flex:1}.ab-g .btn,.ab-f .btn{min-height:48px;padding-block:3px}.ab-f .rk{--d:50px;width:50px;height:50px}}@media(max-width:360px){.ab-b button{font-size:15px;padding:6px 8px;gap:7px}}`;
  let stil = false, intern = false, vorher = '';
  const blatt = seite => {
    const U = V.ui, el = V.el, ic = U.ic, btn = U.btn, X = V.voice; lade(); if (!stil) { stil = true; document.head.append(el('style', '', STIL)); } const fertig = seite ? seite === 'fertig' : E.gewaehlt; if (!intern) vorher = seite === 'fertig' ? '' : JSON.stringify(E);
    const kira = () => V.rede?.knopf ? V.rede.knopf() : null, geh = s => { intern = true; blatt(s); intern = false; }, zeichen = (z, f) => { const i = el('span', 'hi'); i.style.setProperty('--c', f); i.append(ic(z)); return i; };
    const zu = () => { X.state === 'listen' && X.hush?.(); if (intern) return; if (vorher !== JSON.stringify(E)) auffrischen(); };

    const auswahl = b => {
      const s = el('form', 'ab-s'), m = kira() || btn('', 'ab-m', () => hoer()), inp = el('input'), los = btn('', '', null), sagt = t => { const x = versteh(t); if (!x.branche && !x.groesse) { U.toast('Sag zum Beispiel: Wir sind ein Malerbetrieb mit zwölf Leuten.', 'Das habe ich nicht verstanden.'); inp.focus(); return; } D.setz(x); V.sfx.ok(); x.branche && x.groesse ? geh('fertig') : geh('auswahl'); };
      const hoer = () => { V.sfx.start(); if (X.state === 'listen') return X.sent(); if (!X.canHear) return inp.focus(); m.classList.add('hoert'); X.hear(t => { inp.value = t || ''; }, (t, err) => { m.classList.remove('hoert'); if (!s.isConnected) return; if (t) sagt(t); else if (err && err !== 'dismissed') U.toast('Das Mikrofon ist hier nicht freigegeben. Tippen geht immer.'); }); };
      if (!m.dataset.rede && m.dataset.rede !== '') { m.append(ic('mic')); m.setAttribute('aria-label', 'Sagen, was ihr macht'); } inp.id = 'ab-satz'; inp.autocomplete = 'off'; inp.maxLength = 160; inp.enterKeyHint = 'done'; inp.placeholder = 'Maler mit 12 Leuten'; inp.setAttribute('aria-label', 'Sag in einem Satz, was ihr macht und wie viele ihr seid'); los.type = 'submit'; los.append(ic('pfeil')); los.setAttribute('aria-label', 'Weiter'); s.append(m, inp, los); s.onsubmit = e => { e.preventDefault(); if (inp.value.trim()) sagt(inp.value); };
      const r = el('div', 'ab-b'), k = Object.entries(V.branchen).map(([id, x], i) => { const c = btn('', '', () => { V.sfx.tap(); if (id !== E.branche) D.setz({ branche: id }); for (const y of k) { y.setAttribute('aria-checked', y === c); y.tabIndex = y === c ? 0 : -1; } }), a = id === E.branche; c.append(zeichen(x.zeichen, '#3b5b86'), el('span', '', x.name)); c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', a); c.tabIndex = a ? 0 : -1; c.title = x.satz; c.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = k[(i + d + k.length) % k.length]; n.focus(); n.click(); } }; return c; });
      r.setAttribute('role', 'radiogroup'); r.setAttribute('aria-label', 'Was macht ihr?'); r.append(...k); b.append(s, el('p', 'ab-w', 'Was macht ihr?'), r);
    }, groesse = f => {
      const r = el('div', 'ab-g'); for (const g of V.groessen) { const [vorn] = g.name.split(' Leute'), c = btn('', E.gewaehlt && g.id === E.groesse ? 'btn' : 'btn alt', () => { V.sfx.ok(); D.setz({ groesse: g.id }); geh('fertig'); }); c.append(el('span', '', g.id === 'gross' ? '50 und mehr' : vorn), el('small', '', 'Leute')); c.setAttribute('aria-label', g.name); r.append(c); } const q = el('div', 'ab-q'); q.append(el('p', 'ab-w', 'Wie viele seid ihr?'), r); f.append(q);
    };

    const ergebnis = b => {
      let offen = '';
      const malen = ziel => {
        const p = plan(), oben = b.scrollTop; b.replaceChildren(el('p', 'quote', `${p.g.satz} ${p.g.tipp}`)); for (const [g, titel] of Object.entries(D.GRUPPEN)) {
          const l = p.alle.filter(a => a.gruppe === g); if (!l.length) continue; const k = el('div', 'list'); b.append(el('h3', '', titel), k); for (const a of l) {
            const auf = offen === a.id, z = btn('', 'ag', () => { V.sfx.tap(); offen = auf ? '' : a.id; malen(auf ? 'z-' + a.id : 'n-' + a.id); }), t = el('span'), m = a.mit.filter(x => !x.drin).map(x => x.kurz), v = m.length > 6 ? 5 : m.length; t.append(el('b', '', a.name), el('span', 's', m.length ? `Macht auch: ${m.slice(0, v).join(', ')}${m.length > v ? ` und ${m.length - v} weitere` : ''}` : a.satz)); z.append(zeichen(a.zeichen, a.farbe), t, el('span', 'ab-k', auf ? 'Fertig' : 'Ändern')); z.id = 'ab-z-' + a.id; z.setAttribute('aria-expanded', auf); k.append(z); if (!auf) continue;
            const w = el('div', 'ab-z'), lb = el('label', '', 'Bei uns heißt das'), i = el('input', 'search'); i.id = 'ab-n-' + a.id; i.maxLength = MAX; i.value = a.name; i.autocomplete = 'off'; i.enterKeyHint = 'done'; i.onchange = () => { D.nenne(a.id, i.value); }; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); D.nenne(a.id, i.value); offen = ''; malen('z-' + a.id); } }; lb.append(i); w.append(lb);
            if (a.id !== 'leitung') { const r = el('div', 'set'), n = el('span', '', 'Eigene Abteilung'), s = btn('', 'sw', () => { V.sfx.tap(); D.nenne(a.id, i.value); D.schalte(a.id, false); offen = ''; U.toast(`${a.name} macht jetzt mit: ${D.von(a.id).name}.`); malen('z-' + D.von(a.id).id); }); n.append(el('span', 'small', 'Ausschalten, wenn es jemand anderer mitmacht.')); s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', true); s.setAttribute('aria-label', `${a.name} ist eine eigene Abteilung`); r.append(n, s); w.append(r); } k.append(w);
          }
        }
        const m = p.alle.flatMap(a => a.mit.map(x => ({ ...x, bei: a }))); if (m.length) { const l = el('div', 'ab-l'); for (const x of m) { const c = btn('', 'chip', () => { V.sfx.tap(); D.schalte(x.id, true); malen('z-' + x.id); }); c.append(ic('plus'), el('span', '', x.name)); c.setAttribute('aria-label', `${x.name} als eigene Abteilung. Macht jetzt: ${x.bei.name}`); l.append(c); } b.append(el('h3', '', 'Als eigene Abteilung dazunehmen'), l); }
        const f = p.b.firma, ff = f && f !== V.firmen.an && V.firmen.alle().find(x => x.id === f); if (ff) b.append(btn(`Beispielfirma „${ff.name}“ ansehen`, 'btn alt', () => { const e = JSON.stringify(E); V.sfx.tap(); try { localStorage.setItem(f === 'start' ? 'kira-abteilungen' : `kira-abteilungen-${f}`, e); } catch (x) { /* dann mit der Vorgabe der Firma */ } U.close(); V.firmen.wechsle(f); }));
        U.body.scrollTop = oben; const e = ziel && document.getElementById('ab-' + ziel); if (e) { e.focus({ preventScroll: true }); const x = e.closest('.ab-z') || e, r = x.getBoundingClientRect(), q = U.body.getBoundingClientRect(); if (r.bottom > q.bottom - 10) U.body.scrollTop += Math.min(r.bottom - q.bottom + 10, (x.previousElementSibling || x).getBoundingClientRect().top - q.top - 8); else if (r.top < q.top) x.scrollIntoView({ block: 'nearest' }); } const h = document.querySelector('#sheet .ht p'); if (h) h.textContent = kurzfassung();
      }; malen();
    };
    U.open('aufbau', '#3b5b86', fertig ? ergebnis : auswahl, { title: 'So ist meine Firma aufgebaut', sub: fertig ? kurzfassung() : 'Zweimal tippen, fertig. Oder sag es in einem Satz.', leave: zu, foot: f => { if (!fertig) return groesse(f); const r = el('div', 'ab-f'), k = kira(); r.append(btn('Zurück', 'btn alt', () => { V.sfx.tap(); geh('auswahl'); }), ...(k ? [k] : []), btn('Passt so', 'btn', () => { V.sfx.ok(); U.close(); })); f.append(r); } });
  };
}
