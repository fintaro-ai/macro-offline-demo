/**
 * The page's focus mode (`mode.ts`) and its layer (`layer.ts`). The layer
 * loads only once a mode other than `classic` is chosen: the plain demo
 * loads none of it. Imports no app module; the signal is made on first use.
 */
import { type Accessor, createSignal, type Setter } from 'solid-js';
import { detach } from '../runtime/timing';
import type { FocusLayer } from './layer';
import {
  applyFocusBootParam,
  DEFAULT_FOCUS_MODE,
  type DemoFocusMode,
  readFocusMode,
  writeFocusMode,
} from './mode';

type Signals = {
  mode: Accessor<DemoFocusMode>;
  setMode: Setter<DemoFocusMode>;
};

let signals: Signals | undefined;
let layer: Promise<FocusLayer> | undefined;

function state(): Signals {
  if (signals) return signals;
  const [mode, setMode] = createSignal<DemoFocusMode>(readFocusMode());
  signals = { mode, setMode };
  return signals;
}

async function loadLayer(mode: DemoFocusMode): Promise<FocusLayer> {
  const { startFocusLayer } = await import('./layer');
  return startFocusLayer(mode);
}

/** Hands the mode to the layer, loading it the first time it is needed. */
async function applyToLayer(mode: DemoFocusMode): Promise<void> {
  if (!layer) {
    if (mode === DEFAULT_FOCUS_MODE) return;
    layer = loadLayer(mode);
    await layer;
    return;
  }
  (await layer).setMode(mode);
}

/** The current mode (reactive). */
export function demoFocusMode(): DemoFocusMode {
  return state().mode();
}

/** Chooses a mode for this viewer: stored, and applied at once. */
export function setDemoFocusMode(mode: DemoFocusMode): void {
  writeFocusMode(mode);
  state().setMode(mode);
  detach(applyToLayer(mode), 'the focus layer');
}

/**
 * At boot, after the wipe: a link's `?demo-focus=` is stored, then the
 * stored mode starts its layer. Not in a frame (Branding Studio devices,
 * the booking simulator): those show the app as it is.
 */
export function bootDemoFocus(): void {
  if (window.parent !== window) return;
  applyFocusBootParam();
  const mode = readFocusMode();
  state().setMode(mode);
  detach(applyToLayer(mode), 'the focus layer');
}
