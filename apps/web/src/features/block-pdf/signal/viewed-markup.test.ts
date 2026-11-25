import { expect, it, vi } from 'vitest';
import type { IPlaceable } from '../type/placeables';

const mocks = vi.hoisted(() => ({
  highlightsByPage: {} as Record<number, Record<string, unknown> | undefined>,
  placeables: [] as unknown[],
  comments: [] as unknown[],
}));
vi.mock('../context/pdf-document-context', () => ({
  usePdfDocument: () => ({
    annotations: { highlightsByPage: mocks.highlightsByPage },
    model: { modificationData: { placeables: mocks.placeables } },
  }),
}));
vi.mock('../store/comments/freeComments', () => ({
  useCommentPlaceables: () => () => mocks.comments,
}));

import { useViewedMarkup } from './viewed-markup';

const placeable = (over: Partial<IPlaceable>) =>
  ({
    payloadType: 'signature',
    wasDeleted: false,
    originalIndex: -1,
    ...over,
  }) as IPlaceable;

it('collects what the viewer draws, by page', () => {
  mocks.highlightsByPage[2] = { h1: { uuid: 'h1', pageNum: 0 }, h2: undefined };
  mocks.placeables.push(
    placeable({ internalId: 'kept' }),
    placeable({ internalId: 'gone', wasDeleted: true }),
    placeable({ internalId: 'own', wasDeleted: true, originalIndex: 0 }),
    placeable({ internalId: 'pin', payloadType: 'thread' })
  );
  mocks.comments.push(
    {
      payload: { threadId: 't1' },
      position: { xPct: 0.2 },
      originalPage: 3,
      wasDeleted: false,
    },
    { payload: null, position: {}, originalPage: 0, wasDeleted: false },
    {
      payload: { threadId: 't2' },
      position: {},
      originalPage: 0,
      wasDeleted: true,
    }
  );

  const markup = useViewedMarkup()();

  expect(markup.highlights).toEqual([{ uuid: 'h1', pageNum: 2 }]);
  // A deleted annotation of the PDF's own stays, so the export removes it.
  expect(markup.placeables.map((p) => p.internalId)).toEqual(['kept', 'own']);
  expect(markup.threads).toEqual([
    { payload: { threadId: 't1' }, position: { xPct: 0.2 }, pageIndex: 3 },
  ]);
});
