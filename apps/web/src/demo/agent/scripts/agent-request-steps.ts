/**
 * The steps that send a request to an agent in the Agents view and wait for
 * its streamed answer. The chapter "agenten" and the command "start agent
 * request" share them.
 */
import { AGENTS_TOUR } from '@app/features/agents-view/tour';
import {
  type AgentStep,
  call,
  click,
  navigate,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byRole, byTour, type TargetSpec } from '../core/target';
import { openArea } from './areas';

/** The composer's send and stop buttons are not translated in the app. */
const SEND = byRole('button', 'Send');
const STOP = byRole('button', 'Stop');

/** The button that opens "New conversation or agent"; not translated either. */
const NEW_MENU = byRole('button', 'New conversation or agent');

/** How long an answer may stream before the step gives up. */
const ANSWER_TIMEOUT_MS = 60_000;

const AGENTS_ROUTE = /^\/agents(\/|$)/;

/** The Agents entry at the foot of the workspace's own sidebar. */
const ROSTER = byTour(AGENTS_TOUR.rosterNav);

/** How often the way into the view is tried, and how long one try may take. */
const OPEN_ATTEMPTS = 3;
const OPEN_STEP_MS = 10_000;
const SETTLED_MS = 8000;

/**
 * Opens the Agents view the way a visitor does: its entry in the rail or in
 * the rail's More menu. While the view loads for the first time the address
 * can fall back to the screen before it; the way in is taken again then.
 * Beside an open document the entry opens the agents as a pane, so the view
 * is reached by its address there.
 */
export function openAgentsSteps(context: ScriptContext): AgentStep[] {
  const inView = (route: string) => AGENTS_ROUTE.test(route);
  const open = openArea(context, 'agents');

  return [
    call(
      async (screen) => {
        for (let attempt = 0; attempt < OPEN_ATTEMPTS; attempt += 1) {
          if (!inView(screen.route())) {
            try {
              if (screen.find(ROSTER)) {
                // On a page of the Agents workspace (Routines, Artifacts)
                // the rail's entry does nothing; its own Agents entry does.
                await screen.perform(
                  click(ROSTER, {
                    label: 'open the agents',
                    timeoutMs: OPEN_STEP_MS,
                  })
                );
              } else {
                for (const step of open) {
                  await screen.perform({ ...step, timeoutMs: OPEN_STEP_MS });
                }
              }
            } catch {
              // Not there yet: look again and take the way in once more.
            }
          }
          // Beside an open document the entry opens a pane, not the view.
          if (screen.route().includes('/~/')) {
            await screen.perform(
              navigate('/agents', { timeoutMs: OPEN_STEP_MS })
            );
          }
          try {
            await screen.perform(
              waitFor({
                route: AGENTS_ROUTE,
                idle: true,
                timeoutMs: SETTLED_MS,
              })
            );
          } catch {
            // The address fell back; the next round opens the view again.
          }
          if (inView(screen.route())) return;
        }
      },
      { label: 'open agents', timeoutMs: 90_000 }
    ),
    waitFor({
      route: AGENTS_ROUTE,
      idle: true,
      label: 'agents is open',
      // Stated, so the wait is also bounded when a call performs it.
      timeoutMs: 12_000,
    }),
  ];
}

/** The composer of the conversation on screen, or of a new one. */
export function agentComposer(context: ScriptContext): TargetSpec {
  return byRole('textbox', context.t('agentComposer.messageAgent'));
}

/**
 * Waits until the agent has answered: Stop shows while the answer streams
 * and turns back into Send when it is complete. A short answer can be done
 * before Stop was ever seen.
 */
function awaitAnswer(): AgentStep {
  return call(
    async (screen) => {
      try {
        await screen.perform(waitFor({ target: STOP, timeoutMs: 3000 }));
      } catch {
        // The answer was complete before the button showed.
      }
      await screen.perform(
        waitFor({ gone: STOP, idle: true, timeoutMs: ANSWER_TIMEOUT_MS })
      );
    },
    { label: 'the answer is complete', timeoutMs: ANSWER_TIMEOUT_MS + 10_000 }
  );
}

/** Starts a new conversation from the Agents view's own "New" menu. */
export function newConversationSteps(context: ScriptContext): AgentStep[] {
  const label = context.t('create.conversationLabel');
  // The row shows the label with a description beside it.
  const entry = byRole('menuitem', label, { contains: true, nth: 0 });

  return [
    click(NEW_MENU, { label: 'open New' }),
    click(entry, { label: 'new conversation' }),
    waitFor({ gone: entry, route: '/agents' }),
  ];
}

/** Types the request into the composer, sends it and waits for the answer. */
export function sendRequestSteps(
  context: ScriptContext,
  prompt: string,
  narrate: { send?: AgentStep } = {}
): AgentStep[] {
  return [
    type(prompt, { target: agentComposer(context), clear: true }),
    ...(narrate.send ? [narrate.send] : []),
    click(SEND, { label: 'send the request' }),
    // A new conversation gets its own address once the request is sent.
    waitFor({ route: /^\/agents\/.+/, label: 'the conversation is open' }),
    awaitAnswer(),
  ];
}
