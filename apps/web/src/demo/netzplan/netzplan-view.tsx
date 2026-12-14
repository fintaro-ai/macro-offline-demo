/**
 * The Netzplan (`#/netzplan`, opened by `?demo-map=1` or from the demo
 * overview's card with `?demo-tools`): a pane in Macro's own shell that shows
 * systems, their state and their logical connections, as a map or a list,
 * with the selected system's details beside them (in a sheet on a phone).
 * It shows the example network until the viewer opens a snapshot file
 * (`session.ts`); Discard and closing the pane forget the file again.
 *
 * Built from `@ui` and the app's tokens, with the gallery page's header
 * (title and intro, actions on the right) and its view controls.
 */
import { MobileDrawer } from '@app/components/app/mobile/MobileDrawer';
import { downloadFile } from '@app/lib/filesystem/download';
import {
  formatLocale,
  interfaceLanguage,
  type TranslationKey,
  t,
} from '@app/lib/i18n';
import { useNavigate } from '@app/lib/split-router';
import { isMobile } from '@core/mobile/isMobile';
import { fireAndForget } from '@core/util/fireAndForget';
import DownloadSimpleIcon from '@icon/system/regular/download-simple.svg';
import FolderOpenIcon from '@icon/system/regular/folder-open.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, type TabOption, Tabs } from '@ui';
import { createMemo, createSignal, onCleanup, onMount, Show } from 'solid-js';
import { viewButtonSize, viewTabsSize } from '../gallery/view-toolbar';
import { DEMO_MODE } from '../mode';
import { DEMO_TOOLS } from '../tools';
import { SystemDetails } from './details';
import { NetzplanList } from './list-view';
import { NetzplanMap } from './map-view';
import {
  type ExampleLanguage,
  exampleMap,
  type SnapshotErrorReason,
  type SourceKind,
  SYSTEM_STATES,
  sampleSnapshot,
  sourceKind,
  stateCounts,
} from './model';
import { netzplanAllowed, netzplanLinked } from './request';
import { createSnapshotSession, type SessionState } from './session';
import { STATE_LABELS } from './status';
import {
  type NetzplanView,
  readNetzplanView,
  writeNetzplanView,
} from './view-state';

const ERROR_TEXT: Record<SnapshotErrorReason, TranslationKey> = {
  invalid: 'demoNetzplan.errorInvalid',
  'too-large': 'demoNetzplan.errorTooLarge',
  unreadable: 'demoNetzplan.errorUnreadable',
  unavailable: 'demoNetzplan.errorUnavailable',
};

const SOURCE_TEXT: Record<Exclude<SourceKind, 'example'>, TranslationKey> = {
  live: 'demoNetzplan.sourceLive',
  import: 'demoNetzplan.sourceImport',
  snapshot: 'demoNetzplan.sourceSnapshot',
};

function exampleLanguage(): ExampleLanguage {
  return interfaceLanguage() === 'de' ? 'de' : 'en';
}

function NetzplanPage(props: { onClose: () => void }) {
  const [state, setState] = createSignal<SessionState>({
    map: undefined,
    watching: false,
    error: undefined,
    checkedAt: Date.now(),
  });
  const session = createSnapshotSession({ onChange: setState });
  onCleanup(() => session.dispose());

  const phone = () => isMobile();
  const [view, setView] = createSignal<NetzplanView>(
    readNetzplanView(isMobile())
  );
  const [selected, setSelected] = createSignal<string>();

  // Build the example once per language, not on every session update (each
  // visibilitychange touches the session): a fresh map would recreate every
  // row and lose focus and selection.
  const example = createMemo(() => exampleMap(exampleLanguage()));
  const map = createMemo(() => state().map ?? example());
  const selectedNode = () => map().nodes.find((node) => node.id === selected());
  // Only a system of the shown map counts: an opened file without the
  // selected id must not fade every row of the map.
  const selectedId = () => selectedNode()?.id;

  const chooseView = (next: NetzplanView) => {
    setView(next);
    writeNetzplanView(next);
  };

  // A reading turns stale while the tab is away; take the time on return.
  onMount(() => {
    const onVisible = () => {
      if (!document.hidden) session.touch();
    };
    document.addEventListener('visibilitychange', onVisible);
    onCleanup(() =>
      document.removeEventListener('visibilitychange', onVisible)
    );
  });

  let input: HTMLInputElement | undefined;

  /**
   * Chrome and Edge hand out a file handle, which the session reads again
   * every 5 s; other browsers open the file once through the file input.
   */
  const openJson = () => {
    if (!('showOpenFilePicker' in window)) {
      input?.click();
      return;
    }
    const pick = async () => {
      const [handle] = await window.showOpenFilePicker({
        types: [
          {
            description: t('demoNetzplan.pickerType'),
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      return handle;
    };
    fireAndForget(session.openHandle(pick), 'demo-netzplan-open');
  };

  const onFileInput = (event: Event & { currentTarget: HTMLInputElement }) => {
    const file = event.currentTarget.files?.[0];
    // The same file can be chosen again, to read it once more.
    event.currentTarget.value = '';
    if (!file) return;
    fireAndForget(session.openFile(file), 'demo-netzplan-open');
  };

  const downloadSample = () => {
    const blob = new Blob([sampleSnapshot(exampleLanguage(), Date.now())], {
      type: 'application/json',
    });
    fireAndForget(
      downloadFile(blob, t('demoNetzplan.sampleFileName')),
      'demo-netzplan-sample'
    );
  };

  const discard = () => {
    session.discard();
    setSelected(undefined);
  };

  const summary = () => {
    const nodes = map().nodes;
    const counts = stateCounts(nodes);
    const states = SYSTEM_STATES.filter((each) => counts[each] > 0).map(
      (each) =>
        t('demoNetzplan.stateCount', {
          count: counts[each],
          state: t(STATE_LABELS[each]),
        })
    );
    return [
      t('demoNetzplan.systems', { count: nodes.length }),
      t('demoNetzplan.links', { count: map().links.length }),
      ...states,
    ].join(' · ');
  };

  const kind = () => sourceKind(map(), state().watching, state().checkedAt);

  const sourceLine = () => {
    const current = kind();
    if (current === 'example') {
      return `${map().title} · ${t('demoNetzplan.sourceExample')}`;
    }
    const time = new Intl.DateTimeFormat(formatLocale(), {
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(new Date(map().observedAt ?? 0));
    return `${map().title} · ${t(SOURCE_TEXT[current], { time })}`;
  };

  const errorText = () => {
    const reason = state().error;
    return reason ? t(ERROR_TEXT[reason]) : '';
  };

  const viewOptions = (): TabOption<NetzplanView>[] => [
    { value: 'map', label: t('demoNetzplan.viewMap') },
    { value: 'list', label: t('demoNetzplan.viewList') },
  ];

  return (
    <div
      data-demo-netzplan
      class="@container/netzplan flex h-full min-h-0 flex-col overflow-y-auto bg-panel text-ink"
    >
      <div class="flex flex-col gap-4 px-4 pt-6 pb-12 touch:pt-[calc(var(--mobile-content-inset-top,0px)+1.5rem)] sm:px-6">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex min-w-0 max-w-2xl flex-col gap-1">
            <h1 class="text-xl font-semibold leading-7">
              {t('demoNetzplan.title')}
            </h1>
            <p class="text-sm leading-5 text-ink-muted">
              {t('demoNetzplan.intro')}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size={viewButtonSize()}
              data-netzplan-open
              tooltip={t('demoNetzplan.openHint')}
              onClick={openJson}
            >
              <FolderOpenIcon class="size-3.5" />
              {t('demoNetzplan.open')}
            </Button>
            <Button
              variant="ghost"
              size={viewButtonSize()}
              data-netzplan-sample
              tooltip={t('demoNetzplan.sampleHint')}
              onClick={downloadSample}
            >
              <DownloadSimpleIcon class="size-3.5" />
              {t('demoNetzplan.sample')}
            </Button>
            <Show when={state().map}>
              <Button
                variant="ghost"
                size={viewButtonSize()}
                data-netzplan-discard
                tooltip={t('demoNetzplan.discardHint')}
                onClick={discard}
              >
                {t('demoNetzplan.discard')}
              </Button>
            </Show>
            <Button
              variant="ghost"
              size={phone() ? 'icon-lg' : 'icon-sm'}
              data-netzplan-close
              aria-label={t('demoNetzplan.close')}
              tooltip={t('demoNetzplan.close')}
              onClick={() => props.onClose()}
            >
              <XIcon class="size-4" />
            </Button>
          </div>
        </header>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-edge-divider pb-3">
          <Tabs
            aria-label={t('demoNetzplan.viewLabel')}
            options={viewOptions()}
            value={view()}
            onChange={chooseView}
            size={viewTabsSize()}
          />
          <div class="flex min-w-0 flex-col gap-0.5">
            <span data-netzplan-summary class="text-sm text-ink">
              {summary()}
            </span>
            <span
              data-netzplan-source={kind()}
              class="flex items-center gap-1.5 text-xs text-ink-muted"
            >
              <Show when={kind() === 'live'}>
                <span
                  aria-hidden="true"
                  class="size-1.5 shrink-0 rounded-full bg-success"
                />
              </Show>
              {sourceLine()}
            </span>
          </div>
        </div>

        <p
          role="status"
          data-netzplan-error
          class="text-sm text-failure empty:hidden"
        >
          {errorText()}
        </p>

        <div class="flex min-w-0 items-start gap-6">
          <div class="min-w-0 flex-1">
            <Show
              when={view() === 'map'}
              fallback={
                <NetzplanList
                  map={map()}
                  selected={selectedId()}
                  onSelect={setSelected}
                />
              }
            >
              <NetzplanMap
                map={map()}
                selected={selectedId()}
                onSelect={setSelected}
              />
            </Show>
          </div>
          <Show when={!phone() && selectedNode()}>
            {(node) => (
              <aside
                aria-label={t('demoNetzplan.details')}
                class="sticky top-4 w-72 shrink-0 border-l border-edge-divider pl-6"
              >
                <SystemDetails
                  map={map()}
                  node={node()}
                  onSelect={setSelected}
                  onClose={() => setSelected(undefined)}
                />
              </aside>
            )}
          </Show>
        </div>
      </div>

      <Show when={phone()}>
        <MobileDrawer
          side="bottom"
          open={selectedNode() !== undefined}
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
        >
          <MobileDrawer.Portal>
            <MobileDrawer.Overlay />
            <MobileDrawer.Content aria-label={t('demoNetzplan.details')}>
              <MobileDrawer.Handle />
              <MobileDrawer.ScrollBody>
                <div class="px-6 pb-6">
                  <Show when={selectedNode()}>
                    {(node) => (
                      <SystemDetails
                        map={map()}
                        node={node()}
                        sheet
                        onSelect={setSelected}
                        onClose={() => setSelected(undefined)}
                      />
                    )}
                  </Show>
                </div>
              </MobileDrawer.ScrollBody>
            </MobileDrawer.Content>
          </MobileDrawer.Portal>
        </MobileDrawer>
      </Show>

      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        class="hidden"
        data-netzplan-file
        onChange={onFileInput}
      />
    </div>
  );
}

/**
 * The route view: the Netzplan for a `?demo-map` page or with `?demo-tools`,
 * else the start page. Close goes to the start page too, and the opened file
 * goes with the pane.
 */
export function NetzplanRouteView() {
  const navigate = useNavigate();
  const allowed = netzplanAllowed({
    demoMode: DEMO_MODE,
    tools: DEMO_TOOLS,
    linked: netzplanLinked(),
  });
  const home = (replace: boolean) =>
    fireAndForget(navigate('/home', { replace }), 'demo-netzplan-home');
  onMount(() => {
    if (!allowed) home(true);
  });
  return (
    <Show when={allowed}>
      <NetzplanPage onClose={() => home(false)} />
    </Show>
  );
}
