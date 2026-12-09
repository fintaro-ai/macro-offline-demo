import { useSidebarTabBlockTool } from '@app/demo/sidebar-tabs/ui/add-to-sidebar';
import { createArtifactShareExtras } from '@app/features/artifacts/views/artifact-share';
import {
  ChatWithAgentButton,
  ChatWithAgentIcon,
  openChatWithAgent,
} from '@app/features/chat/ChatWithAgentButton';
import { useDashboardBlockTool } from '@app/features/home-widgets/views/add-as-dashboard-button';
import { useAnalytics } from '@app/lib/analytics/analytics-context';
import { t } from '@app/lib/i18n';
import type { BlockTool } from '@components/app/block-tool';
import type { FileOperation } from '@components/app/split-layout/components/SplitFileMenu';
import { useBlockAliasedName, useBlockId } from '@core/block';
import { Permissions } from '@core/component/SharePermissions';
import { getShareDrawerRecipientInput } from '@core/component/TopBar/ShareButton';
import { useShareModal } from '@core/component/TopBar/shareModal';
import { blockMetadataSignal, blockTextSignal } from '@core/signal/load';
import { useGetPermissions } from '@core/signal/permissions';
import {
  useBlockDocumentDownloadName,
  useBlockDocumentName,
} from '@core/util/currentBlockDocumentName';
import { fireAndForget } from '@core/util/fireAndForget';
import { downloadFile } from '@filesystem/download';
import IconShared from '@icon/share.svg';
import Download from '@icon/system/regular/download-simple.svg';
import { createCallback } from '@solid-primitives/rootless';
import type { CodeBlockMode } from '../../component/CodeContent';

export interface CodeHeaderProps {
  isHtmlFile: boolean;
  mode: CodeBlockMode;
  onModeChange: (mode: CodeBlockMode) => void;
}

/** The code block's title menu operations and named header actions. */
export function useCodeHeaderTools(isHtmlFile: () => boolean = () => false) {
  const analytics = useAnalytics();

  const blockId = useBlockId();
  const text = blockTextSignal.get;
  const name = useBlockDocumentName();
  const downloadName = useBlockDocumentDownloadName();

  const blockAlias = useBlockAliasedName();
  const permissions = useGetPermissions();
  // Demo builds: an HTML document's Copy link and Public page (none elsewhere).
  const htmlShare = createArtifactShareExtras({
    documentId: () => blockId,
    enabled: isHtmlFile,
    canPublish: () =>
      permissions() === Permissions.OWNER ||
      permissions() === Permissions.CAN_EDIT,
  });
  const openShare = useShareModal(() => ({
    id: blockId,
    blockAlias,
    itemType: 'document',
    name: name() ?? '',
    userPermissions: permissions(),
    owner: blockMetadataSignal()?.owner,
    ...htmlShare(),
  }));

  const downloadDocument = createCallback(() => {
    const content = text();
    if (!text || !name) return;
    const file = new Blob([content ?? ''], { type: 'text/plain' });
    fireAndForget(downloadFile(file, downloadName()), 'code-top-bar');
    analytics.track('download', { blockType: 'code' });
  });

  const ops: FileOperation[] = [
    { op: 'rename' },
    { op: 'copy' },
    { op: 'moveToProject' },
    {
      group: 'share-export',
      get label() {
        return t('entityActions.download');
      },
      icon: Download,
      action: downloadDocument,
    },
    { op: 'delete' },
  ];

  const chatEntity = () => ({
    type: 'document' as const,
    id: blockId,
    name: name() ?? '',
    fileType: 'code',
  });

  const askMacro: BlockTool = {
    group: 'most-used',
    label: () => t('entityActions.askMacro'),
    icon: ChatWithAgentIcon,
    action: () => openChatWithAgent(chatEntity()),
    buttonComponent: (control) => (
      <ChatWithAgentButton
        grouped={control.grouped}
        entity={chatEntity()}
        label={t('entityActions.askMacro')}
      />
    ),
  };

  const share: BlockTool = {
    group: 'most-used',
    label: () => t('entityActions.share'),
    icon: IconShared,
    action: openShare,
    focusTarget: getShareDrawerRecipientInput,
  };

  // An HTML page can be added to Home as a dashboard tile.
  const dashboard = useDashboardBlockTool(() => blockId);
  // Demo builds: the page can also become a tab of the sidebar.
  const sidebarTab = useSidebarTabBlockTool(
    () => blockId,
    () => name() ?? ''
  );

  return {
    ops,
    openShare,
    /** Demo builds: an HTML document's Copy link; `undefined` elsewhere. */
    copyLink: () => htmlShare().copyLink,
    actions: { askMacro, share, dashboard, sidebarTab },
  };
}
