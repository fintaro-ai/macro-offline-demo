import { ChangesSplit } from '@app/features/changes/changes';
import { SidePanel } from '@components/app/side-panel';
import { SplitHeaderRight } from '@components/app/split-layout/components/SplitHeader';
import { useSplitPanel } from '@components/app/split-layout/layoutUtils';
import { useBlockId } from '@core/block';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import { Show } from 'solid-js';
import { createPrActions } from '../primitives/create-pr-actions';
import { prHtmlUrl } from '../util/prKey';
import { PrDetailActions, PrDetailBody, usePrDetail } from '../views/PrDetail';
import { confirmMergePullRequest } from './MergePullRequestButton';
import { PrChangesProvider } from './PrChanges';
import { PrSplitHeader } from './PrSplitHeader';
import { PrSidePanelSections } from './sidepanel/PrSidePanelSections';

/** Legacy block boundary for previews until the block runtime is retired. */
export default function PrBlock() {
  const foreignEntityId = useBlockId();
  const detail = usePrDetail(() => foreignEntityId);
  const actions = createPrActions(
    detail.data,
    confirmMergePullRequest,
    detail.mergeability
  );
  const panel = useSplitPanel();
  // Home and other inline previews own the header. Their right slot is where
  // Share, Changes, and details belong.
  const hostedHeader = () => panel?.layoutRefs.headerRight != null;
  const githubUrl = () => {
    const data = detail.data();
    return data ? (data.pullRequest.url ?? prHtmlUrl(data.prRef)) : undefined;
  };
  return (
    <div class="size-full overflow-hidden flex flex-col relative">
      <PrChangesProvider
        foreignEntityId={foreignEntityId}
        pullRequestUrl={githubUrl()}
        pullRequestTitle={detail.data()?.pullRequest.name ?? undefined}
        pullRequestChangeCounts={detail.changeCounts()}
      >
        <SidePanel.Layout floating headerToggle={!isTouchDevice()}>
          <PrSidePanelSections
            enrichment={detail.data()?.pullRequest}
            status={detail.query.status}
          />
          <ChangesSplit>
            <div class="flex flex-col size-full min-w-0">
              <Show when={detail.data()}>
                {(data) => <PrSplitHeader detail={data()} actions={actions} />}
              </Show>
              {/* Touch headers and hosted preview headers carry the same
                  actions as the standalone PR. */}
              <Show when={isTouchDevice() || hostedHeader()}>
                <SplitHeaderRight>
                  <PrDetailActions detail={detail.data()} actions={actions} />
                </SplitHeaderRight>
              </Show>
              <PrDetailBody
                foreignEntityId={foreignEntityId}
                data={detail.data()}
                status={detail.query.status}
                discussionSource={detail.discussionSource}
                onRetry={() =>
                  fireAndForget(detail.query.refetch(), 'pr-detail')
                }
              />
            </div>
          </ChangesSplit>
        </SidePanel.Layout>
      </PrChangesProvider>
    </div>
  );
}
