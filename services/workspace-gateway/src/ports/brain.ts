/**
 * Group B: the brain (Second Brain). The brain filters notes and proposals
 * by the person's data areas and approver markers (`Persona.gruppen`) and
 * decides proposals with four-eyes rules (spec section 3).
 */

import type {
  ApprovalsPage,
  BrainPage,
  KnowledgeNet,
  Proposal,
} from '../../../../apps/web/src/features/workspace-shell/queries/brain/types';
import type { AssistantMessage } from '../../../../apps/web/src/features/workspace-shell/queries/chat/types';
import type {
  BrainDashboardCall,
  BrainToolCall,
  ProposalDecision,
} from '../domain/commands';
import { NotConnectedError } from '../errors';
import type { Caller } from '../identity/caller';
import { HttpAdapter } from './http-adapter';

export interface BrainPort {
  /** `POST /brain/:tool`: start, ls, lesen, grep, suche, vorschlagen. */
  tool(caller: Caller, call: BrainToolCall): Promise<unknown>;
  proposals(caller: Caller): Promise<Proposal[]>;
  decide(caller: Caller, decision: ProposalDecision): Promise<Proposal>;
  page(caller: Caller): Promise<BrainPage>;
  net(caller: Caller): Promise<KnowledgeNet>;
  approvalsPage(caller: Caller): Promise<ApprovalsPage>;
  /** The assistant's answer to one question (may file a proposal). */
  answer(caller: Caller, text: string): Promise<AssistantMessage>;
  /** Brain-backed dashboard tools: brain_suche, freigaben_offen, wissen_neu. */
  dashboardTool(caller: Caller, call: BrainDashboardCall): Promise<unknown>;
}

const SYSTEM = 'Brain';

export class NotConnectedBrain implements BrainPort {
  private fail(): never {
    throw new NotConnectedError(SYSTEM);
  }
  tool = async () => this.fail();
  proposals = async () => this.fail();
  decide = async () => this.fail();
  page = async () => this.fail();
  net = async () => this.fail();
  approvalsPage = async () => this.fail();
  answer = async () => this.fail();
  dashboardTool = async () => this.fail();
}

/**
 * Skeleton of the brain's HTTP adapter. Open questions (spec):
 * 6 – does the brain filter by the person's groups itself, and is
 *     withdrawing an own proposal exposed;
 * 10 – which language model answers the assistant;
 * 4 – which person id the brain keys proposals and approvers by.
 */
export class HttpBrain extends HttpAdapter implements BrainPort {
  constructor(baseUrl: string, token: string | undefined) {
    super(SYSTEM, baseUrl, token);
  }
  // TODO(question 6): the six tools, filtered by the brain per person.
  tool = async () => this.todo('Werkzeuge');
  // TODO(question 6): proposals visible to the person.
  proposals = async () => this.todo('Vorschläge');
  // TODO(questions 4, 6): decisions with four-eyes and explicit approvers.
  decide = async () => this.todo('Entscheidungen');
  // TODO(question 6): start data and counters of the brain page.
  page = async () => this.todo('Brain-Seite');
  // TODO(question 6): the knowledge net of visible notes.
  net = async () => this.todo('Wissensnetz');
  // TODO(questions 5, 6): approvals page with "who sees what" (SyncLogin people).
  approvalsPage = async () => this.todo('Freigaben-Seite');
  // TODO(question 10): assistant answers from search hits, with sources.
  answer = async () => this.todo('Assistent');
  // TODO(question 7): brain_suche, freigaben_offen, wissen_neu.
  dashboardTool = async () => this.todo('Dashboard-Werkzeuge');
}
