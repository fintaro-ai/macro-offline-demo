/**
 * The steps that send a request to an agent in the Agents view and wait for
 * its streamed answer. The chapter "agenten" and the command "start agent
 * request" share them.
 */
import {
  type AgentStep,
  call,
  click,
  navigate,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, type TargetSpec } from '../core/target';

/** The composer's send and stop buttons are not translated in the app. */
const SEND = byRole('button', 'Send');
const STOP = byRole('button', 'Stop');

/** The button that opens "New conversation or agent"; not translated either. */
const NEW_MENU = byRole('button', 'New conversation or agent');

/** How long an answer may stream before the step gives up. */
const ANSWER_TIMEOUT_MS = 60_000;

/**
 * Opens the Agents view. From a document with an agent beside it the rail
 * entry opens that aside, not the view, so the address is the way in then.
 */
export function openAgentsSteps(): AgentStep[] {
  const inView = (route: string) => /^\/agents(\/|$)/.test(route);
  return [
    call(
      async (screen) => {
        if (inView(screen.route())) return;
        const entry = byData('sidebar-next-item', 'agents');
        if (screen.find(entry)) {
          await screen.perform(click(entry, { label: 'open Agents' }));
          try {
            await screen.perform(
              waitFor({ route: /^\/agents(\/|$)/, timeoutMs: 4000 })
            );
            return;
          } catch {
            // The rail opened a pane beside a document; go by address.
          }
        }
        await screen.perform(navigate('/agents'));
      },
      { label: 'open agents' }
    ),
    waitFor({ route: /^\/agents(\/|$)/, idle: true, label: 'agents is open' }),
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
