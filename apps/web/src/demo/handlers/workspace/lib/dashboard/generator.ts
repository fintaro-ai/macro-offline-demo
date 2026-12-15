/**
 * Builds and changes dashboard programs by rules, as the original does
 * without a language model: a new dashboard from the person's wishes and
 * free text, and a change from one sentence ("Termine nach oben",
 * "Risiken entfernen", "Umsatz dazu"). Only blocks whose tool the person may
 * use are offered. Answers and titles stay German (demo data).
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
      'fr = Query("freigaben_offen", {}, {anzahl: 0, rows: []})',
      'au = Query("meine_aufgaben", {}, {rows: []})',
      'te = Query("termine_heute", {}, {rows: []})',
      'um = Query("umsatz_monate", {}, {rows: []})',
      'k_pipeline = Kennzahl("Gewichtete Pipeline", pl.gewichtet, "€", "Ziel Q4: " + pl.ziel / 1000000 + " Mio €", pl.gewichtet >= pl.ziel ? "auf" : "ab", "m")',
      'k_freigaben = Kennzahl("Offene Freigaben", fr.anzahl, null, "Wissen, das auf Sie wartet", fr.anzahl > 0 ? "auf" : "gleich", "s")',
      't_volumen = Tabelle("Pipeline Volumen je Kunde", pl.rows, ["kunde", "thema", "volumen", "phase", "wahrscheinlichkeit"], ["Kunde", "Thema", "Volumen", "Phase", "Wahrscheinlichkeit"], [null, null, "€", null, "%"], "l")',
      'l_aufgaben = Liste("Meine Aufgaben", au.rows, "titel", "quelle", "status", "faellig", "l")',
      'l_termine = Liste("Termine heute", te.rows, "titel", "ort", null, "zeit", "m")',
      'g_umsatz = Linie("Umsatz vs. Plan", um.rows.monat, um.rows.umsatz, um.rows.plan, "Plan", "Mio €", "xl")',
    ].join('\n'),
    DASHBOARD_EN
  );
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

const ENTFERNEN = /entfern|l[öo]sch|weg|raus|nicht mehr|ausblenden/;
const NACH_OBEN = /nach oben|zuerst|an den anfang|ganz oben|vorne/;
const GROESSER = /gr[öo]ßer|breiter|ganze breite|volle breite/;
const KLEINER = /kleiner|schmaler/;
const FORM = /torte|ring|tabelle/;

function spezifischer(w: string) {
  return (a: Block, b: Block) =>
    Number(FORM.test(w) && /ring|tab/.test(b.id)) -
    Number(FORM.test(w) && /ring|tab/.test(a.id));
}

export function demoAendern(
  werkzeuge: readonly string[],
  programm: string,
  wunsch: string
): { programm: string; antwort: string } {
  const info = rootInfo(programm);
  if (!info) {
    return { programm, antwort: 'Ich konnte das Dashboard nicht lesen.' };
  }
  const erlaubt = erlaubteBloecke(werkzeuge);
  const w = wunsch.toLowerCase();
  const treffer = erlaubt.filter((b) => b.stichworte.test(w));
  const vorhanden = treffer.find((b) => info.ids.includes(b.id));

  if (ENTFERNEN.test(w)) {
    if (!vorhanden) {
      return {
        programm,
        antwort: 'Diese Kachel finde ich auf Ihrem Dashboard nicht.',
      };
    }
    const ids = info.ids.filter((i) => i !== vorhanden.id);
    const neuRoot = setRoot(programm, ids).match(/^root\s*=.*$/m)?.[0] ?? '';
    return {
      programm: mergeStatements(programm, neuRoot),
      antwort: `„${vorhanden.label}“ entfernt.`,
    };
  }
  if (NACH_OBEN.test(w) && vorhanden) {
    const ids = [vorhanden.id, ...info.ids.filter((i) => i !== vorhanden.id)];
    return {
      programm: setRoot(programm, ids),
      antwort: `„${vorhanden.label}“ steht jetzt ganz oben.`,
    };
  }
  if (GROESSER.test(w) && vorhanden) {
    return {
      programm: programm.replace(
        new RegExp(`^(${vorhanden.id} = .*)"(s|m|l)"\\)$`, 'm'),
        '$1"xl")'
      ),
      antwort: `„${vorhanden.label}“ geht jetzt über die ganze Breite.`,
    };
  }
  if (KLEINER.test(w) && vorhanden) {
    return {
      programm: programm.replace(
        new RegExp(`^(${vorhanden.id} = .*)"(m|l|xl)"\\)$`, 'm'),
        '$1"m")'
      ),
      antwort: `„${vorhanden.label}“ ist jetzt kleiner.`,
    };
  }
  // Add the most specific match that is still missing.
  const kandidat = [...treffer]
    .sort(spezifischer(w))
    .find((b) => !info.ids.includes(b.id));
  if (kandidat) {
    const zeilen = [
      kandidat.kachel,
      ...kandidat.queries.filter(
        (q) => !programm.includes(`${q.split(' = ')[0]} = `)
      ),
    ];
    return {
      programm: mergeStatements(
        setRoot(programm, [...info.ids, kandidat.id]),
        zeilen.join('\n')
      ),
      antwort: `„${kandidat.label}“ hinzugefügt.`,
    };
  }
  const gesperrt = BLOECKE.find(
    (b) => b.stichworte.test(w) && !erlaubt.includes(b)
  );
  if (!treffer.length && gesperrt) {
    return {
      programm,
      antwort: `„${gesperrt.label}“ gehört zu einem Bereich, für den Sie keine Rechte haben. Fragen Sie Ihre IT, wenn Sie ihn brauchen.`,
    };
  }
  if (treffer.length && vorhanden) {
    return {
      programm,
      antwort: `„${vorhanden.label}“ ist schon da. Sagen Sie z. B. „nach oben“, „größer“ oder „entfernen“.`,
    };
  }
  const moeglich = erlaubt
    .filter((b) => !info.ids.includes(b.id))
    .slice(0, 4)
    .map((b) => b.label);
  return {
    programm,
    antwort: `Das kann ich im Demo-Modus noch nicht. Möglich wäre z. B.: ${moeglich.join(', ')}.`,
  };
}
