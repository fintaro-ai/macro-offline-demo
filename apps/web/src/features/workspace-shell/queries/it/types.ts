/**
 * The JSON the `/workspace/it/…` routes answer: the IT's own area (level 2).
 * Field names follow the digital team's API (agents, tasks, approvals …) and
 * the original pages, so a deployment can answer them unchanged. Names,
 * titles and notes in them are data and stay as the backend sends them.
 */

export type ItAgentRole =
  | 'ceo'
  | 'cto'
  | 'cmo'
  | 'cfo'
  | 'security'
  | 'engineer'
  | 'designer'
  | 'pm'
  | 'qa'
  | 'devops'
  | 'researcher'
  | 'general';

export type ItCompany = {
  id: string;
  name: string;
  description?: string | null;
  budgetMonthlyCents: number;
  spentMonthlyCents?: number;
  requireBoardApprovalForNewAgents?: boolean;
};

export type ItAgent = {
  id: string;
  name: string;
  role: ItAgentRole;
  title?: string | null;
  icon?: string | null;
  /** active | paused | running | error | idle … */
  status: string;
  reportsTo: string | null;
  capabilities?: string | null;
  budgetMonthlyCents: number;
  spentMonthlyCents?: number;
};

export type ItGoal = {
  id: string;
  title: string;
  status: 'planned' | 'active' | 'achieved' | 'cancelled';
};

export type ItApprovalType =
  | 'hire_agent'
  | 'approve_ceo_strategy'
  | 'budget_override_required'
  | 'request_board_approval';

export type ItApproval = {
  id: string;
  type: ItApprovalType;
  status: 'pending' | 'approved' | 'rejected' | 'revision_requested';
  requestedByAgentId: string | null;
  payload: Record<string, unknown>;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
};

export type ItIssue = {
  id: string;
  identifier?: string;
  title: string;
  /** backlog | todo | in_progress | in_review | done | blocked | cancelled */
  status: string;
  assigneeAgentId: string | null;
  createdAt: string;
};

export type ItDashboard = {
  agents: { active: number; running: number; paused: number; error: number };
  tasks: { open: number; inProgress: number; blocked: number; done: number };
  costs: {
    monthSpendCents: number;
    monthBudgetCents: number;
    monthUtilizationPercent: number;
  };
  pendingApprovals: number;
  runActivity: {
    date: string;
    succeeded: number;
    failed: number;
    total: number;
  }[];
};

export type ItActivity = {
  id: string;
  action: string;
  agentId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};

export type ItCalculation = {
  paket: string;
  nutzer: string;
  datenGb: number;
  einmalig: { posten: string; euro: number }[];
  monatlich: { posten: string; euro: number }[];
  summeEinmalig: number;
  summeMonatlich: number;
};

/** The steps of a server order, in order. */
export const ORDER_STEPS = [
  'bestellt',
  'vorbereitet',
  'ausgeliefert',
  'installiert',
  'eingeladen',
] as const;
export type ItOrderStep = (typeof ORDER_STEPS)[number];

export type ItOrder = {
  nummer: string;
  firma: string;
  kalkulation: ItCalculation;
  bestelltVon: string;
  status: ItOrderStep;
  verlauf: { schritt: ItOrderStep; wann: string; wer: string }[];
};

/** `GET /workspace/it/page/overview`: what the overview page shows. */
export type ItOverview = {
  /** null until the IT ran the setup: the page sends it there. */
  firma: ItCompany | null;
  person: { vorname: string };
  /** `demo`: the store simulates the team's values. */
  modus: 'demo' | 'paperclip';
  /** null with `firma`. */
  dashboard: ItDashboard | null;
  agenten: ItAgent[];
  freigaben: ItApproval[];
  aufgaben: ItIssue[];
  aktivitaet: ItActivity[];
  ziele: ItGoal[];
  bestellung: ItOrder | null;
};

export type ItCeoMessage = {
  id: string;
  von: 'mensch' | 'ceo';
  text: string;
  zeit: string;
  aktionen?: { typ: string; text: string }[];
};

/** `GET /workspace/it/page/ceo`. */
export type ItCeoPage = {
  firma: ItCompany | null;
  ceoName: string | null;
  ich: string;
  farbe: string;
};

/** `GET /workspace/it/page/team`. */
export type ItTeamPage = {
  firma: ItCompany | null;
  agenten: ItAgent[];
  /** Open tasks per agent id. */
  offen: Record<string, number>;
  ziele: ItGoal[];
  /** People who may approve for the digital team, chosen in the setup. */
  freigeber: { id: string; name: string; farbe: string }[];
};

/** `GET /workspace/it/page/approvals`. */
export type ItApprovalsPage = {
  firma: ItCompany | null;
  freigaben: ItApproval[];
  agenten: { id: string; name: string }[];
};

export type ItApprovalAction = 'approve' | 'reject' | 'request-revision';

export type ItRight =
  | 'screen:chat'
  | 'screen:dashboard'
  | 'screen:wissen'
  | 'screen:sandbox'
  | 'screen:lage'
  | 'screen:manufaktur'
  | 'manufaktur:bauen'
  | 'agenten:abnehmen'
  | 'modul:lieferscheine';

export type ItRightsGroup = {
  id: string;
  name: string;
  beschreibung: string;
  rechte: ItRight[];
};

export type ItRightsState = {
  gruppen: ItRightsGroup[];
  personen: Record<string, { rechtegruppen: string[]; bereiche: string[] }>;
  /** Brain area → people who may approve there; missing = the area's rule. */
  freigeber: Record<string, string[]>;
  /** Brain areas where two different people must approve. */
  vierAugen: string[];
  geaendert?: { wann: string; wer: string };
  version?: number;
};

/** `GET /workspace/it/page/rights`. */
export type ItRightsPage = {
  stand: ItRightsState;
  /** The signed-in person's id: they cannot take themselves out of the IT. */
  ich: string;
  personen: { id: string; name: string; titel: string; rolle: string }[];
  brainBereiche: { id: string; titel: string; standard: string[] }[];
  /** Data areas (departments and projects) a person can be given. */
  datenbereiche: { id: string; label: string; art: 'abteilung' | 'projekt' }[];
};

/** `GET /workspace/it/bestellung`. */
export type ItOrderPage = {
  bestellung: ItOrder | null;
  /** The prices are placeholders until they are settled. */
  richtwerte?: boolean;
};

export type ItAgentTemplate = {
  id: string;
  name: string;
  rolle: ItAgentRole;
  titel: string;
  icon: string;
  team: string;
  aufgaben: string;
  budgetEuro: number;
  konnektoren: string[];
};

export type ItConnector = {
  id: string;
  name: string;
  text: string;
  fix?: boolean;
};

/** `GET /workspace/it/page/setup`: what the setup wizard starts from. */
export type ItSetupPage = {
  vorhanden: string | null;
  /** What the wizard starts from: the company the rest of the demo shows. */
  vorschlag: {
    name: string;
    beschreibung: string;
    groesse: 50 | 100;
    teams: { name: string; personen: number; kontingentEuro: number }[];
  };
  /** The signed-in IT person: the first approver. */
  ich: string;
  modus: 'demo' | 'paperclip';
  freigeberListe: { id: string; name: string; titel: string }[];
  vorlagen: ItAgentTemplate[];
  konnektoren: ItConnector[];
  zielVorschlaege: string[];
  datenstufen: number[];
  datenStufeGb: number;
  richtwerte: boolean;
};

/** `POST /workspace/it/vorschlag`. */
export type ItSuggestion = {
  ziele: string[];
  agenten: string[];
  ceoAuftrag: string;
  begruendung: string;
  quelle: 'ki' | 'regel';
};

/** `POST /workspace/it/einrichten`: the result of the setup wizard. */
export type ItSetupPlan = {
  firma: {
    name: string;
    beschreibung: string;
    groesse: 50 | 100;
    budgetMonatEuro: number;
  };
  teams: { name: string; personen: number; kontingentEuro: number }[];
  ziele: string[];
  ceo: { name: string; auftrag: string; budgetEuro: number };
  agenten: {
    vorlage: string;
    name: string;
    rolle: ItAgentRole;
    titel: string;
    icon: string;
    aufgaben: string;
    budgetEuro: number;
    team: string;
  }[];
  konnektoren: string[];
  freigabe: {
    neueAgentenBrauchenFreigabe: boolean;
    rabattGrenzeProzent: number;
    freigeber: string[];
    hardwareKey: boolean;
  };
};
