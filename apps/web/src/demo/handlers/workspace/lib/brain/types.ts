/**
 * The brain's six tools as an interface (start, ls, lesen, grep, suche,
 * vorschlagen) plus the approval flow.
 *
 * Every note belongs to exactly one department (top folder, field `bereich`)
 * and to none, one or several projects (`projekte`, in the note's header).
 * Whoever is in the department sees it — and so does every member of one of
 * its projects, even from another department. The department's approvers
 * release proposals and with that decide which projects see them too.
 */

export interface BrainNutzer {
  id: string;
  name: string;
  gruppen: string[];
}

/** A person as the brain needs them for "who sees this" and approvers. */
export interface BrainPerson extends BrainNutzer {
  titel: string;
  rolle: string;
}

/** A department the person sees something from. */
export interface BrainBereich {
  id: string;
  titel: string;
  /** visible notes */
  dateien: number;
  darfFreigeben: boolean;
  /** false: not in the department; sees only its notes assigned to one of their projects */
  voll?: boolean;
}

/** A project the person is a member of. */
export interface BrainProjekt {
  id: string;
  titel: string;
  dateien: number;
}

/** Narrowing for search and lists: one department and/or one project. */
export interface BrainFilter {
  abteilung?: string;
  projekt?: string;
}

export interface BrainZuletzt {
  pfad: string;
  titel: string;
  aktualisiert: string;
  autor: string;
  bereich?: string;
  projekte?: string[];
}

export interface BrainStart {
  bereiche: BrainBereich[];
  /** the person's projects (all of them, also those without notes) */
  projekte?: BrainProjekt[];
  zuletztGeaendert: BrainZuletzt[];
  hinweis: string;
}

export interface BrainEintrag {
  pfad: string;
  typ: 'ordner' | 'datei';
  titel?: string;
}

export interface BrainDatei {
  pfad: string;
  /** department (top folder) */
  bereich: string;
  projekte?: string[];
  titel: string;
  autor: string;
  aktualisiert: string;
  tags: string[];
  /** without the header */
  inhalt: string;
  quelle?: string;
}

export interface BrainTreffer {
  pfad: string;
  bereich: string;
  projekte?: string[];
  titel: string;
  ausschnitt: string;
  score: number;
}

export interface BrainGrepTreffer {
  pfad: string;
  zeile: number;
  text: string;
}

export type VorschlagArt = 'neu' | 'ergaenzung' | 'korrektur' | 'widerspruch';
export type VorschlagStatus =
  | 'offen'
  | 'uebernommen'
  | 'abgelehnt'
  | 'rueckfrage'
  | 'zurueckgezogen';
export type VorschlagQuelle =
  | 'chat'
  | 'mcp'
  | 'git'
  | 'offboarding'
  | 'dashboard';
export type VorschlagAktion =
  | 'uebernehmen'
  | 'ablehnen'
  | 'rueckfrage'
  | 'zuruecknehmen';
export type VorschlagRisiko = 'niedrig' | 'mittel' | 'hoch';

export interface VorschlagEinschaetzung {
  art: VorschlagArt;
  zusammenfassung: string;
  betroffen: { pfad: string; titel: string; grund: string }[];
  empfehlung: string;
  risiko: VorschlagRisiko;
}

export interface Vorschlag {
  id: string;
  /** department — its approvers decide */
  bereich: string;
  /** projects whose members see it after the release as well */
  projekte?: string[];
  /** projects the assistant found fitting — not assigned yet, the release decides */
  projektVorschlaege?: string[];
  pfad: string;
  titel: string;
  inhalt: string;
  begruendung?: string;
  quelle: VorschlagQuelle;
  autor: { id: string; name: string };
  /** knowledge from a handover: who checked it there — they do not also release it */
  geprueftVon?: { id: string; name: string };
  /** four-eyes department: the first of two releases */
  ersteFreigabe?: { id: string; name: string; wann: string };
  erstellt: string;
  einschaetzung: VorschlagEinschaetzung;
  sichtbarFuer: { id: string; name: string; titel: string }[];
  status: VorschlagStatus;
  verlauf: { wann: string; wer: string; aktion: string; notiz?: string }[];
}

export interface VorschlagEingabe {
  bereich: string;
  projekte?: string[];
  pfad?: string;
  titel: string;
  inhalt: string;
  begruendung?: string;
  quelle: VorschlagQuelle;
  geprueftVon?: { id: string; name: string };
}

/** The demo's brain is synchronous: it reads the demo store directly. */
export interface BrainAdapter {
  start(u: BrainNutzer): BrainStart;
  ls(u: BrainNutzer, pfad?: string): BrainEintrag[];
  lesen(u: BrainNutzer, pfad: string): BrainDatei | null;
  grep(u: BrainNutzer, muster: string, bereich?: string): BrainGrepTreffer[];
  suche(
    u: BrainNutzer,
    frage: string,
    k?: number,
    filter?: BrainFilter
  ): BrainTreffer[];
  vorschlagen(u: BrainNutzer, v: VorschlagEingabe): Vorschlag;
  /** for the approvals page */
  vorschlaege(u: BrainNutzer): Vorschlag[];
  /** On release, `projekte` sets which projects the knowledge belongs to (otherwise unchanged). */
  entscheiden(
    u: BrainNutzer,
    id: string,
    aktion: VorschlagAktion,
    notiz?: string,
    optionen?: { projekte?: string[] }
  ): Vorschlag;
  /** Withdraw an own (or self-checked) proposal while nobody has decided. */
  zurueckziehen(u: BrainNutzer, id: string): boolean;
}
