/**
 * Test brain: behaves like the brain server (six tools, rights per
 * department or project, proposals instead of direct writes). Search here is
 * keyword ranking (BM25) over the bundled notes; released proposals are kept
 * as an overlay in the demo store.
 *
 * Rights per note: department (top folder) OR one of its projects
 * (`projekte: [...]` in the header). Whoever is in the department sees all of
 * it; whoever is only in a project sees only the notes assigned to that
 * project, also from other departments.
 */
import { newId } from '../id';
import { readJson, updateJson, writeJson } from '../store';
import { BEREICHE, DATEIEN, PROJEKTE } from './data';
import { allePersonen, seedPerson, vierAugenBereiche } from './personen';
import type {
  BrainAdapter,
  BrainDatei,
  BrainFilter,
  BrainNutzer,
  BrainTreffer,
  Vorschlag,
  VorschlagArt,
  VorschlagEingabe,
  VorschlagEinschaetzung,
  VorschlagRisiko,
} from './types';

type Overlay = Record<
  string,
  {
    inhalt: string;
    geaendert: string;
    durch: string;
    vorher: string | null;
    vorschlag?: string;
  }[]
>;
const OVERLAY = 'brain-overlay';
const VORSCHLAEGE = 'brain-vorschlaege';

// ---------- helpers ----------
function liste(wert?: string) {
  return (wert || '')
    .replace(/[[\]]/g, '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

function parse(pfad: string, raw: string): BrainDatei {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta: Record<string, string> = {};
  let body = raw;
  if (m) {
    body = m[2];
    for (const line of m[1].split('\n')) {
      const i = line.indexOf(':');
      if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return {
    pfad,
    bereich: pfad.split('/')[0],
    projekte: liste(meta.projekte).filter((id) => PROJEKTE[id]),
    titel: meta.titel || (pfad.split('/').pop() ?? pfad).replace(/\.md$/, ''),
    autor: meta.autor || 'unbekannt',
    aktualisiert: meta.aktualisiert || '',
    tags: liste(meta.tags),
    inhalt: body.trim(),
    quelle: meta.quelle,
  };
}

/** In the department: sees all of it (explicitly chosen approvers included). */
function inAbteilung(u: BrainNutzer, id: string) {
  const b = BEREICHE[id];
  return Boolean(
    b &&
      (b.gruppen.some((g) => u.gruppen.includes(g)) ||
        u.gruppen.includes(`freigabe:${id}`))
  );
}
function inProjekt(u: BrainNutzer, id: string) {
  return Boolean(PROJEKTE[id]?.gruppen.some((g) => u.gruppen.includes(g)));
}
/** Departments the person sees as a whole */
export function sichtbareBereiche(u: BrainNutzer) {
  return Object.keys(BEREICHE).filter((id) => inAbteilung(u, id));
}
function meineProjekte(u: BrainNutzer) {
  return Object.keys(PROJEKTE).filter((id) => inProjekt(u, id));
}
/** May the person see this note? Department or one of its projects. */
export function darfSehen(
  u: BrainNutzer,
  d: { bereich: string; projekte?: string[] }
) {
  return (
    inAbteilung(u, d.bereich) ||
    (d.projekte ?? []).some((id) => inProjekt(u, id))
  );
}
function passt(d: { bereich: string; projekte?: string[] }, f?: BrainFilter) {
  if (f?.abteilung && d.bereich !== f.abteilung) return false;
  if (f?.projekt && !(d.projekte ?? []).includes(f.projekt)) return false;
  return true;
}
/** Every note the person may see (optionally narrowed) */
function sichtbareDateien(u: BrainNutzer, f?: BrainFilter) {
  return [...alleDateien().entries()]
    .map(([p, raw]) => ({ raw, d: parse(p, raw) }))
    .filter(({ d }) => darfSehen(u, d) && passt(d, f));
}
/**
 * Whoever is in an approver group of the department may release. When IT
 * chose approvers for a department explicitly (rights matrix), only they
 * count: they carry `freigabe:<bereich>`, everyone else
 * `keine-freigabe:<bereich>`.
 */
export function darfFreigeben(u: BrainNutzer, bereich: string) {
  const b = BEREICHE[bereich];
  // An approver must see the department, or they'd decide on knowledge they don't know.
  if (!b || !inAbteilung(u, bereich)) return false;
  if (u.gruppen.includes(`keine-freigabe:${bereich}`)) return false;
  if (u.gruppen.includes(`freigabe:${bereich}`)) return true;
  return b.freigeber.some((g) => u.gruppen.includes(g));
}

function alleDateien(): Map<string, string> {
  const map = new Map<string, string>(DATEIEN.map((d) => [d.pfad, d.inhalt]));
  const ov = readJson<Overlay>(OVERLAY, {});
  for (const [pfad, versionen] of Object.entries(ov)) {
    const last = versionen[versionen.length - 1];
    if (last) map.set(pfad, last.inhalt);
  }
  return map;
}

/** Sets the `projekte:` line in the header (after `tags:` or at the end). */
function mitProjekten(raw: string, projekte: string[]) {
  const zeile = `projekte: [${projekte.join(', ')}]`;
  const m = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return raw;
  let k = m[1];
  if (/^projekte:.*$/m.test(k)) k = k.replace(/^projekte:.*$/m, zeile);
  else if (/^tags:.*$/m.test(k)) k = k.replace(/^(tags:.*)$/m, `$1\n${zeile}`);
  else k = `${k}\n${zeile}`;
  return `---\n${k}\n---${raw.slice(m[0].length)}`;
}

const STOP = new Set(
  'der die das und oder ein eine einer eines einem einen ist sind war wie was wer wo wann mit von zu zum zur im in am an auf für fur bei aus über uber unter nach vor des den dem es sich nicht noch auch nur als so wir ihr sie er ich du man hat haben wird werden kann können konnen soll mehr sehr dass daß bis'.split(
    ' '
  )
);
function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9,.\s-]/g, ' ');
}
function stem(t: string) {
  return t.replace(/(ungen|ung|en|er|es|e|n|s)$/, '') || t;
}
function tokens(s: string) {
  return norm(s)
    .split(/[\s,.-]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

interface Chunk {
  pfad: string;
  bereich: string;
  projekte: string[];
  titel: string;
  text: string;
  toks: string[];
}
function chunks(pfad: string, raw: string): Chunk[] {
  const d = parse(pfad, raw);
  return d.inhalt
    .split(/\n(?=#{1,3} )|\n\n(?=\|)|\n\n/)
    .map((t) => t.trim())
    .filter((t) => t.length > 20)
    .map((text) => ({
      pfad,
      bereich: d.bereich,
      projekte: d.projekte ?? [],
      titel: d.titel,
      text,
      toks: tokens(`${d.titel} ${d.tags.join(' ')} ${text}`),
    }));
}

function bm25(query: string[], docs: Chunk[]) {
  const n = docs.length || 1;
  const avg = docs.reduce((a, d) => a + d.toks.length, 0) / n;
  const df = new Map<string, number>();
  for (const d of docs)
    for (const t of new Set(d.toks)) df.set(t, (df.get(t) || 0) + 1);
  return docs.map((d) => {
    let s = 0;
    for (const q of query) {
      const tf = d.toks.filter(
        (t) => t === q || (q.length > 4 && t.startsWith(q))
      ).length;
      if (!tf) continue;
      const idf = Math.log(
        1 + (n - (df.get(q) || 0) + 0.5) / ((df.get(q) || 0) + 0.5)
      );
      s +=
        idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (d.toks.length / avg))));
    }
    return s;
  });
}

function betraege(text: string): number[] {
  const res: number[] = [];
  const re =
    /(\d+(?:[.,]\d+)?)\s*(mio\.?|millionen|tsd\.?|tausend)?\s*(€|eur)/gi;
  for (const m of text.matchAll(re)) {
    let v = Number.parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
    if (/^(mio|millionen)/i.test(m[2] || '')) v *= 1_000_000;
    if (/^(tsd|tausend)/i.test(m[2] || '')) v *= 1_000;
    if (!m[2] && /\d\.\d{3}/.test(m[1]))
      v = Number.parseFloat(m[1].replace(/\./g, ''));
    res.push(v);
  }
  return res;
}
function formatEuro(v: number) {
  return v >= 1_000_000
    ? `${(v / 1_000_000).toLocaleString('de-AT', { maximumFractionDigits: 2 })} Mio €`
    : `${v.toLocaleString('de-AT')} €`;
}

function slug(s: string) {
  return (
    norm(s)
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'notiz'
  );
}

function heute() {
  return new Date().toISOString();
}

// ---------- assessment (rule-based; the original refines it with a model) ----------
function einschaetzen(
  v: { bereich: string; pfad: string; titel: string; inhalt: string },
  alle: Map<string, string>
): VorschlagEinschaetzung {
  const imBereich: Chunk[] = [];
  for (const [p, raw] of alle)
    if (p.startsWith(`${v.bereich}/`)) imBereich.push(...chunks(p, raw));
  const scores = bm25(tokens(`${v.titel} ${v.inhalt}`), imBereich);
  const ranked = imBereich
    .map((c, i) => ({ c, s: scores[i] }))
    .filter((x) => x.s > 0.8)
    .sort((a, b) => b.s - a.s);
  const proDatei = new Map<string, { titel: string; s: number }>();
  for (const { c, s } of ranked)
    if (!proDatei.has(c.pfad)) proDatei.set(c.pfad, { titel: c.titel, s });
  const kandidaten = [...proDatei.entries()].slice(0, 3);

  // Contradiction: same matter, different amount
  const neueBetraege = betraege(v.inhalt);
  let art: VorschlagArt = alle.has(v.pfad) ? 'ergaenzung' : 'neu';
  let zusammenfassung = alle.has(v.pfad)
    ? 'Ergänzt eine bestehende Notiz.'
    : 'Neues Wissen, das es so im Brain noch nicht gibt.';
  let empfehlung = 'Übernehmen.';
  let risiko: VorschlagRisiko = 'niedrig';
  const betroffen: VorschlagEinschaetzung['betroffen'] = [];

  for (const [pfad, k] of kandidaten) {
    const alteBetraege = betraege(alle.get(pfad) || '');
    const nah = (a: number, n: number, grenze: number) =>
      Math.abs(a - n) / Math.max(a, n) < grenze;
    const konflikt = neueBetraege.find(
      (n) =>
        alteBetraege.length > 0 &&
        !alteBetraege.some((a) => nah(a, n, 0.02)) &&
        alteBetraege.some((a) => nah(a, n, 0.5))
    );
    const alt =
      konflikt === undefined
        ? undefined
        : alteBetraege.find((a) => nah(a, konflikt, 0.5));
    if (konflikt !== undefined && alt !== undefined && k.s > 2) {
      art = 'widerspruch';
      risiko = 'hoch';
      zusammenfassung = `Widerspricht „${k.titel}“: dort steht ${formatEuro(alt)}, der Vorschlag nennt ${formatEuro(konflikt)}.`;
      empfehlung =
        'Nicht ungeprüft übernehmen. Erst klären, welcher Wert gilt – Rückfrage an die Person, die die Notiz zuletzt bearbeitet hat.';
      betroffen.push({
        pfad,
        titel: k.titel,
        grund: `nennt ${formatEuro(alt)}`,
      });
    } else {
      betroffen.push({
        pfad,
        titel: k.titel,
        grund: 'behandelt dasselbe Thema',
      });
    }
  }
  if (
    art !== 'widerspruch' &&
    /\b(nicht mehr|statt|verschoben|korrigier|falsch|neu ist|ab sofort)\b/i.test(
      v.inhalt
    ) &&
    betroffen.length
  ) {
    art = 'korrektur';
    risiko = 'mittel';
    zusammenfassung = `Korrigiert „${betroffen[0].titel}“.`;
    empfehlung = 'Übernehmen und die betroffene Notiz anpassen.';
  } else if (art === 'neu' && betroffen.length) {
    art = 'ergaenzung';
    zusammenfassung = `Ergänzt „${betroffen[0].titel}“ um neue Details.`;
  }
  return { art, zusammenfassung, betroffen, empfehlung, risiko };
}

/** Who sees the note after release: the department and every member of its projects. */
function sichtbarFuer(bereich: string, projekte: string[] = []) {
  return allePersonen()
    .filter((p) => darfSehen(p, { bereich, projekte }))
    .map((p) => ({ id: p.id, name: p.name, titel: p.titel }));
}

/**
 * The assistant suggests projects a proposal fits — assigned only on release.
 * A hit: the project's name is in the text, or the text resembles notes that
 * already belong to the project.
 */
// Measured on examples: fitting notes 17–31, unfitting at most 10.
const PROJEKT_SCHWELLE = 14;
function projekteErkennen(
  v: { titel: string; inhalt: string },
  alle: Map<string, string>
): string[] {
  const text = norm(`${v.titel} ${v.inhalt}`);
  const docs: Chunk[] = [];
  for (const [p, raw] of alle) docs.push(...chunks(p, raw));
  const scores = bm25(tokens(`${v.titel} ${v.inhalt}`), docs);
  const bester: Record<string, number> = {};
  docs.forEach((c, i) => {
    for (const id of c.projekte)
      bester[id] = Math.max(bester[id] ?? 0, scores[i]);
  });
  return Object.entries(PROJEKTE)
    .filter(([id, pr]) => {
      const namen = [id, ...norm(pr.titel).split(/[\s-]+/)].filter(
        (w) => w.length >= 5 && w !== 'projekt'
      );
      return (
        namen.some((w) => new RegExp(`\\b${w}`).test(text)) ||
        (bester[id] ?? 0) >= PROJEKT_SCHWELLE
      );
    })
    .map(([id]) => id);
}

// ---------- seed for the approvals page ----------
let imSeed = false;
function seed() {
  writeJson<Vorschlag[]>(VORSCHLAEGE, []);
  // The sales and project persons of the demo team; the retiring maintenance lead is handover data.
  const bob = seedPerson('sophie') ?? {
    id: 'bob',
    name: 'Bob Lindner',
    gruppen: ['vertrieb', 'alle'],
  };
  const clara = seedPerson('jonas') ?? {
    id: 'clara',
    name: 'Clara Wimmer',
    gruppen: ['projekte', 'nordlicht', 'polarwerk', 'alle'],
  };
  const erich = {
    id: 'erich',
    name: 'Erich Moser',
    gruppen: ['technik', 'alle'],
  };
  testBrain.vorschlagen(bob, {
    bereich: 'vertrieb',
    pfad: 'vertrieb/angebote/a-2026-114-polarwerk.md',
    titel: 'Polarwerk: neues Volumen nach Telefonat',
    inhalt:
      'Telefonat mit Markus Reiter (Einkauf) am 6.11.: Polarwerk will ohne Wärmerückgewinnung und mit kleinerem zweiten Strang bestellen. Neues Volumen 3,9 Mio € netto. Entscheidung weiterhin Ende Dezember.',
    begruendung: 'Aus dem Chat: „Merken Sie sich das zum Polarwerk-Angebot.“',
    quelle: 'chat',
  });
  testBrain.vorschlagen(
    {
      id: 'vertriebs-agent',
      name: 'Vertriebs-Agent',
      gruppen: ['vertrieb', 'alle'],
    },
    {
      bereich: 'vertrieb',
      pfad: 'vertrieb/kunden/hafenlogistik-berger.md',
      titel: 'Hafenlogistik Berger: Budget und Termin',
      inhalt:
        'Aus der Mail von Claudia Berger vom 7.11.: Budget für die Erweiterung liegt bei rund 1,1 Mio €, nicht unter einer Million. Erstgespräch bleibt am 19.11.2026, sie bringt ihren Lagerleiter mit.',
      begruendung: 'Vom Vertriebs-Agenten aus dem Posteingang vorgeschlagen',
      quelle: 'mcp',
    }
  );
  testBrain.vorschlagen(clara, {
    bereich: 'projekte',
    pfad: 'projekte/nordlicht/meilensteine.md',
    titel: 'Testbetrieb Linie 3 verschoben',
    inhalt:
      'Der Testbetrieb auf Linie 3 ist verschoben auf 14.12.2026, weil das Gateway zur S5 erst am 27.11. kommt. Go-live 15.01.2027 bleibt.',
    begruendung: 'Aus dem Projekt-Jour-fixe',
    quelle: 'mcp',
  });
  testBrain.vorschlagen(erich, {
    bereich: 'instandhaltung',
    titel: 'Presse Linie 3: Anlauf nach Stromausfall',
    inhalt:
      'Nach einem Stromausfall erst die Hydraulik auf 160 bar bringen und 2 Minuten warten, dann Presse im Einrichtbetrieb einmal ohne Teil fahren. Sonst schlägt das Werkzeug an. Gilt nur für Linie 3.',
    begruendung: 'Aus dem Offboarding-Gespräch 3 mit Erich Moser',
    quelle: 'offboarding',
  });
}
/** After a demo reset the list is gone again — fill it anew. */
function ensureSeed() {
  if (imSeed) return;
  if (readJson<Vorschlag[] | null>(VORSCHLAEGE, null)) return;
  imSeed = true;
  try {
    seed();
  } finally {
    imSeed = false;
  }
}

/** Normalised path inside the department — or null when it leads out. */
function sichererPfad(bereich: string, pfad?: string): string | null {
  if (!pfad || /%/.test(pfad)) return null;
  const teile: string[] = [];
  for (const t of pfad.replace(/\\/g, '/').split('/')) {
    if (!t || t === '.') continue;
    if (t === '..') return null;
    teile.push(t);
  }
  const p = teile.join('/');
  return p.startsWith(`${bereich}/`) && /\.md$/.test(p) ? p : null;
}

const AKTION_TEXT = {
  uebernehmen: 'übernommen',
  ablehnen: 'abgelehnt',
  rueckfrage: 'Rückfrage gestellt',
  zuruecknehmen: 'zurückgenommen',
} as const;

function vorschlagen(u: BrainNutzer, v: VorschlagEingabe): Vorschlag {
  ensureSeed();
  const alle = alleDateien();
  if (!BEREICHE[v.bereich]) throw new Error(`Unbekannter Bereich ${v.bereich}`);
  if (!sichtbareBereiche(u).includes(v.bereich))
    throw new Error('Kein Zugriff auf diesen Bereich');
  if (v.pfad && !sichererPfad(v.bereich, v.pfad))
    throw new Error('Der Pfad muss im gewählten Bereich liegen');
  const pfad =
    sichererPfad(v.bereich, v.pfad) ??
    `${v.bereich}/notizen/${slug(v.titel)}.md`;
  // Projects: only own ones; an existing note keeps its projects
  const gewuenscht = [...new Set(v.projekte ?? [])];
  const fremd = gewuenscht.find((id) => !PROJEKTE[id] || !inProjekt(u, id));
  if (fremd)
    throw new Error(
      PROJEKTE[fremd]
        ? `Sie sind nicht im Projekt „${PROJEKTE[fremd].titel}“`
        : `Unbekanntes Projekt ${fremd}`
    );
  const vorhanden = alle.get(pfad);
  const bisher = vorhanden ? (parse(pfad, vorhanden).projekte ?? []) : [];
  const projekte = [...new Set([...bisher, ...gewuenscht])];
  const einschaetzung = einschaetzen({ ...v, pfad }, alle);
  const erkannt = projekteErkennen(v, alle).filter(
    (id) => !projekte.includes(id)
  );
  if (erkannt.length)
    einschaetzung.empfehlung += ` Passt vermutlich auch zu ${erkannt.map((id) => `„${PROJEKTE[id].titel}“`).join(' und ')} – bei der Freigabe zuordnen, dann sehen es auch die Projektmitglieder.`;
  const vorschlag: Vorschlag = {
    id: newId('v_'),
    bereich: v.bereich,
    projekte,
    ...(erkannt.length ? { projektVorschlaege: erkannt } : {}),
    pfad,
    titel: v.titel,
    inhalt: v.inhalt,
    begruendung: v.begruendung,
    quelle: v.quelle,
    autor: { id: u.id, name: u.name },
    ...(v.geprueftVon ? { geprueftVon: v.geprueftVon } : {}),
    erstellt: heute(),
    einschaetzung,
    sichtbarFuer: sichtbarFuer(v.bereich, projekte),
    status: 'offen',
    verlauf: [
      {
        wann: heute(),
        wer: u.name,
        aktion: 'vorgeschlagen',
        notiz: v.begruendung,
      },
    ],
  };
  updateJson<Vorschlag[]>(VORSCHLAEGE, [], (l) => [vorschlag, ...l]);
  return vorschlag;
}

function uebernehmen(v: Vorschlag, u: BrainNutzer) {
  const vorher = alleDateien().get(v.pfad) ?? null;
  const datum = new Date().toISOString().slice(0, 10);
  let neu: string;
  if (vorher) {
    const art =
      v.einschaetzung.art === 'widerspruch' ||
      v.einschaetzung.art === 'korrektur'
        ? 'Aktualisierung'
        : 'Ergänzung';
    const block = `\n\n## ${art} vom ${datum.split('-').reverse().join('.')} (${v.autor.name})\n${v.inhalt}\n`;
    neu = mitProjekten(
      vorher.replace(/aktualisiert: .*/, `aktualisiert: ${datum}`).trimEnd() +
        block,
      v.projekte ?? []
    );
  } else {
    neu = `---\ntitel: ${v.titel}\nautor: ${v.autor.name}\naktualisiert: ${datum}\ntags: [${v.quelle}]\nprojekte: [${(v.projekte ?? []).join(', ')}]\n${v.quelle === 'offboarding' ? 'quelle: Wissensübergabe\n' : ''}---\n# ${v.titel}\n\n${v.inhalt}\n`;
  }
  updateJson<Overlay>(OVERLAY, {}, (o) => {
    o[v.pfad] ??= [];
    o[v.pfad].push({
      inhalt: neu,
      geaendert: heute(),
      durch: u.name,
      vorher,
      vorschlag: v.id,
    });
    return o;
  });
}

function zuruecknehmen(v: Vorschlag) {
  updateJson<Overlay>(OVERLAY, {}, (o) => {
    // Remove only this proposal's version — and only while nobody built on it.
    const versionen = o[v.pfad] ?? [];
    const i = versionen.findLastIndex((e) => e.vorschlag === v.id);
    if (i >= 0 && i < versionen.length - 1)
      throw new Error(
        'Die Notiz wurde danach schon weiter geändert – bitte dort direkt korrigieren.'
      );
    if (i >= 0) versionen.splice(i, 1);
    if (!versionen.length) delete o[v.pfad];
    return o;
  });
}

function entscheiden(
  u: BrainNutzer,
  id: string,
  aktion: keyof typeof AKTION_TEXT,
  notiz?: string,
  optionen?: { projekte?: string[] }
): Vorschlag {
  ensureSeed();
  const liste = readJson<Vorschlag[]>(VORSCHLAEGE, []);
  const v = liste.find((x) => x.id === id);
  if (!v) throw new Error('Vorschlag nicht gefunden');
  if (!darfFreigeben(u, v.bereich))
    throw new Error('Keine Freigabe-Berechtigung für diesen Bereich');
  if (!(aktion in AKTION_TEXT)) throw new Error('Unbekannte Aktion');
  if (v.autor.id === u.id)
    throw new Error(
      'Vier-Augen-Prinzip: Eigene Vorschläge gibt jemand anderes frei.'
    );
  if (v.geprueftVon?.id === u.id)
    throw new Error(
      'Vier-Augen-Prinzip: Sie haben das schon in der Übergabe geprüft – freigeben muss jemand anderes.'
    );
  if (!sichererPfad(v.bereich, v.pfad)) throw new Error('Ungültiger Pfad');
  if (aktion === 'zuruecknehmen' && v.status === 'offen')
    throw new Error('Da gibt es nichts zurückzunehmen');
  if (
    aktion !== 'zuruecknehmen' &&
    v.status !== 'offen' &&
    v.status !== 'rueckfrage'
  )
    throw new Error('Schon entschieden – erst zurücknehmen');

  // Projects on release: the department's approvers decide which projects see it too.
  let projektHinweis = '';
  if (aktion === 'uebernehmen' && Array.isArray(optionen?.projekte)) {
    const neu = [...new Set(optionen.projekte.map(String))];
    const unbekannt = neu.find((x) => !PROJEKTE[x]);
    if (unbekannt) throw new Error(`Unbekanntes Projekt ${unbekannt}`);
    const alt = v.projekte ?? [];
    if (neu.length !== alt.length || neu.some((x) => !alt.includes(x))) {
      v.projekte = neu;
      v.projektVorschlaege = (v.projektVorschlaege ?? []).filter(
        (x) => !neu.includes(x)
      );
      v.sichtbarFuer = sichtbarFuer(v.bereich, neu);
      projektHinweis = neu.length
        ? ` · Projekte: ${neu.map((x) => PROJEKTE[x].titel).join(', ')}`
        : ' · keinem Projekt zugeordnet';
      // Four eyes: whoever changes the projects gives the first release for the new visibility.
      if (v.ersteFreigabe) {
        v.verlauf.push({
          wann: heute(),
          wer: u.name,
          aktion: `Projekte geändert – die erste Freigabe von ${v.ersteFreigabe.name} gilt dafür nicht mehr`,
        });
        delete v.ersteFreigabe;
      }
    }
  }

  // Four-eyes department (rights matrix): two different people must agree.
  let vierAugen = vierAugenBereiche().includes(v.bereich);
  // Only possible with at least two other approvers — otherwise it'd stay at "1 of 2" forever.
  let vierAugenHinweis = '';
  if (vierAugen && aktion === 'uebernehmen' && !v.ersteFreigabe) {
    const moegliche = allePersonen().filter(
      (p) =>
        p.rolle !== 'ausscheidend' &&
        p.id !== v.autor.id &&
        p.id !== v.geprueftVon?.id &&
        darfFreigeben(p, v.bereich)
    );
    if (moegliche.length < 2) {
      vierAugen = false;
      vierAugenHinweis =
        ' (Vier Augen nicht möglich – nur eine weitere freigabeberechtigte Person)';
    }
  }
  if (aktion === 'uebernehmen' && vierAugen && !v.ersteFreigabe) {
    v.ersteFreigabe = { id: u.id, name: u.name, wann: heute() };
    v.verlauf.push({
      wann: heute(),
      wer: u.name,
      aktion: `erste Freigabe – wartet auf eine zweite Person${projektHinweis}`,
      notiz,
    });
    writeJson(VORSCHLAEGE, liste);
    return v;
  }
  if (aktion === 'uebernehmen' && vierAugen && v.ersteFreigabe?.id === u.id)
    throw new Error(
      'Vier-Augen-Prinzip: Die zweite Freigabe muss eine andere Person geben.'
    );
  if (aktion !== 'uebernehmen') delete v.ersteFreigabe;

  if (aktion === 'uebernehmen') {
    uebernehmen(v, u);
    v.status = 'uebernommen';
  } else if (aktion === 'zuruecknehmen') {
    if (v.status === 'uebernommen') zuruecknehmen(v);
    v.status = 'offen';
  } else if (aktion === 'ablehnen') v.status = 'abgelehnt';
  else v.status = 'rueckfrage';

  v.verlauf.push({
    wann: heute(),
    wer: u.name,
    aktion: AKTION_TEXT[aktion] + vierAugenHinweis + projektHinweis,
    notiz,
  });
  writeJson(VORSCHLAEGE, liste);
  return v;
}

// ---------- adapter ----------
export const testBrain: BrainAdapter = {
  start(u) {
    const dateien = sichtbareDateien(u).map((x) => x.d);
    const voll = sichtbareBereiche(u);
    // Departments: fully visible ones and those with single notes visible through a project
    const abteilungen = Object.keys(BEREICHE).filter(
      (id) => voll.includes(id) || dateien.some((d) => d.bereich === id)
    );
    return {
      bereiche: abteilungen.map((id) => ({
        id,
        titel: BEREICHE[id].titel,
        dateien: dateien.filter((d) => d.bereich === id).length,
        darfFreigeben: darfFreigeben(u, id),
        voll: voll.includes(id),
      })),
      projekte: meineProjekte(u).map((id) => ({
        id,
        titel: PROJEKTE[id].titel,
        dateien: dateien.filter((d) => d.projekte?.includes(id)).length,
      })),
      zuletztGeaendert: dateien
        .sort((a, b) => b.aktualisiert.localeCompare(a.aktualisiert))
        .slice(0, 30)
        .map((d) => ({
          pfad: d.pfad,
          titel: d.titel,
          aktualisiert: d.aktualisiert,
          autor: d.autor,
          bereich: d.bereich,
          projekte: d.projekte ?? [],
        })),
      hinweis:
        'Beginne mit brain_suche als Einstieg und navigiere dann mit brain_ls und brain_lesen.',
    };
  },

  ls(u, pfad = '') {
    const sicht = sichtbareDateien(u);
    const prefix = pfad ? pfad.replace(/\/?$/, '/') : '';
    if (!prefix)
      return Object.keys(BEREICHE)
        .filter((id) => sicht.some(({ d }) => d.bereich === id))
        .map((id) => ({
          pfad: id,
          typ: 'ordner' as const,
          titel: BEREICHE[id].titel,
        }));
    // Only folders and files with something visible in them — other folder names stay hidden.
    const seen = new Map<string, 'ordner' | 'datei'>();
    const titel = new Map<string, string>();
    for (const { d } of sicht) {
      if (!d.pfad.startsWith(prefix)) continue;
      const rest = d.pfad.slice(prefix.length);
      const teil = rest.split('/')[0];
      const ist = rest.includes('/') ? 'ordner' : 'datei';
      seen.set(prefix + teil, ist);
      if (ist === 'datei') titel.set(prefix + teil, d.titel);
    }
    return [...seen.entries()].map(([p, typ]) => ({
      pfad: p,
      typ,
      titel: titel.get(p),
    }));
  },

  lesen(u, pfad) {
    const alle = alleDateien();
    const p = alle.has(pfad)
      ? pfad
      : alle.has(`${pfad}.md`)
        ? `${pfad}.md`
        : null;
    const raw = p ? alle.get(p) : undefined;
    if (!p || raw === undefined) return null;
    const d = parse(p, raw);
    return darfSehen(u, d) ? d : null;
  },

  grep(u, muster, bereich) {
    const sicht = sichtbareDateien(
      u,
      bereich ? { abteilung: bereich } : undefined
    );
    // Plain text only: never run user input as a regular expression.
    const text = String(muster).slice(0, 200).toLowerCase();
    if (!text.trim()) return [];
    const out: { pfad: string; zeile: number; text: string }[] = [];
    for (const { d, raw } of sicht) {
      raw.split('\n').forEach((l, i) => {
        if (l.toLowerCase().includes(text))
          out.push({ pfad: d.pfad, zeile: i + 1, text: l.trim() });
      });
    }
    return out.slice(0, 50);
  },

  suche(u, frage, k = 6, filter) {
    // Weigh over everything visible first, narrow afterwards — otherwise a word
    // that occurs everywhere in a small slice counts for almost nothing.
    const docs: Chunk[] = [];
    for (const { d, raw } of sichtbareDateien(u))
      docs.push(...chunks(d.pfad, raw));
    const scores = bm25(tokens(frage), docs);
    const res: BrainTreffer[] = docs
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => passt(d, filter))
      .map(({ d, i }) => ({
        pfad: d.pfad,
        bereich: d.bereich,
        projekte: d.projekte,
        titel: d.titel,
        ausschnitt: d.text.slice(0, 420),
        score: Math.round(scores[i] * 100) / 100,
      }))
      .filter((t) => t.score > 0.5)
      .sort((a, b) => b.score - a.score);
    const gesehen = new Set<string>();
    return res
      .filter((t) => {
        const key = t.pfad + t.ausschnitt.slice(0, 20);
        if (gesehen.has(key)) return false;
        gesehen.add(key);
        return true;
      })
      .slice(0, k);
  },

  vorschlagen,

  vorschlaege(u) {
    ensureSeed();
    return readJson<Vorschlag[]>(VORSCHLAEGE, [])
      .filter((v) => darfFreigeben(u, v.bereich) || v.autor.id === u.id)
      .map((v) =>
        darfFreigeben(u, v.bereich)
          ? v
          : { ...v, projektVorschlaege: undefined }
      );
  },

  zurueckziehen(u, id) {
    ensureSeed();
    let ok = false;
    updateJson<Vorschlag[]>(VORSCHLAEGE, [], (liste) => {
      const v = liste.find((x) => x.id === id);
      if (
        v &&
        (v.autor.id === u.id || v.geprueftVon?.id === u.id) &&
        (v.status === 'offen' || v.status === 'rueckfrage')
      ) {
        v.status = 'zurueckgezogen';
        v.verlauf.push({
          wann: heute(),
          wer: u.name,
          aktion: 'zurückgezogen',
          notiz: 'Prüfung in der Übergabe zurückgenommen',
        });
        ok = true;
      }
      return liste;
    });
    return ok;
  },

  entscheiden,
};

export { BEREICHE, PROJEKTE };
