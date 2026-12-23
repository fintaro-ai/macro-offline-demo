// Spielstand: lebt im Browser, wird je Person mit der Datenbank der Seite abgeglichen. Regeln des Spiels stehen hier, ohne Oberfläche.
V.fns = []; V.byId = {}; V.firmen.start();
V.add = (house, list) => list.forEach(f => { f.house = V.move[f.id] || house; f.i = V.fns.length; V.fns.push(f); V.byId[f.id] = f; });

{
  const KEY = () => V.firmen.schluessel('chefsache-1'), now = () => Date.now();
  const fresh = () => ({ v: 2, era: 0, punkte: 0, learned: {}, built: Object.fromEntries(V.houses.map(h => [h.id, 1])), agents: [], quota: 100, wish: [], kap: 0, kapFertig: {}, weg: 0, wegZeit: 0, wann: 0, moebel: {}, fort: [], runde: { tag: 0, los: {}, fertig: 0 }, ki: { fertig: [], gesagt: 0, laeufe: [], schlange: [] }, serie: { n: 0, tag: 0 }, quest: 0, intro: false, finale: false,
    set: { mute: false, all: false, voice: false, fast: false, help: false, echt: false, spiel: true, q: 'auto', sicht: '', live: '', macro: '', avatar: '', thema: '', schrift: '' }, stat: { orders: 0, auto: 0, yes: 0, wrong: 0, talks: 0, rounds: 0 }, met: {}, log: [], t: now() });
  const on = {}; let saveT = 0, dirty = false;
  const S = V.S = fresh();

  const clean = d => { // alte oder fremde Stände nur mit bekannten Feldern übernehmen
    const f = fresh(); if (!d || typeof d !== 'object') return f;
    const num = (x, a, lo = 0, hi = 1e7) => Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : a;
    // Laufende Aufträge der KI-Kollegen: nur bekannte Felder. Ob es Auftrag und Kollegen noch gibt, prüft js/arbeit.js beim Fortsetzen
    const zahl = ['nr', 'schritt', 't', 'statt', 'weit', 'wann', 'seit', 'fragtSeit', 'gezahlt', 'ab'], wahr = ['vonDir', 'gefragt', 'ja', 'ohne', 'pause', 'du', 'gesehen'], text = ['satz', 'hinweis', 'wort'], laeufe = l => (Array.isArray(l) ? l : []).filter(x => typeof x?.id === 'string' && typeof x?.wer === 'string').slice(0, 20).map(x => {
      const o = { id: x.id.slice(0, 30), wer: x.wer.slice(0, 20) }; for (const k of zahl) if (Number.isFinite(x[k])) o[k] = num(x[k], 0, -1, 9e15); for (const k of wahr) if (typeof x[k] === 'boolean') o[k] = x[k]; for (const k of text) if (typeof x[k] === 'string') o[k] = x[k].slice(0, 600);
      if (/^(schaut|geht|tut|fragt|fertig)$/.test(x.phase)) o.phase = x.phase; if (Number.isFinite(x.plan?.d)) o.plan = { d: x.plan.d, h: num(x.plan.h, 9, 0, 23), m: num(x.plan.m, 0, 0, 59), text: String(x.plan.text || '').slice(0, 80) }; if (Array.isArray(x.log)) o.log = x.log.filter(e => typeof e?.t === 'string').slice(-12).map(e => ({ t: e.t.slice(0, 300), wann: num(e.wann, 0, 0, 9e15) })); return o; });
    f.era = num(d.era, 0); f.punkte = num(d.punkte, 0); f.quota = num(d.quota, 100, 0, 100); f.kap = Math.round(num(d.kap, 0, 0, V.kapitel.length - 1)); f.weg = Math.round(num(d.weg, 0, 0, V.kapitel[f.kap].schritte.length)); f.runde = { tag: Math.round(num(d.runde?.tag, 0, 0, 4)), los: {}, fertig: num(d.runde?.fertig, 0) }; for (const e of (V.runden || []).flat()) if (/^(passt|aendern|weiter)$/.test(d.runde?.los?.[e.id])) f.runde.los[e.id] = d.runde.los[e.id]; for (const k of V.kapitel) if (d.kapFertig?.[k.id]) f.kapFertig[k.id] = num(d.kapFertig[k.id], 1, 1); f.wegZeit = num(d.wegZeit, 0); f.wann = num(d.wann, 0, 0, 9e15); if (f.weg >= V.kapitel[f.kap].schritte.length) f.kapFertig[V.kapitel[f.kap].id] ||= 1; for (const [h, l] of Object.entries(d.moebel || {})) if (Array.isArray(l) && /^[a-z]{2,12}$/.test(h)) f.moebel[h] = l.filter(x => typeof x === 'string').slice(0, 20); f.fort = (Array.isArray(d.fort) ? d.fort : []).filter(x => typeof x === 'string').slice(-50); f.ki = { gesagt: num(d.ki?.gesagt, 0), fertig: (Array.isArray(d.ki?.fertig) ? d.ki.fertig : []).filter(x => typeof x?.id === 'string' && typeof x?.wer === 'string').slice(-20).map(x => ({ id: x.id.slice(0, 30), wer: x.wer.slice(0, 20), t: num(x.t, now(), 0, 9e15), ...x.gesehen === true && { gesehen: true } })), laeufe: laeufe(d.ki?.laeufe), schlange: laeufe(d.ki?.schlange) }; f.serie = { n: Math.round(num(d.serie?.n, 0, 0, 9999)), tag: Math.round(num(d.serie?.tag, 0, 0, 1e6)) }; f.quest = d.v === 2 ? num(d.quest, 0, 0, 99) : 0; f.intro = !!d.intro; f.finale = !!d.finale; f.t = num(d.t, now(), 0, 9e15);
    for (const [k, l] of Object.entries(d.learned || {})) f.learned[k] = { s: num(l?.s, 1, 1, 3), n: num(l?.n, 1, 1) };
    f.agents = (Array.isArray(d.agents) ? d.agents : []).filter(a => a && V.roles[a.role] && V.houses.some(h => h.id === a.house)).slice(0, 20).map(a => ({ id: String(a.id), name: String(a.name).slice(0, 20), role: a.role, house: a.house, lv: num(a.lv, 1, 1, 3), seed: num(a.seed, 1), done: num(a.done, 0) }));
    f.wish = (Array.isArray(d.wish) ? d.wish : []).filter(x => typeof x === 'string').slice(0, 400);
    for (const h of Object.keys(V.people)) if (d.met?.[h]) f.met[h] = 1; for (const k of Object.keys(f.set)) f.set[k] = k === 'q' ? (/^[1-4]$/.test(d.set?.q) ? String(d.set.q) : 'auto') : k === 'sicht' ? (/^[a-z-]{2,20}$/.test(d.set?.sicht || '') ? d.set.sicht : '') : k === 'live' ? (/^(auto|live|bild)$/.test(d.set?.live) ? d.set.live : '') : k === 'macro' ? (/^https:\/\/[^\s]{4,300}$/.test(d.set?.macro) ? d.set.macro : '') : k === 'avatar' || k === 'thema' || k === 'schrift' ? (/^[a-z]{2,20}$/.test(d.set?.[k] || '') ? d.set[k] : '') : !!d.set?.[k]; if (Array.isArray(d.set?.zuletzt)) f.set.zuletzt = d.set.zuletzt.filter(x => typeof x === 'string' && /^[a-z-]{2,20}$/.test(x)).slice(0, 4); for (const k of Object.keys(f.stat)) f.stat[k] = num(d.stat?.[k], 0);
    f.log = (Array.isArray(d.log) ? d.log : []).filter(x => typeof x === 'string').slice(-12); return f;
  };
  const G = V.G = {
    on: (n, f) => ((on[n] ||= []).push(f), G), emit: (n, ...a) => { (on[n] || []).forEach(f => f(...a)); return G; },
    load() { try { const d = JSON.parse(localStorage.getItem(KEY())); if (d) { Object.assign(S, clean(d)); G.still(); } } catch (e) { /* ohne Speicher spielt es sich genauso, nur ohne Fortsetzung */ } },
    adopt(d) { Object.assign(S, clean(d)); G.still(); G.emit('stand').emit('reload'); }, // „stand“: ein anderer Spielstand gilt, laufende Aufträge kommen daraus
    save(quiet) { S.t = now(); dirty = !quiet || dirty; clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY(), JSON.stringify(S)); } catch (e) { } if (dirty) { dirty = false; G.emit('saved'); } }, 250); },
    // Tag, Schritt oder Entscheidung geändert: beim Abgleich zwischen Geräten gilt der neuere Stand, nicht der weitere
    schritt() { S.wann = now(); G.save(); },
    // Vor dem Wechsel der Firma sofort sichern, danach den Stand der neuen Firma holen. Einstellungen wie Ton und Ansicht gelten für alle
    sofort() { G.emit('sichern'); clearTimeout(saveT); try { localStorage.setItem(KEY(), JSON.stringify(S)); } catch (e) { /* dann eben ohne */ } },
    neueFirma() { const set = S.set; let neu = true; try { neu = !localStorage.getItem(KEY()); } catch (e) { /* dann als neu begrüßen */ } Object.assign(S, fresh()); G.load(); S.set = set; S.intro = true; G.save(true); G.emit('stand').emit('reload'); return neu; },
    merge(d) { // Stand von einem anderen Gerät: nie etwas Gelerntes verlieren. Nach „Von vorn beginnen“ zählt die neuere Runde (era).
      const o = clean(d); if (o.era < S.era) return false; if (o.era > S.era) { const set = S.set; Object.assign(S, o); S.set = set; S.ki.laeufe = []; S.ki.schlange = []; G.save(true); G.emit('stand').emit('reload'); return true; } const ahead = Object.keys(o.learned).length > Object.keys(S.learned).length; let ch = false;
      for (const [k, l] of Object.entries(o.learned)) { const m = S.learned[k]; if (!m || l.s > m.s || l.n > m.n) { S.learned[k] = { s: Math.max(l.s, m?.s || 1), n: Math.max(l.n, m?.n || 1) }; ch = true; } }
      for (const h of Object.keys(o.built)) if (!S.built[h]) { S.built[h] = 1; ch = true; }
      if (o.serie.tag > S.serie.tag) { S.serie = o.serie; ch = true; } if (o.ki.gesagt > S.ki.gesagt) { S.ki = { ...o.ki, laeufe: S.ki.laeufe, schlange: S.ki.schlange }; ch = true; } /* was gerade läuft, läuft nur auf diesem Gerät, sonst käme es doppelt */ S.fort = [...new Set([...S.fort, ...o.fort])].slice(-50); if (S.agents.some(a => S.fort.includes(a.id))) { S.agents = S.agents.filter(a => !S.fort.includes(a.id)); ch = true; } for (const h in o.moebel) { const l = [...new Set([...(S.moebel[h] || []), ...o.moebel[h]])]; if (l.length !== (S.moebel[h] || []).length) { S.moebel[h] = l; ch = true; } } for (const a of o.agents) if (!S.fort.includes(a.id) && !S.agents.some(b => b.id === a.id) && S.agents.length < G.maxAgents()) { S.agents.push(a); ch = true; }
      const w = [...new Set([...S.wish, ...o.wish])]; if (w.length !== S.wish.length) { S.wish = w; ch = true; }
      for (const k of Object.keys(o.met)) if (!S.met[k]) { S.met[k] = 1; ch = true; }
      if (ahead) { S.punkte = Math.max(S.punkte, o.punkte); ch = true; } if (o.quest > S.quest) { S.quest = o.quest; ch = true; } if (o.wann > S.wann || !o.wann && !S.wann && (o.kap > S.kap || o.kap === S.kap && o.weg > S.weg)) { for (const k of ['kap', 'weg', 'wegZeit', 'runde', 'wann']) S[k] = o[k]; ch = true; } for (const k in o.kapFertig) if (!S.kapFertig[k]) { S.kapFertig[k] = o.kapFertig[k]; ch = true; } if (o.intro && !S.intro) { S.intro = true; ch = true; } S.finale ||= o.finale;
      if (ch) { G.save(true); G.emit('reload'); } return ch;
    },
    reset() { const keep = S.set, era = S.era + 1; for (const k of ['chefsache-tickets', 'chefsache-leben']) try { localStorage.removeItem(V.firmen.schluessel(k)); } catch (e) { /* nichts zu löschen */ } Object.assign(S, fresh()); S.era = era; S.set = { ...keep, all: false }; G.save(); G.emit('stand').emit('reset').emit('reload'); },
    house: id => V.houses.find(h => h.id === id), head: id => V.people[V.houses.find(h => h.id === id)?.head || { empfang: 'clara', server: 'kira', runde: 'kira' }[id]], fnsOf: id => V.fns.filter(f => f.house === id),
    isBuilt: id => !!S.built[id], isLearned: id => !!S.learned[id],
    count: () => V.fns.reduce((n, f) => n + (S.learned[f.id] ? 1 : 0), 0),
    maxAgents: () => Object.keys(S.built).length * 2,
    hireCost: () => 30 + S.agents.length * 10, upCost: a => a.lv >= 3 ? 0 : a.lv * 50,
    freeDesk: id => { const used = S.agents.filter(a => a.house === id).length; return used < 2; },
    log(t) { S.log.push(t); S.log = S.log.slice(-12); },
    earn(n) { S.punkte += n; G.emit('punkte', n); },
    // Ergebnis eines gespielten Handgriffs
    finish(f, stars, isOrder) {
      const first = !S.learned[f.id], l = S.learned[f.id] ||= { s: stars, n: 0 }; l.n++; l.s = Math.max(l.s, stars);
      const helper = S.agents.filter(a => a.house === f.house && a.role === 'pruefer').length;
      const gain = (first ? 12 : isOrder ? 5 : 1) + stars * (first ? 3 : isOrder ? 2 : 0) + (isOrder ? helper * 2 : 0);
      if (isOrder) S.stat.orders++; G.earn(gain); if (first) { G.log(`„${f.name}“ ausprobiert`); G.emit('learned', f); } G.emit('gemacht', f);
      G.quest(); G.save(); return { first, gain, all: G.count() === V.fns.length };
    },
    hire(role, house) {
      const c = G.hireCost(); if (S.punkte < c || S.agents.length >= G.maxAgents() || !G.freeDesk(house)) return null;
      const used = new Set(S.agents.map(a => a.name)), name = V.names.find(n => !used.has(n)) || 'Agent', seed = 1 + V.names.indexOf(name) * 3 + S.agents.length;
      const a = { id: 'a' + now().toString(36) + S.agents.length, name, role, house, lv: 1, seed, done: 0 };
      S.punkte -= c; S.agents.push(a); G.log(`${name} eingestellt als ${V.roles[role].name}`); G.emit('punkte', -c); G.emit('hired', a); G.quest(); G.save(); return a;
    },
    fire(id) { const a = S.agents.find(a => a.id === id); if (!a) return; S.agents = S.agents.filter(b => b !== a); S.fort = [...S.fort, id].slice(-50); S.punkte += 15; G.emit('punkte', 15); G.emit('fired', a); G.save(); },
    upgrade(id) { const a = S.agents.find(a => a.id === id), c = a && G.upCost(a); if (!c || S.punkte < c) return false; S.punkte -= c; a.lv++; G.emit('punkte', -c); G.save(); return true; },
    move(id, house) { const a = S.agents.find(a => a.id === id); if (!a || !G.freeDesk(house) || !S.built[house]) return false; a.house = house; G.emit('moved', a); G.save(); return true; },
    // Was kann eine Assistenz gerade tun? Nur Gelerntes, in der eigenen Abteilung, mit Koordination auch woanders.
    jobFor(a) {
      const can = h => V.fns.filter(f => f.house === h && S.learned[f.id]); let l = can(a.house);
      if (!l.length && S.agents.some(m => m.role === 'manager')) l = V.fns.filter(f => S.built[f.house] && S.learned[f.id]);
      return l.length ? l[Math.random() * l.length | 0] : null;
    },
    autoDone(a, f) { a.done++; S.stat.auto++; const g = 1 + a.lv + S.agents.filter(b => b.house === f.house && b.role === 'pruefer').length; G.earn(g); G.save(true); return g; },
    // Zeit, in der niemand zugeschaut hat: Agenten arbeiten weiter, aber nur so weit das Kontingent reicht.
    offline() {
      const min = Math.min(480, (now() - S.t) / 6e4), w = S.agents.filter(a => a.role === 'worker' && G.jobFor(a)); if (min < 3) return null;
      S.quota = Math.min(100, S.quota + min); if (!w.length) return { min, runs: 0, gain: 0 };
      const runs = Math.floor(Math.min(min * w.length * .5, 20 + min * .5)); let gain = 0; for (let i = 0; i < runs; i++) { const a = w[i % w.length]; a.done++; gain += 1 + a.lv; }
      S.stat.auto += runs; S.punkte += gain; G.log(`${runs} Aufgaben erledigt, während du weg warst`); G.save(); return { min, runs, gain };
    },
    // Nach dem Kundenauftrag: kleine Ziele, eins nach dem anderen. Jedes bringt ein paar Punkte.
    quests: [
      { t: 'Frag jemanden im Team etwas, mit der Stimme oder getippt', ok: () => S.stat.talks >= 1, gift: 10, geh: 'reden' },
      { t: 'Erledige drei Bitten aus „Wartet auf dich“', ok: () => S.stat.orders >= 3, gift: 15, geh: 'melden' },
      { t: 'Stell deinen ersten KI-Kollegen ein', ok: () => S.agents.length >= 1, gift: 15, geh: 'team' },
      { t: 'Ruf alle Abteilungen zur Morgenrunde bei KIRA', ok: () => S.stat.rounds >= 1, gift: 15, geh: 'runde' },
      { t: 'Entscheide eine Rückfrage deiner KI-Kollegen', ok: () => S.stat.yes + S.stat.wrong >= 1, gift: 15, geh: 'tisch' },
      { t: 'Probier in jeder Abteilung etwas aus', ok: () => V.houses.every(h => V.fns.some(f => f.house === h.id && S.learned[f.id])), gift: 30, geh: 'haus' },
      { t: 'Merk dir drei Funktionen für deine eigene Firma vor', ok: () => S.wish.length >= 3, gift: 20, geh: 'suche' },
      { t: 'Bring alle Lichter am KI-Server zum Leuchten', ok: () => G.count() >= V.fns.length, gift: 100, geh: 'haus' },
    ],
    still() { let q; while ((q = G.quests[S.quest]) && q.ok()) S.quest++; },
    quest() { if (S.weg < V.auftrag.length) return; let q; while ((q = G.quests[S.quest]) && q.ok()) { S.quest++; S.punkte += q.gift; G.emit('punkte', q.gift); G.emit('quest', q); } },
    state: () => JSON.parse(JSON.stringify(S)),
  };
}
// Kleiner Helfer für Elemente, den alle Oberflächenteile benutzen
V.el = (tag, cls, text, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; e.append(...kids); return e; };
// Aufgenommene Bildschirmbilder liegen zu fünft untereinander auf Bögen. V.bild(name) schneidet eines aus und gibt seine Adresse, geladen wird erst bei Bedarf.
{
  const lager = new Map(), adr = {}, laeuft = {};
  const bogen = n => { let p = lager.get(n); if (p) { lager.delete(n); lager.set(n, p); return p; } p = new Promise((ja, nein) => { const i = new Image(); i.onload = () => ja(i); i.onerror = () => { lager.delete(n); nein(new Error('Bogen fehlt: ' + n)); }; i.src = `packs/${n}.webp`; }); lager.set(n, p); if (lager.size > 5) lager.delete(lager.keys().next().value); return p; };
  V.bild = n => { if (!n) return Promise.resolve(''); const s = n.replace(/\.webp$/, ''), p = V.packs?.[s]; if (adr[s] || !p) return Promise.resolve(adr[s] || ''); return laeuft[s] ||= bogen(p[0]).then(i => new Promise(ja => { const c = document.createElement('canvas'); c.width = p[2]; c.height = p[3]; c.getContext('2d').drawImage(i, 0, p[1], p[2], p[3], 0, 0, p[2], p[3]); c.toBlob(b => { ja(adr[s] = b ? URL.createObjectURL(b) : ''); c.width = c.height = 0; }, 'image/webp', .9); })).catch(() => '').finally(() => { delete laeuft[s]; }); };
}
