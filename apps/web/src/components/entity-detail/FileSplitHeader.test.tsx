import type { DocumentMetadata } from '@service-storage/generated/schemas/documentMetadata';
import { render } from '@solidjs/testing-library';
import type { JSX } from 'solid-js';
import { expect, it, vi } from 'vitest';
import { FileSplitHeader } from './FileSplitHeader';

const { useItemIdentity } = vi.hoisted(() => ({ useItemIdentity: vi.fn() }));

vi.mock('@app/features/chat/ChatWithAgentButton', () => ({
  ChatWithAgentIcon: () => null,
  openChatWithAgent: vi.fn(),
}));
vi.mock('@components/app/FileDownloadHeader', () => ({
  FileDownloadHeader: () => null,
}));
vi.mock('@components/app/side-panel', () => ({
  SidePanel: { HeaderActionsOutlet: () => null },
}));
vi.mock('@components/app/split-layout/components/HeaderIsland', () => ({
  HeaderIsland: () => null,
}));
vi.mock('@components/app/split-layout/components/SplitFileMenu', () => ({
  SplitFileMenu: () => null,
}));
vi.mock('@components/app/split-layout/components/SplitHeader', () => ({
  SplitHeaderLeft: (props: { children: JSX.Element }) => <>{props.children}</>,
  SplitHeaderRight: () => null,
}));
vi.mock('@components/app/split-layout/components/SplitLabel', () => ({
  AccessBadge: () => null,
  EntitySplitLabel: (props: { name: string }) => <span>{props.name}</span>,
  SplitTitleFileMenu: () => null,
}));
vi.mock('@core/component/FileTypeChip', () => ({
  FileTypeLabel: () => null,
}));
vi.mock('@core/component/TopBar/ShareButton', () => ({
  getShareDrawerRecipientInput: vi.fn(),
}));
vi.mock('@core/component/TopBar/shareModal', () => ({
  useShareModal: () => vi.fn(),
}));
vi.mock('@queries/preview', () => ({
  useItemIdentity,
}));

it.each([
  { fileType: 'csv', preview: undefined },
  { fileType: 'txt', preview: { rawName: 'Report', fileType: 'csv' } },
])('shows Report.csv with stored type $fileType', ({ fileType, preview }) => {
  useItemIdentity.mockReturnValue(() => preview);
  const documentMetadata: DocumentMetadata = {
    documentId: 'test-document',
    documentName: 'Report',
    documentVersionId: 1,
    fileType,
    owner: 'macro|test-owner',
  };

  const { container } = render(() => (
    <FileSplitHeader
      blockType="csv"
      documentMetadata={documentMetadata}
      userAccessLevel="owner"
    />
  ));

  expect(container.textContent).toBe('Report.csv');
});
