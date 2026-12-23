/**
 * The steps a show adds to an agent script: the figure says a line while the
 * cursor goes on working, the camera goes closer to an element, and one act
 * gives way to the next. They are ordinary `call` steps, so pause, speed,
 * skip and stop apply to them.
 */

import { batch } from 'solid-js';
import {
  type AgentStep,
  type CallContext,
  call,
  waitFor,
} from '../core/script';
import type { Target } from '../core/target';
import { clearMarks, showViewersPart } from '../fx/cues';
import { nextFrame, prefersReducedMotion } from '../runtime/stage';
import { ARRIVAL_MS } from './core/arrival';
import type { Gesture } from './core/figure-pose';
import type { CoachSide } from './core/figure-spot';
import {
  arrivingPose,
  easeInOut,
  leavingPose,
  partOf,
  stillPose,
  type TransitionKind,
  transitionTimes,
} from './core/transitions';
import {
  closerPose,
  FULL_POSE,
  mixPose,
  OPENING_POSE,
  STAGE_POSE,
  samePose,
  type WorldPose,
} from './core/world-pose';
import { dayMovesTo } from './day-time';
import { type Glide, glideTo } from './glide';
import { RECORDING } from './recording';
import { arrangePage, rectOnPage } from './stage';
import {
  type ActInfo,
  clearLine,
  finishLine,
  gesture,
  isSpeaking,
  mark,
  moveCard,
  openStage,
  placeWorld,
  type ShowGoal,
  type ShowStatus,
  setAct,
  setCard,
  setGoals,
  setOverview,
  setSpot,
  setStatus,
  setUnseen,
  setYours,
  showGoals,
  showState,
  startLine,
  tickGoal,
} from './state';

/** Between two lines, as a speaker breathes. */
const BREATH_MS = 160;
/** A voice may take longer than the line was planned for. */
const VOICE_PATIENCE = 2.2;
const LISTEN_MS = 60;
const CAMERA_MS = 820;
const CAMERA_REDUCED_MS = 1;
/** As long as a mark takes to fade in a show (`ui/show.css`). */
const MARK_LEAVES_MS = 180;
/** An element closer to the window's edge than this is scrolled to its middle. */
const SCROLL_EDGE_SHARE = 0.2;
const CLOSER_ZOOM = 1.45;
/** Another screen within an act: through the page and out on the next one. */
const CUT_LEAVE_MS = 460;
const CUT_ARRIVE_MS = 760;
const LINE_TIMEOUT_MS = 60_000;
const ACT_TIMEOUT_MS = 120_000;
const TARGET_TIMEOUT_MS = 12_000;
/** The last piece of a card's picture has come in (`pictures/pieces.css`). */
const PICTURE_IN_MS = 1700;
/** A player may swallow what is said right at a film's start. */
const CLIP_LEAD_MS = 400;
/** Time to read a film's last card after the last word. */
const LAST_CARD_MS = 2200;

function viewSize() {
  return { width: window.innerWidth, height: window.innerHeight };
}

/** Waits until the show before has given the page back: the next begins anew. */
export async function untilFree(screen: CallContext): Promise<void> {
  while (showState.leaving) await nextFrame();
  // Goes no further once the run was stopped meanwhile.
  await screen.animate(0);
}

/** Waits until the line on stage has been said. */
export async function untilHeard(screen: CallContext): Promise<void> {
  const { line } = showState;
  if (!line) return;
  let left = line.ms * VOICE_PATIENCE;
  while (isSpeaking() && left > 0) {
    await screen.animate(LISTEN_MS);
    left -= LISTEN_MS;
  }
  finishLine();
}

/**
 * The figure says `text`. The step ends as the line begins, so the cursor
 * works while it is said; the next line waits for the end of this one.
 */
export function sayLine(
  id: string,
  text: string,
  how: Gesture = 'talk'
): AgentStep {
  return call(
    async (screen) => {
      if (showState.line) {
        await untilHeard(screen);
        await screen.animate(BREATH_MS);
      }
      gesture(how);
      startLine(id, text);
    },
    { label: `say ${id}`, timeoutMs: LINE_TIMEOUT_MS }
  );
}

/** Goes on once the line on stage has been said. */
export function heard(): AgentStep {
  return call(untilHeard, {
    label: 'the line was heard',
    timeoutMs: LINE_TIMEOUT_MS,
  });
}

export function gestureStep(how: Gesture): AgentStep {
  return call(() => gesture(how), { label: `gesture ${how}` });
}

/** The page the visitor works on stays where it is. */
const cameraMoves = () => showState.yours === undefined;

/**
 * The marks belong to the place shown last and would trail behind the page:
 * they are gone before it moves.
 */
async function leavePlace(screen: CallContext): Promise<void> {
  screen.unmark();
  clearMarks();
  if (!prefersReducedMotion()) await screen.animate(MARK_LEAVES_MS);
}

async function moveWorld(
  screen: CallContext,
  to: WorldPose,
  glide?: Glide
): Promise<void> {
  const from = { ...showState.world };
  if (samePose(from, to) && !glide) return;
  const still = prefersReducedMotion();
  await leavePlace(screen);
  await screen.animate(still ? CAMERA_REDUCED_MS : CAMERA_MS, (p) => {
    const eased = p >= 1 ? 1 : easeInOut(p);
    glide?.(eased);
    placeWorld(p >= 1 ? to : mixPose(from, to, eased));
  });
}

/**
 * The camera goes closer to `target`: as near as `zoom` says, or as near as
 * the target still fits beside the figure. Like every move of the camera it
 * waits for the end of the line: nobody reads one place and hears another.
 */
export function closer(
  target: Target,
  options: { zoom?: number } = {}
): AgentStep {
  return call(
    async (screen) => {
      await screen.perform(waitFor({ target, timeoutMs: TARGET_TIMEOUT_MS }));
      const spec = typeof target === 'function' ? target() : target;
      const element = screen.find(spec);
      if (!element) return;
      await untilHeard(screen);
      // At the window's edge the camera would show it with nothing around it.
      const before = rectOnPage(element);
      const view = viewSize();
      const edge = view.height * SCROLL_EDGE_SHARE;
      const inside =
        before.top >= edge && before.top + before.height <= view.height - edge;
      const glide = glideTo(element, inside ? 'nearest' : 'center');
      const page = rectOnPage(element);
      glide?.(0);
      mark('closer', showState.act?.id ?? '');
      await moveWorld(
        screen,
        closerPose(page, view, options.zoom ?? CLOSER_ZOOM),
        glide
      );
    },
    {
      label: 'go closer',
      when: cameraMoves,
      onFail: 'skip',
      timeoutMs: TARGET_TIMEOUT_MS + 5000,
    }
  );
}

/** The camera shows the whole window again. */
export function wide(): AgentStep {
  return call(
    async (screen) => {
      await untilHeard(screen);
      mark('wide', showState.act?.id ?? '');
      await moveWorld(screen, STAGE_POSE);
    },
    { label: 'show the whole window', when: cameraMoves }
  );
}

/** The next screen of the same act, opened out of sight. */
export function cut(prepare: readonly AgentStep[]): AgentStep {
  return call(
    async (screen) => {
      await untilHeard(screen);
      await leavePlace(screen);
      const still = prefersReducedMotion();
      const from = { ...showState.world };
      mark('cut', showState.act?.id ?? '');
      await screen.animate(CUT_LEAVE_MS, (p) =>
        placeWorld(
          still ? stillPose(1 - p, from) : leavingPose('dive', p, from)
        )
      );
      placeWorld(OPENING_POSE);
      setUnseen(true);
      try {
        for (const step of prepare) await screen.perform(step);
      } finally {
        setUnseen(false);
      }
      await screen.animate(CUT_ARRIVE_MS, (p) =>
        placeWorld(
          still ? stillPose(p, STAGE_POSE) : arrivingPose('dive', p, STAGE_POSE)
        )
      );
    },
    { label: 'the next screen', timeoutMs: ACT_TIMEOUT_MS, retries: 0 }
  );
}

/** From here on the act shows something of another status. */
export function statusStep(status: ShowStatus): AgentStep {
  return call(() => setStatus(status), { label: `status ${status}` });
}

/** Ticks one of the show's goals (`Show.goals`). */
export function tickStep(goalId: string): AgentStep {
  return call(
    () => {
      mark('tick', goalId);
      tickGoal(goalId);
    },
    { label: `tick ${goalId}` }
  );
}

/**
 * A film of its own starts here (`record-show.ts --tutorial`): with the whole
 * card, a moment before the first word.
 */
export async function beginClip(
  screen: CallContext,
  id: string
): Promise<void> {
  await screen.animate(PICTURE_IN_MS);
  mark('begin', id);
  await screen.animate(CLIP_LEAD_MS);
}

/** … and stops here, before anything of what comes next shows. */
export function endClip(id: string): AgentStep {
  return call(() => mark('end', id), { label: `end the film of ${id}` });
}

/** Says one line after the other, each to its end. */
export async function sayAll(
  screen: CallContext,
  lines: readonly CardLine[]
): Promise<void> {
  for (const [at, line] of lines.entries()) {
    if (at > 0) {
      await screen.animate(BREATH_MS);
      gesture(line.gesture ?? 'talk');
    }
    startLine(line.id, line.text);
    await untilHeard(screen);
  }
}

export type CardLine = { id: string; text: string; gesture?: Gesture };

export type ActOpening = {
  act: ActInfo;
  kind: TransitionKind;
  /** Said while the act's card is on, one after the other. */
  lines: readonly CardLine[];
  /** Opens the act's screen while the app is out of sight. */
  prepare: readonly AgentStep[];
  /** When the act plays, for a film (`day-time.ts`). */
  time?: string;
  /** Where the app comes to rest: on the stage, or as the whole page. */
  rest: WorldPose;
  /**
   * What the whole story sets out to do, as far as it got before this act,
   * and whether the act shows it.
   */
  goals: readonly ShowGoal[];
  goalsShown: boolean;
  /** The page is the visitor's once it is back, and the figure on this side. */
  yours?: CoachSide;
  /** The show's recorded voice, `<show>.<language>` (`recorded-voice.ts`). */
  voice: string;
  /** The act is a film of its own, from its card on. */
  clip?: boolean;
  /** Nothing comes after this card: a film of the show ends on it. */
  last?: boolean;
};

/**
 * Gives the stage to the next act: the app leaves, the act's card shows, the
 * next screen opens out of sight, and the app comes back with it.
 */
export function openAct(opening: ActOpening): AgentStep {
  const { act, kind, lines, prepare, rest, goals, goalsShown, voice } = opening;
  const { time, yours, clip, last } = opening;
  return call(
    async (screen) => {
      await untilFree(screen);
      const opens = !showState.on;
      // A film has no page to leave: its first card stands from the start.
      const stands = opens && RECORDING;
      const still = prefersReducedMotion();
      const times = transitionTimes(kind);
      await untilHeard(screen);
      if (!opens) await leavePlace(screen);
      clearLine();

      const from = { ...showState.world };
      // At once: the strip shows nothing of the act beside the page.
      batch(() => {
        openStage(voice);
        if (stands) placeWorld(OPENING_POSE);
        setYours(undefined);
        setOverview(false);
        setAct(act);
        setGoals(goals);
        showGoals(goalsShown);
        setSpot('card');
        gesture(lines[0]?.gesture ?? 'present');
        setCard({ ...act, kind, stage: 'in' }, stands ? 1 : 0);
      });
      mark('leave', act.id);

      const leaving = stands
        ? 0
        : Math.max(times.leave, times.cardInAt + times.cardIn);
      if (still) moveCard(1);
      if (!stands) {
        await screen.animate(leaving, (p) => {
          const gone = partOf(p * leaving, 0, times.leave);
          placeWorld(
            still
              ? stillPose(1 - gone, STAGE_POSE)
              : leavingPose(kind, gone, from)
          );
          if (!still)
            moveCard(partOf(p * leaving, times.cardInAt, times.cardIn));
        });
      }

      clearMarks();
      // The act before may have ended in the middle of the viewer's part.
      showViewersPart(false);
      arrangePage(yours);
      dayMovesTo(time);
      if (opens) {
        await screen.animate(still ? 0 : Math.max(ARRIVAL_MS - leaving, 0));
      }
      if (clip) await beginClip(screen, act.id);

      // The next screen opens while the card is read and the figure speaks,
      // whichever takes longer.
      const openScreen = async () => {
        placeWorld(OPENING_POSE);
        for (const step of prepare) await screen.perform(step);
      };
      await Promise.all([
        screen.animate(times.card),
        sayAll(screen, lines),
        openScreen(),
      ]);
      if (last && RECORDING) {
        await screen.animate(LAST_CARD_MS);
        mark('end', act.id);
      }

      mark('arrive', act.id);
      setYours(yours);
      setSpot(yours ? 'coach' : 'corner');
      setCard({ ...act, kind, stage: 'out' });
      if (still) moveCard(1);
      const arriving = Math.max(times.cardOut, times.arriveAt + times.arrive);
      await screen.animate(arriving, (p) => {
        const back = partOf(p * arriving, times.arriveAt, times.arrive);
        placeWorld(
          still ? stillPose(back, rest) : arrivingPose(kind, back, rest)
        );
        if (!still) moveCard(partOf(p * arriving, 0, times.cardOut));
      });
      setCard(undefined);
      clearLine();
    },
    { label: `open ${act.id}`, timeoutMs: ACT_TIMEOUT_MS, retries: 0 }
  );
}

/** The show's last step: the app goes back to being the whole page. */
export function endShow(): AgentStep {
  return call(
    async (screen) => {
      await untilHeard(screen);
      mark('done', '');
      await moveWorld(screen, FULL_POSE);
    },
    { label: 'end the show', timeoutMs: LINE_TIMEOUT_MS }
  );
}
