/**
 * Puts the agent team's board on the page and wires it to the run: the
 * state from the live session, Open from the team controller, hold and
 * release per agent, and the summary's Run again and Close. It renders into a
 * div of its own, like the live layer, once however often it is asked, and
 * takes itself off when the run is dismissed or another scene starts.
 */
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import { createEffect, on } from 'solid-js';
import { render } from 'solid-js/web';
import { getDemoStore } from '../../../store/current';
import { liveEditSession, liveEditState } from '../../live';
import { isActiveStatus } from '../../session';
import { TeamBoard } from './board';
import { teamController } from './team-control';
import { TEAM_SCENE_ID } from './team-parts';

/** The board's host element. */
export const BOARD_ATTRIBUTE = 'data-demo-team-board-host';

type Mounted = { unmount: () => void };

let mounted: Mounted | undefined;

function BoardHost(props: { onGone: () => void }) {
  let startedAt = Date.now();
  let endedAt: number | undefined;

  // The span a run took, for the summary: from its first running moment to
  // the moment it ended. Recorded where the run changes, not read per frame.
  createEffect(
    on(
      () => [liveEditState().runId, liveEditState().status] as const,
      ([, status], previous) => {
        if (!previous || previous[0] !== liveEditState().runId) {
          startedAt = Date.now();
          endedAt = undefined;
        }
        if (status === 'finished' || status === 'stopped') {
          endedAt ??= Date.now();
        } else if (isActiveStatus(status)) {
          endedAt = undefined;
        }
      }
    )
  );

  // The board belongs to the team run: it goes with the run's dismissal.
  createEffect(() => {
    const state = liveEditState();
    if (state.status === 'idle' || state.sceneId !== TEAM_SCENE_ID) {
      queueMicrotask(props.onGone);
    }
  });

  const locale = () => (getDemoStore().locale === 'de' ? 'de' : 'en');

  return (
    <TeamBoard
      state={liveEditState()}
      locale={locale()}
      statusOf={(id) => teamController()?.status(id) ?? 'ready'}
      elapsedMs={() => (endedAt ?? Date.now()) - startedAt}
      touch={isTouchDevice()}
      onOpen={(id) => {
        const controller = teamController();
        if (controller) {
          fireAndForget(controller.open(id), 'demo.live_edit.team_open');
        }
      }}
      onHold={(agentId) => liveEditSession().pauseAgent(agentId)}
      onRelease={(agentId) => liveEditSession().resumeAgent(agentId)}
      onRunAgain={() =>
        fireAndForget(liveEditSession().restart(), 'demo.live_edit.restart')
      }
      onClose={() => liveEditSession().dismiss()}
    />
  );
}

/** Takes the board off the page; idempotent. */
export function unmountTeamBoard(): void {
  mounted?.unmount();
  mounted = undefined;
}

/**
 * Puts the board on the page and returns what takes it off again. A second
 * call while it is there returns the same unmount.
 */
export function mountTeamBoard(): () => void {
  if (mounted) return unmountTeamBoard;
  const host = document.createElement('div');
  host.setAttribute(BOARD_ATTRIBUTE, '');
  document.body.append(host);
  // A board only takes itself off: one that a restart already replaced must
  // not take its successor with it.
  const entry: Mounted = {
    unmount: () => {
      dispose();
      host.remove();
    },
  };
  const dispose = render(
    () => (
      <BoardHost
        onGone={() => {
          if (mounted === entry) unmountTeamBoard();
        }}
      />
    ),
    host
  );
  mounted = entry;
  return unmountTeamBoard;
}
