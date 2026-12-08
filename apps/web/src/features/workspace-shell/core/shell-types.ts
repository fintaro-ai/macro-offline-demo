/**
 * The shapes the frame reads from the workspace backend (`/workspace/me`,
 * `/workspace/team`, `/workspace/insel` …), as the original's HTTP API sends
 * them. Names and data stay German; only the interface is translated.
 */
export type Rolle = 'it-admin' | 'mitarbeiter' | 'hr' | 'ausscheidend';

/** The signed-in person: name, role, department, groups and rights. */
export type Persona = {
  id: string;
  name: string;
  vorname?: string;
  titel: string;
  abteilung: string;
  rolle: Rolle;
  /** Identity-provider groups (data areas); the persona list may omit them. */
  gruppen?: string[];
  farbe: string;
  beschreibung?: string;
  /** Effective rights from the rights groups, e.g. `screen:chat`, `modul:lieferscheine`. */
  rechte?: string[];
  rechtegruppen?: string[];
  /** The Macro user behind the persona. */
  userId?: string;
  /** The Macro user's picture (persona list). */
  avatarUrl?: string | null;
  /** Whether this is the signed-in person (persona list). */
  aktiv?: boolean;
};

/** `GET /workspace/me`. */
export type WorkspaceMe = {
  persona: Persona;
  /** The page id the person lands on (`dashboard`, `overview` …). */
  startPage: string;
  /** The pages of the person's screens and modules (`communication`, `delivery-notes` …). */
  screens: string[];
  istIT?: boolean;
  einstellungen?: Einstellungen;
};

export type Anwesenheit = 'da' | 'besprechung' | 'fokus' | 'weg';

export type Kollege = {
  id: string;
  name: string;
  titel: string;
  foto?: string;
  farbe: string;
  status: Anwesenheit;
  statusText?: string;
  personaId?: string;
  /** The Macro user shown for this colleague (picture through `UserIcon`). */
  userId?: string;
};

export type AgentKurz = {
  id: string;
  name: string;
  titel: string;
  arbeitet: boolean;
  pausiert?: boolean;
  aufgabe?: string;
};

/** `GET /workspace/team`: the person's team and its agents. */
export type TeamDaten = {
  name: string;
  ich: string;
  mitglieder: Kollege[];
  agenten: AgentKurz[];
  chat: boolean;
  firmaEingerichtet: boolean;
};

export type Wartet =
  | { art: 'sandbox'; id: string; agent: string; text: string }
  | { art: 'wissen'; anzahl: number; link: string }
  | { art: 'abnahme'; anzahl: number; link: string }
  | { art: 'paperclip'; anzahl: number; link: string }
  | { art: 'anfrage'; id: string; von: string; text: string; wann: string };

/** `GET /workspace/insel`: the digital team's state for the island. */
export type InselStand = {
  firma: boolean;
  agenten: {
    id: string;
    name: string;
    arbeitet: boolean;
    pausiert?: boolean;
    aufgabe?: string;
  }[];
  laufend: {
    agent: string;
    aufgabe: string;
    schritt?: string;
    fortschritt?: number;
  } | null;
  wartet: Wartet[];
  naechste: { id: string; titel: string; agent: string; status: string }[];
  erledigt: { id: string; titel: string; agent: string; wann: string }[];
  meineAnfragen: {
    id: string;
    text: string;
    status: 'offen' | 'erledigt';
    erledigtVon?: string;
  }[];
  istIT: boolean;
};

export type Arbeitsweise = 'chat' | 'dashboard' | 'beides';

/** The person's workplace settings (department, way of working). */
export type Einstellungen = { abteilung?: string; arbeitsweise?: Arbeitsweise };

/** The answer of an action: a confirmation line for the island. */
export type Meldung = { ok?: boolean; meldung?: string; error?: string };
