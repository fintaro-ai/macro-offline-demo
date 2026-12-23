/**
 * A tutorial's case seen a second time on the same page, as the app shows it:
 * its own message and request caches, fed by the demo's answers and pushes,
 * begin the case where it begins and take what happens in it.
 *
 *   bunx vitest run --project demo src/demo/seed/kira-day/repeats.test.ts
 */
import { queryClient } from '@app/lib/queries/client';
import {
  handleMessageEvent,
  handleTimelineActivity,
} from '@app/lib/queries/messages/sync';
import {
  seedThreadRepliesFromMessageTimeline,
  threadRepliesQueryOptions,
} from '@app/lib/queries/messages/thread-replies';
import {
  type MessageTimelineData,
  messageTimelineQueryOptions,
} from '@app/lib/queries/messages/timeline';
import {
  entityMessagesClient,
  type MessageParent,
} from '@service-storage/messages';
import { InfiniteQueryObserver, QueryObserver } from '@tanstack/solid-query';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  approvalRequestQueryOptions,
  createApprovalRequestClient,
} from '../../../features/agent-requests/queries/approval-requests';
import { createExample, type Example } from '../../agent/show/practice/example';
import { loadDemoDomains } from '../../handlers';
import { viewerId } from '../../handlers/channels-calls-notifications/model';
import { handleDemoRequest } from '../../runtime/router';
import type { GatewayFrame } from '../../runtime/ws/gateway';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { loadDemoSeeds, seedWorld } from '..';
import { activateWorldPackById } from '../world';
import { KIRA_PACK } from '../world/kira';
import { dayApprovalId } from './approval';
import {
  assistantAsks,
  assistantSumsUp,
  dayChannelId,
  startDay,
  technicianAnswers,
  untilAnswered,
} from './story';

vi.mock('../../mode', async (original) => ({
  ...(await original<typeof import('../../mode')>()),
  DEMO_MODE: true,
}));
vi.mock('../../agent/persona/current', async () => {
  const { housePersonaForKit } = await import('../../agent/persona/persona');
  return { bootHousePersona: () => housePersonaForKit('kira') };
});
const gateway = vi.hoisted(() => ({
  receive: (_: GatewayFrame): void => undefined,
}));
vi.mock('../../runtime/ws/gateway', async (original) => ({
  ...(await original<typeof import('../../runtime/ws/gateway')>()),
  emitGateway: (frame: GatewayFrame) => {
    gateway.receive(frame);
    return 1;
  },
}));

const store = new DemoStore('de');
const CHANNEL: MessageParent = { type: 'channel', id: dayChannelId() };
const GUIDE_KEY = 'anleitung-kaffeemuehle';
const GUIDE: MessageParent = {
  type: 'document',
  id: ids.uuid(`doc:${GUIDE_KEY}`),
};
const SETTLE_TIMEOUT_MS = 15_000;
const COMMENT = ids.uuid(`doc-comment:${GUIDE_KEY}:wie-oft`);

let example: Example;
const onScreen: (() => void)[] = [];

/** What `use-query-sync.ts` does with the frames a story sends. */
gateway.receive = ({ type, data }) => {
  if (type === 'message_update') {
    handleMessageEvent(JSON.parse(String(data)), viewerId(store));
  }
  if (type === 'timeline_activity') {
    handleTimelineActivity(JSON.parse(String(data)));
  }
};

/** A channel or a discussion on screen: its messages, each with its thread. */
function open(parent: MessageParent) {
  const timeline = new InfiniteQueryObserver(
    queryClient,
    messageTimelineQueryOptions(parent, null)
  );
  const shown = () => {
    const data: MessageTimelineData | undefined =
      timeline.getCurrentResult().data;
    const entries = data?.pages.flatMap(({ entries }) => entries) ?? [];
    return entries.flatMap((entry) =>
      entry.type === 'message' ? [entry.message] : []
    );
  };
  const threads = new Map<string, () => void>();
  const showThreads = () => {
    const roots = shown().map(({ id }) => id);
    for (const [id, close] of threads) {
      if (roots.includes(id)) continue;
      close();
      threads.delete(id);
    }
    for (const id of roots) {
      if (threads.has(id)) continue;
      seedThreadRepliesFromMessageTimeline(parent, id);
      const options = threadRepliesQueryOptions(parent, id);
      threads.set(
        id,
        new QueryObserver(queryClient, options).subscribe(() => undefined)
      );
    }
  };
  onScreen.push(timeline.subscribe(showThreads), () => {
    for (const close of threads.values()) close();
  });
  return {
    texts: () => shown().map(({ content }) => content),
    message: (id: string) => shown().find((message) => message.id === id),
  };
}

const settled = () =>
  vi.waitFor(() => expect(queryClient.isFetching()).toBe(0), {
    timeout: SETTLE_TIMEOUT_MS,
  });

beforeAll(async () => {
  activateWorldPackById(KIRA_PACK.id);
  await Promise.all([loadDemoDomains(), loadDemoSeeds()]);
  setDemoStore(store);
  await store.load({ locale: 'de', version: 1, seed: seedWorld, hooks: [] });
}, 180_000);

beforeEach(() => {
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    handleDemoRequest(new Request(input, init))
  );
  example = createExample(store);
});

afterEach(async () => {
  for (const close of onScreen.splice(0)) close();
  await example.leave();
  await settled();
  queryClient.clear();
});

afterAll(() => vi.unstubAllGlobals());

describe('a case seen again on the same page', { timeout: 60_000 }, () => {
  it.each([
    {
      case: 'the technician’s answer',
      given: startDay,
      happens: technicianAnswers,
      says: 'Ja, mit einem aktuellen Browser',
    },
    {
      case: 'the summary of the call',
      given: untilAnswered,
      happens: assistantSumsUp,
      says: 'Anruf mit der Rösterei',
    },
  ])('shows $case each time', async ({ given, happens, says }) => {
    const channel = open(CHANNEL);
    const said = () => channel.texts().some((text) => text.includes(says));
    for (const time of ['first', 'second', 'third']) {
      await example.begin(() => given(store));
      await settled();
      expect(said(), `${time} time, before it happens`).toBe(false);

      happens(store);
      await settled();
      expect(said(), `${time} time`).toBe(true);
    }
  });

  it('finds the comment in the guide open and without an answer', async () => {
    const guide = open(GUIDE);
    for (const time of ['first', 'second']) {
      await example.begin(() => untilAnswered(store));
      await settled();
      const comment = guide.message(COMMENT);
      expect(comment?.state.resolved, `${time} time`).toBe(false);
      expect(comment?.thread.reply_count, `${time} time`).toBe(0);

      await entityMessagesClient.post(GUIDE, {
        content: 'Jeden Abend stimmt. Danke!',
        thread_id: COMMENT,
      });
      await entityMessagesClient.patchThread(GUIDE, COMMENT, {
        resolved: true,
      });
      await settled();
      expect(guide.message(COMMENT)?.state.resolved).toBe(true);
      expect(guide.message(COMMENT)?.thread.reply_count).toBe(1);
    }
  });

  it('asks for the decision each time, whatever was decided before', async () => {
    const client = createApprovalRequestClient({
      isCurrent: () => true,
      signal: new AbortController().signal,
    });
    const options = approvalRequestQueryOptions(
      'viewer',
      client,
      dayApprovalId(ids)
    );
    const card = new QueryObserver(queryClient, options);
    onScreen.push(card.subscribe(() => undefined));
    for (const time of ['first', 'second']) {
      await example.begin(() => untilAnswered(store));
      await settled();
      assistantAsks(store);
      // What the card opens with counts, too: it must not change its mind.
      expect(card.getCurrentResult().data?.status).toBeUndefined();
      await settled();
      expect(card.getCurrentResult().data?.status, `${time} time`).toBe('open');

      const approved = await client.approve(dayApprovalId(ids));
      queryClient.setQueryData(options.queryKey, approved._unsafeUnwrap());
      expect(card.getCurrentResult().data?.status).toBe('approved');
    }
  });
});
