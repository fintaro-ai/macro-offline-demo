import type { PreviewItem } from '@queries/preview/types';
import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import { InlineItemPreview, ItemPreview } from './ItemPreview';
import { Snapshot } from './LexicalMarkdown/component/decorator/Snapshot';

vi.mock('@service-storage/websocket', () => ({
  storageWS: { reconnectIfDisconnected: vi.fn() },
  createWebSocketJob: vi.fn(),
}));
vi.mock('@service-connection/websocket', () => ({
  ws: { addEventListener: vi.fn(), send: vi.fn() },
  state: () => 'closed',
  createConnectionBlockWebsocketEffect: vi.fn(),
  createConnectionWebsocketEffect: vi.fn(),
}));
vi.mock('@queries/preview', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  enqueuePreviewWakeup: vi.fn(),
  useItemPreview: () => [
    () =>
      ({
        id: 'call-1',
        type: 'call',
        loading: false,
        access: 'failed',
      }) as unknown as PreviewItem,
    { documentProperties: () => undefined },
  ],
}));
vi.mock('@components/app/split-layout/layout', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSplitLayout: () => ({
    replaceOrInsertSplit: vi.fn(),
    insertSplit: vi.fn(),
  }),
}));
vi.mock('./DocumentPreview', () => ({ PopupPreview: () => null }));
vi.mock('@core/component/DocumentPreview', () => ({
  PopupPreview: () => null,
}));

afterEach(cleanup);

it('says when a button preview could not load', () => {
  render(() => <ItemPreview id="call-1" type="call" />);
  expect(screen.getByText("Couldn't load")).toBeTruthy();
});

it('says when an inline preview could not load', () => {
  render(() => <InlineItemPreview id="call-1" type="call" />);
  expect(screen.getByText("Couldn't load")).toBeTruthy();
});

it('says when a snapshot could not load, not its saved name', () => {
  render(() => (
    <Snapshot
      {...({
        key: 'snapshot-1',
        documentId: 'doc-1',
        documentName: 'Saved name',
        blockName: 'md',
        date: '2026-03-02T00:00:00.000Z',
      } as unknown as Parameters<typeof Snapshot>[0])}
    />
  ));
  expect(screen.getByText("Couldn't load")).toBeTruthy();
  expect(screen.queryByText('Saved name')).toBeNull();
});
