/**
 * The team's Macro computers in the demo: the ones that came with an agent
 * teammate (`auth_team_agents`) and the ones bought on their own in
 * Settings → Machines (`auth_team_computers`). Each computer has a harness
 * row (`ai_harnesses`), which is what the screen viewer and the member card
 * look up. No routes here, so the screen socket and the seeds can read it.
 */
import type {
  ComputerStatus,
  SizeOffer,
  TeamAgent,
} from '@service-auth/generated/schemas';
import type { DemoStore } from '../../store/store';
import type { HarnessRow } from '../ai-agents-routines-search/agents/roster';
import { TABLES } from '../ai-agents-routines-search/shared/tables';

/**
 * What a computer costs, per month on the team subscription, in minor units:
 * a realistic price, so the original Invite Agent and Get a computer forms
 * name it ("Add agent · €49.00").
 */
export const COMPUTER_OFFERS: readonly SizeOffer[] = [
  {
    size: 'standard',
    vcpus: 4,
    memoryGb: 8,
    diskGb: 100,
    soldOut: false,
    quote: {
      size: 'standard',
      amount: 4900,
      currency: 'eur',
      interval: 'month',
      priceId: 'offline-demo-standard-eur',
    },
  },
  {
    size: 'large',
    vcpus: 8,
    memoryGb: 16,
    diskGb: 200,
    soldOut: false,
    quote: {
      size: 'large',
      amount: 8900,
      currency: 'eur',
      interval: 'month',
      priceId: 'offline-demo-large-eur',
    },
  },
];

export function offerFor(size: unknown): SizeOffer | undefined {
  return COMPUTER_OFFERS.find((offer) => offer.size === size);
}

export type DemoTeamAgent = {
  id: string;
  agent: TeamAgent;
  computer: ComputerStatus;
  removed?: boolean;
};

/** A computer bought in Settings → Machines, for the team. */
export type DemoTeamComputer = {
  id: string;
  teamId: string;
  computer: ComputerStatus;
};

export const TEAM_AGENTS_TABLE = 'auth_team_agents';
export const TEAM_COMPUTERS_TABLE = 'auth_team_computers';

export function teamAgentsTable(store: DemoStore) {
  return store.table<DemoTeamAgent>(TEAM_AGENTS_TABLE);
}

export function teamComputersTable(store: DemoStore) {
  return store.table<DemoTeamComputer>(TEAM_COMPUTERS_TABLE);
}

export function harnessesTable(store: DemoStore) {
  return store.table<HarnessRow>(TABLES.harnesses);
}

/** Every live computer of the team, agent teammates' first. */
export function teamComputers(
  store: DemoStore,
  teamId: string
): ComputerStatus[] {
  return [
    ...teamAgentsTable(store)
      .list((row) => row.agent.teamId === teamId && !row.removed)
      .map((row) => row.computer),
    ...teamComputersTable(store)
      .list((row) => row.teamId === teamId)
      .map((row) => row.computer),
  ];
}

/** The computer whose harness this is, with the agent teammate it came with. */
export function computerOfHarness(
  store: DemoStore,
  harnessId: string
): { computer: ComputerStatus; agent?: TeamAgent } | undefined {
  const hired = teamAgentsTable(store).list(
    (row) => !row.removed && row.computer.harnessId === harnessId
  )[0];
  if (hired) return { computer: hired.computer, agent: hired.agent };
  const bought = teamComputersTable(store).list(
    (row) => row.computer.harnessId === harnessId
  )[0];
  return bought && { computer: bought.computer };
}

/** Replaces a computer's status wherever it is kept; the updated status. */
export function updateComputer(
  store: DemoStore,
  computerId: string,
  patch: Partial<ComputerStatus>
): ComputerStatus | undefined {
  const hired = teamAgentsTable(store).list(
    (row) => row.computer.id === computerId && !row.removed
  )[0];
  if (hired) {
    const computer = { ...hired.computer, ...patch };
    teamAgentsTable(store).update(hired.id, { computer });
    return computer;
  }
  const bought = teamComputersTable(store).get(computerId);
  if (!bought) return undefined;
  const computer = { ...bought.computer, ...patch };
  teamComputersTable(store).update(bought.id, { computer });
  return computer;
}

/**
 * The harness a Macro computer registers as: owned by the team's buyer, with
 * `owner` access (Manage, so Take over works), connected while powered on.
 */
export function computerHarness(input: {
  id: string;
  computerId: string;
  name: string;
  ownerId: string;
  teamId: string;
  createdAt: string;
  agentUserId?: string | null;
}): HarnessRow {
  return {
    id: input.id,
    allow_permission_bypass: false,
    kind: 'macrod',
    name: input.name,
    owner: { type: 'user', user_id: input.ownerId },
    access: 'owner',
    shared_team_ids: [input.teamId],
    created_by: input.ownerId,
    created_at: input.createdAt,
    updated_at: input.createdAt,
    connected: true,
    last_connected_at: input.createdAt,
    computer_id: input.computerId,
    team_agent_user_id: input.agentUserId ?? null,
    claude_mode: 'macro_credits',
  };
}
