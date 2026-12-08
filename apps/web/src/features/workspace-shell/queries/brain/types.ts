/** Wire shapes of the brain's `/workspace` routes (the original's `api/brain/*`, `api/wissen/netz`). */

export type BrainFilterWahl = { abteilung?: string; projekt?: string };

export interface BrainBereich {
  id: string;
  titel: string;
  dateien: number;
  darfFreigeben: boolean;
  voll?: boolean;
}

export interface BrainProjekt {
  id: string;
  titel: string;
  dateien: number;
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
  projekte?: BrainProjekt[];
  zuletztGeaendert: BrainZuletzt[];
  hinweis: string;
}

/** What the brain page reads. */
export interface BrainPage {
  start: BrainStart;
  /** proposals waiting for my decision */
  offen: number;
  /** my own proposals still open */
  eigene: number;
  /** department names I release for */
  freigabe: string[];
}

export interface BrainNote {
  pfad: string;
  bereich: string;
  projekte?: string[];
  titel: string;
  autor: string;
  aktualisiert: string;
  tags: string[];
  inhalt: string;
  quelle?: string;
  abteilungTitel?: string;
  projektTitel?: Record<string, string>;
}

export interface BrainHit {
  pfad: string;
  bereich: string;
  projekte?: string[];
  titel: string;
  ausschnitt: string;
  score: number;
}

export interface NetNode {
  id: string;
  titel: string;
  bereich: string;
  projekte?: string[];
  tags: string[];
}
export interface NetEdge {
  von: string;
  zu: string;
  art: 'link' | 'tag';
  grund: string;
}
export interface KnowledgeNet {
  knoten: NetNode[];
  kanten: NetEdge[];
}

export type ProposalKind = 'neu' | 'ergaenzung' | 'korrektur' | 'widerspruch';
export type ProposalStatus =
  | 'offen'
  | 'uebernommen'
  | 'abgelehnt'
  | 'rueckfrage'
  | 'zurueckgezogen';
export type ProposalSource =
  | 'chat'
  | 'mcp'
  | 'git'
  | 'offboarding'
  | 'dashboard';
export type ProposalAction =
  | 'uebernehmen'
  | 'ablehnen'
  | 'rueckfrage'
  | 'zuruecknehmen';
export type ProposalRisk = 'niedrig' | 'mittel' | 'hoch';

export interface Proposal {
  id: string;
  bereich: string;
  projekte?: string[];
  projektVorschlaege?: string[];
  pfad: string;
  titel: string;
  inhalt: string;
  begruendung?: string;
  quelle: ProposalSource;
  autor: { id: string; name: string };
  geprueftVon?: { id: string; name: string };
  ersteFreigabe?: { id: string; name: string; wann: string };
  erstellt: string;
  einschaetzung: {
    art: ProposalKind;
    zusammenfassung: string;
    betroffen: { pfad: string; titel: string; grund: string }[];
    empfehlung: string;
    risiko: ProposalRisk;
  };
  sichtbarFuer: { id: string; name: string; titel: string }[];
  status: ProposalStatus;
  verlauf: { wann: string; wer: string; aktion: string; notiz?: string }[];
}

/** Who sees a department or a project (person ids). */
export interface Visibility {
  personen: { id: string; name: string; titel: string }[];
  abteilung: Record<string, string[]>;
  projekt: Record<string, string[]>;
}

/** What the approvals page reads. */
export interface ApprovalsPage {
  liste: Proposal[];
  darf: Record<string, boolean>;
  bereichTitel: Record<string, string>;
  projektTitel: Record<string, string>;
  sicht: Visibility;
  ich: string;
  freigeber: Record<string, { id: string; name: string }[]>;
  offen: number;
}

export interface Decision {
  id: string;
  aktion: ProposalAction;
  notiz?: string;
  projekte?: string[];
}
