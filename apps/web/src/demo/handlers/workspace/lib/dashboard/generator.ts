/**
 * Builds and changes dashboard programs by rules, as the original does
 * without a language model: a new dashboard from the person's wishes and
 * free text, and a change from one sentence ("Termine nach oben",
 * "Risiken entfernen", "Umsatz dazu", also in English), or one block by its
 * id (a suggestion chip). Only blocks whose tool the person may use are
 * offered. Answers follow the world's language; the data stays German.
 */
import {
  mergeStatements,
  parseProgram,
  rootInfo,
  setRoot,
} from '@app/features/workspace-shell/core/dashboard/program';
import { abteilungFuer } from '../arbeitsplatz';
import type { Persona } from '../personas';
import { englisch, inEnglisch, sprache } from '../sprache';
import { ABTEILUNGEN } from './abteilungen';
import {
  BLOECKE,
  type Block,
  blockLabel,
  programmAus,
  STANDARD,
} from './bloecke';
import { DASHBOARD_EN } from './englisch';

/** What the generator needs of the signed-in person. */
export type DashboardPerson = Pick<
  Persona,
  'id' | 'vorname' | 'name' | 'titel' | 'abteilung' | 'rolle'
>;

/** The tiles a person starts with: their role's, else their department's. */
function standardIds(p: DashboardPerson): string[] {
  if (p.rolle === 'it-admin') return STANDARD.it ?? [];
  const vorlage = abteilungFuer(p.abteilung);
  return ABTEILUNGEN.find((a) => a.id === vorlage)?.bloecke ?? [];
}

export function pruefen(programm: string) {
  const fehler = parseProgram(programm).errors;
  return {
    ok: fehler.length === 0 && /^root\s*=\s*Dashboard\(/m.test(programm),
    fehler,
  };
}

export function begruessung(p: Pick<DashboardPerson, 'vorname'>, now: Date) {
  const teil = new Intl.DateTimeFormat('de-AT', {
    hour: 'numeric',
    hourCycle: 'h23',
    timeZone: 'Europe/Vienna',
  })
    .formatToParts(now)
    .find((x) => x.type === 'hour');
  const h = Number(teil?.value ?? 12);
  const gruss = englisch()
    ? h < 11
      ? 'Good morning'
      : h < 17
        ? 'Hello'
        : 'Good evening'
    : h < 11
      ? 'Guten Morgen'
      : h < 17
        ? 'Hallo'
        : 'Guten Abend';
  return `${gruss}, ${p.vorname}`;
}

function erlaubteBloecke(werkzeuge: readonly string[]): Block[] {
  return BLOECKE.filter((b) => werkzeuge.includes(b.werkzeug));
}

export type WunschChip = { id: string; label: string; vorgeschlagen: boolean };

export function wunschChips(
  p: DashboardPerson,
  werkzeuge: readonly string[]
): WunschChip[] {
  return erlaubteBloecke(werkzeuge).map((b) => ({
    id: b.id,
    label: blockLabel(b.label),
    vorgeschlagen: standardIds(p).includes(b.id),
  }));
}

const KENNZAHL = /Kennzahl|Fortschritt/;

function istKennzahl(id: string) {
  return KENNZAHL.test(BLOECKE.find((b) => b.id === id)?.kachel ?? '');
}

export function demoNeu(
  p: DashboardPerson,
  werkzeuge: readonly string[],
  wuensche: readonly string[],
  freitext: string,
  now: Date
): string {
  const erlaubt = erlaubteBloecke(werkzeuge);
  let ids = wuensche.filter((w) => erlaubt.some((b) => b.id === w));
  for (const b of erlaubt) {
    if (freitext && b.stichworte.test(freitext) && !ids.includes(b.id)) {
      ids.push(b.id);
    }
  }
  if (!ids.length) {
    ids = standardIds(p).filter((id) => erlaubt.some((b) => b.id === id));
  }
  // Numbers first.
  ids.sort((a, b) => Number(istKennzahl(b)) - Number(istKennzahl(a)));
  return programmAus(
    begruessung(p, now),
    'Ihr Tag auf einen Blick – gebaut aus Ihren Wünschen',
    ids.slice(0, 8)
  );
}

/**
 * The dashboard the original's model built for a sales employee, with the
 * person's own name: the demo's sales people start with it, as in the
 * original's demo. It needs the sales tools.
 */
function vertriebsDashboard(p: DashboardPerson): string {
  return inEnglisch(
    [
      `root = Dashboard(${JSON.stringify(`${sprache('Guten Tag', 'Hello')}, ${p.name}`)}, [k_pipeline, k_freigaben, t_volumen, l_aufgaben, l_termine, g_umsatz], ${JSON.stringify(`Übersicht ${p.abteilung}`)})`,
      'pl = Query("pipeline", {}, {rows: [], gewichtet: 0, ziel: 0})',
      'fr = Query("freigaben_offen", {}, {anzahl: null, rows: []})',
      'au = Query("meine_aufgaben", {}, {rows: []})',
      'te = Query("termine_heute", {}, {rows: []})',
      'um = Query("umsatz_monate", {}, {rows: []})',
      'k_pipeline = Kennzahl("Gewichtete Pipeline", pl.gewichtet, "€", "Ziel Q4: " + pl.ziel / 1000000 + " Mio €", pl.gewichtet >= pl.ziel ? "auf" : "ab", "m")',
      'k_freigaben = Kennzahl("Offene Freigaben", fr.anzahl === 0 ? "Nichts offen" : fr.anzahl, null, "Freigaben, die auf Sie warten", fr.anzahl > 0 ? "auf" : null, "s")',
      't_volumen = Tabelle("Pipeline Volumen je Kunde", pl.rows, ["kunde", "thema", "volumen", "phase", "wahrscheinlichkeit"], ["Kunde", "Thema", "Volumen", "Phase", "Wahrscheinlichkeit"], [null, null, "€", null, "%"], "l")',
      'l_aufgaben = Liste("Meine Aufgaben", au.rows, "titel", "quelle", "status", "faellig", "l")',
      'l_termine = Liste("Termine heute", te.rows, "titel", "ort", null, "zeit", "m")',
      'g_umsatz = Linie("Umsatz vs. Plan", um.rows.monat, um.rows.umsatz, um.rows.plan, "Plan", "Mio €", "xl")',
    ].join('\n'),
    DASHBOARD_EN
  );
}

/** The block each of the sales dashboard's own tiles shows. */
const GLEICHER_BLOCK: Readonly<Record<string, string>> = {
  k_pipeline: 'b_pipeline',
  k_freigaben: 'b_freigaben',
  t_volumen: 'b_pipetab',
  l_aufgaben: 'b_aufgaben',
  l_termine: 'b_termine',
  g_umsatz: 'b_umsatz',
};

/**
 * The tile among `ids` that shows block `id`: the block itself, or the sales
 * dashboard's tile of the same kind, so it is not offered or added twice.
 */
export function kachelFuer(
  ids: readonly string[],
  id: string
): string | undefined {
  return ids.find((k) => k === id || GLEICHER_BLOCK[k] === id);
}

const VERTRIEBS_WERKZEUGE = [
  'pipeline',
  'freigaben_offen',
  'meine_aufgaben',
  'termine_heute',
  'umsatz_monate',
];

/** The dashboard a demo person starts with (built when the demo is filled). */
export function standardDashboard(
  p: DashboardPerson,
  werkzeuge: readonly string[],
  now: Date
): string {
  if (
    abteilungFuer(p.abteilung) === 'vertrieb' &&
    p.rolle === 'mitarbeiter' &&
    VERTRIEBS_WERKZEUGE.every((w) => werkzeuge.includes(w))
  ) {
    return vertriebsDashboard(p);
  }
  return demoNeu(p, werkzeuge, [], '', now);
}

const ENTFERNEN =
  /entfern|l[öo]sch|weg|raus|nicht mehr|ausblenden|remove|delete|hide|take out/;
const NACH_OBEN =
  /nach oben|zuerst|an den anfang|ganz oben|vorne|to the top|on top|first/;
const GROESSER =
  /gr[öo]ßer|breiter|ganze breite|volle breite|bigger|larger|wider|full width/;
const KLEINER = /kleiner|schmaler|smaller|narrower/;
const FORM = /torte|ring|tabelle|pie|table/;

function spezifischer(w: string) {
  return (a: Block, b: Block) =>
    Number(FORM.test(w) && /ring|tab/.test(b.id)) -
    Number(FORM.test(w) && /ring|tab/.test(a.id));
}

/** A block's label in quotes, in the world's language. */
function zitat(b: Block): string {
  const label = blockLabel(b.label);
  return sprache(`„${label}“`, `“${label}”`);
}

/**
 * The block whose label (German or English) the wish names, the longest
 * first: "Neu im Brain dazu" means that block, not the brain search.
 */
function nachBezeichnung(w: string): Block | undefined {
  return BLOECKE.flatMap((b) =>
    [b.label, DASHBOARD_EN[b.label]]
      .filter((l): l is string => Boolean(l))
      .map((l) => ({ b, l: l.toLowerCase() }))
  )
    .filter((x) => w.includes(x.l))
    .sort((x, y) => y.l.length - x.l.length)[0]?.b;
}

type Aenderung = { programm: string; antwort: string };

const UNLESBAR = () =>
  sprache(
    'Ich konnte das Dashboard nicht lesen.',
    'I could not read the dashboard.'
  );

/** `block` added at the end, with the queries it reads that are missing. */
function mitBlock(programm: string, ids: string[], block: Block): Aenderung {
  const zeilen = [
    block.kachel,
    ...block.queries.filter(
      (q) => !programm.includes(`${q.split(' = ')[0]} = `)
    ),
  ];
  return {
    programm: mergeStatements(
      setRoot(programm, [...ids, block.id]),
      inEnglisch(zeilen.join('\n'), DASHBOARD_EN)
    ),
    antwort: sprache(`${zitat(block)} hinzugefügt.`, `${zitat(block)} added.`),
  };
}

/** Adds one block by its id (a suggestion chip), if the person may use it. */
export function demoHinzufuegen(
  werkzeuge: readonly string[],
  programm: string,
  id: string
): Aenderung {
  const info = rootInfo(programm);
  if (!info) return { programm, antwort: UNLESBAR() };
  const block = erlaubteBloecke(werkzeuge).find((b) => b.id === id);
  if (!block) {
    return {
      programm,
      antwort: sprache(
        'Diesen Baustein können Sie nicht hinzufügen.',
        'You cannot add this block.'
      ),
    };
  }
  if (kachelFuer(info.ids, id)) {
    return {
      programm,
      antwort: sprache(
        `${zitat(block)} ist schon da.`,
        `${zitat(block)} is already there.`
      ),
    };
  }
  return mitBlock(programm, info.ids, block);
}

export function demoAendern(
  werkzeuge: readonly string[],
  programm: string,
  wunsch: string
): Aenderung {
  // A suggestion chip sends its block's id, not its label
  const id = wunsch.trim();
  if (BLOECKE.some((b) => b.id === id)) {
    return demoHinzufuegen(werkzeuge, programm, id);
  }
  const info = rootInfo(programm);
  if (!info) return { programm, antwort: UNLESBAR() };
  const erlaubt = erlaubteBloecke(werkzeuge);
  const w = wunsch.toLowerCase();
  const genau = nachBezeichnung(w);
  const treffer = genau
    ? erlaubt.filter((b) => b === genau)
    : erlaubt.filter((b) => b.stichworte.test(w));
  const vorhanden = treffer.find((b) => kachelFuer(info.ids, b.id));
  // The tile's id in the program (the sales dashboard names its own)
  const kachel = vorhanden ? (kachelFuer(info.ids, vorhanden.id) ?? '') : '';

  if (ENTFERNEN.test(w)) {
    if (!vorhanden) {
      return {
        programm,
        antwort: sprache(
          'Diese Kachel finde ich auf Ihrem Dashboard nicht.',
          'I cannot find this tile on your dashboard.'
        ),
      };
    }
    const ids = info.ids.filter((i) => i !== kachel);
    const neuRoot = setRoot(programm, ids).match(/^root\s*=.*$/m)?.[0] ?? '';
    return {
      programm: mergeStatements(programm, neuRoot),
      antwort: sprache(
        `${zitat(vorhanden)} entfernt.`,
        `${zitat(vorhanden)} removed.`
      ),
    };
  }
  if (NACH_OBEN.test(w) && vorhanden) {
    const ids = [kachel, ...info.ids.filter((i) => i !== kachel)];
    return {
      programm: setRoot(programm, ids),
      antwort: sprache(
        `${zitat(vorhanden)} steht jetzt ganz oben.`,
        `${zitat(vorhanden)} is now at the top.`
      ),
    };
  }
  if (GROESSER.test(w) && vorhanden) {
    return {
      programm: programm.replace(
        new RegExp(`^(${kachel} = .*)"(s|m|l)"\\)$`, 'm'),
        '$1"xl")'
      ),
      antwort: sprache(
        `${zitat(vorhanden)} geht jetzt über die ganze Breite.`,
        `${zitat(vorhanden)} now spans the full width.`
      ),
    };
  }
  if (KLEINER.test(w) && vorhanden) {
    return {
      programm: programm.replace(
        new RegExp(`^(${kachel} = .*)"(m|l|xl)"\\)$`, 'm'),
        '$1"m")'
      ),
      antwort: sprache(
        `${zitat(vorhanden)} ist jetzt kleiner.`,
        `${zitat(vorhanden)} is now smaller.`
      ),
    };
  }
  // Add the most specific match that is still missing.
  const kandidat = [...treffer]
    .sort(spezifischer(w))
    .find((b) => !kachelFuer(info.ids, b.id));
  if (kandidat) return mitBlock(programm, info.ids, kandidat);
  const gesperrt =
    genau && !erlaubt.includes(genau)
      ? genau
      : BLOECKE.find((b) => b.stichworte.test(w) && !erlaubt.includes(b));
  if (!treffer.length && gesperrt) {
    return {
      programm,
      antwort: sprache(
        `${zitat(gesperrt)} gehört zu einem Bereich, für den Sie keine Rechte haben. Fragen Sie Ihre IT, wenn Sie ihn brauchen.`,
        `${zitat(gesperrt)} belongs to an area you have no rights for. Ask your IT team if you need it.`
      ),
    };
  }
  if (vorhanden) {
    return {
      programm,
      antwort: sprache(
        `${zitat(vorhanden)} ist schon da. Sagen Sie z. B. „nach oben“, „größer“ oder „entfernen“.`,
        `${zitat(vorhanden)} is already there. Say, for example, “to the top”, “bigger” or “remove”.`
      ),
    };
  }
  const moeglich = erlaubt
    .filter((b) => !kachelFuer(info.ids, b.id))
    .slice(0, 4)
    .map((b) => blockLabel(b.label));
  return {
    programm,
    antwort: sprache(
      `Das kann ich noch nicht. Möglich wäre z. B.: ${moeglich.join(', ')}.`,
      `I cannot do that yet. You could add, for example: ${moeglich.join(', ')}.`
    ),
  };
}
