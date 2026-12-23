/** What a tutorial shows right now, read from the page. */
import type { Page } from 'playwright';

export type Box = { left: number; top: number; right: number; bottom: number };

export type Tile = {
  id: string;
  title: string;
  can: string;
  /** Its picture is drawn. */
  pictured: boolean;
  /** Marked as done before. */
  tried: boolean;
  box: Box;
};

/** The card beside the viewer's own work. */
export type Coach = {
  phase: string;
  /** The names of the case's tasks. */
  tasks: string[];
  /** The goal; once it is reached, what came of it. */
  ask: string;
  /** Where to look, in words. */
  beside: string | undefined;
  box: Box;
  /** What the ring goes around; none while it is off or its place is gone. */
  ring: Box | undefined;
};

export type StepProblem = { scene: string; step: string; detail: string };

export type Screen = {
  /** The run's status; none before it began and after it was cleared. */
  status: string | undefined;
  error: string | undefined;
  /** The scene's id within the show: `<act>`, or `<act>~du` for the own try. */
  scene: string | undefined;
  /** Every task the viewer is through with since the page opened. */
  tasksDone: number;
  /** Steps that failed or were skipped. */
  problems: StepProblem[];
  tiles: Tile[];
  coach: Coach | undefined;
  window: Box;
};

/** The ring stands this far off what it goes around (`ui/coach.tsx`). */
const RING_GAP_PX = 7;

export function look(page: Page): Promise<Screen> {
  return page.evaluate((gap): Screen => {
    const boxOf = (element: Element, inside = 0): Box => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return {
        left: left + inside,
        top: top + inside,
        right: right - inside,
        bottom: bottom - inside,
      };
    };
    const textOf = (root: Element, selector: string) =>
      root.querySelector<HTMLElement>(selector)?.innerText.trim();

    const state = window.__MACRO_DEMO__?.agent?.state();
    const run = state?.run;
    const sceneAt = (at: number) =>
      state?.scenes[at]?.id.split(':').slice(1).join(':') ?? '';
    const outcomes = run?.outcomes ?? [];

    const coachNow = (): Coach | undefined => {
      const card = document.querySelector<HTMLElement>('.demo-coach');
      if (!card) return undefined;
      const ring = document.querySelector<HTMLElement>('.demo-coach-ring');
      const ringOn = ring && getComputedStyle(ring).visibility !== 'hidden';
      return {
        phase: card.dataset.phase ?? '',
        tasks: [...card.querySelectorAll<HTMLElement>('.demo-coach-step')].map(
          (step) => step.lastChild?.textContent?.trim() ?? ''
        ),
        ask: textOf(card, '.demo-coach-ask') ?? '',
        beside: textOf(card, '.demo-coach-beside'),
        box: boxOf(card),
        ring: ringOn ? boxOf(ring, gap) : undefined,
      };
    };

    return {
      status: run?.status,
      error: run?.error,
      scene: run && sceneAt(run.sceneIndex),
      tasksDone: outcomes.filter(
        ({ label, status }) => status === 'ok' && label.startsWith('your turn:')
      ).length,
      problems: outcomes
        .filter(({ status }) => status === 'failed' || status === 'skipped')
        .map(({ scene, label, status, detail = '' }) => ({
          scene: sceneAt(scene),
          step: label,
          detail: `${status}: ${detail}`,
        })),
      tiles: [
        ...document.querySelectorAll<HTMLElement>('.demo-board-tile'),
      ].map((tile) => {
        const picture = tile.querySelector('.demo-board-picture > *');
        const { width = 0, height = 0 } =
          picture?.getBoundingClientRect() ?? {};
        return {
          id: tile.dataset.demoCase ?? '',
          title: textOf(tile, '.demo-board-title') ?? '',
          can: textOf(tile, '.demo-board-can') ?? '',
          pictured: width > 0 && height > 0,
          tried: tile.querySelector('.demo-board-tried') !== null,
          box: boxOf(tile),
        };
      }),
      coach: coachNow(),
      window: {
        left: 0,
        top: 0,
        right: window.innerWidth,
        bottom: window.innerHeight,
      },
    };
  }, RING_GAP_PX);
}

/** How much of `one` lies under `other`, in whole pixels; none: `undefined`. */
export function overlapOf(
  one: Box,
  other: Box
): { width: number; height: number } | undefined {
  const width = Math.floor(
    Math.min(one.right, other.right) - Math.max(one.left, other.left)
  );
  const height = Math.floor(
    Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top)
  );
  return width > 0 && height > 0 ? { width, height } : undefined;
}

export function isInside(inner: Box, outer: Box): boolean {
  return (
    inner.left >= outer.left &&
    inner.top >= outer.top &&
    inner.right <= outer.right &&
    inner.bottom <= outer.bottom
  );
}
