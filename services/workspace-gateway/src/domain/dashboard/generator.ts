/**
 * Builds and changes dashboard programs by rules, as the original does
 * without a language model: a new dashboard from wishes and free text, and a
 * change from one sentence ("Termine nach oben", "Risiken entfernen").
 * Only blocks whose tool the person may use are offered. Copied from the
 * demo backend (`lib/dashboard/generator.ts`, German only, without the
 * demo's prepared sales dashboard); the program language itself is imported
 * from the shell (`core/dashboard/program.ts`), which has no app imports.
 */

import {
  mergeStatements,
  parseProgram,
  rootInfo,
  setRoot,
} from '../../../../../apps/web/src/features/workspace-shell/core/dashboard/program';
import type { Persona } from '../../../../../apps/web/src/features/workspace-shell/core/shell-types';
import { abteilungFuer } from '../workplace';
import { BLOECKE, type Block, programmAus, STANDARD } from './blocks';
import { ABTEILUNGEN } from './departments';

export type DashboardPerson = Pick<Persona, 'vorname' | 'abteilung' | 'rolle'>;

export type WunschChip = { id: string; label: string; vorgeschlagen: boolean };

/** The tiles a person starts with: their role's, else their department's. */
function standardIds(p: DashboardPerson): string[] {
  if (p.rolle === 'it-admin') return STANDARD.it ?? [];
  const vorlage = abteilungFuer(p.abteilung);
  return ABTEILUNGEN.find((a) => a.id === vorlage)?.bloecke ?? [];
}

/** Parse errors, plus the rule that `root = Dashboard(` must exist. */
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
  const stunde = Number(teil?.value ?? 12);

  let gruss = 'Guten Abend';
  if (stunde < 11) gruss = 'Guten Morgen';
  else if (stunde < 17) gruss = 'Hallo';
  return `${gruss}, ${p.vorname}`;
}

function erlaubteBloecke(werkzeuge: readonly string[]): Block[] {
  return BLOECKE.filter((b) => werkzeuge.includes(b.werkzeug));
}

export function wunschChips(
  p: DashboardPerson,
  werkzeuge: readonly string[]
): WunschChip[] {
  const vorgeschlagen = standardIds(p);
  return erlaubteBloecke(werkzeuge).map((b) => ({
    id: b.id,
    label: b.label,
    vorgeschlagen: vorgeschlagen.includes(b.id),
  }));
}

function istKennzahl(id: string) {
  return /Kennzahl|Fortschritt/.test(
    BLOECKE.find((b) => b.id === id)?.kachel ?? ''
  );
}

export function neuBauen(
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

/** The dashboard a person starts with before they built their own. */
export function standardDashboard(
  p: DashboardPerson,
  werkzeuge: readonly string[],
  now: Date
): string {
  return neuBauen(p, werkzeuge, [], '', now);
}

const ENTFERNEN = /entfern|l[öo]sch|weg|raus|nicht mehr|ausblenden/;
const NACH_OBEN = /nach oben|zuerst|an den anfang|ganz oben|vorne/;
const GROESSER = /gr[öo]ßer|breiter|ganze breite|volle breite/;
const KLEINER = /kleiner|schmaler/;
const FORM = /torte|ring|tabelle/;

function spezifischer(wunsch: string) {
  return (a: Block, b: Block) =>
    Number(FORM.test(wunsch) && /ring|tab/.test(b.id)) -
    Number(FORM.test(wunsch) && /ring|tab/.test(a.id));
}

export function aendern(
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
  const neu = [...treffer]
    .sort(spezifischer(w))
    .find((b) => !info.ids.includes(b.id));
  if (neu) {
    const zeilen = [
      neu.kachel,
      ...neu.queries.filter(
        (q) => !programm.includes(`${q.split(' = ')[0]} = `)
      ),
    ];
    return {
      programm: mergeStatements(
        setRoot(programm, [...info.ids, neu.id]),
        zeilen.join('\n')
      ),
      antwort: `„${neu.label}“ hinzugefügt.`,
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

  if (vorhanden) {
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
    antwort: `Das kann ich ohne Sprachmodell noch nicht. Möglich wäre z. B.: ${moeglich.join(', ')}.`,
  };
}
