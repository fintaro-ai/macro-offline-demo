// Prüft die Level: alle Verweise, die Texte, und spielt zehn Level bis zum Ende. Aufruf: node tools/pruefen/level.js
// NUR=daten ohne Browser · NUR=handy oder NUR=pc eine Hälfte (ist der Rechner voll, beide nacheinander) · LEVEL=start-1,plan-1 nur diese Level, für Läufe unter einer Minute · URL=http://localhost:8125 · BILD=<ordner> legt Bilder ab
const fs = require('fs'), path = require('path'), vm = require('vm'), wurzel = path.join(__dirname, '../..'), fehler = [], sagt = t => { fehler.push(t); console.error('FEHLER', t); }, NUR = process.env.NUR || '';

// ---------- 1. Daten ----------
const lies = () => {
  const c = { console: { ...console, error() { } }, localStorage: { getItem: () => null, setItem() { } }, document: { createElement: () => ({ getContext: () => ({}) }) }, matchMedia: () => ({ matches: false }), location: { search: '' }, URLSearchParams, setTimeout }; c.window = c; c.V = { firmen: { start() { }, schluessel: k => k, an: 'start' } }; vm.createContext(c);
  const los = f => { try { vm.runInContext(fs.readFileSync(path.join(wurzel, f), 'utf8'), c, { filename: f }); } catch (e) { sagt(`${f}: ${e.message}`); } };
  ['data/firma.js', 'data/runde.js', 'data/kollegen.js', 'data/abteilungen.js', 'data/spiel.js', 'data/level.js', 'js/state.js', ...['halle', 'post', 'markt', 'uhr', 'werk', 'funk', 'schreib', 'wurzel', 'halla', 'tor', 'werft', 'kraft', 'neu', 'touren'].map(x => `data/${x}.js`)].forEach(los); return c.V;
};
const daten = () => {
  const V = lies(), W = V.levelwelten, ids = new Set(), benutzt = new Set(), haeuser = new Set(), rezept = fn => V.levelauftraege.find(r => r.fn === fn) || V.auftraege.find(r => r.fn === fn), sicht = new Set(fs.readdirSync(path.join(wurzel, 'js/sicht')).map(f => f.slice(0, -3))), moebel = ['pflanzen', 'bilder', 'teppich', 'licht', 'kaffee', 'tische'], farben = ['warm', 'garten', 'nacht'];
  const weg = (wo, fn) => { if (!V.byId[fn]) return sagt(`${wo}: Funktion ${fn} gibt es nicht`); if (!V.tours[fn]) return sagt(`${wo}: kein Klickweg für ${fn}`); if (!['da', 'bau'].includes(V.byId[fn].status)) sagt(`${wo}: ${fn} gibt es laut Katalog noch nicht (${V.byId[fn].status})`); return V.tours[fn]; };
  const person = (wo, id) => { if (!V.people[id]) sagt(`${wo}: Person ${id} gibt es nicht`); };
  if (W.length !== 8) sagt(`acht Welten erwartet, ${W.length} gefunden`); let zahl = 0, richtig = 0, falsch = 0;
  for (const w of W) {
    person(w.id, w.wer); const normal = w.level.filter(l => !l.pruefung), pr = w.level.filter(l => l.pruefung); if (normal.length < 5 || normal.length > 7) sagt(`${w.id}: ${normal.length} Level, erlaubt sind fünf bis sieben`); if (pr.length !== 1 || !w.level.at(-1).pruefung) sagt(`${w.id}: genau eine Prüfung am Ende erwartet`);
    if (w.einstufung.length !== 3) sagt(`${w.id}: drei Fragen zur Einstufung erwartet`); for (const f of w.einstufung) if (f.opts.filter(o => o[1]).length !== 1) sagt(`${w.id}: „${f.frage}“ braucht genau eine richtige Antwort`);
    for (const g of w.gaben) { if (g.ab > w.level.length * 3) sagt(`${w.id}: Gabe ab ${g.ab} Sternen ist nicht erreichbar`); if (g.art === 'kollege' ? !V.kollegen.some(k => k.id === g.was) : g.art === 'farbe' ? !farben.includes(g.was) : g.art === 'ansicht' ? !sicht.has(g.was) : g.art === 'zimmer' ? !(g.was === 'empfang' || V.houses.some(h => h.id === g.was)) || !moebel.includes(g.moebel) : true) sagt(`${w.id}: Gabe ${g.art} ${g.was} gibt es nicht`); }
    for (const l of w.level) {
      zahl++; if (ids.has(l.id)) sagt(`${l.id} doppelt`); ids.add(l.id); person(l.id, l.wer); for (const k of ['titel', 'lage', 'ziel', 'nutzen']) if (!l[k]) sagt(`${l.id}: ${k} fehlt`);
      const wege = l.tun.filter(t => t.fn), kis = wege.filter(t => t.ki), schritte = wege.reduce((s, t) => s + (V.tours[t.fn]?.steps.length || 0), 0); if (l.tun.length > 4 || !wege.length) sagt(`${l.id}: ein bis vier Handgriffe erwartet`); if (!kis.length) sagt(`${l.id}: nichts zum Abgeben, der dritte Stern wäre nicht erreichbar`); if (kis.length === wege.length) sagt(`${l.id}: alles abgegeben, der zweite Stern wäre nicht in einem Durchgang erreichbar`); if (schritte > 15) sagt(`${l.id}: ${schritte} Schritte sind zu viel für drei Minuten`);
      for (const t of l.tun) {
        if (t.fn) { const x = weg(l.id, t.fn); benutzt.add(t.fn); haeuser.add(V.byId[t.fn]?.house); if (!t.satz) sagt(`${l.id}: Satz zu ${t.fn} fehlt`); if (t.ki && x) { const r = rezept(t.fn), bei = t.ki.bei ?? x.steps.length - 1; if (!r) sagt(`${l.id}: kein Auftrag für ${t.fn}`); else { if (r.ich.length !== x.steps.length) sagt(`Auftrag ${r.fn}: ${r.ich.length} Sätze für ${x.steps.length} Schritte`); if (!V.kollegen.some(k => k.id === r.wer)) sagt(`Auftrag ${r.fn}: ${r.wer} gibt es nicht`); } if (bei < 0 || bei >= x.steps.length) sagt(`${l.id}: Rückfrage bei ${bei} liegt außerhalb`); if (!t.ki.beleg?.length || !t.ki.warum) sagt(`${l.id}: Beleg oder Begründung fehlt`); if (!t.ki.gut && !t.ki.neu) sagt(`${l.id}: Satz nach dem Berichtigen fehlt`); t.ki.gut ? richtig++ : falsch++; } }
        else if (t.frage) { person(l.id, t.von); if (t.opts.filter(o => o[1]).length !== 1 || t.opts.some(o => !o[2])) sagt(`${l.id}: Entscheidung braucht eine richtige Antwort und zu jeder eine Folge`); } else sagt(`${l.id}: leerer Handgriff`);
        if (l.pruefung) { if (!t.fn || !t.bitte || t.statt?.length !== 2) sagt(`${l.id}: Prüfung braucht Bitte, Weg und zwei andere Wege`); else { person(l.id, t.wer); t.statt.forEach(f => weg(l.id, f)); if (t.statt.includes(t.fn)) sagt(`${l.id}: ${t.fn} steht auch bei den falschen Wegen`); } }
      }
    }
  }
  for (const h of V.houses) if (!haeuser.has(h.id) && h.id !== 'wurzel') sagt(`Bereich ${h.id} kommt in keinem Level vor`); const alle = Object.keys(V.tours).filter(id => V.byId[id]), nie = alle.filter(id => !benutzt.has(id));
  // Texte: Alltagswörter, keine Gedankenstriche, keine Emojis, nichts Verbotenes
  const texte = []; (function geh(x, wo) { if (typeof x === 'string') { if (/\s/.test(x)) texte.push([wo, x]); } else if (x && typeof x === 'object') for (const k in x) geh(x[k], Array.isArray(x) ? wo : `${wo}.${x.id || k}`); })([W, V.levelauftraege], 'level');
  for (const [wo, t] of texte) { if (/[–—]|\s-\s/.test(t)) sagt(`Gedankenstrich in ${wo}: ${t}`); if (/\p{Extended_Pictographic}/u.test(t)) sagt(`Emoji in ${wo}: ${t}`); if (/fintaro/i.test(t)) sagt(`Verbotenes Wort in ${wo}`); if (/\b(Sie|Ihnen|Ihr) (können|haben|müssen)\b/.test(t)) sagt(`Anrede in ${wo}: ${t}`); if (/"|'/.test(t)) sagt(`Gerade Anführungszeichen in ${wo}: ${t}`); for (const s of t.split(/(?<=[.!?:])\s/)) if (s.split(/\s+/).length > 20) sagt(`Langer Satz in ${wo}: ${s}`); }
  for (const f of ['js/level.js', 'js/sicht/level.js', 'data/level.js', 'css/level.css', 'css/sicht/level.css']) if (fs.existsSync(path.join(wurzel, f))) { const t = fs.readFileSync(path.join(wurzel, f), 'utf8'); if (/fintaro/i.test(t)) sagt(`Verbotenes Wort in ${f}`); if (/\b(alert|confirm|prompt|print)\(|window\.open|\bfetch\(|XMLHttpRequest|[–—]/.test(t)) sagt(`Nicht erlaubt in ${f}: ${t.match(/.{30}(\b(alert|confirm|prompt|print)\(|window\.open|\bfetch\(|XMLHttpRequest|[–—]).{20}/)?.[0]}`); }
  console.log(`${W.length} Welten, ${zahl} Level, ${benutzt.size} von ${alle.length} Klickwegen, Vorlagen der KI: ${richtig} richtig, ${falsch} mit Fehler`); if (nie.length) console.log('Nicht dabei:', nie.join(' ')); return V;
};

// ---------- 2. Zehn Level bis zum Ende, fünf am Handy und fünf am Computer ----------
// Gespielt wird über die sichtbaren Knöpfe. Der Prüfer kennt aus data/level.js nur, welche Antwort passt.
const URLS = (process.env.URL || 'http://localhost:8125').replace(/\/$/, ''), GROESSEN = { handy: [390, 844], pc: [1366, 768] };
const PLAN = {
  handy: [['start-1', 'zusammen', true], ['post-2', 'allein', true], ['kunde-p', 'allein', true], ['wissen-1', 'zeig', true], ['schutz-1', 'zusammen', false]],
  pc: [['plan-1', 'allein', true], ['ki-p', 'allein', true], ['schutz-p', 'allein', false], ['firma-1', 'zusammen', true], ['firma-p', 'allein', true]],
};
// LEVEL=start-2,plan-3:allein:selbst spielt genau diese, abwechselnd am Handy und am Computer (HANDY=1 oder PC=1: alle dort). Ohne Angabe „zusammen“ und mit Abgeben
if (process.env.LEVEL) { const fest = Object.values(PLAN).flat(), l = process.env.LEVEL.split(',').map(t => { const [id, art, s] = t.split(':'); return !art && fest.find(x => x[0] === id) || [id, art || 'zusammen', s !== 'selbst']; }), wo = i => process.env.HANDY ? 0 : process.env.PC ? 1 : i % 2; for (const [k, n] of ['handy', 'pc'].entries()) { PLAN[n] = l.filter((x, i) => wo(i) === k); if (!PLAN[n].length) delete PLAN[n]; } }
const spiele = async (p, id, art, abgeben, weg) => {
  const wo = `${id} (${art})`, t0 = Date.now(), bis = t0 + (art === 'zeig' ? 150000 : 60000); await weg(); await p.waitForSelector('#lv[data-ort=karte] #lv-los'); const l = await p.evaluate(id => V.level.level(id), id);
  if (await p.textContent('#lv-titel') !== l.titel) return sagt(`${wo}: falsche Karte offen: ${await p.textContent('#lv-titel')}`); await p.click(`#lv .lv-arten [data-art=${art}]`); await p.click('#lv-los'); let gab = false, sah = '', geuebt = art !== 'zeig';
  // Drei KI-Kollegen stecken schon in einer eigenen Frage. Das Level darf darauf nicht ewig warten
  if (abgeben) await p.evaluate(() => { const A = V.arbeit; let n = 0; for (const r of A.auftraege) { const x = A.lauf(r.wer); if (n > 2 || !r.frag || x && x.phase !== 'fertig') continue; A.gib(r, r.wer, false); const y = A.lauf(r.wer); y.schritt = r.frag.bei; y.t = 0; n++; } });
  const tipp = q => p.click(q, { timeout: 2500 }).then(() => true, () => false); // kommt eine Frage der KI dazwischen, sieht der Prüfer eben noch einmal hin
  for (;;) {
    if (Date.now() > bis) return sagt(`${wo}: kommt nicht zum Ende, zuletzt ${sah}`);
    const s = await p.evaluate(() => {
      const da = q => { const e = document.querySelector(q); return !!e && !!e.offsetParent; }, text = q => document.querySelector(q)?.textContent || '', lv = document.getElementById('lv');
      return { ort: V.level.laeuft?.ort || lv?.dataset.ort, buehne: V.stage.open, fertig: da('#stage .lv-fertig #next'), frage: da('#lv .fk .ja') ? text('#lv .fk-f') : '', wahl: [...document.querySelectorAll('#lv .lv-wahl .lv-o:not([disabled])')].map(b => b.textContent), bitte: text('#lv .lv-bitte'), ab: da('#lv .lv-ab'), haupt: da('#lv .lv-haupt'), leute: document.querySelectorAll('#lv button.lv-p').length };
    }); sah = JSON.stringify(s).slice(0, 160);
    if (s.ort === 'ergebnis') break;
    if (s.buehne) { if (s.fertig) await tipp('#stage .lv-fertig #next'); else if (art !== 'zeig') { await p.evaluate(() => V.solver?.solve?.()); await p.waitForTimeout(160); } else if (!geuebt && await p.evaluate(() => !!V.solver?.ui?.regler) && await tipp('#stage #jetzt-du')) { geuebt = true; const wird = async (a, u) => { await p.waitForFunction(u => V.solver?.ui?.art === u, u, { timeout: 6000 }).catch(() => { }); const s = await p.evaluate(() => [V.level.laeuft?.art, V.solver?.ui?.art]); if (s[0] !== a || s[1] !== u) sagt(`${wo}: Wechsel auf ${a} kommt auf der Bühne nicht an: ${s}`); }; await wird('zusammen', 'selbst'); if (await p.evaluate(() => V.stage.open) && await tipp('#stage #zeig')) await wird('zeig', 'zeigt'); } else if (geuebt && await p.evaluate(() => !!V.solver?.ui && V.solver.ui.art !== 'zeigt')) await tipp('#stage #zeig'); /* „Jetzt du“ gilt auch für den nächsten Handgriff */ else await p.waitForTimeout(300); continue; }
    if (s.frage) { const t = l.tun.find(t => t.ki?.frage === s.frage); if (!t) return sagt(`${wo}: Frage steht nicht in den Daten: ${s.frage}`); await p.waitForTimeout(420); await tipp(t.ki.gut ? '#lv .fk .ja' : '#lv .fk .nein'); }
    else if (s.wahl.length) { const t = s.bitte ? l.tun.find(t => s.bitte.includes(t.bitte)) : l.tun.find(t => t.opts?.some(o => o[0] === s.wahl[0])), gut = s.bitte ? await p.evaluate(fn => V.byId[fn].name, t.fn) : t.opts.find(o => o[1])[0]; await p.evaluate(g => [...document.querySelectorAll('#lv .lv-o')].find(b => b.textContent === g).click(), gut); }
    else if (s.ab && abgeben && !gab) { await p.waitForTimeout(420); gab = await tipp('#lv .lv-ab'); }
    else if (s.haupt) await tipp('#lv .lv-haupt'); else if (s.leute) await tipp('#lv button.lv-p'); else await p.waitForTimeout(200);
  }
  const soll = 1 | (art === 'allein' ? 2 : 0) | (gab ? 4 : 0), ist = await p.evaluate(id => ({ b: V.level.bits(id), an: document.querySelectorAll('#lv .lv-sterne .an').length, nutzen: document.querySelector('#lv .lv-nutzen')?.textContent, weiter: document.querySelector('#lv .lv-haupt')?.textContent, zeit: V.zeit.alle(e => e.art === 'level' && e.lv === id).length }), id);
  if (ist.b !== soll) sagt(`${wo}: Sterne ${ist.b}, erwartet ${soll}`); if (ist.an !== [1, 2, 4].filter(x => soll & x).length) sagt(`${wo}: ${ist.an} Sterne im Ergebnis zu sehen`); if (ist.nutzen !== l.nutzen) sagt(`${wo}: Nutzen fehlt im Ergebnis`); if (!/Nächstes Level|Weiter zu|Zur Karte/.test(ist.weiter)) sagt(`${wo}: kein Knopf zum nächsten Level`); if (!ist.zeit) sagt(`${wo}: kein Eintrag für den Rückblick`);
  console.log(`  ${wo}: geschafft, ${ist.an} von 3 Sternen, ${Math.round((Date.now() - t0) / 1000)} s`); return true;
};
const browser = async () => {
  const { chromium } = require('playwright'), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await Promise.all(Object.keys(PLAN).filter(n => !NUR || NUR === n).map(async n => {
    const [w, h] = GROESSEN[n], mob = n === 'handy', c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }), p = await c.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', e => sagt(`${n}: ${e.message}`));
    const bild = async x => { if (process.env.BILD) { fs.mkdirSync(process.env.BILD, { recursive: true }); await p.screenshot({ path: path.join(process.env.BILD, `level-${n}-${x}.png`) }); } }, auf = async () => { await p.goto(`${URLS}/index.html?stufe=1&sicht=level`); await p.waitForFunction(() => window.V?.sicht?.an === 'level' && document.getElementById('lk-weiter') && (document.getElementById('wahl')?.childElementCount || !document.body.classList.contains('title')), null, { timeout: 40000 }); await p.evaluate(() => { V.S.set.live = 'bild'; V.S.set.voice = false; });
      if (await p.evaluate(() => document.body.classList.contains('title'))) await p.click('#go-quiet'); }; // wer schon einmal da war, kommt ohne Startseite direkt auf die Karte
    try {
      await auf(); let erst = true;
      for (const [id, art, ab] of PLAN[n]) await spiele(p, id, art, ab, async () => { if (erst && id === 'start-1') { erst = false; await p.click('#lk-weiter'); } else { erst = false; await p.evaluate(id => V.level.zu() ?? V.level.spiele(id), id); } }); await bild('ergebnis');
      // Zurück auf der Karte: Sterne, Weg und nächster Schritt stimmen
      await p.keyboard.press('Escape'); await p.waitForFunction(() => !V.level.offen); await p.waitForTimeout(1700); await bild('karte'); const ids = PLAN[n].map(x => x[0]);
      const k = await p.evaluate(ids => ({ da: ids.filter(i => document.getElementById('lk-' + i)?.classList.contains('da')).length, gold: ids.filter(i => document.querySelector(`[data-g="${i}"]`)?.classList.contains('an')).length, jetzt: document.querySelector('.lk-n.jetzt')?.dataset.l, soll: V.level.stand().naechstes, sterne: +document.querySelector('#lk-sterne b').textContent, von: V.level.stand().sterne }), ids);
      if (k.da !== ids.length || k.gold !== ids.length) sagt(`${n}: Karte zeigt ${k.da} geschaffte Level und ${k.gold} goldene Wegstücke, erwartet ${ids.length}`); if (k.jetzt !== k.soll) sagt(`${n}: Karte zeigt ${k.jetzt} als Nächstes, richtig wäre ${k.soll}`); if (k.sterne !== k.von) sagt(`${n}: Karte zeigt ${k.sterne} Sterne statt ${k.von}`);
      // Drei Tage später: Stand noch da, tägliches Level wartet, Rückblick geht
      await p.evaluate(() => { const s = V.firmen.schluessel('kira-level'), d = JSON.parse(localStorage.getItem(s)); for (const x of Object.values(d.l)) x.t -= 3 * 864e5; d.tag = null; localStorage.setItem(s, JSON.stringify(d)); }); await auf();
      const m = await p.evaluate(() => ({ s: V.level.stand().sterne, t: V.level.taeglich()?.id, k: !!document.getElementById('lk-heute') })); if (m.s !== k.von) sagt(`${n}: nach dem Neuladen ${m.s} statt ${k.von} Sterne`); if (!m.t || !m.k) sagt(`${n}: „Heute auffrischen“ fehlt nach drei Tagen`);
      if (!await p.evaluate(id => V.level.rueckblick(id), ids[0])) sagt(`${n}: Rückblick auf ${ids[0]} geht nicht auf`); else { await p.waitForSelector('#lv[data-ort=rueckblick] .lv-fw input'); if (!await p.textContent('#lv .lv-text')) sagt(`${n}: Rückblick ohne Text`); await bild('rueckblick'); await p.keyboard.press('Escape'); await p.waitForFunction(() => !V.level.offen); }
      // Eine Welt überspringen: drei Fragen, dann geht es dahinter weiter
      const welt = await p.evaluate(() => V.level.level(V.level.stand().naechstes).welt); await p.evaluate(w => V.level.einstufung(w), welt); const fragen = await p.evaluate(w => V.level.welt(w).einstufung.map(f => f.opts.find(o => o[1])[0]), welt); for (const g of fragen) await p.evaluate(g => [...document.querySelectorAll('#lv .lv-o')].find(b => b.textContent === g).click(), g); await p.waitForTimeout(420); await p.click('#lv .lv-haupt'); await p.waitForFunction(() => !V.level.offen);
      const nun = await p.evaluate(() => V.level.level(V.level.stand().naechstes)?.welt); if (nun === welt) sagt(`${n}: Welt ${welt} lässt sich nicht überspringen`); console.log(`${n}: ${ids.length} Level gespielt, ${m.s} Sterne, täglich ${m.t}, „${welt}“ übersprungen`);
    } catch (e) { sagt(`${n}: ${e.message.split('\n')[0]}`); await bild('abbruch').catch(() => { }); }
    await c.close();
  })); await b.close();
};

daten(); (NUR === 'daten' ? Promise.resolve() : browser()).catch(e => sagt(e.message)).finally(() => { console.log(fehler.length ? `${fehler.length} Fehler` : 'Alles in Ordnung'); process.exitCode = fehler.length ? 1 : 0; });
