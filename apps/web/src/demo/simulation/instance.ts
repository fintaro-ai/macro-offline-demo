/**
 * The page's running simulation, for its section in the demo controls, and
 * the presenter's pace (paused, speed), kept per browser in localStorage
 * `macro-demo:simulation`: a convenience only, so every access may fail.
 */
import { createSignal } from 'solid-js';
import { isSimSpeed, type SimSpeed } from './clock';
import type { SimStatus, SimulationEngine } from './engine';

export const SIM_PREFS_KEY = 'macro-demo:simulation';

export type SimPrefs = { paused: boolean; speed: SimSpeed };

const DEFAULT_PREFS: SimPrefs = { paused: false, speed: 1 };

export function readSimPrefs(): SimPrefs {
  try {
    const raw = localStorage.getItem(SIM_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const value = JSON.parse(raw) as Partial<SimPrefs> | null;
    return {
      paused: value?.paused === true,
      speed: isSimSpeed(value?.speed) ? value.speed : 1,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function writeSimPrefs(prefs: SimPrefs): void {
  try {
    localStorage.setItem(SIM_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Without storage the pace lasts until the page reloads.
  }
}

const [engine, setEngine] = createSignal<SimulationEngine>();
const [status, setStatus] = createSignal<SimStatus>();

/** The running simulation (reactive), while one is installed. */
export const simulationEngine = engine;

/** Its status (reactive), refreshed on every change. */
export const simulationStatus = status;

/** Follows an engine's changes; returns the function that lets go. */
export function trackSimulation(next: SimulationEngine): () => void {
  setEngine(next);
  setStatus(next.status());
  const off = next.onChange(() => setStatus(next.status()));
  return () => {
    off();
    if (engine() === next) {
      setEngine(undefined);
      setStatus(undefined);
    }
  };
}
