import { openCalendarEventSplit } from '@app/features/calendar-view/open-calendar-event';
import { interfaceLanguage } from '@app/lib/i18n';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { useUserId } from '@core/context/user';
import Arrow from '@icon/system/regular/arrow-up-right.svg';
import Search from '@icon/system/regular/magnifying-glass.svg';
import Close from '@icon/system/regular/x.svg';
import { Button } from '@ui';
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import type { moduleRecords } from '../handlers/documents-editors/dss/module-metrics';
import {
  type ModuleMetric,
  moduleBlock,
  RECORD_MODULE_IDS,
} from '../handlers/documents-editors/generate/artifacts/dashboard-catalog';
import { DEMO_ORIGIN } from '../mode';
import { handleDemoRequest } from '../runtime/router';
import { currentCategory, metricDifference } from './comparison';
import { useDashboardModules } from './modules';

type Data = NonNullable<ReturnType<typeof moduleRecords>> & {
  snapshot?: ModuleMetric;
};
type Row = Data['rows'][number];
const tr = (de: string, en: string) => (interfaceLanguage() === 'de' ? de : en);
const supportsRows = new Set<string>(RECORD_MODULE_IDS);
const denied = () =>
  tr(
    'Diese Ansicht ist nicht mehr verfügbar. Öffne das Dashboard erneut.',
    'This view is no longer available. Reopen the dashboard.'
  );

// One short-lived, input-only channel to an owned generated overview. No
// private data, navigation capability or credentials ever go into the frame.
export default function DashboardRecords(props: {
  id: string;
  version: number;
  url: string;
  frame?: HTMLIFrameElement;
}) {
  const viewer = useUserId(),
    layout = useSplitLayout(),
    modules = useDashboardModules();
  const who = viewer(),
    id = props.id,
    version = props.version,
    url = props.url;
  const [block, choose] = createSignal('');
  const [data, setData] = createSignal<Data>();
  const [filter, select] = createSignal(-1);
  const [search, query] = createSignal('');
  const [error, warn] = createSignal('');
  const [busy, working] = createSignal(false);
  const [limit, show] = createSignal(60);
  let dialog!: HTMLDialogElement;
  let port: MessagePort | undefined;
  let frame: HTMLIFrameElement | undefined;
  let alive = true,
    epoch = 0;
  const valid = () =>
    alive &&
    who &&
    viewer() === who &&
    id === props.id &&
    version === props.version &&
    url === props.url &&
    frame?.isConnected &&
    frame.src === url;
  const available = (key: string) =>
    modules().find((m) => m.id === key && m.available);
  const selected = () => available(block());
  const title = () =>
    moduleBlock(block())?.label[interfaceLanguage() === 'de' ? 'de' : 'en'];
  const visible = createMemo(() => {
    const q = search().toLocaleLowerCase().trim();
    return (data()?.rows ?? []).filter(
      (row) =>
        (filter() === -1 || row.bucket === filter()) &&
        (!q ||
          [row.title, row.subtitle].join(' ').toLocaleLowerCase().includes(q))
    );
  });
  const changed = () => {
    const d = data();
    if (!d) return;
    const diff = metricDifference(block(), d.snapshot, d.metric);
    if (diff === 'period')
      return tr(
        'Der Zeitraum hat sich verschoben. Angezeigt werden die nächsten sieben Tage.',
        'The date range has shifted. Showing the next seven days.'
      );
    if (diff)
      return (
        diff.category +
        ' · V' +
        version +
        ' (' +
        diff.before +
        ') → ' +
        tr('aktuell', 'current') +
        ' (' +
        diff.now +
        ')'
      );
  };
  function reset() {
    epoch++;
    setData(undefined);
    choose('');
    select(-1);
    query('');
    warn('');
    working(false);
    show(60);
  }
  async function request(path: string, body?: object) {
    if (!valid()) throw Error();
    const r = await handleDemoRequest(
      new Request(DEMO_ORIGIN + '/dss/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-dashboard-viewer': who ?? '' },
        body: body ? JSON.stringify(body) : undefined,
      })
    );
    if (!r.ok || !valid()) throw Error();
    return r.json();
  }
  async function read(key: string): Promise<Data> {
    const result: Data = await request('my-dashboards/' + id + '/records', {
      block: key,
      version,
    });
    if (!valid() || !available(key)) throw Error();
    return result;
  }
  async function present(key: string, bucket: number) {
    if (!valid() || dialog.open || busy() || !available(key)) return;
    reset();
    const active = epoch;
    choose(key);
    working(true);
    dialog.showModal();
    try {
      if (!supportsRows.has(key)) return;
      const result = await read(key);
      if (active !== epoch || !dialog.open) return;
      // Keep the meaning of the category if the seven-day window has moved.
      if (bucket >= 0 && result.snapshot?.labels[bucket]) {
        select(currentCategory(key, result.snapshot, result.metric, bucket));
      }
      setData(result);
    } catch {
      if (active === epoch) warn(denied());
    } finally {
      if (active === epoch) working(false);
    }
  }
  async function attach() {
    frame = props.frame;
    if (
      !valid() ||
      !url.startsWith('blob:') ||
      typeof MessageChannel === 'undefined'
    )
      return;
    const details = await request('my-dashboards/' + id);
    const blocks: string[] | undefined = details.versions.find(
      (r: { number: number }) => r.number === version
    )?.blocks;
    if (!blocks?.some((b) => moduleBlock(b))) return;
    const source = await request('artifacts/' + id + '/view_url', {
      version,
      scene: null,
    });
    if (
      !valid() ||
      source.version !== version ||
      source.url !== url ||
      !frame?.contentWindow
    )
      return;
    const channel = new MessageChannel();
    port = channel.port1;
    port.onmessage = ({ data }) => {
      if (
        !data ||
        typeof data.block !== 'string' ||
        !blocks.includes(data.block) ||
        !moduleBlock(data.block) ||
        !Number.isInteger(data.bucket) ||
        data.bucket < -1 ||
        data.bucket > 6 ||
        !valid()
      )
        return;
      void present(data.block, data.bucket);
    };
    frame.contentWindow.postMessage(
      {
        type: 'macro-demo:inspect',
        blocks: blocks.filter((b) => available(b)),
      },
      '*',
      [channel.port2]
    );
  }
  onMount(() => {
    void attach().catch(() => port?.close());
  });
  onCleanup(() => {
    alive = false;
    epoch++;
    port?.close();
    dialog?.close();
  });
  async function openRow(row: Row) {
    const key = block(),
      active = epoch;
    if (busy() || !valid() || !available(key)) return;
    working(true);
    try {
      const next = await read(key);
      if (active !== epoch || !dialog.open || !valid()) return;
      const target = next.rows.find(
        (r) => r.id === row.id && r.occurrenceKey === row.occurrenceKey
      );
      if (!target) {
        setData(next);
        warn(
          tr(
            'Der Eintrag hat sich geändert. Die Liste wurde aktualisiert.',
            'The item has changed. List refreshed.'
          )
        );
        return;
      }
      if (key === 'calendar') {
        if (
          !(await openCalendarEventSplit({
            eventId: target.id,
            occurrenceKey: target.occurrenceKey,
            time: target.time,
            openInNewSplit: true,
          }))
        )
          throw Error();
      } else {
        const type =
          key === 'mail'
            ? 'email'
            : key === 'tasks'
              ? 'task'
              : key === 'companies'
                ? 'company'
                : undefined;
        if (!type) throw Error();
        // The layout hook binds this artifact panel. Macro decides whether
        // another split fits or a new history entry goes into this panel.
        const result = layout.openWithSplit(
          { type, id: target.id },
          {
            preferNewSplit: true,
            activate: true,
            mergeHistory: false,
          }
        );
        if (result.status === 'unavailable') throw Error();
      }
      if (active === epoch) dialog.close();
    } catch {
      if (active === epoch) {
        setData(undefined);
        warn(denied());
      }
    } finally {
      if (active === epoch) working(false);
    }
  }
  function category(index: number) {
    show(60);
    select(index);
  }
  return (
    <Portal>
      <dialog
        ref={dialog}
        class="macro-db-records macro-db-publish"
        onClose={() => {
          if (!dialog.open) reset();
        }}
        aria-label={tr('Einträge in Macro', 'Records in Macro')}
      >
        <div class="db-head">
          <div>
            <span class="text-xs text-ink-muted">
              Macro · {tr('Version', 'Version')} {version}
            </span>
            <h2 class="text-lg font-medium">{title()}</h2>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={tr('Schließen', 'Close')}
            onClick={() => dialog.close()}
          >
            <Close class="size-4" />
          </Button>
        </div>
        <Show
          when={who === viewer() && selected()}
          fallback={<p role="alert">{denied()}</p>}
        >
          <Show when={data()}>
            {(d) => (
              <>
                <p class="db-record-note">
                  {tr('Aktuell', 'Current')} · {d().metric.note}
                  <Show when={changed()}>
                    {(difference) => <span>{difference()}</span>}
                  </Show>
                </p>
                <div class="db-record-filters">
                  <For each={[tr('Alle', 'All'), ...d().metric.labels]}>
                    {(name, i) => (
                      <button
                        type="button"
                        aria-pressed={filter() === i() - 1}
                        onClick={() => category(i() - 1)}
                      >
                        {name}{' '}
                        <span>
                          {i() === 0
                            ? d().rows.length
                            : d().metric.values[i() - 1]}
                        </span>
                      </button>
                    )}
                  </For>
                </div>
                <label class="db-record-search">
                  <Search class="size-4" />
                  <input
                    type="search"
                    aria-label={tr('Einträge suchen', 'Search records')}
                    placeholder={tr('Einträge suchen …', 'Search records …')}
                    value={search()}
                    onInput={(e) => {
                      show(60);
                      query(e.currentTarget.value);
                    }}
                  />
                </label>
                <div class="db-record-list" aria-busy={busy()}>
                  <For
                    each={visible().slice(0, limit())}
                    fallback={
                      <div class="db-record-empty">
                        {tr('Keine passenden Einträge', 'No matching records')}
                        <Show when={!!search() || filter() >= 0}>
                          <button
                            type="button"
                            onClick={() => {
                              category(-1);
                              query('');
                            }}
                          >
                            {tr('Alle anzeigen', 'Show all')}
                          </button>
                        </Show>
                      </div>
                    }
                  >
                    {(row) => (
                      <button
                        type="button"
                        class="db-record-row"
                        disabled={busy()}
                        onClick={() => void openRow(row)}
                      >
                        <span>{row.title}</span>
                        <small>
                          {row.subtitle} {d().metric.labels[row.bucket]}
                        </small>
                        <Arrow class="size-3.5" />
                      </button>
                    )}
                  </For>
                  <Show when={visible().length > limit()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => show((n) => n + 60)}
                    >
                      {tr('Weitere laden', 'Load more')}
                    </Button>
                  </Show>
                </div>
              </>
            )}
          </Show>
          <Show when={!data() && !error()}>
            <p class="db-record-note">
              {busy()
                ? tr('Lade Einträge …', 'Loading records …')
                : tr(
                    'Öffne das Modul, um den aktuellen Stand anzusehen.',
                    'Open the module to see the current data.'
                  )}
            </p>
          </Show>
          <Show when={error()}>
            <p role="alert">{error()}</p>
          </Show>
          <div class="db-head db-record-footer">
            <span aria-live="polite">
              {data() ? visible().length + ' ' + tr('Treffer', 'matches') : ''}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy()}
              onClick={() => {
                if (valid() && selected()) {
                  dialog.close();
                  selected()?.open();
                }
              }}
            >
              {selected()?.label} {tr('öffnen', '· Open')}
              <Arrow class="size-3.5" />
            </Button>
          </div>
        </Show>
      </dialog>
    </Portal>
  );
}
