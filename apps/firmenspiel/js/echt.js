// Echte Daten: liest auf Wunsch aus dem eigenen Macro der Person, die spielt, über deren Macro-Connector in claude.ai.
// Gelesen wird nur nach einem Tipp, angezeigt nur im Gespräch, gespeichert wird nichts. Schreiben kann das Spiel genau eines: eine Aufgabe, nach eigenem Knopfdruck.
{
  const SERVER = 'test', TOOL = 'ExecuteCode', ART = { post: 'die neuesten Mails', halle: 'die Kanäle mit den letzten Nachrichten', werk: 'die zuletzt geänderten Aufgaben', funk: 'die letzten Anrufe', halla: 'was eure KI-Kollegen zuletzt gemacht haben', schreib: 'die zuletzt geänderten Dokumente', uhr: 'die Termine der nächsten sieben Tage' };
  let mcp = null; const on = [];

  // Das Leseprogramm läuft im Macro-Backend mit den Rechten der angemeldeten Person
  const lesen = art => `// Read-only: newest items of one kind for a list with links.
type Zeile = { t: string; s: string; z: string; u: string; neu: boolean };
export async function main({ macro }: CodeContext) {
  const art: string = ${JSON.stringify(art)}, out: Zeile[] = [];
  if (art === "uhr") {
    const a = new Date(), e = new Date(a.getTime() + 7 * 864e5);
    for await (const o of macro.calendar.occurrences({ start: a.toISOString(), end: e.toISOString(), maxItems: 40 })) {
      if (!(o.contributesToAvailability || o.role) || o.occurrence.isCancelled) continue;
      const z = o.occurrence.time; out.push({ t: await o.event.title(), s: "", z: z.kind === "timed" ? z.startsAt : z.startDate, u: "", neu: false });
      if (out.length > 5) break;
    }
    return { data: out };
  }
  const p = art === "post" ? await macro.workspace.page({ includeTypes: ["email"], emailView: "inbox", limit: 6 })
    : art === "halle" ? await macro.workspace.page({ includeTypes: ["channel"], limit: 6 })
    : art === "werk" ? await macro.workspace.page({ includeTypes: ["document"], df: { l: { dst: "task" } }, limit: 6 })
    : art === "funk" ? await macro.workspace.page({ includeTypes: ["call"], limit: 6 })
    : art === "halla" ? await macro.workspace.page({ includeTypes: ["agent_session"], limit: 6 })
    : await macro.workspace.page({ includeTypes: ["document"], limit: 6 });
  for (const i of p.items) {
    if (i.type === "email") out.push({ t: i.subject || "Ohne Betreff", s: i.senderName || i.senderEmail || "", z: "", u: i.entity.webUrl(), neu: !i.isRead });
    else if (i.type === "channel") out.push({ t: i.name || "Direktnachricht", s: "", z: "", u: i.entity.webUrl(), neu: false });
    else if (i.type === "document") out.push({ t: i.name, s: "", z: "", u: i.entity.webUrl(), neu: false });
    else if (i.type === "agent_session") out.push({ t: i.name || "Agentenlauf", s: "", z: "", u: i.entity.webUrl(), neu: false });
    else if (i.type === "call") { const d = i.snapshot.data as any; out.push({ t: d.customName || d.channelName || "Anruf", s: "", z: d.startedAt || "", u: i.entity.webUrl(), neu: false }); }
  }
  return { data: out };
}`;
  const anlegen = name => `// Creates one private task after the person pressed the button for it.
export async function main({ macro }: CodeContext) {
  const t = await macro.tasks.create({ name: ${JSON.stringify(name)}, shareWithTeam: false });
  return { data: { u: t.webUrl() } };
}`;

  const lauf = async source => {
    const r = await mcp.callTool(SERVER, TOOL, { source }); let p = r?.payload ?? r; if (typeof p === 'string') p = JSON.parse(p); if (p?.result === undefined && r?.result?.content) p = JSON.parse(r.result.content.find(c => c.type === 'text').text);
    if (p?.status !== 'succeeded') throw { code: 'programm', message: String(p?.error?.message || p?.error || p?.status || '') }; return p.result?.data;
  };
  const wort = e => ({ server_not_connected: 'In deinem Claude ist kein Macro-Connector verbunden. Unter Einstellungen, Connectors kannst du ihn hinzufügen.', needs_reauth: 'Dein Macro-Connector braucht eine neue Anmeldung. Das geht in Claude unter Einstellungen, Connectors.', not_granted: 'Ohne deine Freigabe sehe ich deine echten Daten nicht. Die Übung mit den Beispieldaten geht trotzdem.', cancelled: 'Abgebrochen. Es wurde nichts gelesen.', rate_limited: 'Macro braucht eine kurze Pause. Versuch es gleich noch einmal.' }[e?.code] || 'Dein Macro hat gerade nicht geantwortet. Versuch es gleich noch einmal.');
  const zeit = z => { if (!z) return ''; const tag = z.length === 10, d = tag ? new Date(...z.split('-').map((n, i) => n - (i === 1))) : new Date(z); return isNaN(d) ? '' : d.toLocaleString('de-AT', { weekday: 'short', day: 'numeric', month: 'short', ...(tag ? {} : { hour: '2-digit', minute: '2-digit' }) }); };
  const link = u => /^https:\/\//.test(u || '') ? u : '';

  V.echt = {
    ART, on: f => on.push(f), get da() { return !!mcp; }, kann: id => !!mcp && !!ART[id],
    init(ns) { if (!ns) return; mcp = ns; on.forEach(f => f()); },
    wort, lauf,
    async liste(id) { const l = await lauf(lesen(id)); return (Array.isArray(l) ? l : []).slice(0, 6).map(x => ({ t: String(x.t || ''), s: [x.s, zeit(x.z)].filter(Boolean).map(String).join(', '), u: link(x.u), neu: !!x.neu })); },
    // Kleine Karte über jeder Ansicht: aus einem Satz im Spiel wird erst nach diesem Knopf eine echte Aufgabe
    frag(text) {
      if (!mcp || !text?.trim()) return; const el = V.el, U = V.ui, alt = document.getElementById('echtk'); alt?.remove(); const name = text.trim().replace(/\s+/g, ' ').slice(0, 140), k = el('section', ''), p = el('p', '', 'Soll das eine echte Aufgabe in deinem Macro werden?'), q = el('p', 'q', `„${name}“`), z = el('div', 'z'), st = el('p', 'small'); st.setAttribute('role', 'status'); k.id = 'echtk'; k.setAttribute('aria-label', 'In deinem Macro anlegen');
      const zu = U.btn('Nein, danke', 'btn alt', () => k.remove()), ja = U.btn('Anlegen', 'btn', async () => { ja.disabled = true; st.textContent = 'Wird angelegt …'; try { const u = await V.echt.aufgabe(name); V.sfx.ok(); p.textContent = 'Die Aufgabe liegt jetzt in deinem Macro.'; st.textContent = 'Nur du siehst sie.'; ja.remove(); zu.textContent = 'Fertig'; if (u) { const a = el('a', 'btn', 'Öffnen'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; z.append(a); } } catch (e) { ja.disabled = false; st.textContent = wort(e); } });
      z.append(zu, ja); k.append(p, q, st, z); document.body.append(k);
    },
    // Abschnitt im Menü: verbunden oder nicht, und was das heißt
    teil() {
      const el = V.el, U = V.ui, S = V.S, w = el('div', 'echtt'); if (!mcp) { w.append(el('p', 'small', 'Alles läuft mit erfundenen Beispieldaten. Öffnest du das Spiel in Claude mit verbundenem Macro, kannst du hier echte Aufgaben anlegen und deine echten KI-Kollegen ansehen.')); return w; }
      const r = el('div', 'set'), l = el('span', '', 'Nach jedem Auftrag fragen'), s = U.btn('', 'sw', () => { S.set.echt = !S.set.echt; s.setAttribute('aria-checked', S.set.echt); V.G.save(); }); l.append(el('span', 'small', 'Soll daraus auch eine echte Aufgabe in deinem Macro werden?')); s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', !!S.set.echt); s.setAttribute('aria-label', 'Nach jedem Auftrag fragen, ob er auch in deinem Macro angelegt wird'); r.append(l, s);
      const aus = el('div', 'list'), b = U.btn('Meine echten KI-Kollegen ansehen', 'btn alt', async () => { b.disabled = true; aus.replaceChildren(el('p', 'small', 'Macro wird gefragt …')); try { const x = await V.echt.liste('halla'); aus.replaceChildren(...(x.length ? x.map(i => { const a = el(i.u ? 'a' : 'div', 'ag'), t = el('span'); if (i.u) { a.href = i.u; a.target = '_blank'; a.rel = 'noopener'; } t.append(el('b', '', i.t), el('span', 's', i.s || 'Letzter Lauf')); a.append(t); return a; }) : [el('p', 'small', 'Hier war noch kein KI-Kollege an der Arbeit.')])); } catch (e) { aus.replaceChildren(el('p', 'small', wort(e))); } b.disabled = false; });
      w.append(r, b, aus); return w;
    },
    async aufgabe(name) { const r = await lauf(anlegen(name)); return link(r?.u); },
  };
}
