/**
 * The building blocks a dashboard program may use, with the order of their
 * positional arguments. A program names a block and passes its fields in
 * this order (`Kennzahl("Offene Freigaben", fr.anzahl, null, …)`); the
 * backend checks programs against this list and the page renders them.
 * Block names stay in the program language (German), like the original's.
 */
export const BLOCK_FIELDS = {
  Dashboard: ['titel', 'kacheln', 'untertitel'],
  Kennzahl: ['titel', 'wert', 'einheit', 'hinweis', 'trend', 'breite', 'ziel'],
  Linie: [
    'titel',
    'beschriftungen',
    'werte',
    'vergleich',
    'vergleichName',
    'einheit',
    'breite',
  ],
  Balken: ['titel', 'beschriftungen', 'werte', 'einheit', 'breite'],
  Ring: ['titel', 'beschriftungen', 'werte', 'breite'],
  Tabelle: ['titel', 'daten', 'felder', 'kopf', 'einheiten', 'breite', 'ziel'],
  Liste: [
    'titel',
    'daten',
    'titelFeld',
    'infoFeld',
    'statusFeld',
    'vorneFeld',
    'breite',
  ],
  Fortschritt: ['titel', 'wert', 'text', 'ampel', 'breite'],
  Zeitleiste: [
    'titel',
    'daten',
    'titelFeld',
    'datumFeld',
    'standFeld',
    'breite',
  ],
  Notiz: ['titel', 'text', 'breite'],
  Wissen: ['titel', 'frage', 'breite'],
} as const;

export type BlockName = keyof typeof BLOCK_FIELDS;

export const ROOT_BLOCK: BlockName = 'Dashboard';

export function isBlockName(name: string): name is BlockName {
  return Object.hasOwn(BLOCK_FIELDS, name);
}
