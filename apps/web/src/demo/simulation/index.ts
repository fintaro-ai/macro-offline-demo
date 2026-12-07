/**
 * The simulation: the agent teammate Nova and two seeded agents work in the
 * background while the presenter shows the original screens (README,
 * "Simulation"). Off unless the demo's choice turns the opt-in part
 * `demo-simulation` on (`?demo-show=demo-simulation`, alias `simulation`);
 * the installer then loads this module once the world is ready. Pause,
 * speed, the next step and reset are in the demo controls with
 * `?demo-tools`, and on `window.__MACRO_DEMO__.simulation`.
 */
import { DEMO_FAST, detach } from '../runtime/timing';
import type { DemoStore } from '../store/store';
import { DEMO_TOOLS } from '../tools';
import { SimClock, type SimSpeed } from './clock';
import { isSimulationSession, SimulationEngine } from './engine';
import { readSimPrefs, trackSimulation, writeSimPrefs } from './instance';
import { registerSimulationProvider } from './provider';

/** `window.__MACRO_DEMO__.simulation`: what tests and presenters call. */
export type MacroDemoSimulationApi = {
  state(): {
    cursor: number;
    total: number;
    paused: boolean;
    speed: SimSpeed;
    busy: boolean;
    done: boolean;
    next: string | null;
    run: number;
  };
  pause(): void;
  resume(): void;
  setSpeed(speed: SimSpeed): void;
  /** Plays the next step now; false while a step is being played. */
  step(): boolean;
  /** Takes back what the round changed and plays it again. */
  reset(): Promise<void>;
};

export function simulationApi(
  engine: SimulationEngine
): MacroDemoSimulationApi {
  const { clock } = engine;
  const savePace = () =>
    writeSimPrefs({ paused: clock.paused, speed: clock.speed });
  return {
    state: () => {
      const status = engine.status();
      return {
        cursor: status.cursor,
        total: status.total,
        paused: status.paused,
        speed: status.speed,
        busy: status.busy,
        done: status.done,
        next: status.next?.key ?? null,
        run: engine.progress().run,
      };
    },
    pause: () => {
      clock.pause();
      savePace();
    },
    resume: () => {
      clock.resume();
      savePace();
    },
    setSpeed: (speed) => {
      clock.setSpeed(speed);
      savePace();
    },
    step: () => engine.step(),
    reset: () => engine.reset(),
  };
}

async function offerPanelSection(): Promise<() => void> {
  const section = await import('./section');
  return section.registerSimulationPanelSection();
}

/** Starts the simulation on this page; returns the function that ends it. */
export function installSimulation(store: DemoStore): () => void {
  const pace = readSimPrefs();
  // Under `?demo-fast` nothing moves by itself: tests call `step()`.
  // Without the tools nobody could resume, so a stored pause only holds with them.
  const clock = new SimClock({
    manual: DEMO_FAST,
    speed: pace.speed,
    paused: DEMO_TOOLS && pace.paused,
  });
  const engine = new SimulationEngine(store, clock);
  const offProvider = registerSimulationProvider(clock, (sessionId) =>
    isSimulationSession(store, sessionId)
  );
  const untrack = trackSimulation(engine);
  const api = simulationApi(engine);
  const demo = window.__MACRO_DEMO__;
  if (demo) demo.simulation = api;

  let offSection: (() => void) | undefined;
  let ended = false;
  if (DEMO_TOOLS) {
    detach(
      (async () => {
        const off = await offerPanelSection();
        if (ended) off();
        else offSection = off;
      })(),
      'simulation controls'
    );
  }
  engine.start();

  return () => {
    ended = true;
    offSection?.();
    if (demo?.simulation === api) demo.simulation = undefined;
    untrack();
    offProvider();
    engine.dispose();
  };
}
