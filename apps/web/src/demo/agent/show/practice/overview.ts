/**
 * The overview: every case of a tutorial in a few seconds each, on a card of
 * its own, so the viewer knows what there is to learn; then all of them as
 * tiles to choose from (`../ui/board.tsx`).
 */
import { batch } from 'solid-js';
import { createStore } from 'solid-js/store';
import { type AgentStep, type CallContext, call } from '../../core/script';
import { clearMarks } from '../../fx/cues';
import { prefersReducedMotion } from '../../runtime/stage';
import { leavingPose, stillPose } from '../core/transitions';
import { OPENING_POSE } from '../core/world-pose';
import { arrangePage } from '../stage';
import {
  type ActInfo,
  clearLine,
  finishLine,
  gesture,
  mark,
  moveCard,
  openStage,
  placeWorld,
  setAct,
  setCard,
  setOverview,
  setSpot,
  setYours,
  showGoals,
  showState,
  startLine,
} from '../state';
import { beginClip, untilFree, untilHeard } from '../steps';
import { lessonProgress } from './progress';
import {
  closeTurns,
  type HelpLevel,
  type SpokenLine,
  untilChosen,
} from './turn';

export type OverviewCase = {
  /** As on its card, with what the viewer can do afterwards. */
  info: ActInfo;
  can: SpokenLine;
  /** The scene that shows it, as `LiveAgent.goToScene` takes it. */
  sceneId: string;
  /** Whether there is something to do in it, not only to watch. */
  practice: boolean;
  suggested: boolean;
};

export type BoardState = {
  /** None: no board on screen. */
  cases: readonly OverviewCase[];
  heading: string;
  /** By case: the least help it was done with. */
  tried: Readonly<Record<string, HelpLevel>>;
};

export type Overview = {
  showId: string;
  /** The card it opens with. */
  act: ActInfo;
  hello: readonly SpokenLine[];
  cases: readonly OverviewCase[];
  choose: SpokenLine;
  /** Instead of `choose` after a case that broke off: to read, not said. */
  brokeOff: string;
  voice: string;
};

const LEAVE_MS = 620;
const CARD_IN_MS = 420;
const CARD_OUT_MS = 240;
/** A case stays on screen at least this long: its picture has to come in. */
const CARD_MS = 2600;
/** In a film the tiles come in, and then the board stands to be read: it ends there. */
const BOARD_IN_MS = 800;
const BOARD_MS = 4500;
const OVERVIEW_TIMEOUT_MS = 60 * 60 * 1000;

/**
 * - `whole`: every case on its card, then the board to choose from.
 * - `quick`: the board only, for who has seen the cards.
 * - `filmed`: the cards and the board, and nobody is asked.
 */
export type OverviewKind = 'whole' | 'quick' | 'filmed';

const none = (): BoardState => ({ cases: [], heading: '', tried: {} });

const [state, setState] = createStore<BoardState>(none());

export const boardState: BoardState = state;

let brokeOff = false;

/** A step of a case could not be done: the overview opens next, and says so. */
export function caseBrokeOff(): void {
  brokeOff = true;
}

/** What stands over the tiles; a written line is over before a voice begins. */
function askToChoose({ act, choose, brokeOff: sorry }: Overview): void {
  if (!brokeOff) {
    startLine(choose.id, choose.text);
    return;
  }
  brokeOff = false;
  batch(() => {
    startLine(`${act.id}.abgebrochen`, sorry);
    finishLine();
  });
}

async function showCard(
  screen: CallContext,
  info: ActInfo,
  lines: readonly SpokenLine[],
  clip = false
): Promise<void> {
  setAct(info);
  setCard({ ...info, kind: 'fly', stage: 'in' });
  mark('arrive', info.id);
  gesture('present');
  await screen.animate(prefersReducedMotion() ? 0 : CARD_IN_MS, moveCard);
  if (clip) await beginClip(screen, info.id);
  const say = async () => {
    for (const { id, text } of lines) {
      startLine(id, text);
      await untilHeard(screen);
    }
  };
  await Promise.all([say(), screen.animate(CARD_MS)]);
  clearLine();
  setCard({ ...info, kind: 'fly', stage: 'out' });
  await screen.animate(prefersReducedMotion() ? 0 : CARD_OUT_MS, moveCard);
  setCard(undefined);
}

export function openOverview(
  overview: Overview,
  kind: OverviewKind
): AgentStep {
  const { showId, act, hello, cases, voice } = overview;
  return call(
    async (screen) => {
      closeTurns();
      await untilFree(screen);
      openStage(voice);
      await untilHeard(screen);
      clearLine();
      const from = { ...showState.world };
      const still = prefersReducedMotion();
      setYours(undefined);
      setOverview(true);
      showGoals(false);
      setSpot('card');
      mark('leave', act.id);
      await screen.animate(LEAVE_MS, (p) =>
        placeWorld(still ? stillPose(1 - p, from) : leavingPose('fly', p, from))
      );
      placeWorld(OPENING_POSE);
      clearMarks();
      arrangePage();

      if (kind !== 'quick') {
        await showCard(screen, act, hello, kind === 'filmed');
        for (const { info, can } of cases) await showCard(screen, info, [can]);
      }

      setAct({ ...act, index: 0 });
      setSpot('corner');
      const { done } = lessonProgress(showId);
      setState({ cases, heading: act.cardTitle, tried: done });
      try {
        gesture('present');
        if (kind === 'filmed') {
          await screen.animate(BOARD_IN_MS + BOARD_MS);
          mark('end', act.id);
          return;
        }
        askToChoose(overview);
        await untilChosen(screen);
      } finally {
        setState(none());
      }
    },
    { label: `overview ${act.id}`, timeoutMs: OVERVIEW_TIMEOUT_MS, retries: 0 }
  );
}
