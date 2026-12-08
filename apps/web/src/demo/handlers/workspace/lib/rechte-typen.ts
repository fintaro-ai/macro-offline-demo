/** Rights and rights groups: types and defaults (browser-safe). */
import type { ScreenId } from './screens';

export type Recht =
  | `screen:${ScreenId}`
  | 'manufaktur:bauen'
  | 'agenten:abnehmen'
  | 'modul:lieferscheine';

export const RECHTE: {
  id: Recht;
  label: string;
  art: 'Screen' | 'Fähigkeit' | 'Modul';
  hinweis: string;
}[] = [
  {
    id: 'screen:chat',
    label: 'Kommunikation',
    art: 'Screen',
    hinweis: 'Mit dem Assistenten, Team und Agenten schreiben',
  },
  {
    id: 'screen:dashboard',
    label: 'Dashboard',
    art: 'Screen',
    hinweis: 'Eigenes Dashboard bauen und nutzen',
  },
  {
    id: 'screen:wissen',
    label: '2nd Brain',
    art: 'Screen',
    hinweis: 'Second Brain durchsuchen',
  },
  {
    id: 'screen:sandbox',
    label: 'Sandbox',
    art: 'Screen',
    hinweis: 'Agenten live bei der Arbeit zuschauen (Browser/Windows)',
  },
  {
    id: 'screen:lage',
    label: 'Admin-Cockpit',
    art: 'Screen',
    hinweis: 'Was gerade passiert und was auf Freigabe wartet',
  },
  {
    id: 'screen:manufaktur',
    label: 'Manufaktur',
    art: 'Screen',
    hinweis: 'Manufaktur öffnen',
  },
  {
    id: 'manufaktur:bauen',
    label: 'Agenten bauen',
    art: 'Fähigkeit',
    hinweis: 'Eigene Agenten und Skills bauen und zur Abnahme geben',
  },
  {
    id: 'agenten:abnehmen',
    label: 'Agenten abnehmen',
    art: 'Fähigkeit',
    hinweis: 'Gebaute Agenten prüfen und freischalten',
  },
  {
    id: 'modul:lieferscheine',
    label: 'Lieferscheine',
    art: 'Modul',
    hinweis:
      'Lieferscheine erfassen, mit der Bestellung abgleichen, Wareneingang buchen',
  },
];

export interface Rechtegruppe {
  id: string;
  name: string;
  beschreibung: string;
  rechte: Recht[];
}

/**
 * Data areas (identity-provider groups): which data and brain notes someone
 * sees. A department sees everything of the department; a project sees
 * every note assigned to the project, from any department.
 */
export const DATENBEREICHE: {
  id: string;
  label: string;
  art: 'abteilung' | 'projekt';
}[] = [
  { id: 'alle', label: 'Allgemein', art: 'abteilung' },
  { id: 'gf', label: 'Geschäftsführung', art: 'abteilung' },
  { id: 'vertrieb', label: 'Vertrieb', art: 'abteilung' },
  { id: 'projekte', label: 'Projekte', art: 'abteilung' },
  { id: 'technik', label: 'Technik', art: 'abteilung' },
  { id: 'office', label: 'Office / Verwaltung', art: 'abteilung' },
  { id: 'marketing', label: 'Marketing', art: 'abteilung' },
  { id: 'it', label: 'IT', art: 'abteilung' },
  { id: 'nordlicht', label: 'Nordlicht', art: 'projekt' },
  { id: 'polarwerk', label: 'Polarwerk Graz-Süd', art: 'projekt' },
];

export interface PersonRechte {
  rechtegruppen: string[];
  bereiche: string[];
}

export interface RechteStand {
  gruppen: Rechtegruppe[];
  personen: Record<string, PersonRechte>;
  /** Brain area → people who may approve there. Missing: the brain's group rule applies. */
  freigeber: Record<string, string[]>;
  /** Brain areas where two different people must approve */
  vierAugen: string[];
  geaendert?: { wann: string; wer: string };
  version?: number;
}

export const STANDARD_GRUPPEN: Rechtegruppe[] = [
  {
    id: 'mitarbeitende',
    name: 'Mitarbeitende',
    beschreibung: 'Grundausstattung für alle',
    rechte: ['screen:chat', 'screen:dashboard', 'screen:wissen'],
  },
  {
    id: 'leitung',
    name: 'Abteilungsleitung',
    beschreibung:
      'Sieht zusätzlich, was gerade passiert, und schaut den Agenten zu',
    rechte: ['screen:lage', 'screen:sandbox'],
  },
  {
    id: 'manufaktur',
    name: 'Manufaktur',
    beschreibung: 'Darf eigene Agenten und Skills bauen',
    rechte: ['screen:manufaktur', 'manufaktur:bauen'],
  },
  {
    id: 'abnahme',
    name: 'Abnahme',
    beschreibung: 'Prüft gebaute Agenten und schaltet sie frei',
    rechte: ['screen:manufaktur', 'agenten:abnehmen'],
  },
  {
    id: 'einkauf',
    name: 'Einkauf & Lager',
    beschreibung: 'Lieferscheine prüfen und Wareneingang buchen',
    rechte: ['modul:lieferscheine'],
  },
  {
    id: 'it',
    name: 'IT',
    beschreibung: 'Alle Screens',
    rechte: [
      'screen:chat',
      'screen:dashboard',
      'screen:wissen',
      'screen:sandbox',
      'screen:lage',
      'screen:manufaktur',
      'manufaktur:bauen',
      'agenten:abnehmen',
      'modul:lieferscheine',
    ],
  },
];
