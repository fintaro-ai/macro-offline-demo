/**
 * The sandbox's model: what an agent's screen shows, its sessions and the
 * time model the browser and the backend share, so both compute the same
 * progress of a replayed scene. Data (scene texts) stays German demo content.
 */
import { match } from 'ts-pattern';

export type SceneView =
  | {
      typ: 'tabelle';
      titel: string;
      spalten: string[];
      zeilen: string[][];
      markiert?: number[];
      filter?: string;
    }
  | {
      typ: 'formular';
      titel: string;
      felder: { label: string; wert: string }[];
      aktiv?: number;
      knopf?: string;
    }
  | { typ: 'mail'; an: string; betreff: string; text: string }
  | {
      typ: 'kalkulation';
      titel: string;
      spalten: string[];
      zeilen: string[][];
      aktiv?: [number, number];
    }
  | {
      typ: 'suche';
      frage: string;
      treffer: { titel: string; quelle: string }[];
      markiert?: number;
    };

export interface SceneStep {
  text: string;
  /** Seconds. */
  dauer: number;
  ansicht: SceneView;
  /** Percent of the screen. */
  cursor: [number, number];
  /** Text typed in this step (the `aktiv` form field or the mail text). */
  tippen?: boolean;
  /** The agent stops here and waits for an approval. */
  freigabe?: string;
}

export interface Scene {
  id: string;
  art: 'browser' | 'desktop';
  app: string;
  /** URL or window title. */
  adresse: string;
  modus: 'sandbox' | 'lokal';
  schritte: SceneStep[];
}

export interface SceneClock {
  /** ms */
  start: number;
  /** ms in which nothing ran (pause, takeover, waiting for approval – finished) */
  pauseSumme: number;
  pausiertSeit?: number;
  wartetSeit?: number;
  /** Up to which cycle the approval is granted (-1 = none). */
  freigegebenZyklus: number;
}

export interface SceneProgress {
  schritt: number;
  /** 0..1 within the step */
  anteil: number;
  zyklus: number;
  wartet: boolean;
  pausiert: boolean;
  /** When the waiting began (if it waits). */
  wartetAb?: number;
}

export type SessionStatus =
  | 'laeuft'
  | 'wartet'
  | 'pausiert'
  | 'uebernommen'
  | 'fertig'
  | 'fehler';

export type SessionView =
  | { typ: 'demo'; szene: Scene; zeit: SceneClock }
  | { typ: 'live'; url: string }
  | { typ: 'bild'; url: string };

export interface SandboxSession {
  id: string;
  agent: { id: string; name: string; titel: string };
  art: 'browser' | 'desktop';
  modus: 'sandbox' | 'lokal';
  /** For `lokal`: on whose PC the window is open. */
  lokalBei?: string;
  status: SessionStatus;
  aufgabe: string;
  freigabe?: string;
  uebernommen?: { wer: string; seit: string };
  ansicht: SessionView;
  protokoll: { wann: string; wer: string; text: string }[];
}

export type SandboxAction =
  | 'pausieren'
  | 'fortsetzen'
  | 'uebernehmen'
  | 'zurueckgeben'
  | 'freigeben'
  | 'ablehnen';

export const SANDBOX_ACTIONS: readonly SandboxAction[] = [
  'pausieren',
  'fortsetzen',
  'uebernehmen',
  'zurueckgeben',
  'freigeben',
  'ablehnen',
];

/** `GET /workspace/sandbox` and the answer to an action. */
export interface SandboxState {
  jetzt: number;
  sitzungen: SandboxSession[];
  darfFreigeben: boolean;
  modus?: 'demo' | 'echt';
  /** The signed-in person's name: who controls a taken-over session. */
  ich?: string;
}

export function sceneLength(scene: Scene): number {
  return scene.schritte.reduce((sum, step) => sum + step.dauer, 0);
}

function approvalStart(scene: Scene): number {
  let at = 0;
  for (const step of scene.schritte) {
    if (step.freigabe) return at;
    at += step.dauer;
  }
  return -1;
}

/**
 * Where the scene stands. Time counts only while nothing holds it (pause,
 * takeover, waiting). At the approval step it stops in every cycle until
 * that cycle is approved.
 */
export function sceneProgress(
  clock: SceneClock,
  scene: Scene,
  now: number
): SceneProgress {
  const length = sceneLength(scene);
  const approvalAt = approvalStart(scene);
  const pauseRunning = clock.pausiertSeit ? now - clock.pausiertSeit : 0;
  const waitRunning = clock.wartetSeit ? now - clock.wartetSeit : 0;
  const elapsed = Math.max(
    0,
    (now - clock.start - clock.pauseSumme - pauseRunning - waitRunning) / 1000
  );
  const cycle = Math.floor(elapsed / length);
  let position = elapsed - cycle * length;
  let waits = false;
  let waitsFrom: number | undefined;
  if (
    approvalAt >= 0 &&
    clock.freigegebenZyklus < cycle &&
    (clock.wartetSeit !== undefined || position >= approvalAt)
  ) {
    waits = true;
    waitsFrom =
      clock.wartetSeit ?? now - pauseRunning - (position - approvalAt) * 1000;
    position = approvalAt;
  }
  let step = 0;
  let rest = position;
  while (
    step < scene.schritte.length - 1 &&
    rest >= scene.schritte[step]!.dauer
  ) {
    rest -= scene.schritte[step]!.dauer;
    step++;
  }
  return {
    schritt: step,
    anteil: waits ? 1 : Math.min(1, rest / scene.schritte[step]!.dauer),
    zyklus: cycle,
    wartet: waits,
    pausiert: Boolean(clock.pausiertSeit),
    wartetAb: waitsFrom,
  };
}

/** Approval granted: count the wait, remember this cycle as approved. */
export function afterApproval(
  clock: SceneClock,
  scene: Scene,
  now: number
): SceneClock {
  const progress = sceneProgress(clock, scene, now);
  if (!progress.wartet) return clock;
  return {
    ...clock,
    pauseSumme: clock.pauseSumme + (now - (progress.wartetAb ?? now)),
    wartetSeit: undefined,
    freigegebenZyklus: progress.zyklus,
  };
}

/** Waiting but not yet remembered: keep when it began (backend). */
export function rememberWaiting(
  clock: SceneClock,
  scene: Scene,
  now: number
): SceneClock {
  const progress = sceneProgress(clock, scene, now);
  return progress.wartet && clock.wartetSeit === undefined
    ? { ...clock, wartetSeit: progress.wartetAb }
    : clock;
}

export function pauseClock(clock: SceneClock, now: number): SceneClock {
  return clock.pausiertSeit ? clock : { ...clock, pausiertSeit: now };
}

export function resumeClock(clock: SceneClock, now: number): SceneClock {
  return clock.pausiertSeit
    ? {
        ...clock,
        pauseSumme: clock.pauseSumme + (now - clock.pausiertSeit),
        pausiertSeit: undefined,
      }
    : clock;
}

/** The status pill's tone per session status. */
export function sessionTone(
  status: SessionStatus
): 'ok' | 'warn' | 'muted' | 'info' {
  return match(status)
    .with('laeuft', () => 'ok' as const)
    .with('wartet', 'fehler', () => 'warn' as const)
    .with('pausiert', 'fertig', () => 'muted' as const)
    .with('uebernommen', () => 'info' as const)
    .exhaustive();
}
