import {
  readRecordsByKeys,
  selectRecords,
} from '@graphql-cache/exchange/record-selection';
import type { CacheHost } from '@graphql-cache/host/types';
import { cacheSessionGeneration } from '@graphql-cache/session-generation';
import {
  BotCacheWriteDocument,
  type BotCacheWriteSubscription,
  type BotFieldsFragment,
  BotFieldsFragmentDoc,
} from '@service-storage/graphql/generated/graphql';
import {
  getGraphqlCacheHost,
  getGraphqlSoupClient,
} from '@service-storage/graphql-soup';
import { stringifyDocument } from '@urql/core';
import { revalidateBotReads } from './graphql-bots';

const BOT_SELECTION = selectRecords(BotFieldsFragmentDoc);
const BOT_CACHE_WRITE = stringifyDocument(BotCacheWriteDocument);

/** What a confirmed write on this device changed about a bot. */
export type OwnBotWrite = {
  id: string;
  name?: string;
  handle?: string;
  avatarUrl?: string | null;
  deleted?: boolean;
};

/**
 * Show a bot this device just renamed, re-pictured or deleted everywhere at
 * once, without waiting for its `botUpdates` push. With the normalized cache
 * the confirmed write goes into the bot's `GraphqlBot` record; a bot no view
 * has read is left alone. Without the cache, the views showing it read it
 * again. Either way the bot lists read again, for a deletion.
 */
export async function applyOwnBotWrite(write: OwnBotWrite): Promise<void> {
  const deletedAt = write.deleted ? new Date().toISOString() : null;
  // The cache session the write was confirmed in: taken before the read
  // yields, so a write that outlives its session is refused, not applied.
  const generation = cacheSessionGeneration.capture();
  const host = getGraphqlCacheHost();
  if (!host) {
    await revalidateBotReads(getGraphqlSoupClient(), {
      bots: [{ id: write.id, deletedAt }],
      shown: false,
    });
    return;
  }
  const read = await readRecordsByKeys(host, BOT_SELECTION, [
    `GraphqlBot:${write.id}`,
  ]);
  const record = read.records[0]?.record;
  if (record) await writeBot(host, record, write, deletedAt, generation);
  // Lists the bot belongs to (or no longer does) read again.
  await revalidateBotReads(getGraphqlSoupClient(), {
    bots: [{ id: write.id, deletedAt }],
    shown: true,
  });
}

async function writeBot(
  host: CacheHost,
  record: BotFieldsFragment,
  write: OwnBotWrite,
  deletedAt: string | null,
  generation: ReturnType<typeof cacheSessionGeneration.capture>
) {
  const data = {
    botUpdates: [
      {
        __typename: 'GraphqlBot' as const,
        ...record,
        name: write.name ?? record.name,
        handle: write.handle ?? record.handle,
        avatarUrl:
          write.avatarUrl === undefined ? record.avatarUrl : write.avatarUrl,
        deletedAt: deletedAt ?? record.deletedAt,
      },
    ],
  } satisfies BotCacheWriteSubscription;
  await host.writeQuery({
    generation,
    query: BOT_CACHE_WRITE,
    operationName: 'BotCacheWrite',
    variables: {},
    data,
  });
}
