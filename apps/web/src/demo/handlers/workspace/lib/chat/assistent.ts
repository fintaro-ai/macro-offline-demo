/**
 * The conversation with the assistant (the original's `api/chat`): answers
 * only from the departments and projects the person may see in the brain,
 * always with sources. „Merken Sie sich …“ files a suggestion; the brain changes
 * only after an approval. Without a model (always in the demo) the answer
 * quotes the best fitting lines of the best notes.
 */
import { BEREICHE, type BrainStart, brain, nutzer, PROJEKTE } from '../brain';
import { newId } from '../id';
import type { Persona } from '../personas';
import { readJson, updateJson } from '../store';
import { notizTitel } from './notiz-titel';

export type ChatQuelle = {
  titel: string;
  pfad: string;
  autor: string;
  aktualisiert: string;
};

export type ChatNachricht = {
  id: string;
  von: 'ich' | 'assistent';
  text: string;
  zeit: string;
  quellen?: ChatQuelle[];
  vorschlag?: {
    id: string;
    titel: string;
    bereich: string;
    art: string;
    sichtbar: number;
  };
};

const KEY = (id: string) => `chat-${id}`;

export function verlauf(p: Persona): ChatNachricht[] {
  return readJson<ChatNachricht[]>(KEY(p.id), []);
}

export function leeren(p: Persona): void {
  updateJson<ChatNachricht[]>(KEY(p.id), [], () => []);
}

/** The empty chat's example questions, each with the note that answers it. */
export const BEISPIELE = [
  { id: 'angebot', pfad: 'vertrieb/angebote/a-2026-114-polarwerk.md' },
  { id: 'projekt', pfad: 'projekte/nordlicht/projektsteckbrief.md' },
  { id: 'nachlass', pfad: 'vertrieb/preisrichtlinie.md' },
  { id: 'urlaub', pfad: 'allgemein/urlaub-und-abwesenheit.md' },
] as const;

/**
 * What the page says the assistant answers from (full departments and
 * projects), and the example questions whose answer the person may read.
 */
export function seite(p: Persona): {
  bereiche: string[];
  projekte: string[];
  beispiele: string[];
} {
  const u = nutzer(p);
  const start = brain().start(u);
  return {
    bereiche: start.bereiche
      .filter((b) => b.voll !== false)
      .map((b) => b.titel),
    projekte: (start.projekte ?? []).map((x) => x.titel),
    beispiele: BEISPIELE.filter((b) => brain().lesen(u, b.pfad)).map(
      (b) => b.id
    ),
  };
}

/** Department for „Merken Sie sich …“: one the person sees fully (only there may they suggest). */
function bereichFuer(
  gruppen: string[],
  text: string,
  abteilung: string
): string {
  const t = text.toLowerCase();
  const sicht = Object.entries(BEREICHE).filter(
    ([id, b]) =>
      b.gruppen.some((g) => gruppen.includes(g)) ||
      gruppen.includes(`freigabe:${id}`)
  );
  const passend = sicht.find(
    ([id, b]) =>
      t.includes(id) ||
      t.includes(b.titel.toLowerCase()) ||
      (id === 'projekte' &&
        /nordlicht|linie 3|leitstand|meilenstein|vorplanung/.test(t)) ||
      (id === 'vertrieb' && /kunde|angebot|pipeline/.test(t))
  );
  if (passend) return passend[0];
  const eigen = sicht.find(([, b]) => b.titel === abteilung);
  return (
    eigen?.[0] ?? sicht.find(([id]) => id !== 'allgemein')?.[0] ?? 'allgemein'
  );
}

/** The person's projects named in the text; the approval may still change them. */
function projekteFuer(gruppen: string[], text: string): string[] {
  const t = text.toLowerCase();
  return Object.entries(PROJEKTE)
    .filter(
      ([id, pr]) =>
        pr.gruppen.some((g) => gruppen.includes(g)) &&
        (t.includes(id) || t.includes(pr.titel.toLowerCase()))
    )
    .map(([id]) => id);
}

const STOPP = new Set(
  'der die das und oder ist sind was wie wer wann wo beim bei mit von für den dem des ein eine einer einem zu im in am an auf aus es noch nicht hoch viel viele gibt steht macht habe haben hat kann könn welche welcher welches warum wieso bitte mir mich dir uns will wollen darf soll morgen heute gerade'
    .split(' ')
    .map((w) => w.slice(0, 5))
);

/** Topics of a department or project, so „you may not see this“ can be said honestly. */
const THEMEN: { art: 'abteilung' | 'projekt'; id: string; re: RegExp }[] = [
  {
    art: 'abteilung',
    id: 'vertrieb',
    re: /pipeline|vertrieb|angebot|kunde|umsatz|polarwerk|hafenlogistik|pharma|nachlass/i,
  },
  {
    art: 'projekt',
    id: 'nordlicht',
    re: /nordlicht|meilenstein|leitstand|projektbudget|go-?live/i,
  },
  {
    art: 'abteilung',
    id: 'it',
    re: /zugang|zugänge|passwort|nas\b|backup/i,
  },
  {
    art: 'abteilung',
    id: 'instandhaltung',
    re: /wartung|ersatzteil|instandhaltung|querförderer|hydraulik/i,
  },
];

function gesperrterBereich(
  start: BrainStart | null,
  frage: string
): string | null {
  for (const th of THEMEN) {
    if (!th.re.test(frage)) continue;
    const sieht =
      th.art === 'abteilung'
        ? (start?.bereiche ?? []).some((b) => b.id === th.id && b.dateien > 0)
        : (start?.projekte ?? []).some((pr) => pr.id === th.id);
    if (!sieht)
      return th.art === 'abteilung'
        ? (BEREICHE[th.id]?.titel ?? th.id)
        : (PROJEKTE[th.id]?.titel ?? th.id);
  }
  return null;
}

const wurzel = (w: string) =>
  w
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]/g, '')
    .slice(0, 5);

function saubern(z: string) {
  return z
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, (_, a: string) =>
      (a.split('/').pop() ?? a).replace(/-/g, ' ')
    )
    .replace(/\*\*/g, '')
    .replace(/^\s*(- |\d+\. )/, '')
    .trim();
}

/** Without a model: the lines of the best notes that have most to do with the question. */
function demoAntwort(
  p: Persona,
  frage: string,
  pfade: string[]
): string | null {
  const u = nutzer(p);
  const fw = [
    ...new Set(
      frage
        .split(/\s+/)
        .map(wurzel)
        .filter((w) => w.length >= 3 && !STOPP.has(w))
    ),
  ];
  const kandidaten: {
    satz: string;
    titel: string;
    score: number;
    worte: number;
  }[] = [];
  for (const [rang, pfad] of pfade.entries()) {
    const d = brain().lesen(u, pfad);
    if (!d) continue;
    let abschnitt = '';
    for (const roh of d.inhalt.split('\n')) {
      if (/^#{1,3} /.test(roh)) {
        abschnitt = roh.replace(/^#+ /, '');
        continue;
      }
      if (/^\|\s*-/.test(roh) || !roh.trim()) continue;
      let satz = roh;
      if (/^\|/.test(roh)) {
        const zellen = roh
          .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim());
        if (zellen.length < 2 || /^(feld|wert)$/i.test(zellen[0] ?? ''))
          continue;
        satz = zellen.join(': ');
      }
      satz = saubern(satz);
      if (satz.length < 12) continue;
      const sw = [satz, abschnitt, d.titel]
        .join(' ')
        .split(/[\s–-]+/)
        .map(wurzel);
      const worte = fw.filter((w) => sw.includes(w)).length;
      const score =
        worte +
        (/offen|frage|risik|nächst/i.test(abschnitt) && /offen/i.test(frage)
          ? 1.5
          : 0) -
        rang * 0.3;
      kandidaten.push({ satz, titel: d.titel, score, worte });
    }
  }
  const gesehen = new Set<string>();
  const beste = kandidaten
    .filter((k) => k.worte > 0 && k.worte * 2 > fw.length && k.score > 0)
    .sort((a, b) => b.score - a.score)
    .filter((k) => {
      if (gesehen.has(k.satz)) return false;
      gesehen.add(k.satz);
      return true;
    })
    .slice(0, 3);
  if (!beste.length) return null;
  const titel = [...new Set(beste.map((b) => b.titel))];
  return `Laut ${titel.map((t) => `„${t}“`).join(' und ')}:\n\n${beste
    .map((b) => `• ${b.satz}`)
    .join(
      '\n'
    )}\n\n(Demo-Modus ohne KI: Ich zitiere die passendsten Stellen. Mit KI-Schlüssel kommt hier eine formulierte Antwort.)`;
}

const ART: Record<string, string> = {
  neu: 'neues Wissen',
  ergaenzung: 'eine Ergänzung',
  korrektur: 'eine Korrektur',
  widerspruch: 'ein Widerspruch',
};

function merken(
  p: Persona,
  text: string,
  inhalt: string,
  jetzt: string
): ChatNachricht {
  const bereich = bereichFuer(p.gruppen, inhalt, p.abteilung);
  const projekte = projekteFuer(p.gruppen, inhalt);
  const titel = notizTitel(inhalt);
  const v = brain().vorschlagen(nutzer(p), {
    bereich,
    projekte,
    titel: titel || text.slice(0, 60),
    inhalt,
    begruendung: `Aus dem Chat von ${p.name}`,
    quelle: 'chat',
  });
  const pr = v.projekte?.length
    ? ` und ${v.projekte.map((x) => `„${PROJEKTE[x]?.titel ?? x}“`).join(', ')}`
    : '';
  return {
    id: newId('c_'),
    von: 'assistent',
    zeit: jetzt,
    text: `Notiert – als Vorschlag für „${BEREICHE[bereich]?.titel ?? bereich}“${pr}. Meine Einschätzung: ${ART[v.einschaetzung.art] ?? v.einschaetzung.art}. ${v.einschaetzung.zusammenfassung} Ins Brain kommt es erst, wenn jemand aus dem Bereich freigibt; danach sehen es ${v.sichtbarFuer.length} Personen.`,
    vorschlag: {
      id: v.id,
      titel: v.titel,
      bereich,
      art: v.einschaetzung.art,
      sichtbar: v.sichtbarFuer.length,
    },
  };
}

function antworten(p: Persona, text: string, jetzt: string): ChatNachricht {
  const u = nutzer(p);
  let start: BrainStart | null = null;
  try {
    start = brain().start(u);
  } catch {
    start = null;
  }
  const sperre = gesperrterBereich(start, text);
  const treffer = sperre ? [] : brain().suche(u, text, 6);
  const quellen = new Map<string, ChatQuelle>();
  for (const t of treffer) {
    if (quellen.has(t.pfad)) continue;
    const d = brain().lesen(u, t.pfad);
    if (d)
      quellen.set(t.pfad, {
        titel: d.titel,
        pfad: d.pfad,
        autor: d.autor,
        aktualisiert: d.aktualisiert,
      });
  }
  let liste = [...quellen.values()].slice(0, 4);
  let antwort: string;
  if (sperre) {
    antwort = `Das gehört zum Bereich „${sperre}“, den Sie nicht sehen dürfen. Wenn Sie es für Ihre Arbeit brauchen, fragen Sie Ihre IT oder die Bereichsleitung.`;
  } else if (!treffer.length) {
    antwort =
      'Dazu finde ich in Ihren Bereichen nichts. Entweder steht es noch nicht im Brain – oder es liegt in einem Bereich, den Sie nicht sehen dürfen. Wenn Sie es wissen: Sagen Sie „Merken Sie sich …“.';
  } else {
    const demo = demoAntwort(
      p,
      text,
      [...new Set(treffer.map((t) => t.pfad))].slice(0, 3)
    );
    if (demo) antwort = demo;
    else {
      antwort =
        'Dazu finde ich in Ihren Bereichen nichts Passendes. Wenn Sie es wissen: Sagen Sie „Merken Sie sich …“ – dann kommt es nach Freigabe ins Brain.';
      liste = [];
    }
  }
  return {
    id: newId('c_'),
    von: 'assistent',
    text: antwort,
    zeit: jetzt,
    quellen: liste,
  };
}

/** „Merken Sie sich …“ (or the informal „Merk dir …“), also as the English interface writes it („Remember: …“). */
const MERKEN =
  /^\s*(merk(e)? dir|merken sie sich|notier(e)?|notieren sie|speicher(e)?|speichern sie|halte fest|halten sie fest|remember)[:,]?\s*(das|this)?[:,]?\s*([\s\S]*)$/i;

/** Asks the assistant; stores and returns the question and its answer. */
export function fragen(p: Persona, text: string): ChatNachricht[] {
  const jetzt = new Date().toISOString();
  const frage: ChatNachricht = {
    id: newId('c_'),
    von: 'ich',
    text,
    zeit: jetzt,
  };
  const m = text.match(MERKEN);
  const antwort = m
    ? merken(p, text, (m[6] || '').trim() || text, jetzt)
    : antworten(p, text, jetzt);
  updateJson<ChatNachricht[]>(KEY(p.id), [], (l) =>
    [...l, frage, antwort].slice(-60)
  );
  return [frage, antwort];
}
