/** The workshop's entries: agents and skills people build and accept. */

export type EntryKind = 'agent' | 'skill';
export type EntryStatus =
  | 'entwurf'
  | 'zur-abnahme'
  | 'abgenommen'
  | 'zurueckgegeben';
export type Trigger = 'auf-zuruf' | 'taeglich' | 'bei-eingang';

export const TRIGGERS: readonly Trigger[] = [
  'auf-zuruf',
  'taeglich',
  'bei-eingang',
];

export interface WorkshopEntry {
  id: string;
  art: EntryKind;
  name: string;
  auftrag: string;
  ausloeser: Trigger;
  werkzeuge: string[];
  budgetEuro: number;
  team: string;
  autor: { id: string; name: string; abteilung: string };
  status: EntryStatus;
  test?: { wann: string; eingabe: string; ergebnis: string; ki: boolean };
  abnahme?: {
    wer: { id: string; name: string };
    wann: string;
    notiz?: string;
    wie?: string;
  };
  agentId?: string;
  /** Acceptance running (the digital team is hiring); locks other changes. */
  inAbnahme?: { wer: string; seit: string };
  verlauf: { wann: string; wer: string; aktion: string; notiz?: string }[];
  erstellt: string;
}

/** A data source an agent may use: tool name and its label. */
export interface WorkshopTool {
  name: string;
  text: string;
}

/** `GET /workspace/manufaktur`. */
export interface WorkshopList {
  eintraege: WorkshopEntry[];
}

/**
 * `GET /workspace/manufaktur/seite`: what the original page read on the
 * server besides the list.
 */
export interface WorkshopPage extends WorkshopList {
  werkzeuge: WorkshopTool[];
  bauen: boolean;
  abnehmen: boolean;
  firma: boolean;
  ich: string;
  ausloeser: Record<Trigger, string>;
}

/** The short label of a tool (`Offene Rechnungen: …` → `Offene Rechnungen`). */
export function shortToolLabel(text: string): string {
  return text.split(/[:.]/)[0] ?? text;
}
