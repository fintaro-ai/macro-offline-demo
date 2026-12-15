/**
 * Group D: Paperclip (company, agents, tasks, approvals, activity, goals,
 * the CEO agent). Each method answers one route; once Paperclip's API is
 * agreed, the composition the demo does in `lib/team.ts`, `lib/insel.ts`
 * and `it.ts` moves into the gateway and this port shrinks to Paperclip's
 * own capabilities (spec "Ownership proposal", group D).
 */
import type {
  InselStand,
  Meldung,
  TeamDaten,
} from '../../../../apps/web/src/features/workspace-shell/core/shell-types';
import type {
  ChatPageData,
  RoomPostResult,
} from '../../../../apps/web/src/features/workspace-shell/queries/chat/types';
import type {
  ItApproval,
  ItApprovalsPage,
  ItCeoMessage,
  ItCeoPage,
  ItOverview,
  ItSetupPage,
  ItTeamPage,
} from '../../../../apps/web/src/features/workspace-shell/queries/it/types';
import type { CockpitState } from '../../../../apps/web/src/features/workspace-shell/queries/work/types';
import type {
  AgentUpdate,
  ApprovalDecision,
  CeoMessage,
  Delegation,
  IslandAction,
  RoomPost,
  SetupPlan,
  WorkshopCommand,
} from '../domain/commands';
import { NotConnectedError } from '../errors';
import type { Caller } from '../identity/caller';
import { HttpAdapter } from './http-adapter';

/** Paperclip's part of the team bar; the gateway adds the Macro team. */
export type TeamAgents = Pick<TeamDaten, 'agenten' | 'firmaEingerichtet'>;

export interface PaperclipPort {
  /** Whether a company exists (workshop page's `firma`). */
  hasCompany(caller: Caller): Promise<boolean>;
  teamAgents(caller: Caller): Promise<TeamAgents>;
  island(caller: Caller): Promise<InselStand>;
  islandAction(caller: Caller, action: IslandAction): Promise<Meldung>;
  delegate(caller: Caller, delegation: Delegation): Promise<Meldung>;
  chatPage(caller: Caller): Promise<ChatPageData>;
  roomPost(caller: Caller, post: RoomPost): Promise<RoomPostResult>;
  cockpit(caller: Caller): Promise<CockpitState>;
  workshopCommand(caller: Caller, command: WorkshopCommand): Promise<unknown>;
  itOverview(caller: Caller): Promise<ItOverview>;
  itCeoPage(caller: Caller): Promise<ItCeoPage>;
  itTeamPage(caller: Caller): Promise<ItTeamPage>;
  itApprovalsPage(caller: Caller): Promise<ItApprovalsPage>;
  itSetupPage(caller: Caller): Promise<ItSetupPage>;
  ceoConversation(caller: Caller): Promise<ItCeoMessage[]>;
  ceoWrite(caller: Caller, message: CeoMessage): Promise<ItCeoMessage[]>;
  agentUpdate(caller: Caller, update: AgentUpdate): Promise<{ ok: true }>;
  approvalDecide(
    caller: Caller,
    decision: ApprovalDecision
  ): Promise<ItApproval>;
  setup(caller: Caller, plan: SetupPlan): Promise<unknown>;
  teardown(caller: Caller): Promise<{ ok: true }>;
  /** The `agenten_status` dashboard tool. */
  agentStatus(caller: Caller): Promise<unknown>;
}

const SYSTEM = 'Paperclip';

export class NotConnectedPaperclip implements PaperclipPort {
  private fail(): never {
    throw new NotConnectedError(SYSTEM);
  }
  hasCompany = async () => this.fail();
  teamAgents = async () => this.fail();
  island = async () => this.fail();
  islandAction = async () => this.fail();
  delegate = async () => this.fail();
  chatPage = async () => this.fail();
  roomPost = async () => this.fail();
  cockpit = async () => this.fail();
  workshopCommand = async () => this.fail();
  itOverview = async () => this.fail();
  itCeoPage = async () => this.fail();
  itTeamPage = async () => this.fail();
  itApprovalsPage = async () => this.fail();
  itSetupPage = async () => this.fail();
  ceoConversation = async () => this.fail();
  ceoWrite = async () => this.fail();
  agentUpdate = async () => this.fail();
  approvalDecide = async () => this.fail();
  setup = async () => this.fail();
  teardown = async () => this.fail();
  agentStatus = async () => this.fail();
}

/**
 * Skeleton of Paperclip's HTTP adapter. Open questions (spec):
 * 2 – Paperclip or Macro agent teammates as the source of agents, tasks
 *     and approvals, and how ids are linked;
 * 3 – how the gateway posts as the person and as an agent in Macro rooms;
 * 9 – polling or push for island, cockpit and approvals;
 * 10 – which model the CEO agent uses;
 * 11 – server-side check of the hardware-key confirmation;
 * 14 – whether the destructive reset exists outside the demo.
 */
export class HttpPaperclip extends HttpAdapter implements PaperclipPort {
  constructor(baseUrl: string, token: string | undefined) {
    super(SYSTEM, baseUrl, token);
  }
  // TODO(question 2): read the tenant's company.
  hasCompany = async () => this.todo('Firma');
  // TODO(question 2): team agents by `metadata.workspace.team`.
  teamAgents = async () => this.todo('Team');
  // TODO(questions 2, 9): island from agents, tasks, approvals, sandbox, brain.
  island = async () => this.todo('Insel');
  // TODO(questions 2, 3): delegate, approve/reject a step, close an IT request.
  islandAction = async () => this.todo('Insel-Aktionen');
  // TODO(questions 2, 3): task + messages in the agent's room, no double task.
  delegate = async () => this.todo('Delegieren');
  // TODO(question 2): team agents and their rooms.
  chatPage = async () => this.todo('Chat-Seite');
  // TODO(question 3): room bridge, `new-agent:` rooms, confirmations as the agent.
  roomPost = async () => this.todo('Raum-Nachrichten');
  // TODO(question 9): cockpit counters and activity.
  cockpit = async () => this.todo('Cockpit');
  // TODO(question 2): workshop writes; accepting hires with `metadata.workspace`.
  workshopCommand = async () => this.todo('Manufaktur');
  itOverview = async () => this.todo('IT-Übersicht');
  itCeoPage = async () => this.todo('CEO-Seite');
  itTeamPage = async () => this.todo('Team-Seite');
  itApprovalsPage = async () => this.todo('Freigaben-Seite');
  itSetupPage = async () => this.todo('Einrichtungs-Seite');
  // TODO(question 2): conversation in the gateway store or the CEO agent's room.
  ceoConversation = async () => this.todo('CEO-Verlauf');
  // TODO(question 10): the CEO agent answers and acts.
  ceoWrite = async () => this.todo('CEO-Nachricht');
  agentUpdate = async () => this.todo('Agent pausieren/Budget');
  // TODO(question 11): verify the hardware-key confirmation before deciding.
  approvalDecide = async () => this.todo('Freigabe entscheiden');
  setup = async () => this.todo('Einrichten');
  // TODO(question 14): may this exist outside the demo at all?
  teardown = async () => this.todo('Zurücksetzen');
  agentStatus = async () => this.todo('Agenten-Status');
}
