/**
 * Where an overview card opens (`ui/overview.tsx`): the seeded favourite of a
 * file kind, found in this page's demo world the way the Drive seed placed
 * it (`seed/storage-drive-projects.ts`, `favoriteEntityId`), and the brand
 * agent's conversation, where the call button is. Each answer is a hash
 * route Macro opens itself (`/<block>/<id>`, which the split router reads as
 * that item's pane), or undefined when this world does not have the item.
 */
import { fileTypeToBlockName } from '@core/constant/allBlocks';
import { users } from '../handlers/auth/model';
import { callAgentDmId } from '../handlers/channels-calls-notifications/call-agents';
import { CALL_AGENT_DOMAIN } from '../handlers/channels-calls-notifications/model';
import { favoriteEntityId } from '../seed/storage-drive-projects';
import { DRIVE_ITEMS } from '../seed/storage-drive-projects/catalog';
import {
  DRIVE_FAVORITES,
  type DriveFavoriteSeed,
} from '../seed/storage-drive-projects/favorites';
import { ids } from '../store/ids';
import type { DemoStore } from '../store/store';

type DocumentRow = {
  id: string;
  name?: unknown;
  documentName?: unknown;
  title?: unknown;
  fileType?: unknown;
  deletedAt?: unknown;
};

/** The block a non-document favourite opens in (`fileTypeToBlockName`). */
const ENTITY_BLOCKS: Record<
  Exclude<DriveFavoriteSeed['entityType'], 'DOCUMENT'>,
  string
> = {
  PROJECT: 'project',
  AGENT_SESSION: 'agent',
  INITIATIVE: 'initiative',
  DATABASE: 'database',
  FORM: 'form',
  CHANNEL: 'channel',
  EMAIL_THREAD: 'email',
  CALL: 'call',
  CRM_COMPANY: 'company',
};

function normalizeName(name: unknown): string {
  return typeof name === 'string'
    ? name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    : '';
}

/**
 * The Drive item's document: under its own id, or the document of another
 * domain the seed adopted by name.
 */
function driveDocument(store: DemoStore, key: string): DocumentRow | undefined {
  const documents = store.table<DocumentRow>('documents');
  const intended = documents.get(
    favoriteEntityId({ ids }, { kind: 'word', entityType: 'DOCUMENT', key })
  );
  if (intended) return intended;
  const item = DRIVE_ITEMS.find((entry) => entry.key === key);
  if (!item) return undefined;
  const names = new Set(
    [item.name.de, item.name.en].map(normalizeName).filter(Boolean)
  );
  return documents
    .list()
    .find((row) =>
      names.has(normalizeName(row.name ?? row.documentName ?? row.title))
    );
}

function route(block: string, id: string): string {
  return `/${block}/${encodeURIComponent(id)}`;
}

/** The route of the seeded favourite of `kind`, if this world has it. */
export function favoriteRoute(
  store: DemoStore,
  kind: string
): string | undefined {
  const seed = DRIVE_FAVORITES.find((entry) => entry.kind === kind);
  if (!seed) return undefined;
  if (seed.entityType !== 'DOCUMENT') {
    return route(
      ENTITY_BLOCKS[seed.entityType],
      favoriteEntityId({ ids }, seed)
    );
  }
  const document = driveDocument(store, seed.key);
  if (!document || document.deletedAt) return undefined;
  const fileType =
    typeof document.fileType === 'string' ? document.fileType : 'md';
  return route(fileTypeToBlockName(fileType), document.id);
}

/** The conversation with the brand's call agent, where it is called. */
export function agentCallRoute(store: DemoStore): string | undefined {
  const agent = users(store)
    .list()
    .find((row) => row.isAgent && row.email.endsWith(`@${CALL_AGENT_DOMAIN}`));
  if (!agent) return undefined;
  const personaId = agent.email.slice(0, agent.email.indexOf('@'));
  return route('channel', callAgentDmId(personaId));
}
