/**
 * The page's live editing: one session wired to the real app (the demo's
 * store for the world's language, the overlay the layer draws, the visitor's
 * keystrokes, the live agent's speed) and the few things the rest of the demo
 * calls: start a scene, read the state, stop.
 *
 * Nothing here loads on a page that never starts a scene: the installer only
 * reads the link (`request.ts`), the controls import this module when they
 * render, and the layer (the chips, cursors and bar) loads with the first run.
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import { createSignal } from 'solid-js';
import {
  rememberAgentSpeed,
  rememberedAgentSpeed,
} from '../agent/runtime/speed';
import { getDemoStore } from '../store/current';
import { nearestLiveSpeed } from './cadence';
import { createOverlayStore, type OverlayStore } from './overlay';
import { agentCountFor, liveScene, loadLiveAdapter } from './registry';
import {
  isActiveStatus,
  LiveEditSession,
  type SessionSnapshot,
  type StartOptions,
} from './session';
import { beginRunSpan, type RunSpan } from './trace';
import type { LiveLocale } from './types';
import { watchVisitorEdits } from './user-input';
import './catalog';

const INITIAL: SessionSnapshot = {
  runId: 0,
  status: 'idle',
  agents: [],
  speed: 1,
};

const [snapshot, setSnapshot] = createSignal<SessionSnapshot>(INITIAL);
const overlayStore: OverlayStore = createOverlayStore();

let session: LiveEditSession | undefined;
let span: RunSpan | undefined;
let layerDispose: (() => void) | undefined;
let layerLoading: Promise<void> | undefined;
/** Whether a run wants its controls: set by a start, cleared when the session goes idle. */
let layerWanted = false;

/** What this page's live editing is doing now (reactive). */
export function liveEditState(): SessionSnapshot {
  return snapshot();
}

/** The cursor overlay the layer draws. */
export function liveEditOverlay(): OverlayStore {
  return overlayStore;
}

function worldLocale(): LiveLocale {
  return getDemoStore().locale === 'de' ? 'de' : 'en';
}

/** The session, made on first use. */
export function liveEditSession(): LiveEditSession {
  if (session) return session;
  const created = new LiveEditSession({
    loadAdapter: loadLiveAdapter,
    overlay: overlayStore.overlay,
    locale: worldLocale,
    touch: isTouchDevice,
    watchInput: watchVisitorEdits,
    speed: nearestLiveSpeed(rememberedAgentSpeed()),
    onEnd: (summary) => {
      span?.end(summary);
      span = undefined;
    },
    onError: (code, cause) => {
      // The code is for the page; the cause is for the console only.
      console.error(`[demo] live editing failed (${code})`, cause);
    },
  });
  let lastRun = 0;
  created.subscribe((state) => {
    setSnapshot(state);
    if (state.runId !== lastRun && state.status === 'preparing') {
      lastRun = state.runId;
      const scene = liveScene(state.sceneId);
      if (scene) span = beginRunSpan(scene, state.agents.length, state.speed);
    }
    // The layer goes with the last run's controls. A restart passes through
    // idle on its way to the next run, which needs the layer again.
    if (state.status === 'idle') {
      layerWanted = false;
      unmountLayer();
    } else if (!layerDispose) {
      layerWanted = true;
      fireAndForget(mountLayer(), 'demo.live_edit.layer');
    }
  });
  session = created;
  return created;
}

async function mountLayer(): Promise<void> {
  if (layerDispose) return;
  layerLoading ??= (async () => {
    const layer = await import('./layer');
    // The run may have ended (and the session gone idle) while the layer loaded.
    if (!layerWanted) return;
    layerDispose ??= layer.mountLiveEditLayer();
  })();
  try {
    await layerLoading;
  } finally {
    layerLoading = undefined;
  }
}

function unmountLayer(): void {
  layerDispose?.();
  layerDispose = undefined;
}

export type StartResult = 'started' | 'unknown-scene';

/**
 * Starts a scene by id: loads the layer, then the scene's editor adapter,
 * opens its file and plays the agents. An unknown id says so in a toast and
 * changes nothing. The same scene while it plays is the same run.
 */
export async function startLiveScene(
  id: string,
  options: StartOptions = {}
): Promise<StartResult> {
  const scene = liveScene(id);
  if (!scene) {
    toast.failure(t('demoLiveEdit.unknownScene', { id }));
    return 'unknown-scene';
  }
  const running = liveEditSession();
  if (options.speed === undefined) options.speed = running.snapshot().speed;
  layerWanted = true;
  await mountLayer();
  await running.start(scene, {
    ...options,
    agents: agentCountFor(scene, options.agents),
  });
  return 'started';
}

/** Stops the run on the page; the file keeps what was written. */
export function stopLiveScene(): void {
  session?.stop();
}

/** Changes the speed and remembers it for the live agent too. */
export function setLiveSpeed(speed: number): void {
  liveEditSession().setSpeed(speed);
  rememberAgentSpeed(speed);
}

/** Whether a scene is running or paused right now. */
export function liveEditActive(): boolean {
  return isActiveStatus(snapshot().status);
}

type LiveEditTestHook = {
  start(id: string, options?: StartOptions): Promise<StartResult>;
  stop(): void;
  reset(): Promise<void>;
  state(): SessionSnapshot;
};

/**
 * `window.__MACRO_DEMO__.liveEdit`, for tests and for a presenter's console.
 * Set when this module loads (with the demo controls, or a link's scene); the
 * session behind it is made on first use.
 */
function exposeTestHook(): void {
  const api = (window as { __MACRO_DEMO__?: Record<string, unknown> })
    .__MACRO_DEMO__;
  if (!api) return;
  const hook: LiveEditTestHook = {
    start: (id, options) => startLiveScene(id, options),
    stop: () => liveEditSession().stop(),
    reset: () => liveEditSession().reset(),
    state: () => liveEditSession().snapshot(),
  };
  api.liveEdit = hook;
}

exposeTestHook();
