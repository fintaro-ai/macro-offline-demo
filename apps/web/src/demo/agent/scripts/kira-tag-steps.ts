/** The steps that the acts of the example day and their exercises share. */
import {
  type AgentStep,
  type CallContext,
  call,
  click,
  moveTo,
  navigate,
  pause,
  press,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, byText, type TargetSpec } from '../core/target';
import { highlight } from '../fx/steps';
import type { ActTools, Localized } from '../show/define';
import {
  COMPOSER as CHANNEL_COMPOSER,
  revealActionsStep,
} from './channel-steps';

/** How long an answer of the assistant may take to arrive. */
export const ANSWER_MS = 45_000;
/** As long as a person needs to see where the cursor rests. */
export const LOOK_MS = 700;
export const TYPING_MS = 1700;
const NEUTRAL_ROUTE = '/tasks';
const OPEN_TIMEOUT_MS = 40_000;
export const SEND = byRole('button', /^(Send email|E-Mail senden|Senden)$/);

/** The assistant on a page of its own: nothing but its question and composer. */
export const ASSISTANT_ROUTE = '/agents';
/** The assistant's composer; its name follows the app's language in part. */
export const ASSISTANT = byRole(
  'textbox',
  /Nachricht an den Agenten|Message the agent/
);

/** In a message's own actions. */
export const MAKE_TASK = byData('message-action', 'create-task');
/** Under a reply: what the assistant changes in it. */
export const REWRITE = byRole('button', /^(Umschreiben|Rewrite)$/);
export const WISH = byRole(
  'textbox',
  /^(Was soll .+ ändern\?|How should .+ change it\?)$/
);

export function shows(tools: ActTools, choice: Localized): TargetSpec {
  return byText(tools.text(choice), { contains: true });
}

/**
 * Opens what was said in a call. A wide window shows it beside the summary; a
 * narrower one keeps it in a tab, and then `said` is not on the page yet.
 */
export function transcriptSteps(
  tools: ActTools,
  said: TargetSpec
): AgentStep[] {
  const tab = byText(tools.text({ de: 'Transkript', en: 'Transcript' }));
  const inATab = (screen: CallContext) => !screen.find(said);
  return [
    { ...tools.wide(), when: inATab },
    click(tab, { label: 'open the transcript', when: inATab }),
  ];
}

/** Opens a screen and waits until `ready` is on it. */
export function open(route: string, ready: TargetSpec): AgentStep {
  return call(
    async (screen) => {
      await screen.perform(navigate(route));
      await screen.perform(waitFor({ target: ready, idle: true }));
    },
    { label: `open ${route}`, timeoutMs: OPEN_TIMEOUT_MS }
  );
}

/**
 * Opens a screen of its own: a link may have opened the one before beside
 * another (`home` keeps its list there), and a view opened anew starts folded.
 */
export function openAlone(route: string, ready: TargetSpec): AgentStep[] {
  // An open task is a screen of the neutral one, which keeps showing it.
  const elsewhere = (screen: CallContext) =>
    !screen.route().startsWith(NEUTRAL_ROUTE);
  return [
    { ...open(NEUTRAL_ROUTE, byRole('grid')), when: elsewhere },
    open(route, ready),
  ];
}

/** The cursor rests on `target`, which lights up once. */
export function point(target: TargetSpec, ms = LOOK_MS): AgentStep[] {
  return [moveTo(target), highlight(target), pause(ms)];
}

/** `target` lights up while the cursor stays: its name would hide the next line. */
export function light(target: TargetSpec, ms: number): AgentStep[] {
  return [highlight(target), pause(ms)];
}

/** Writes a question to the assistant and sends it. */
export function ask(text: string): AgentStep[] {
  return [
    type(text, {
      target: ASSISTANT,
      clear: true,
      pace: 'swift',
      label: 'write the question',
    }),
    press('Enter', { label: 'send the question' }),
  ];
}

/**
 * Where a composer's line begins. The camera goes there to show what is
 * written: the composer itself is as wide as the page.
 */
export const COMPOSER_START = byData('composer-menu-anchor');

/** The open menu of the composer; it has no role of its own. */
const COMPOSER_MENU = byData('holds-prompts');

/** Writes "@name" and takes the first person the menu offers. */
export function mentionSteps(query: string, name: string): AgentStep[] {
  const option = byText(name, { within: COMPOSER_MENU, contains: true });
  return [
    type(`@${query}`, {
      target: CHANNEL_COMPOSER,
      clear: true,
      pace: 'quick',
      label: `mention ${name}`,
    }),
    waitFor({ target: option, label: `${name} in the menu` }),
    press('Enter', { label: `take ${name}` }),
  ];
}

/** Makes a task of a message and names it; the dialog knows the rest. */
export function taskOfMessage(
  tools: ActTools,
  message: TargetSpec,
  title: Localized
): AgentStep[] {
  const { t } = tools.context;
  const dialog = byRole(
    'dialog',
    new RegExp(`^(New task|${t('viewMenus.newTask')})$`)
  );
  const create = byRole('button', t('create.taskCreate'), { within: dialog });
  // A viewer who asks for help may have opened it already.
  const closed = (screen: CallContext) => screen.find(dialog) === undefined;
  return [
    tools.closer(message),
    moveTo(message, { when: closed }),
    revealActionsStep(message, closed),
    click(MAKE_TASK, { label: 'make a task of it', when: closed }),
    // The camera is still at the message: it follows as soon as it can.
    waitFor({ target: dialog }),
    tools.closer(dialog),
    type(tools.text(title), {
      target: byRole('textbox', t('docEditor.taskTitle'), { within: dialog }),
      clear: true,
      pace: 'swift',
      label: 'write the title',
    }),
    click(create, { label: 'create the task' }),
    waitFor({ gone: dialog, idle: true }),
    tools.wide(),
  ];
}

/** Has the assistant write one more point into the draft on screen. */
export function rewriteSteps(
  tools: ActTools,
  wish: Localized,
  added: TargetSpec
): AgentStep[] {
  // Once the field is open, the button that sends it has the same name.
  const closed = (screen: CallContext) => screen.find(WISH) === undefined;
  return [
    tools.closer(REWRITE, { zoom: 1.2 }),
    click(REWRITE, { label: 'ask for one more point', when: closed }),
    tools.closer(WISH, { zoom: 1.2 }),
    type(tools.text(wish), {
      target: WISH,
      clear: true,
      pace: 'swift',
      label: 'say what is missing',
    }),
    press('Enter', { label: 'hand it over' }),
    waitFor({ target: added, idle: true, timeoutMs: ANSWER_MS }),
    tools.closer(added),
  ];
}
