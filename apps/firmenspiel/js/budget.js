// Budget: wie viel ein KI-Kollege oder eine Abteilung heute noch schafft, gezählt in Aufträgen, nie in Geld.
// Ein Balken, ein Wort (gut, knapp, leer), Einzelheiten erst auf Tipp. Ist es leer, hält der KI-Kollege an und fragt. Entscheiden tut immer die Person.
// Die Läufe gehören V.arbeit. Von hier aus werden sie nur über A.pause, A.stopp und A.gib angehalten, beendet und weitergegeben.
{
  const S = V.S, G = V.G, U = V.ui, el = V.el, ic = U.ic, A = V.arbeit, D0 = V.budgetdaten, on = new Set(), lebt = new Set(), offen = new Map(), KEY = () => V.firmen.schluessel('kira-budget');
  let D = null, karte = null, rand = null, still = new Set(), bereit = false;
  const btn = (t, c, f) => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, heute = () => new Date().toLocaleDateString('sv-SE'), rund = n => Math.round(n * 100) / 100, titel = () => document.body.classList.contains('title');
  // Drei Arten von Budget: KI-Kollege, Abteilung der Firma (V.abteilungen) und Bereich in Macro (V.houses). Ein Auftrag zählt bei allen dreien, zu denen er gehört
  const haus = id => G.house(id), ki = id => A.von(id), abt = id => V.abteilungen?.von(id) || null, name = id => ki(id)?.name || abt(id)?.name || haus(id)?.name || id, kennt = id => !!(ki(id) || abt(id) || haus(id)), farbe = id => ki(id)?.farbe || abt(id)?.farbe || haus(id)?.color || '#5fa3e6', hausVon = r => V.byId[r.fn]?.house || '', knapp = id => abt(id) ? V.abteilungen.kurz(abt(id)) : haus(id)?.kurz || name(id);
  let plan = null; const abtVon = rid => { const k = `${V.firmen.an}-${V.firma?.branche || ''}`; if (plan?.k !== k) plan = { k, m: V.abteilungen ? Object.fromEntries(V.auftraege.map(r => [r.id, V.abteilungen.fuerAuftrag(r.id)?.id || ''])) : {} }; if (!V.abteilungen) plan = { m: {} }; return plan.m[rid] || ''; }, teams = () => V.abteilungen ? V.abteilungen.alle().map(a => a.id) : V.reihe.filter(haus);
  const bild = (id, o) => { if (ki(id)) return V.avatar.bau(id, { vor: 'robo', ...o }); const a = abt(id); if (!a) return U.face(haus(id)?.head); const e = el('span', 'bdg-a'); e.style.setProperty('--k', a.farbe); e.append(ic(a.zeichen || 'team')); return e; };

  // ---------- Buch führen: ein Tag, eine Liste, daraus rechnet sich alles ----------
  const groesse = r => { const g = D0.auftrag[r.id]; if (g) return g; const n = V.tours?.[r.fn]?.steps.length || 3; return n <= 3 ? 'leicht' : n <= 4 ? 'normal' : 'schwer'; }, kosten = r => D0.groesse[groesse(r)];
  const start = alt => { const l = []; for (const [wer, rs] of Object.entries(D0.heute)) for (const id of rs) { const r = A.rezept(id); if (r) l.push({ r: id, wer, haus: hausVon(r), k: kosten(r), t: 0 }); } return { tag: heute(), era: S.era, setz: alt?.setz || {}, grenze: alt?.grenze || {}, extra: {}, boden: {}, liste: l, morgen: [], dran: [...(alt?.dran || []), ...(alt?.morgen || [])].slice(0, 12) }; };
  const sichern = () => { try { localStorage.setItem(KEY(), JSON.stringify(D)); } catch (e) { /* voll oder gesperrt, dann gilt es nur bis zum Schließen */ } };
  const laden = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY())); } catch (e) { d = null; } if (!d || typeof d !== 'object' || d.era !== S.era) d = null; const zahlen = o => Object.fromEntries(Object.entries(o || {}).filter(([k, n]) => /^[a-z]{2,20}$/.test(k) && Number.isFinite(n))), auftr = l => (Array.isArray(l) ? l : []).filter(x => x && A.rezept(x.r) && ki(x.wer));
    if (d) { d.setz = zahlen(d.setz); d.extra = zahlen(d.extra); d.boden = zahlen(d.boden); d.grenze = Object.fromEntries(Object.entries(d.grenze || {}).filter(([k, g]) => ki(k) && /^(nie|schwer|immer)$/.test(g))); d.morgen = auftr(d.morgen); d.dran = auftr(d.dran); d.liste = auftr(d.liste).filter(x => Number.isFinite(x.k)).slice(-200); }
    D = d && d.tag === heute() ? { ...start(), ...d } : start(d); sichern();
  };
  const tagNeu = () => { if (D.tag === heute()) return; D = start(D); sichern(); nachsehen(); melde(); };

  // ---------- Rechnen ----------
  // Was gerade läuft, zählt schon mit, Schritt für Schritt. Bricht jemand ab, ist nur das Getane verbraucht
  const teil = l => l.selbst != null ? l.selbst : l.von ? Math.min(1, l.schritt / l.von) : 0, zaehlt = l => (l.vonDir ? 1 : D0.routine) * kosten(l.r), laeuft = id => A.alle().reduce((s, l) => s + (l.phase !== 'fertig' && (l.wer === id || hausVon(l.r) === id || abtVon(l.r.id) === id) ? zaehlt(l) * teil(l) : 0), 0);
  // boden: Wer die Tagesmenge kleiner stellt, als heute schon verbraucht ist, hat heute nichts mehr übrig, aber auch keine Schulden. Mehr geben wirkt dann sofort
  const boden = (id, nur) => { const b = von(id); if (nur && b.benutzt <= b.tag) return; const x = rund(b.benutzt - (D.extra[id] || 0)); if (x > b.jeden) D.boden[id] = x; else delete D.boden[id]; };
  const von = id => {
    const tag = Math.max(0, Math.max(D.setz[id] ?? D0.tag[id] ?? D0.sonst, D.boden[id] || 0) + (D.extra[id] || 0)), benutzt = rund(D.liste.reduce((s, x) => s + (x.wer === id || x.haus === id || abtVon(x.r) === id ? x.k : 0), 0) + laeuft(id)), rest = Math.max(0, rund(tag - benutzt)), prozent = tag ? Math.round(rest / tag * 100) : 0;
    return { tag, benutzt, rest, prozent, lage: rest < D0.groesse.leicht ? 'leer' : rest <= tag * D0.knapp || rest < 2 ? 'knapp' : 'gut', extra: D.extra[id] || 0, jeden: D.setz[id] ?? D0.tag[id] ?? D0.sonst, fragt: ki(id) ? offen.has(id) : [...offen.values()].some(q => q.id === id) };
  };
  const mehrzahl = n => n === 1 ? '1 Auftrag' : `${n} Aufträge`, etwa = rest => rest < D0.groesse.leicht ? 'nichts mehr' : rest < 1 ? 'etwas Kleines' : rest < 2 ? 'einen Auftrag' : `etwa ${Math.floor(rest)} Aufträge`;
  const satz = id => { const b = von(id); return b.lage === 'leer' ? 'Für heute ist alles verbraucht' : `Heute noch genug für ${etwa(b.rest)}`; };
  // Reicht es für diesen Auftrag? Rückgabe: { geht, art: leer | haus | grenze, id: wessen Budget }
  const darf = (wer, r, ohneGrenze) => { r = typeof r === 'string' ? A.rezept(r) : r; if (!r || !ki(wer)) return { geht: true }; const k = kosten(r), g = D.grenze[wer] || 'nie'; if (von(wer).rest + 1e-6 < k) return { geht: false, art: 'leer', id: wer }; for (const h of [abtVon(r.id), hausVon(r)]) if (h && von(h).rest + 1e-6 < k) return { geht: false, art: 'haus', id: h }; if (!ohneGrenze && (g === 'immer' || g === 'schwer' && groesse(r) === 'schwer')) return { geht: false, art: 'grenze', id: wer }; return { geht: true }; };
  const meiste = (ids, k) => ids.map(id => [id, von(id).rest]).filter(x => x[1] >= k && von(x[0]).lage === 'gut').sort((a, b) => (A.lauf(b[0])?.vonDir ? 0 : 1) - (A.lauf(a[0])?.vonDir ? 0 : 1) || b[1] - a[1])[0]?.[0] || null;

  // ---------- Fragen und entscheiden ----------
  const fragtext = q => { const t = `„${q.l.r.titel}“`; return q.art === 'grenze' ? groesse(q.l.r) === 'schwer' ? `${t} ist ein schwerer Auftrag und zählt doppelt. Soll ich anfangen?` : `Du wolltest vorher gefragt werden. Soll ich mit ${t} anfangen?` : q.art === 'haus' ? `${abt(q.id) ? 'Die Abteilung' : 'Der Bereich'} ${name(q.id)} hat heute kein Budget mehr für ${t}. Was tun wir?` : von(q.id).lage === 'leer' ? `Mein Budget für heute ist leer. Was tun wir mit ${t}?` : `Mein Budget reicht heute nicht mehr für ${t}. Was tun wir?`; };
  const wege = q => q.art === 'grenze' ? [{ was: 'ja', t: 'Ja, anfangen', i: 'check' }, { was: 'nein', t: 'Nein, liegen lassen', i: 'close' }]
    : [{ was: 'mehr', t: 'Heute mehr geben', s: `${mehrzahl(D0.mehr)} dazu, nur heute`, i: 'plus' }, q.an && (q.art === 'haus' ? { was: 'leihen', t: `Von ${knapp(q.an)} leihen`, s: 'Dort bleibt heute genug übrig', i: 'team' } : { was: 'abgeben', t: `An ${name(q.an)} abgeben`, s: 'Dort ist heute noch Platz', i: 'team' }), { was: 'morgen', t: 'Morgen weiter', s: 'Der Auftrag bleibt vorgemerkt', i: 'uhr' }].filter(Boolean);
  const frage = (l, d) => {
    const k = kosten(l.r), q = { l, wer: l.wer, art: d.art, id: d.id, k, an: d.art === 'leer' ? meiste(V.kollegen.map(x => x.id).filter(x => x !== l.wer && darf(x, l.r, true).geht), k) : d.art === 'haus' ? meiste((abt(d.id) ? teams() : V.houses.map(h => h.id)).filter(h => h !== d.id), k + D0.mehr) : null };
    offen.set(l.wer, q); still.delete(l.wer); l.bFrage = q; l.satz = q.text = fragtext(q); V.zeit?.merk({ art: 'budget', wer: l.wer, haus: hausVon(l.r), titel: l.r.titel, satz: q.text }); A.pause(l.wer, true); V.sfx.pop(); melde(); if (S.set.voice && V.voice.state === 'idle') { V.avatar.redet(l.wer, true); V.voice.say([['nova', q.text]]); }
  };
  const los = l => { l.bFrage = null; l.bOk = true; l.satz = l.r.ich[Math.min(l.schritt, l.r.ich.length - 1)]; if (l.pause) A.pause(l.wer, false); };
  const mehr = (id, n = D0.mehr, leise) => { if (!kennt(id)) return; boden(id, true); D.extra[id] = rund(Math.max(-(von(id).jeden - 1), (D.extra[id] || 0) + n)); sichern(); if (!leise) { nachsehen(); melde(); } };
  // Nach jeder Änderung: Wer jetzt genug hat, macht von selbst weiter
  const nachsehen = () => { for (const q of [...offen.values()]) if (q.art !== 'grenze' && darf(q.wer, q.l.r, true).geht) { offen.delete(q.wer); los(q.l); } for (const l of A.alle()) if (l.bRuht && von(l.wer).lage !== 'leer') { l.bRuht = false; l.satz = l.r.ich[l.schritt] || l.satz; A.pause(l.wer, false); } };
  const entscheide = (wer, was) => {
    const q = offen.get(wer); if (!q) return false; const l = q.l, n = name(wer); offen.delete(wer); l.bFrage = null; const note = t => V.zeit?.merk({ art: was === 'nein' ? 'nein' : 'ja', wer, haus: hausVon(l.r), titel: l.r.titel, satz: t });
    if (was === 'mehr') { mehr(q.id, Math.max(D0.mehr, Math.ceil(q.k - von(q.id).rest)), true); note(`Du hast heute ${mehrzahl(D0.mehr)} mehr gegeben: ${name(q.id)}.`); const d = darf(wer, l.r, true); if (d.geht) los(l); else frage(l, d); }
    else if (was === 'leihen') { mehr(q.an, -D0.mehr, true); mehr(q.id, D0.mehr, true); note(`${name(q.id)} hat sich heute ${mehrzahl(D0.mehr)} von ${name(q.an)} geliehen.`); const d = darf(wer, l.r, true); if (d.geht) los(l); else frage(l, d); }
    else if (was === 'ja') { note('Du hast Ja gesagt.'); los(l); }
    else if (was === 'nein') { note('Du hast Nein gesagt.'); l.bEnde = 'Gut, den Auftrag lasse ich liegen.'; A.stopp(wer); }
    else if (was === 'abgeben') { l.bEnde = `${name(q.an)} macht das für mich fertig.`; note(l.bEnde); A.stopp(wer); const g = A.gib(l.r, q.an, true); hinweis(q.an, g?.sofort === false ? `Ich übernehme das von ${n}, gleich nach meinem jetzigen Auftrag.` : `Ich übernehme das von ${n}.`); }
    else if (was === 'morgen') { D.morgen.push({ r: l.r.id, wer }); for (const x of A.schlange(wer)) spaeter.add(x.nr); l.bEnde = 'Das mache ich morgen fertig. Es ist vorgemerkt.'; note(l.bEnde); A.stopp(wer); }
    V.sfx.ok(); V.spiel?.zaehl?.('budget'); sichern(); nachsehen(); melde(); return true;
  };
  const spaeter = new Set(); // Aufträge, die beim „Morgen weiter“ schon gewartet haben: Sie kommen ohne neue Frage mit auf morgen

  const dazu = `Danke. Ich darf heute ${mehrzahl(D0.mehr)} mehr machen.`;
  // Vor dem ersten Handgriff schaut jeder ins Budget. Was er sich selbst sucht, ist eingerechnet, aber mit leerem Budget ruht auch das
  const pruefe = l => {
    if (l.bOk || l.bFrage || l.selbst != null || l.phase === 'fertig') return; if (!l.vonDir) { if (von(l.wer).lage === 'leer' && !l.pause) { l.bRuht = true; l.satz = 'Mein Budget für heute ist leer. Morgen geht es weiter.'; A.pause(l.wer, true); } return; }
    if (spaeter.delete(l.nr)) { D.morgen.push({ r: l.r.id, wer: l.wer }); sichern(); l.bEnde = 'Auch das ist für morgen vorgemerkt.'; return A.stopp(l.wer); } const d = darf(l.wer, l.r); if (d.geht) l.bOk = true; else frage(l, d);
  };
  A.auf((was, l) => {
    if (was === 'tipp' || was === 'schlange' || !l) return; tagNeu(); const vor = von(l.wer).lage;
    if (was === 'pause') {
      if (l.du) { l.selbst = Math.min(1, l.schritt / l.von); if (l.bFrage) { offen.delete(l.wer); l.bFrage = null; l.satz = l.r.ich[l.schritt]; } melde(); } // selbst gemacht kostet kein Budget
      else if (!l.pause && l.selbst != null) { l.selbst = null; pruefe(l); melde(); }
      else if (!l.pause && l.bFrage) { const g = l.bFrage.art === 'grenze'; entscheide(l.wer, g ? 'ja' : 'mehr'); if (!g && l.bOk) hinweis(l.wer, dazu); } // „Weiter“ in einer Ansicht heißt: Es darf mehr sein
      else if (!l.pause && l.bRuht) { l.bRuht = false; l.satz = l.r.ich[l.schritt] || l.satz; mehr(l.wer); hinweis(l.wer, dazu); }
      return;
    }
    if (was === 'fertig') {
      if (l.bGebucht) return; l.bGebucht = true; if (offen.get(l.wer)?.l === l) offen.delete(l.wer); if (l.bEnde) { l.satz = l.bEnde; l.t = 6; } const k = rund(zaehlt(l) * teil(l)); if (k > 0) { D.liste.push({ r: l.r.id, wer: l.wer, haus: hausVon(l.r), k, t: Date.now(), ab: l.ohne ? 1 : 0 }); sichern(); }
      if (l.vonDir) { const b = von(l.wer); if (b.lage !== 'gut' && !l.bEnde && l.bLage !== b.lage) hinweis(l.wer, b.lage === 'leer' ? 'Das war mein letzter Auftrag für heute. Mein Budget ist leer.' : `Mein Budget wird knapp. Es reicht heute noch für ${etwa(b.rest)}.`); } melde(); return;
    }
    if (was === 'neu') { l.bLage = vor; if (!l.vonDir) pruefe(l); return; } if (!l.vonDir) return; if (was === 'schritt' && !l.bOk) pruefe(l); melde();
  });
  A.grund = (A.grund || 0) + 1; // zählt nicht als Zuschauer
  // Entscheiden geht auch mit Worten, getippt oder gesprochen: „mehr“, „morgen“, „an Nova“, „ja“, „nein“. Und wer fragt, wie viel noch geht, bekommt eine Antwort
  const sag = A.sag, verstehe = (id, text) => {
    const t = text.toLowerCase(), q = offen.get(id); if (A.verstehe(text, q ? 3 : 1).length || t.length > 90) return null;
    if (/\bbudget\b|wie ?viel.*(schaff|kannst|übrig|noch)|schaffst du (heute )?noch/.test(t) && !(q && /\bmehr\b/.test(t))) { if (id === 'nova' && /\b(wir|ihr|alle|team)\b/.test(t)) { const l = V.kollegen.filter(k => von(k.id).lage !== 'gut').map(k => k.name); return l.length ? `Bei ${l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0]} ist es knapp. Alle anderen haben heute noch genug.` : 'Alle haben heute noch genug.'; } const b = von(id); return b.lage === 'leer' ? 'Mein Budget für heute ist leer.' : `Ich schaffe heute noch ${etwa(b.rest)}.`; }
    if (!q) return null; const w = wege(q), hat = x => w.some(y => y.was === x), ab = hat('abgeben') ? 'abgeben' : hat('leihen') ? 'leihen' : '', wort = x => new RegExp(`\\b${name(x).toLowerCase()}\\b`).test(t);
    if (q.art === 'grenze') { const j = /^(ja,? |bitte )*(fang|leg)\w* (bitte |schon |ruhig |gern )*(an|los)[.!]*$/.test(t.trim()) || A.jaNein(text); /* „ja, aber erst Freitag“ ist kein Ja */ return j === true ? (entscheide(id, 'ja'), 'Danke, ich fange an.') : j === false ? (entscheide(id, 'nein'), 'Gut, dann nicht.') : /^(ja|ok|okay|passt|gerne?|mach|fang)(?![a-zäöüß])/.test(t) ? 'Soll ich jetzt anfangen? Tipp bitte auf eine der beiden Antworten.' : null; }
    if (/\bmorgen\b|\bheute nicht\b/.test(t)) { entscheide(id, 'morgen'); return 'Gut, das mache ich morgen fertig.'; } if (ab && !/\b(nicht|nie|niemals|kein\w*)\b/.test(t) && (/\b(abgeben|weitergeben|leihen|borgen)\b|\bgib\b.*\b(ab|weiter)\b/.test(t) || wort(q.an))) { const n = name(q.an); entscheide(id, ab); return ab === 'abgeben' ? `Gut, ${n} macht das für mich fertig.` : `Danke, wir leihen uns das von ${n}.`; } if (/\bmehr\b/.test(t) && !/\b(nicht|kein|nichts)\b/.test(t)) { entscheide(id, 'mehr'); return dazu; }
    return /^(ja|nein|ok|okay|passt)\b/.test(t) ? `Sag mir bitte, wie: ${w.map(x => `„${x.t}“`).join(' oder ')}.` : null;
  };
  A.sag = async function (id, text, bei) { const t = ki(id) ? verstehe(id, String(text)) : null; if (t) { S.stat.talks++; V.zeit?.merk({ art: 'gespraech', wer: id, haus: ki(id).haus, titel: `Du: ${String(text).slice(0, 90)}`, satz: t }); return { text: t }; } return sag.call(A, id, text, bei); };

  // ---------- Anzeige ----------
  const WORT = { gut: 'gut', knapp: 'knapp', leer: 'leer' }, lebe = (e, f) => { e.bdgNeu = f; lebt.add(e); f(); return e; };
  const melde = () => { for (const e of lebt) if (e.isConnected) { e.bdgDa = true; e.bdgNeu(); } else if (e.bdgDa) lebt.delete(e); else e.bdgNeu(); if (karte && offen.get(karte.frage.wer) !== karte.frage) { karte.remove(); karte = null; } bald(); for (const f of [...on]) try { f(); } catch (e) { console.error(e); } }, bald = () => { clearTimeout(gleich); gleich = setTimeout(zeigKarte, 50); }; let gleich = 0; // kurz warten: Baut eine Ansicht die Frage selbst ein, braucht es keine Karte
  // Der Balken: überall gleich. o.tipp === false: nur Anzeige (für Karten, die selbst ein Knopf sind) · o.name === false: ohne das Wort „Budget“ davor
  const balken = (id, o = {}) => {
    const t = o.tipp !== false, e = t ? btn('', 'bdg-b', x => { x.stopPropagation(); V.sfx.tap(); blatt(id); }) : el('span', 'bdg-b nur'), r = el('span', 'bdg-r'), i = el('i'), w = el('b'); if (!t) e.setAttribute('role', 'img'); if (o.name !== false) e.append(el('small', '', 'Budget')); r.append(i); e.append(r, w);
    return lebe(e, () => { const b = von(id); if (e.dataset.lage !== b.lage) e.dataset.lage = b.lage; const f = b.fragt; e.classList.toggle('fragt', f); i.style.transform = `translateX(${Math.min(0, b.prozent - 100)}%)`; w.textContent = f ? 'fragt' : WORT[b.lage]; e.setAttribute('aria-label', `Budget von ${name(id)}: ${WORT[b.lage]}. ${satz(id)}.${f ? ' Wartet auf deine Entscheidung.' : ''}${t ? ' Öffnen' : ''}`); });
  };
  // Ein Kästchen je Auftrag: So sieht man auf einen Blick, was noch da ist und wie viel ein Auftrag nimmt
  const kaestchen = id => { const e = el('div', 'bdg-q'); e.setAttribute('role', 'img'); return lebe(e, () => { const b = von(id), n = Math.min(48, Math.ceil(b.tag)); while (e.childElementCount > n) e.lastChild.remove(); while (e.childElementCount < n) { const x = el('span'); x.append(el('i')); const j = e.childElementCount, z = j / 8 | 0; x.style.gridColumnStart = j % 8 * 2 + 1 + z % 2; x.style.gridRowStart = z + 1; e.append(x); } [...e.children].forEach((x, i) => { x.firstChild.style.transform = `translateY(${(1 - Math.max(0, Math.min(1, b.rest - i))) * 101}%)`; x.classList.toggle('neu', i >= b.tag - b.extra); }); e.dataset.lage = b.lage; e.setAttribute('aria-label', `${satz(id)}. Heute ${mehrzahl(Math.round(b.tag))} eingeplant.`); }); };
  // Kleiner Zuruf eines KI-Kollegen oben am Rand, geht von selbst weg, ein Tipp öffnet sein Budget
  const hinweis = (wer, text) => { if (titel()) return; const e = btn('', 'toast bdg-t', () => { e.remove(); blatt(wer); }), t = el('span'); t.append(el('b', '', name(wer)), text); e.append(bild(wer), t); const h = document.getElementById('toasts'); h.append(e); while (h.children.length > 2) h.firstChild.remove(); setTimeout(() => e.remove(), 5600); };
  // Die Frage mit ihren Knöpfen, zum Einbauen in eine Ansicht. Ist sie irgendwo eingebaut, erscheint die Karte unten nicht
  const frageTeil = wer => { const q = offen.get(wer); if (!q) return null; const e = el('div', 'bdg-f'), k = el('div', 'bdg-w'); e.dataset.wer = wer; e.append(el('p', '', q.text)); wege(q).forEach((w, i) => { const b = btn('', i ? 'btn alt' : 'btn', () => entscheide(wer, w.was)), t = el('span'); b.dataset.was = w.was; t.append(el('b', '', w.t)); if (w.s) t.append(el('small', '', w.s)); b.append(ic(w.i), t); k.append(b); }); e.append(k); return e; };
  // Wer auf später verschoben ist, bleibt als kleiner Kopf am rechten Rand, wie bei Handy-Nachrichten. Ein Tipp holt die Frage zurück
  const zeigRand = () => { const l = titel() ? [] : [...offen.values()].filter(q => still.has(q.wer) && !gebaut(q.wer)); if (!l.length) { rand?.remove(); rand = null; return; } const k = l.map(q => q.wer).join(); if (rand?.wer === k) return; rand?.remove(); rand = el('div', 'bdg-rand'); rand.wer = k; for (const q of l) { const b = btn('', '', () => { V.sfx.tap(); still.delete(q.wer); melde(); karte?.querySelector('.bdg-w .btn')?.focus({ preventScroll: true }); }); b.append(bild(q.wer, { stand: 'fragt' }), el('i', '', '?')); b.setAttribute('aria-label', `${name(q.wer)} wartet auf deine Entscheidung zum Budget`); rand.append(b); } document.body.append(rand); };
  // Der Kopf am Rand sucht sich in Reichweite des Daumens eine Stelle, an der er weder Knöpfe noch Text verdeckt
  const legRand = neu => {
    if (!rand?.isConnected) return; const q = rand.getBoundingClientRect(), h = q.height, H = innerHeight; if (!q.width) return;
    const stoert = y => { let n = 0; for (const fx of [.1, .5, .9]) for (let fy = 4; fy < h; fy += Math.max(12, (h - 8) / 4)) { const m = document.elementsFromPoint(q.left + q.width * fx, y + fy).find(e => !rand.contains(e) && e.id !== 'world'); if (m?.closest('button,a[href],input,textarea,select,label,[role=button],[role=slider],form')) n += 3; else if (m?.closest('p,h1,h2,h3,li,b,small') && m.textContent.trim()) n++; } return n; };
    if (!neu && rand.dataset.da && stoert(q.top) < 3) return; let best = null; for (let y = H < 480 ? 64 : H * .34; y < H * .86 - h; y += 22) { const n = stoert(y) + Math.abs(y + h / 2 - H * .6) / H * 6; if (!best || n < best.n) best = { n, y }; } rand.dataset.da = 1; if (best) { rand.style.bottom = 'auto'; rand.style.top = best.y + 'px'; }
  };
  addEventListener('resize', () => legRand(true));
  const gebaut = wer => [...document.querySelectorAll('.bdg-f')].some(f => f.dataset.wer === wer && !f.closest('.bdg-k') && f.getClientRects().length);
  // Die KIRA-Taste gehört in jede Leiste unten: Wer lieber redet, sagt „morgen weiter“. Sie ersetzt die schwebende Taste, damit nichts verdeckt wird
  const kira = () => V.rede?.knopf?.({ text: 'Reden' }) || null;
  const zeigKarte = () => {
    zeigRand(); legRand(); const q = titel() ? null : [...offen.values()].find(x => !still.has(x.wer) && !gebaut(x.wer)); if (!q) { karte?.remove(); karte = null; return; } if (karte?.frage === q) { karte.mehr.textContent = offen.size > 1 ? `Danach ${offen.size === 2 ? 'wartet noch eine Frage' : `warten noch ${offen.size - 1} Fragen`}` : ''; return; }
    karte?.remove(); karte = el('section', 'bdg-k'); karte.frage = q; karte.setAttribute('role', 'alert'); karte.style.setProperty('--k', farbe(q.wer)); const h = el('header'), t = el('div'), f = frageTeil(q.wer), x = btn('Später', 'bdg-sp', spaeterFragen), u = el('div', 'bdg-ku'), k = kira(); t.append(el('b', '', `${name(q.wer)} hat angehalten`), f.querySelector('p'), karte.mehr = el('small')); x.setAttribute('aria-label', `Später entscheiden. ${name(q.wer)} wartet so lange`); h.append(bild(q.wer, { stand: 'fragt' }), t); u.append(x); if (k) u.append(k); karte.append(h, f, u); karte.mehr.textContent = offen.size > 1 ? `Danach ${offen.size === 2 ? 'wartet noch eine Frage' : `warten noch ${offen.size - 1} Fragen`}` : ''; document.body.append(karte);
  };
  const spaeterFragen = () => { const q = karte?.frage; if (!q) return; still.add(q.wer); V.sfx.tap(); zeigKarte(); };
  // Wer gerade etwas eintippen will, soll nicht über die Karte stolpern: Sie macht Platz und wartet am Rand
  addEventListener('focusin', e => { if (karte && e.target.matches?.('input:not([type=radio]):not([type=range]),textarea') && !karte.contains(e.target) && !e.target.closest('#sheet,#stage,#rede')) spaeterFragen(); });
  addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented || !karte || V.stage?.open || U.view || document.querySelector('.ringm')) return; e.preventDefault(); spaeterFragen(); }, true);

  // Drei Möglichkeiten nebeneinander, echte Auswahlknöpfe für Tastatur und Vorlesen. Die Freigabe benutzt sie auch
  const wahl = (frage, werte, jetzt, f, tief) => { const w = el('fieldset', 'bdg-s'), z = el('div'), n = 'bdg' + (++wahlNr); w.append(el('legend', '', frage)); for (const [v, t, aus] of werte) { const l = el('label'), i = el('input'); i.type = 'radio'; i.name = n; i.value = v; i.checked = v === jetzt; i.disabled = !!aus; i.onchange = () => { V.sfx.tap(); f(v); }; l.append(i, el('span', '', t)); z.append(l); } w.append(z); if (tief) w.append(tief); w.setze = v => { for (const i of w.querySelectorAll('input')) i.checked = i.value === v; }; return w; }; let wahlNr = 0;
  // Gibt es einen aufgenommenen Klickweg, heißt der Knopf „So geht das in Macro“. Sonst öffnet er eine kleine Übung und heißt auch so
  const macro = (id, text, knopf = V.tours?.[id] ? 'So geht das in Macro' : 'Kurz ausprobieren') => { const f = V.byId[id], w = el('div', 'bdg-m'); w.append(el('p', '', text)); if (f) { const b = btn('', 'btn alt', () => { V.sfx.tap(); V.game.play(f); }); b.append(ic('pfeil'), knopf); w.append(b); } return w; };
  const fuss = (a, ...k) => f => { const r = el('div', 'bdg-fu'); r.append(a, ...k); f.append(r); }; // KIRA steht schon im gemeinsamen Fußstreifen darunter

  // Ein KI-Kollege oder eine Abteilung
  const einzeln = id => {
    const k = ki(id), n = name(id), gib = btn('', 'btn', () => { mehr(id); V.sfx.ok(); V.zeit?.merk({ art: 'budget', wer: k ? id : '', haus: k ? k.haus : haus(id) ? id : abt(id).bereiche[0], titel: 'Budget', satz: `Heute ${mehrzahl(D0.mehr)} mehr für ${n}.` }); }); gib.append(ic('plus'), `Heute ${D0.mehr} mehr`);
    U.open('budget', farbe(id), b => {
      b.classList.add('bdg'); const kopf = el('div', 'bdg-h'), wort = el('p'), lage = el('em'), fr = el('div'), zusatz = el('div', 'bdg-z'), zt = el('span'), zw = btn('Zurücknehmen', 'btn alt mini', () => { V.sfx.tap(); D.extra[id] = 0; sichern(); melde(); }); zusatz.append(zt, zw); kopf.append(bild(id), wort, lage); kopf.style.setProperty('--k', farbe(id));
      const zahl = el('output'), stufe = d => btn(d < 0 ? 'Weniger' : 'Mehr', 'bdg-pm', () => { V.sfx.tap(); setz(id, von(id).jeden + d); }), ab = stufe(-1), auf = stufe(1), tag = el('div', 'bdg-j'), jt = el('span'); ab.replaceChildren(el('i', '', '−')); auf.replaceChildren(el('i', '', '+')); ab.setAttribute('aria-label', 'Jeden Tag einen Auftrag weniger'); auf.setAttribute('aria-label', 'Jeden Tag einen Auftrag mehr'); jt.append(el('b', '', 'Jeden Tag'), zahl); tag.append(jt, ab, auf);
      const tief = el('details', 'bdg-d'), sm = el('summary', '', 'Wofür heute?'), liste = el('ul'), vor = el('div'); tief.append(sm, liste, el('p', 'small', 'Ein leichter Auftrag zählt halb, ein schwerer doppelt. Was sich ein KI-Kollege zwischendurch selbst sucht, ist schon eingerechnet. Machst du etwas selbst, kostet es nichts.'));
      b.append(fr, kopf, kaestchen(id), zusatz, vor, tag); if (k) b.append(wahl(`Vor welchen Aufträgen fragt ${n} dich?`, [['nie', 'Vor keinem'], ['schwer', 'Vor schweren'], ['immer', 'Vor jedem']], D.grenze[id] || 'nie', v => { D.grenze[id] = v; sichern(); })); b.append(tief, macro(D0.macro.grenze, 'In Macro gibt es heute eine Grenze fürs ganze Team. Eigene Grenzen für einzelne KI-Kollegen werden gerade gebaut.'), macro(D0.macro.rest, 'Wie viel noch da ist, siehst du in Macro unter Nutzung.', 'Zeig mir die Nutzung'));
      let altFrage = null, altListe = -1, altVor = -1; const probe = el('i', 'bdg-lebt'); probe.hidden = true; b.append(probe);
      lebe(probe, () => {
        const x = von(id), q = k ? offen.get(id) : null; if (q !== altFrage) { altFrage = q; fr.replaceChildren(...(q ? [frageTeil(id)] : [])); fr.hidden = !q; gib.hidden = !!q; } kopf.hidden = false; wort.textContent = k ? x.lage === 'leer' ? 'Mein Budget für heute ist leer.' : `Ich schaffe heute noch ${x.rest < 1 ? 'etwas Kleines' : etwa(x.rest)}.` : `${satz(id)}.`; lage.textContent = WORT[x.lage]; kopf.dataset.lage = x.lage;
        zusatz.hidden = !x.extra; zt.textContent = x.extra > 0 ? `Heute ${x.extra} dazubekommen` : `Heute ${-x.extra} verliehen`; zahl.textContent = mehrzahl(x.jeden); ab.disabled = x.jeden <= D0.klein; auf.disabled = x.jeden >= D0.gross;
        const l = D.liste.filter(y => y.wer === id || y.haus === id || abtVon(y.r) === id); if (l.length !== altListe) { altListe = l.length; liste.replaceChildren(...(l.length ? l.slice(-12).reverse().map(y => { const r = A.rezept(y.r), z = el('li'), g = el('span', 'bdg-g ' + groesse(r)); g.append(el('i'), el('i')); z.append(g, el('span', '', r.titel), el('small', '', y.ab ? 'abgebrochen' : k ? groesse(r) : name(y.wer))); return z; }) : [el('li', '', 'Heute war noch nichts zu tun.')])); }
        const m = D.morgen.filter(y => y.wer === id); if (m.length !== altVor) { altVor = m.length; vor.className = m.length ? 'bdg-v' : ''; vor.replaceChildren(...(m.length ? [el('b', '', 'Für morgen vorgemerkt'), ...m.map(y => { const z = el('div'), r = A.rezept(y.r); z.append(el('span', '', r.titel), btn('Doch heute', 'btn alt mini', () => { V.sfx.tap(); D.morgen = D.morgen.filter(o => o !== y); if (von(id).rest < kosten(r)) mehr(id, D0.mehr, true); sichern(); nachsehen(); A.gib(r, id, true); melde(); })); return z; })] : [])); vor.hidden = !m.length; }
      });
    }, { title: k ? `Budget von ${n}` : `Budget: ${n}`, sub: k ? k.macht : 'Was KI-Kollegen hier heute noch schaffen', foot: fuss(btn('Alle', 'btn alt bdg-al', () => { V.sfx.tap(); alle(k ? 0 : 1); }), gib), leave: zu }); zeigKarte(); return U.body;
  }, zu = () => setTimeout(zeigKarte, 30);
  // Alle auf einen Blick, ohne Zahlentafel: Bild, Name, ein Satz, ein Balken. Wer auf dich wartet, steht oben
  const alle = (tab = 0) => {
    U.open('budget', '#4757b8', b => {
      b.classList.add('bdg'); const ids = (tab ? teams() : V.kollegen.map(k => k.id)), rang = id => { const x = von(id); return x.fragt ? 0 : { leer: 1, knapp: 2, gut: 3 }[x.lage]; }, l = el('div', 'bdg-l'); ids.map((id, i) => [id, rang(id), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).forEach(([id]) => { const z = btn('', 'bdg-e', () => { V.sfx.tap(); einzeln(id); }), t = el('span'), s = el('small'); t.append(el('b', '', name(id)), s, balken(id, { tipp: false, name: false })); z.append(bild(id), t); l.append(lebe(z, () => { const x = von(id); z.dataset.lage = x.fragt ? 'fragt' : x.lage; s.textContent = x.fragt ? 'Wartet auf deine Entscheidung' : x.lage === 'leer' ? 'Für heute verbraucht' : `Noch ${etwa(x.rest)}`; })); }); b.append(l);
    }, { title: 'Budget für heute', sub: 'So viel schaffen deine KI-Kollegen noch', tabs: ['KI-Kollegen', 'Abteilungen'], tab, onTab: alle, foot: fuss(btn('Fertig', 'btn', () => { V.sfx.tap(); U.close(); })), leave: zu }); zeigKarte(); return U.body;
  };
  const blatt = id => kennt(id) ? einzeln(id) : alle(id === 'abteilungen' ? 1 : 0), setz = (id, n) => { if (!kennt(id) || !Number.isFinite(n)) return; D.setz[id] = Math.max(D0.klein, Math.min(D0.gross, Math.round(n))); boden(id); sichern(); nachsehen(); melde(); return von(id); };

  V.budget = {
    kira, von, setz, mehr, satz, balken, kaestchen, blatt, darf, kosten, groesse, wahl, macro, fuss, auf(f) { on.add(f); return () => on.delete(f); },
    // Offene Fragen: Text und Wege zum Selberzeichnen, oder gleich das fertige Element mit Knöpfen
    offen: wer => wer ? offen.get(wer) || null : [...offen.values()], frage: frageTeil, wege: wer => offen.has(wer) ? wege(offen.get(wer)) : [], entscheide,
    grenze: id => D.grenze[id] || 'nie', setzGrenze(id, g) { if (ki(id) && /^(nie|schwer|immer)$/.test(g)) { D.grenze[id] = g; sichern(); melde(); } }, get morgen() { return D.morgen.map(x => ({ ...x, r: A.rezept(x.r) })); },
  };
  // Im Gespräch mit KIRA gelten dieselben Worte. js/rede.js lädt erst danach, deshalb beim Laden der Seite anmelden
  addEventListener('load', () => {
    const kann = V.rede?.kann, erste = () => { const l = [...offen.values()]; return l.find(q => !still.has(q.wer)) || l[0]; }, antwort = m => { const q = erste(); return q && verstehe(q.wer, m.input) || false; }; if (!kann) return;
    kann({ worte: /\bmehr\b/i, wenn: () => offen.size && erste().art !== 'grenze', beispiel: 'Heute mehr geben', tun: antwort }); kann({ worte: /\bmorgen\b|\bheute nicht\b|abgeben|weitergeben|leihen|borgen|\bgib\b/i, wenn: () => offen.size && erste().art !== 'grenze', beispiel: 'Morgen weiter', tun: antwort }); kann({ worte: /^(ja|nein|fang an|lieber nicht)\b/i, wenn: () => offen.size && erste().art === 'grenze' && !A.fragen().length, beispiel: 'Ja, anfangen', tun: antwort });
    kann({ worte: /\bbudgets?\b/i, tun: m => { const t = m.input.toLowerCase(), k = V.kollegen.find(k => t.includes(k.name.toLowerCase())); blatt(k?.id); return k ? `${k.name}: ${satz(k.id)}.` : 'So viel schaffen deine KI-Kollegen heute noch.'; } });
  });
  laden(); G.on('reload', () => { offen.clear(); still.clear(); laden(); melde(); });
  // Neuer Tag, und was gestern auf morgen verschoben wurde, kommt jetzt als Erstes dran
  setInterval(() => { if (document.hidden) return; tagNeu(); if (titel()) { if (karte) zeigKarte(); return; } if (!bereit) { bereit = true; melde(); } else if (offen.size || karte || rand) zeigKarte(); if (D.dran.length && A.alle().length) { const l = D.dran.splice(0); sichern(); for (const x of l) A.gib(x.r, x.wer, true); hinweis(l[0].wer, `Guten Morgen. Ich mache weiter mit „${A.rezept(l[0].r).titel}“, wie ausgemacht.`); } }, 3000);
}
