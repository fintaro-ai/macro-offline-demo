// „Über diese Demo“: what this demo is, what it is built from (upstream
// commit, integrated pull requests) and which feature flags it turns on.

import { ListSkeleton } from '@app/components/view-shell/ListSkeleton';
import { formatLocale, t } from '@app/lib/i18n';
import {
  ActionDialogShell,
  Badge,
  Button,
  Dialog,
  Input,
  TabSelector,
  Tabs,
} from '@ui';
import {
  createMemo,
  createResource,
  createSignal,
  For,
  type JSX,
  Match,
  Show,
  Suspense,
  Switch,
} from 'solid-js';
import { DEMO_UNHANDLED } from '../runtime/diagnostics';
import { listDemoRoutes } from '../runtime/router';
import { getDemoStore } from '../store/current';
import {
  type DemoAboutFacts,
  type DemoPullRequest,
  loadAboutFacts,
} from './about-data';
import type { AboutTab } from './context';
import { listDemoFlags } from './flags';

const SHORT_COMMIT = 7;

function Fact(props: { label: string; children: JSX.Element }) {
  return (
    <div class="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3 py-2 max-sm:grid-cols-1 max-sm:gap-0.5">
      <dt class="text-sm text-ink-muted">{props.label}</dt>
      <dd class="min-w-0 text-sm text-ink">{props.children}</dd>
    </div>
  );
}

function formatDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(formatLocale(), { dateStyle: 'long' }).format(
    date
  );
}

function storageLabel(): string {
  const kind = getDemoStore().persistenceKind;
  if (kind === 'indexeddb') return t('demo.aboutStorageIndexedDb');
  if (kind === 'localstorage') return t('demo.aboutStorageLocal');
  return t('demo.aboutStorageMemory');
}

function Overview(props: { facts: DemoAboutFacts }) {
  const flags = listDemoFlags();
  const routes = listDemoRoutes().length;
  const gaps = DEMO_UNHANDLED.length;
  const locale = getDemoStore().locale;
  return (
    <div class="flex flex-col gap-4">
      <p class="text-sm leading-6 text-ink">{t('demo.aboutIntro')}</p>
      <dl class="flex flex-col divide-y divide-edge-muted">
        <Fact label={t('demo.aboutVersion')}>
          {import.meta.env.__APP_VERSION__ || '–'}
        </Fact>
        <Fact label={t('demo.aboutUpstream')}>
          <Show when={props.facts.upstream} fallback={t('demo.aboutPending')}>
            {(upstream) => (
              <span class="font-mono text-[13px]">
                {t('demo.aboutUpstreamValue', {
                  repo: upstream().repo,
                  commit: upstream().commit.slice(0, SHORT_COMMIT),
                  date: formatDate(upstream().date),
                })}
              </span>
            )}
          </Show>
        </Fact>
        <Fact label={t('demo.aboutPullRequests')}>
          <Show
            when={props.facts.pullRequests}
            fallback={
              <span class="flex flex-col gap-0.5">
                <span>{t('demo.aboutPending')}</span>
                <span class="text-xs text-ink-muted">
                  {t('demo.aboutPullRequestsPending')}
                </span>
              </span>
            }
          >
            {(prs) => (
              <span class="flex flex-col gap-0.5">
                <span data-demo-about-prs>
                  {t('demo.aboutPullRequestsValue', {
                    count: prs().integrated,
                    total: prs().total,
                  })}
                </span>
                <span class="text-xs text-ink-muted">
                  {t('demo.aboutPullRequestsBreakdown', {
                    scripted: prs().scripted,
                    resolved: prs().resolved,
                    skipped: prs().skipped,
                  })}
                </span>
              </span>
            )}
          </Show>
        </Fact>
        <Fact label={t('demo.aboutFlags')}>
          {t('demo.aboutFlagsValue', {
            count: flags.length,
            on: flags.filter((flag) => flag.on).length,
          })}
        </Fact>
        <Fact label={t('demo.aboutContent')}>
          {locale === 'de'
            ? t('demo.aboutContentGerman')
            : t('demo.aboutContentEnglish')}
        </Fact>
        <Fact label={t('demo.aboutStorage')}>{storageLabel()}</Fact>
        <Fact label={t('demo.aboutBackend')}>
          {t('demo.aboutBackendValue', { count: routes, gaps })}
        </Fact>
      </dl>
      <p class="rounded-xl bg-ink/4 px-3 py-2 text-xs leading-5 text-ink-muted">
        {t('demo.aboutFiction')}
      </p>
    </div>
  );
}

type PullRequestFilter = 'integrated' | 'skipped';

function statusLabel(status: DemoPullRequest['status']): string {
  if (status === 'scripted') return t('demo.aboutStatusScripted');
  if (status === 'resolved') return t('demo.aboutStatusResolved');
  return t('demo.aboutStatusSkipped');
}

function PullRequests(props: { facts: DemoAboutFacts }) {
  const [filter, setFilter] = createSignal<PullRequestFilter>('integrated');
  const items = createMemo(() =>
    (props.facts.pullRequests?.items ?? []).filter((item) =>
      filter() === 'skipped'
        ? item.status === 'skipped'
        : item.status !== 'skipped'
    )
  );
  return (
    <Show
      when={props.facts.pullRequests}
      fallback={
        <p class="text-sm text-ink-muted">
          {t('demo.aboutPullRequestsPending')}
        </p>
      }
    >
      {(prs) => (
        <div class="flex flex-col gap-3">
          <Tabs<PullRequestFilter>
            aria-label={t('demo.aboutTabPullRequests')}
            options={[
              {
                value: 'integrated',
                label: t('demo.aboutIntegrated'),
                count: prs().integrated,
              },
              {
                value: 'skipped',
                label: t('demo.aboutSkipped'),
                count: prs().skipped,
              },
            ]}
            value={filter()}
            onChange={setFilter}
            size="sm"
          />
          <ul class="flex flex-col divide-y divide-edge-muted">
            <For each={items()}>
              {(item) => (
                <li class="flex items-start gap-3 py-1.5">
                  <span class="w-14 shrink-0 font-mono text-xs leading-5 text-ink-muted tabular-nums">
                    #{item.number}
                  </span>
                  <span class="min-w-0 flex-1 text-sm leading-5 text-ink wrap-anywhere">
                    {item.title}
                  </span>
                  <Badge size="sm" variant="secondary" class="shrink-0">
                    {statusLabel(item.status)}
                  </Badge>
                </li>
              )}
            </For>
          </ul>
        </div>
      )}
    </Show>
  );
}

function Flags() {
  const flags = listDemoFlags();
  const [query, setQuery] = createSignal('');
  const shown = createMemo(() => {
    const needle = query().trim().toLowerCase();
    if (!needle) return flags;
    return flags.filter(
      (flag) =>
        flag.name.toLowerCase().includes(needle) ||
        flag.key?.toLowerCase().includes(needle)
    );
  });
  return (
    <div class="flex flex-col gap-3">
      <p class="text-xs leading-5 text-ink-muted">{t('demo.aboutFlagsNote')}</p>
      <Input
        value={query()}
        onInput={(event) => setQuery(event.currentTarget.value)}
        placeholder={t('demo.aboutFlagsFilter')}
        aria-label={t('demo.aboutFlagsFilter')}
      />
      <Show
        when={shown().length > 0}
        fallback={
          <p class="text-sm text-ink-muted">{t('demo.aboutNoFlags')}</p>
        }
      >
        <ul class="flex flex-col divide-y divide-edge-muted">
          <For each={shown()}>
            {(flag) => (
              <li class="flex items-center gap-3 py-1.5">
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate font-mono text-[13px] text-ink">
                    {flag.name}
                  </span>
                  <Show when={flag.key}>
                    {(key) => (
                      <span class="truncate font-mono text-xs text-ink-muted">
                        {key()}
                      </span>
                    )}
                  </Show>
                </span>
                <Badge
                  size="sm"
                  variant={flag.on ? 'success' : 'secondary'}
                  class="shrink-0"
                >
                  {flag.on ? t('demo.aboutFlagOn') : t('demo.aboutFlagOff')}
                </Badge>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}

function AboutSkeleton() {
  return (
    <ListSkeleton.Root label={t('demo.aboutTitle')} class="flex flex-col gap-1">
      <ListSkeleton.Row class="px-0">
        <ListSkeleton.Bar class="w-full" />
      </ListSkeleton.Row>
      <ListSkeleton.Row class="px-0">
        <ListSkeleton.Bar class="w-2/3" />
      </ListSkeleton.Row>
      <ListSkeleton.Row class="px-0">
        <ListSkeleton.Bar class="w-28 shrink-0" />
        <ListSkeleton.Bar class="w-1/2" />
      </ListSkeleton.Row>
      <ListSkeleton.Row class="px-0">
        <ListSkeleton.Bar class="w-28 shrink-0" />
        <ListSkeleton.Bar class="w-2/5" />
      </ListSkeleton.Row>
      <ListSkeleton.Row class="px-0">
        <ListSkeleton.Bar class="w-28 shrink-0" />
        <ListSkeleton.Bar class="w-3/5" />
      </ListSkeleton.Row>
    </ListSkeleton.Root>
  );
}

function AboutTabs(props: { tab: AboutTab; onTab: (tab: AboutTab) => void }) {
  const [facts] = createResource(loadAboutFacts);
  return (
    <TabSelector.Root
      value={props.tab}
      onChange={(value) => props.onTab(value as AboutTab)}
    >
      <TabSelector class="mb-4">
        <TabSelector.List aria-label={t('demo.aboutTitle')}>
          <TabSelector.Tab value="overview">
            {t('demo.aboutTabOverview')}
          </TabSelector.Tab>
          <TabSelector.Tab value="pull-requests">
            {t('demo.aboutTabPullRequests')}
          </TabSelector.Tab>
          <TabSelector.Tab value="flags">
            {t('demo.aboutTabFlags')}
          </TabSelector.Tab>
        </TabSelector.List>
      </TabSelector>
      <Suspense fallback={<AboutSkeleton />}>
        <Show when={facts()}>
          {(loaded) => (
            <Switch>
              <Match when={props.tab === 'overview'}>
                <TabSelector.Panel value="overview">
                  <Overview facts={loaded()} />
                </TabSelector.Panel>
              </Match>
              <Match when={props.tab === 'pull-requests'}>
                <TabSelector.Panel value="pull-requests">
                  <PullRequests facts={loaded()} />
                </TabSelector.Panel>
              </Match>
              <Match when={props.tab === 'flags'}>
                <TabSelector.Panel value="flags">
                  <Flags />
                </TabSelector.Panel>
              </Match>
            </Switch>
          )}
        </Show>
      </Suspense>
    </TabSelector.Root>
  );
}

export function AboutDialog(props: {
  open: boolean;
  tab: AboutTab;
  onTab: (tab: AboutTab) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
      position="center"
      class="w-160"
    >
      <ActionDialogShell data-demo-about class="max-h-[85dvh]">
        <ActionDialogShell.Body>
          <ActionDialogShell.Header>
            <ActionDialogShell.Title>
              {t('demo.aboutTitle')}
            </ActionDialogShell.Title>
          </ActionDialogShell.Header>
          <AboutTabs tab={props.tab} onTab={props.onTab} />
        </ActionDialogShell.Body>
        <ActionDialogShell.Footer>
          <Button variant="secondary" onClick={() => props.onClose()}>
            {t('demo.close')}
          </Button>
        </ActionDialogShell.Footer>
      </ActionDialogShell>
    </Dialog>
  );
}
