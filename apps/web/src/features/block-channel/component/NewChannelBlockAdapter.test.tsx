import 'fake-indexeddb/auto';
import type { ChannelTargetRequest } from '@channel/Channel/ChannelSurface';
import type { BlockTool } from '@components/app/block-tool';
import { authKeys } from '@queries/auth/keys';
import { channelKeys } from '@queries/channel/keys';
import { queryClient } from '@queries/client';
import { registerActiveGraphqlSoupQuery } from '@queries/soup/graphql/active-queries';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@solidjs/testing-library';
import { QueryClientProvider } from '@tanstack/solid-query';
import { For, type ParentProps, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import { NewChannelBlockAdapter } from './NewChannelBlockAdapter';

const state = vi.hoisted(() => ({
  search: {} as { messageId: string; threadId: string; seek: string },
  navigate: (_params: Record<string, unknown>) => {},
  latest: () => {},
  mountHeader: false,
  useNormalizedCache: false,
  deleteRecords: vi.fn(async () => {}),
  close: vi.fn(),
  confirm: vi.fn(async () => true),
}));
const directory = vi.hoisted(() => ({
  refreshChannelDirectory: vi.fn(async () => {}),
}));
const viewer = 'macro|member@example.com';
let channelType: 'private' | 'team' = 'private';
vi.mock('@queries/channel/directory', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@queries/channel/directory')>()),
  refreshChannelDirectory: directory.refreshChannelDirectory,
}));
vi.mock('@service-storage/graphql-soup', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@service-storage/graphql-soup')>()),
  getGraphqlSoupCacheHost: () =>
    state.useNormalizedCache
      ? { disabled: false, deleteRecords: state.deleteRecords }
      : undefined,
}));
vi.mock('@app/lib/split-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@app/lib/split-router')>()),
  createSearchParams: () => [state.search],
}));
vi.mock('@app/signal/splitLayout', () => ({
  globalSplitManager: () => undefined,
}));
vi.mock('@core/block', () => ({ useBlockId: () => 'channel' }));
vi.mock('@core/constant/allBlocks', () => ({
  blocks: {},
  resolveBlockAlias: (type: string) => type,
}));
vi.mock('@core/orchestrator', () => ({
  createMethodRegistration: (
    _handle: unknown,
    methods: {
      goToLocationFromParams: typeof state.navigate;
      goToLatest: typeof state.latest;
    }
  ) => {
    state.navigate = methods.goToLocationFromParams;
    state.latest = methods.goToLatest;
  },
}));
vi.mock('@core/signal/load', () => ({
  blockHandleSignal: { get: () => undefined },
}));
vi.mock('@core/signal/blockElement', () => ({
  blockHotkeyScopeSignal: { set: () => {} },
}));
vi.mock('@solidjs/router', () => ({
  useSearchParams: () => [{}, () => {}],
}));
vi.mock('@app/features/next-soup/actions', () => ({
  makeRenameAction: () => ({ canExecute: () => true }),
  useBlockEntityCommands: () => {},
}));
vi.mock('@components/app/split-layout/layoutUtils', () => ({
  useCanAutofocusSplitContent: () => false,
  useSplitPanelOrThrow: () => ({
    splitHotkeyScope: 'split',
    handle: {
      close: state.close,
      currentEntryState: () => undefined,
      registerEntryStateCaptor: () => () => {},
    },
  }),
}));
vi.mock('@components/app/useNavigatedFromJK', () => ({
  useNavigatedFromJK: () => ({ navigatedFromJK: () => false }),
}));
vi.mock('@channel/Call/CallContext', () => ({
  useCallContextOptional: () => undefined,
}));
vi.mock('@channel/Bots/use-channel-bot-management', () => ({
  useChannelBotManagement: () => ({}),
}));
vi.mock('@app/features/chat/ChatWithAgentButton', () => ({
  ChatWithAgentIcon: () => null,
}));
vi.mock('@channel/Attachments/ChannelAttachmentsTab', () => ({}));
vi.mock('@channel/views/pending-direct-message', () => ({}));
vi.mock('@channel/Call/CallEventSync', () => ({ CallEventSync: () => null }));
vi.mock('@channel/Call/ChannelCallAutoJoin', () => ({
  ChannelCallAutoJoin: () => null,
}));
vi.mock('@channel/Call/ChannelCallButton', () => ({
  ChannelCallButton: () => null,
}));
vi.mock('@channel/Call/ChannelCallTab', () => ({}));
vi.mock('@channel/Call/use-call', () => ({
  useCall: () => ({ isInThisChannel: () => false }),
}));
vi.mock('@channel/Calls/ChannelCallsTab', () => ({}));
vi.mock('@channel/Channel/ChannelTopBarLiveIndicators', () => ({
  ChannelTopBarLiveIndicators: () => null,
}));
vi.mock('@channel/Participants/ChannelParticipantsTab', () => ({}));
vi.mock('@channel/channel-invite-button', () => ({
  ChannelInviteButton: () => null,
}));
vi.mock('@channel/channel-picture', () => ({
  useChannelPictureActions: () => ({ isAvailable: () => false }),
}));
vi.mock('@components/app/split-layout/components/SplitFileMenu', () => ({
  BlockSplitFileMenu: (props: { tools: BlockTool[] }) => (
    <For each={props.tools}>
      {(tool) => (
        <Show when={tool.condition?.() ?? true}>
          <button disabled={!!tool.disabledReason} onClick={tool.action}>
            {typeof tool.label === 'function' ? tool.label() : tool.label}
          </button>
        </Show>
      )}
    </For>
  ),
}));
vi.mock('@components/app/split-layout/components/SplitLabel', () => ({
  SplitTitleFileMenu: (props: ParentProps) => props.children,
}));
vi.mock('@components/app/split-layout/components/SplitHeader', () => ({
  SplitHeaderLeft: () => null,
  SplitHeaderRight: () => null,
}));
vi.mock('@core/context/channels', () => ({
  useChannel: () => () => undefined,
  useChannelCanCall: () => () => true,
  useChannelName: () => () => 'Planning',
  useChannelType: () => () => channelType,
}));
vi.mock('@core/context/user', () => ({
  useUserId: () => () => viewer,
  useIsAuthenticated: () => () => true,
}));
vi.mock('@queries/call/call', () => ({}));
vi.mock('@entity', () => ({}));
vi.mock('@ui', () => ({
  cn: (...values: string[]) => values.join(' '),
  confirmDialog: state.confirm,
}));
vi.mock('@channel/Channel/use-channel-tab-items', () => ({
  normalizeChannelTab: (tab: string) => tab,
  useChannelTabItems: () => () => [],
}));
vi.mock('./Top', () => ({ ChannelTopLeft: () => null }));
vi.mock('@app/features/runtime-sharing/views/AgentDmRuntimeStatus', () => ({
  AgentDmRuntimeStatus: () => null,
}));
// Observe the real adapter's requests without mounting the timeline/chrome.
vi.mock('@channel/Channel/ChannelSurface', () => ({
  ChannelSurface: (
    props: ParentProps<{ targetRequest?: ChannelTargetRequest }>
  ) => (
    <>
      <output>{JSON.stringify(props.targetRequest)}</output>
      <Show when={state.mountHeader}>{props.children}</Show>
    </>
  ),
  ChannelMessages: () => null,
}));
afterEach(() => {
  cleanup();
  if (state.mountHeader) queryClient.clear();
  state.mountHeader = false;
  state.useNormalizedCache = false;
  state.deleteRecords.mockClear();
  directory.refreshChannelDirectory.mockClear();
  state.close.mockClear();
  vi.unstubAllGlobals();
});

function setup() {
  const [search, setSearch] = createStore({
    messageId: 'route-message',
    threadId: '',
    seek: 'first',
  });
  state.search = search;
  const view = render(() => (
    <QueryClientProvider client={queryClient}>
      <NewChannelBlockAdapter />
    </QueryClientProvider>
  ));
  const target = () => {
    const text = view.container.querySelector('output')!.textContent;
    return text ? JSON.parse(text) : undefined;
  };
  return { setSearch, target };
}

it('clears a route-owned channel target and accepts the next request', () => {
  const { setSearch, target } = setup();
  expect(target()).toEqual({ kind: 'message', messageId: 'route-message' });
  setSearch({ messageId: '', seek: '' });
  expect(target()).toBeUndefined();
  setSearch({ messageId: 'reply', threadId: 'thread', seek: 'next' });
  expect(target()).toEqual({
    kind: 'message',
    messageId: 'reply',
    threadId: 'thread',
  });
});

it.each(['message', 'latest'] as const)(
  'preserves an imperative %s request across Home route cleanup',
  (kind) => {
    const { setSearch, target } = setup();
    if (kind === 'message')
      state.navigate({ channel_message_id: 'mention-message' });
    else state.latest();
    setSearch({ messageId: '', seek: '' });
    expect(target()).toEqual(
      kind === 'message'
        ? { kind: 'message', messageId: 'mention-message' }
        : { kind: 'latest' }
    );
    setSearch({ messageId: 'new-route-message', seek: 'next' });
    expect(target()).toEqual({
      kind: 'message',
      messageId: 'new-route-message',
    });
    setSearch({ messageId: '', seek: '' });
    expect(target()).toBeUndefined();
  }
);

it.each([
  { type: 'private', normalizedCache: false, refreshCount: 1 },
  { type: 'private', normalizedCache: true, refreshCount: 0 },
  { type: 'team', normalizedCache: true, refreshCount: 1 },
] as const)(
  'leaves a $type channel with three members (normalized cache: $normalizedCache)',
  async ({ type, normalizedCache, refreshCount }) => {
    state.mountHeader = true;
    state.useNormalizedCache = normalizedCache;
    channelType = type;
    const participantsKey = channelKeys.participants('channel').queryKey;
    const otherMembers = [
      { user_id: 'macro|owner@example.com', role: 'owner' },
      { user_id: 'macro|other@example.com', role: 'member' },
    ];
    const participants = [...otherMembers, { user_id: viewer, role: 'member' }];
    queryClient.setQueryData(authKeys.userInfo.queryKey, {
      id: viewer,
      authenticated: true,
    });
    queryClient.setQueryData(participantsKey, [
      otherMembers[0],
      participants[2],
    ]);
    const refresh = vi.fn(async () => {});
    onTestFinished(
      registerActiveGraphqlSoupQuery({
        isEnabled: () => true,
        body: () => ({ chanf: { l: { IsParticipant: true } } }),
        cacheMaintained: () => normalizedCache,
        refresh,
      })
    );
    const response = Promise.withResolvers<Response>();
    const fetchLeave = vi.fn((_url: string, _init?: RequestInit) =>
      response.promise
    );
    // The header also reads the agent harness list; only the leave is held.
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url.endsWith('/channels/channel/leave')
        ? fetchLeave(url, init)
        : Promise.resolve(Response.json([]))
    );
    setup();

    const leave = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Leave channel',
    });
    expect(leave.disabled).toBe(type === 'private');
    queryClient.setQueryData(participantsKey, participants);
    await waitFor(() => expect(leave.disabled).toBe(false));
    fireEvent.click(leave);
    await waitFor(() => expect(fetchLeave).toHaveBeenCalledOnce());
    expect(fetchLeave).toHaveBeenCalledWith(
      expect.stringMatching(/\/channels\/channel\/leave$/),
      expect.objectContaining({ method: 'POST' })
    );
    expect(state.close).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(participantsKey)).toEqual(participants);

    response.resolve(new Response(null, { status: 200 }));

    await waitFor(() => expect(state.close).toHaveBeenCalledOnce());
    expect(queryClient.getQueryData(participantsKey)).toEqual(otherMembers);
    expect(directory.refreshChannelDirectory).toHaveBeenCalledExactlyOnceWith(
      ['channel'],
      { writer: expect.objectContaining({ userId: viewer }) }
    );
    expect(refresh).toHaveBeenCalledTimes(refreshCount);
    if (normalizedCache) {
      expect(state.deleteRecords).toHaveBeenCalledWith([
        'GraphqlSoupChannel:channel',
      ]);
    }
  }
);
