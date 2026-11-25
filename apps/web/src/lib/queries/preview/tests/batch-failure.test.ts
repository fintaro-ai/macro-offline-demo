import { err, ok } from 'neverthrow';
import { beforeEach, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({
  getBatchDocumentPreviews: vi.fn(),
  getBatchChannelPreviews: vi.fn(),
  getBatchCallPreviews: vi.fn(),
  getBatchCalendarEventPreviews: vi.fn(),
  getSoupItems: vi.fn(),
  projects: { getPreview: vi.fn() },
}));
const getBatchChatPreviews = vi.hoisted(() => vi.fn());
vi.mock('@service-storage/client', () => ({ storageServiceClient: storage }));
vi.mock('@service-cognition/client', () => ({
  cognitionApiServiceClient: { getBatchChatPreviews },
}));
vi.mock('@core/constant/allBlocks', () => ({ itemToSafeName: () => '' }));
vi.mock('@service-email/client', () => ({ emailClient: {} }));
vi.mock('@service-storage/messages', () => ({ entityMessagesClient: {} }));
vi.mock('../../client', () => ({ queryClient: {} }));
vi.mock('../../agent-session/mention-fetchers', () => ({
  fetchAgentSessionMentionPreviews: vi.fn(),
}));

import { fetchRestPreviewBatch } from '../fetchers';

const UNAVAILABLE = [{ code: 'SERVER_ERROR', message: 'unavailable' }];

beforeEach(() => vi.resetAllMocks());

it.each([
  ['document', storage.getBatchDocumentPreviews],
  ['chat', getBatchChatPreviews],
  ['project', storage.projects.getPreview],
  ['channel', storage.getBatchChannelPreviews],
  ['call', storage.getBatchCallPreviews],
  ['calendar_event', storage.getBatchCalendarEventPreviews],
  ['initiative', storage.getSoupItems],
] as const)(
  'reports the %s ids of a failed batch request as failed',
  async (type, request) => {
    request.mockResolvedValue(err(UNAVAILABLE));

    const batch = await fetchRestPreviewBatch([
      { id: 'first', type },
      { id: 'second', type },
    ]);

    expect(batch.previews.size).toBe(0);
    expect(batch.failed).toEqual(
      new Map([
        ['first', UNAVAILABLE],
        ['second', UNAVAILABLE],
      ])
    );
  }
);

it('keeps the answers of the other kinds in the batch', async () => {
  getBatchChatPreviews.mockResolvedValue(err(UNAVAILABLE));
  storage.getBatchDocumentPreviews.mockResolvedValue(
    ok({ previews: [{ type: 'no_access', document_id: 'document-1' }] })
  );

  const batch = await fetchRestPreviewBatch([
    { id: 'chat-1', type: 'chat' },
    { id: 'document-1', type: 'document' },
  ]);

  expect(batch.previews.get('document-1')?.loading).toBe(false);
  expect(batch.failed).toEqual(new Map([['chat-1', UNAVAILABLE]]));
});
