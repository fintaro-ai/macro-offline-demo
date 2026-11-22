import { describe, expect, it, vi } from 'vitest';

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

import { taskTitleFromMessage } from '../task-title';

const mention = (documentName: string) =>
  `<m-document-mention>${JSON.stringify({ documentId: 'doc-1', documentName, blockName: 'md' })}</m-document-mention>`;
const card = `<m-document-card>${JSON.stringify({ documentId: 'doc-1', documentName: '', blockName: 'md' })}</m-document-card>`;

describe('taskTitleFromMessage', () => {
  it.each([
    ['only an unnamed mention', mention(''), ''],
    ['only an unnamed card', card, ''],
    ['text and an unnamed mention', `Review ${mention('')}`, 'Review'],
    ['a named mention', `Review ${mention('Plan')}`, 'Review Plan'],
    ['an item named like the label', mention('Linked item'), 'Linked item'],
  ])('titles a message with %s', (_, content, title) => {
    expect(taskTitleFromMessage(content)).toBe(title);
  });

  it('shortens a long title', () => {
    expect(taskTitleFromMessage('x'.repeat(80))).toBe(`${'x'.repeat(70)}...`);
  });
});
