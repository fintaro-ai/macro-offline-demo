// The demo shell: the start dialog, the demo controls, the guided tour and
// „Über diese Demo“, over every page of the demo (src/demo/README.md, "Demo
// shell"). Loaded lazily by `mount.tsx`.
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { useNavigate } from '@solidjs/router';
import { ConfirmDialog } from '@ui';
import { onCleanup, onMount, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { LiveAgentLayer, LiveAgentProvider } from '../agent/ui/agent-layer';
import { GUIDE_CHAPTERS, guideChapter } from '../guide/chapters';
import { chapterRoute } from '../guide/focus';
import { GuideSheet } from '../guide/guide-sheet';
import { GuideSpotlight } from '../guide/spotlight';
import { demoShows } from '../settings/access';
import { AboutDialog } from './about-dialog';
import { resetDemoData, restartOnboarding } from './actions';
import { type AboutTab, type DemoShellApi, DemoShellContext } from './context';
import { demoLauncherShown } from './launcher';
import { registerDemoLauncherHotkey } from './launcher-hotkey';
import { DemoPanel } from './panel';
import { StartDialog } from './start-dialog';
import {
  openedWithStartChoice,
  readShellState,
  writeShellState,
} from './state';
import { onDemoShellRequest } from './visibility';

type ShellSurfaces = {
  panel: boolean;
  /** The panel is a column on the right, not the dialog. */
  docked: boolean;
  start: boolean;
  guide: boolean;
  guideChapter: string | undefined;
  /** The chapter the spotlight shows. */
  chapter: string | undefined;
  about: boolean;
  aboutTab: AboutTab;
  reset: boolean;
  busy: boolean;
  guideSeen: string[];
};

/** Whether the start dialog greets this page load. */
function greetsVisitor(): boolean {
  if (!demoShows('demo-start-dialog')) return false;
  if (readShellState().started) return false;
  if (openedWithStartChoice()) {
    // A shared link or a test chose the start already.
    writeShellState({ started: true });
    return false;
  }
  return true;
}

export default function DemoShell() {
  const navigate = useNavigate();
  const [state, setState] = createStore<ShellSurfaces>({
    panel: false,
    docked: false,
    start: greetsVisitor(),
    guide: false,
    guideChapter: undefined,
    chapter: undefined,
    about: false,
    aboutTab: 'overview',
    reset: false,
    busy: false,
    guideSeen: [...readShellState().guideSeen],
  });

  const markSeen = (chapterId: string) => {
    if (state.guideSeen.includes(chapterId)) return;
    const seen = [...state.guideSeen, chapterId];
    setState('guideSeen', seen);
    writeShellState({ guideSeen: seen });
  };

  const run: DemoShellApi['run'] = (action) => {
    if (state.busy) return;
    setState('busy', true);
    const work = async () => {
      try {
        // An action that resolves `true` reloads the page: stay busy.
        const reloading = await action();
        if (reloading !== true) setState('busy', false);
      } catch (error) {
        console.error('[demo] demo action failed', error);
        setState('busy', false);
        toast.failure(t('demo.liveFailed'));
      }
    };
    // `work` reports its own failure; nothing else waits on it.
    work().catch(() => undefined);
  };

  const showChapter = (chapterId: string) => {
    const chapter = guideChapter(chapterId);
    if (!chapter) return;
    markSeen(chapter.id);
    setState({ guide: false, panel: false, chapter: undefined });
    navigate(chapterRoute(chapter));
    // The spotlight mounts after the navigation, so it starts at step one.
    queueMicrotask(() => setState('chapter', chapter.id));
  };

  const openGuide = (chapterId?: string) =>
    setState({
      guide: true,
      panel: false,
      chapter: undefined,
      guideChapter: chapterId,
    });

  const api: DemoShellApi = {
    openPanel: () => setState({ panel: true, docked: false }),
    closePanel: () => setState({ panel: false, docked: false }),
    panelOpen: () => state.panel,
    panelDocked: () => state.panel && state.docked,
    dockPanel: () => setState({ panel: true, docked: true }),
    undockPanel: () => setState({ panel: true, docked: false }),
    openGuide,
    closeGuide: () => setState('guide', false),
    showChapter,
    activeChapter: () => state.chapter,
    stopChapter: () => setState('chapter', undefined),
    guideSeen: () => state.guideSeen,
    resetGuide: () => {
      setState('guideSeen', []);
      writeShellState({ guideSeen: [] });
    },
    openAbout: (tab = 'overview') =>
      setState({ about: true, aboutTab: tab, panel: false, guide: false }),
    openStart: () => setState({ start: true, panel: false, guide: false }),
    confirmReset: () => setState({ reset: true, panel: false }),
    run,
    busy: () => state.busy,
  };

  onMount(() => {
    const stop = onDemoShellRequest(
      (surface) => {
        if (surface === 'panel') api.openPanel();
        else if (surface === 'panel-toggle') {
          if (state.panel) api.closePanel();
          else api.openPanel();
        } else if (surface === 'guide') api.openGuide();
        else if (surface === 'about') api.openAbout();
        else if (surface === 'start') api.openStart();
        // 'agent' and 'lesson' are for the live agent, whose provider listens.
      },
      { holdsRequests: true }
    );
    onCleanup(stop);
    // Alt+Shift+D opens and closes the demo controls, also while the
    // launcher button is hidden.
    const launcher = registerDemoLauncherHotkey(() =>
      state.panel ? api.closePanel() : api.openPanel()
    );
    onCleanup(launcher.dispose);
  });

  const nextChapter = () => {
    const index = GUIDE_CHAPTERS.findIndex(
      (chapter) => chapter.id === state.chapter
    );
    const next = GUIDE_CHAPTERS[index + 1];
    if (next) showChapter(next.id);
    else setState('chapter', undefined);
  };

  return (
    <DemoShellContext.Provider value={api}>
      <LiveAgentProvider>
        <DemoPanel
          launcherShown={demoLauncherShown({
            partShown: demoShows('demo-launcher'),
            guideOpen: state.guide,
            chapterRunning: state.chapter !== undefined,
          })}
        />
        <StartDialog
          open={state.start}
          onDismiss={() => {
            writeShellState({ started: true });
            setState('start', false);
          }}
          onStarted={() => setState('start', false)}
        />
        <GuideSheet
          open={state.guide}
          initialChapter={state.guideChapter}
          seen={state.guideSeen}
          busy={state.busy}
          onClose={() => setState('guide', false)}
          onShow={showChapter}
          onAction={(action) => {
            if (action === 'show-flags') {
              api.openAbout('flags');
              return;
            }
            run(async () => {
              await restartOnboarding();
              return true;
            });
          }}
          onStartOver={api.resetGuide}
        />
        <Show
          when={state.chapter ? guideChapter(state.chapter) : undefined}
          keyed
        >
          {(chapter) => (
            <GuideSpotlight
              chapter={chapter}
              onComplete={nextChapter}
              onClose={() => setState('chapter', undefined)}
              onAllChapters={() => openGuide(chapter.id)}
            />
          )}
        </Show>
        <AboutDialog
          open={state.about}
          tab={state.aboutTab}
          onTab={(tab) => setState('aboutTab', tab)}
          onClose={() => setState('about', false)}
        />
        <ConfirmDialog
          open={state.reset}
          onOpenChange={(open) => setState('reset', open)}
          title={t('demo.resetConfirmTitle')}
          body={t('demo.resetConfirmBody')}
          confirmLabel={t('demo.resetConfirm')}
          cancelLabel={t('demo.cancel')}
          tone="danger"
          pending={state.busy}
          onConfirm={() =>
            run(async () => {
              await resetDemoData();
              return true;
            })
          }
        />
        <LiveAgentLayer />
      </LiveAgentProvider>
    </DemoShellContext.Provider>
  );
}
