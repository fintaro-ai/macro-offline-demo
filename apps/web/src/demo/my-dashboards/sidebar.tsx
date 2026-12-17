import { ViewSidebar } from '@app/components/view-shell';
import { createPersistedComposerDraft } from '@app/features/agents-view/primitives/composer-draft';
import { openAgentComposer } from '@app/features/agents-view/primitives/open-composer';
import { interfaceLanguage } from '@app/lib/i18n';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { chatAttachmentMentionToMarkdown } from '@core/component/AI/util/chatAttachmentMention';
import { toast } from '@core/component/Toast/Toast';
import { useUserId } from '@core/context/user';
import Down from '@icon/system/regular/caret-down.svg';
import Right from '@icon/system/regular/caret-right.svg';
import Chart from '@icon/system/regular/chart-bar.svg';
import Chat from '@icon/system/regular/chat-circle.svg';
import Plus from '@icon/system/regular/plus.svg';
import Pin from '@icon/system/regular/push-pin.svg';
import Grid from '@icon/system/regular/squares-four.svg';
import { Badge, Button } from '@ui';
import {
  createResource,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { DEMO_ORIGIN } from '../mode';
import { handleDemoRequest } from '../runtime/router';
import { takeBuilderLaunch } from './launch';
import DashboardPublish, { audienceBadge } from './publish';
import { type Dashboard, setDashboardPane } from './state';

export default function MyDashboards() {
  const de = () => interfaceLanguage() === 'de';
  const user = useUserId();
  const layout = useSplitLayout();
  const pending = createPersistedComposerDraft(undefined, user);
  const [expanded, expand] = createSignal(true);
  const [failed, setFailed] = createSignal(false);
  const [rows, { refetch }] = createResource(user, async (owner) => {
    try {
      const response = await handleDemoRequest(
        new Request(DEMO_ORIGIN + '/dss/my-dashboards')
      );
      if (!response.ok) throw new Error('Dashboard list unavailable');
      const data: { dashboards: Dashboard[] } = await response.json();
      setFailed(false);
      return owner === user() ? data.dashboards : [];
    } catch {
      setFailed(true);
      return [];
    }
  });
  onMount(() => {
    const refresh = () => {
      expand(true);
      void refetch();
    };
    window.addEventListener('macro-demo:dashboards-changed', refresh);
    onCleanup(() =>
      window.removeEventListener('macro-demo:dashboards-changed', refresh)
    );
  });
  const start = () => {
    expand(true);
    openAgentComposer({
      openWithSplit(content, opts) {
        const result = layout.openWithSplit(content, opts);
        setDashboardPane(result.split?.id);
        return result;
      },
    });
  };
  onMount(() => {
    // The touch composer owns its own sheet, including on hybrid devices.
    if (
      document.documentElement.dataset.touchDevice !== 'true' &&
      takeBuilderLaunch()
    ) {
      start();
    }
  });
  function edit(board: Dashboard) {
    if (pending.draft().trim()) {
      toast.alert(
        de()
          ? 'Im neuen Chat liegt noch ein Entwurf. Senden oder leeren Sie ihn zuerst.'
          : 'Send or clear the existing new chat draft first.'
      );
      return;
    }
    const right = layout.openWithSplit(
      { type: 'artifact', id: board.id },
      { referredFrom: 'sidebar' }
    ).split;
    if (!right) return;
    const draft =
      chatAttachmentMentionToMarkdown({
        documentId: board.id,
        documentName: board.title,
        blockName: 'artifact',
      }) + ' ';
    openAgentComposer(
      {
        openWithSplit(content, opts) {
          const beside = { split: right.id, side: 'left' as const };
          return layout.openWithSplit(content, {
            ...opts,
            beside,
            allowDuplicate: true,
          });
        },
      },
      true,
      { draft }
    );
    setDashboardPane(undefined);
  }
  const heading = () => (de() ? 'Meine Dashboards' : 'My dashboards');
  const createLabel = () => (de() ? 'Neues Dashboard' : 'New dashboard');
  return (
    <ViewSidebar.Nav aria-label={heading()} class="px-(--sidebar-gutter) pt-3">
      <For each={rows()?.filter((row) => row.pinned)}>
        {(row) => (
          <ViewSidebar.Item
            title={row.title}
            aria-label={(de() ? 'Tab öffnen · ' : 'Open tab · ') + row.title}
            onClick={() =>
              layout.openWithSplit(
                { type: 'artifact', id: row.id },
                { referredFrom: 'sidebar' }
              )
            }
          >
            <ViewSidebar.Icon>
              <Pin class="size-4" />
            </ViewSidebar.Icon>
            <span class="min-w-0 flex-1 truncate font-medium">{row.title}</span>
          </ViewSidebar.Item>
        )}
      </For>
      <div class="flex items-center gap-1">
        <ViewSidebar.Item
          class="min-w-0 flex-1"
          aria-expanded={expanded()}
          onClick={() => (rows()?.length ? expand(!expanded()) : start())}
        >
          <ViewSidebar.Icon>
            <Grid class="size-4" />
          </ViewSidebar.Icon>
          <span class="min-w-0 flex-1 truncate font-medium">{heading()}</span>
          <Show when={rows()?.length}>
            <Show
              when={expanded()}
              fallback={<Right class="size-3 text-ink-muted" />}
            >
              <Down class="size-3 text-ink-muted" />
            </Show>
          </Show>
        </ViewSidebar.Item>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={createLabel()}
          tooltip={{ content: createLabel() }}
          onClick={start}
        >
          <Plus class="size-4" />
        </Button>
      </div>
      <Show when={expanded()}>
        <Show when={failed()}>
          <Button variant="ghost" size="sm" onClick={() => void refetch()}>
            {de() ? 'Erneut laden' : 'Retry'}
          </Button>
        </Show>
        <For each={rows()?.map((d) => d.id)}>
          {(id) => {
            const row = () => rows()!.find((d) => d.id === id)!;
            return (
              <div class="group flex items-center pl-1">
                <ViewSidebar.Item
                  class="min-w-0 flex-1"
                  title={row().title}
                  onClick={(event) =>
                    layout.openWithSplit(
                      { type: 'artifact', id: id },
                      {
                        referredFrom: 'sidebar',
                        preferNewSplit: event.shiftKey,
                      }
                    )
                  }
                >
                  <ViewSidebar.Icon>
                    <Chart class="size-4 text-ink-muted" />
                  </ViewSidebar.Icon>
                  <span class="min-w-0 flex-1 truncate">{row().title}</span>
                  <Show
                    when={
                      row().published?.audience !== 'private' &&
                      row().published?.audience
                    }
                  >
                    {(shared) => (
                      <Badge size="xs" variant="secondary">
                        {audienceBadge(shared())}
                      </Badge>
                    )}
                  </Show>
                </ViewSidebar.Item>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  class="opacity-60 hover:opacity-100"
                  aria-label={
                    (de() ? 'Im Chat bearbeiten · ' : 'Edit in chat · ') +
                    row().title
                  }
                  tooltip={{
                    content: de() ? 'Im Chat bearbeiten' : 'Edit in chat',
                  }}
                  onClick={() => edit(row())}
                >
                  <Chat class="size-3.5" />
                </Button>
                <DashboardPublish id={id} title={row().title} />
              </div>
            );
          }}
        </For>
      </Show>
    </ViewSidebar.Nav>
  );
}
