/**
 * The digital team's model (agent company, agents, tasks, runs, approvals,
 * budget, org chart), with the field names of the agent orchestration API.
 * The demo implements it in the store (`demo.ts`); the adapter is
 * synchronous because the demo store is.
 */

export type AgentRolle =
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

export interface PcCompany {
  id: string;
  name: string;
  description?: string | null;
  budgetMonthlyCents: number;
  spentMonthlyCents?: number;
  requireBoardApprovalForNewAgents?: boolean;
}

export interface PcAgent {
  id: string;
  name: string;
  role: AgentRolle;
  title?: string | null;
  icon?: string | null;
  status: string; // active | paused | running | error | idle …
  reportsTo: string | null;
  capabilities?: string | null;
  budgetMonthlyCents: number;
  spentMonthlyCents?: number;
  metadata?: Record<string, unknown> | null;
}

export interface PcGoal {
  id: string;
  title: string;
  description?: string | null;
  level: 'company' | 'team' | 'agent' | 'task';
  status: 'planned' | 'active' | 'achieved' | 'cancelled';
  ownerAgentId?: string | null;
}

export interface PcApproval {
  id: string;
  type:
    | 'hire_agent'
    | 'approve_ceo_strategy'
    | 'budget_override_required'
    | 'request_board_approval';
  status: 'pending' | 'approved' | 'rejected' | 'revision_requested';
  requestedByAgentId: string | null;
  payload: Record<string, unknown>;
  decisionNote: string | null;
  decidedByUserId: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface PcIssue {
  id: string;
  identifier?: string;
  title: string;
  description?: string | null;
  status: string; // backlog | todo | in_progress | in_review | done | blocked | cancelled
  priority?: string;
  assigneeAgentId: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface PcOrgNode {
  id: string;
  name: string;
  role: string;
  status: string;
  reports: PcOrgNode[];
}

export interface PcDashboard {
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
}

export interface PcActivity {
  id: string;
  action: string;
  actorType: string;
  actorId: string;
  agentId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

/** Result of setup (onboarding 1) */
export interface EinrichtungsPlan {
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
    rolle: AgentRolle;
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
}

export interface PaperclipAdapter {
  modus: 'demo';
  firma(): PcCompany | null;
  einrichten(plan: EinrichtungsPlan): PcCompany;
  /** Persona ids of the people who may approve for the digital team; null when the setup recorded none (set up before they were kept). */
  freigeber(): string[] | null;
  dashboard(cid: string): PcDashboard;
  agenten(cid: string): PcAgent[];
  org(cid: string): PcOrgNode[];
  ziele(cid: string): PcGoal[];
  freigaben(cid: string): PcApproval[];
  freigabeAnlegen(
    cid: string,
    a: {
      type: PcApproval['type'];
      payload: Record<string, unknown>;
      requestedByAgentId?: string;
    }
  ): PcApproval;
  entscheiden(
    id: string,
    aktion: 'approve' | 'reject' | 'request-revision',
    notiz?: string
  ): PcApproval;
  /**
   * Hires an agent: creates it; when the company requires board approval, a
   * matching hire_agent approval comes with it (the agent is then pending_approval).
   */
  agentEinstellen(
    cid: string,
    a: {
      name: string;
      titel: string;
      auftrag: string;
      budgetEuro: number;
      metadata: Record<string, unknown>;
    }
  ): { agent: PcAgent; freigabe: PcApproval | null };
  aufgaben(cid: string): PcIssue[];
  aufgabeAnlegen(
    cid: string,
    i: {
      title: string;
      description?: string;
      assigneeAgentId?: string;
      priority?: string;
    }
  ): PcIssue;
  aktivitaet(cid: string): PcActivity[];
  agentBudget(agentId: string, euro: number): void;
  agentPause(agentId: string, pause: boolean): void;
  zuruecksetzen(): void;
}

/** Workspace metadata on an agent (`metadata.workspace`). */
export interface AgentMeta {
  team?: string;
  vorlage?: string;
  manufaktur?: unknown;
}

export function agentMeta(a: Pick<PcAgent, 'metadata'>): AgentMeta {
  const m = a.metadata?.workspace;
  return typeof m === 'object' && m !== null ? (m as AgentMeta) : {};
}

/** The agent's team (e.g. „Vertrieb“), empty when it has none. */
export function agentTeam(a: Pick<PcAgent, 'metadata'>): string {
  return String(agentMeta(a).team ?? '');
}
