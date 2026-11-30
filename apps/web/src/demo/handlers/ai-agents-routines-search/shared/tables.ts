/**
 * This domain's tables and key-value entries. Rows are plain JSON; every
 * timestamp is an ISO string so the store can move the world to the present.
 */
import type { DemoCtx } from '../../../runtime/router';
import type { LogRow } from '../agents/acp';
import { currentUser } from '../../auth/model';
import type { DemoStore } from '../../../store/store';
import { DEMO_VIEWER } from '../../../seed/world';

export const TABLES = {
  sessions: 'ai_agent_sessions',
  logs: 'ai_agent_logs',
  agents: 'ai_agents',
  harnesses: 'ai_harnesses',
  routines: 'ai_routines',
  routineRuns: 'ai_routine_runs',
  routineIdeas: 'ai_routine_ideas',
  suggestions: 'ai_suggestions',
  connectors: 'ai_connectors',
  draftJobs: 'ai_routine_draft_jobs',
  legacyChats: 'ai_legacy_chats',
} as const;

export const KV = {
  generation: 'ai:suggestions-generation',
  memory: 'ai:memory',
  sandboxSize: 'ai:sandbox-size',
  codingPreferences: 'ai:coding-preferences',
  autoArchive: 'ai:auto-archive',
  promptDismissals: 'ai:prompt-dismissals',
  usage: 'ai:usage',
  viewedSuggestions: 'ai:suggestions-viewed',
} as const;

export type SessionSource = 'USER' | 'AGENT' | 'ROUTINE';
export type SessionVisibility = 'LISTED' | 'UNLISTED' | 'HIDDEN';
export type TurnStateValue = 'idle' | 'running' | 'failed';

export type QueuedPrompt = {
  actionId: string;
  kind: 'prompt';
  prompt: string;
  createdAt: string;
  actorUserId: string;
  clientId?: string;
};

/** A seeded conversation whose log is written on first read (see seed). */
export type SessionScript = {
  turns: { prompt: string; intent?: string; at: string }[];
};

export type SessionRow = {
  id: string;
  name: string;
  ownerId: string;
  botId: string;
  harness: string;
  model: string;
  effort: string;
  acpSessionId: string;
  source: SessionSource;
  visibility: SessionVisibility;
  /** `acp_ready` once the runtime answered; the last system event otherwise. */
  status: string;
  turnState: TurnStateValue;
  createdAt: string;
  updatedAt: string;
  viewedAt: string | null;
  archivedAt: string | null;
  archivedBy: 'USER' | null;
  /** The REST `origin` (`TriggerOrigin`). */
  origin: Record<string, unknown>;
  instructions?: string | null;
  /** The first turn gave the session its title. */
  named: boolean;
  queue: QueuedPrompt[];
  /** Written into the log on first read. */
  script?: SessionScript | null;
  routineId?: string | null;
  suggestionId?: string | null;
  deletedAt?: string | null;
  /** Share settings (`SharePermissionV2`). */
  permissions?: Record<string, unknown> | null;
};

export type LogRowsRow = {
  id: string;
  rows: LogRow[];
  /** The next row's sequence number, for sortable ids. */
  seq: number;
};

/** The signed-in user's Macro id (Lena unless the session says otherwise). */
export function viewerIdOf(ctx: Pick<DemoCtx, 'store'>): string {
  return currentUser(ctx)?.id ?? ctx.store.session?.userId ?? DEMO_VIEWER.userId;
}

export function viewerOfStore(store: DemoStore): string {
  return store.session?.userId ?? DEMO_VIEWER.userId;
}
