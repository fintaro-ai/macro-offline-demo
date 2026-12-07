/**
 * Chapter "KI-Assistent": the Jour-fixe minutes opened, the assistant asked
 * for a summary through the document's own Ask button, and the streamed
 * answer shown. The reference for chapters that talk to the AI chat.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  assert,
  call,
  click,
  explainSteps,
  moveTo,
  type ScriptContext,
  say,
  scene,
  type,
  waitFor,
} from '../core/script';
import { byRole, byText, type TargetSpec } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from './areas';

/** The minutes' name in both worlds (the Drive item, not the catalogue's). */
export function minutesName(context: ScriptContext): string {
  return context.text({
    de: 'Protokoll Jour fixe (Montag)',
    en: 'Jour fixe minutes (Monday)',
  });
}

/** The agent composer's name is not translated to the interface language. */
const COMPOSER = byRole(
  'textbox',
  /Nachricht an den Agenten|Message the agent/
);

/** The composer's send button. */
const SEND = byRole('button', /^(Send|Senden)$/);

/** The answer's last line: the scripted assistant ends with its source. */
const ANSWER_DONE = byText(/^(Quelle|Source):/, { contains: true });

/** How long a streamed answer may take. */
const ANSWER_MS = 60_000;

/** Opens the document from the favourites, or from Drive when it is not there. */
export function openDocumentSteps(
  context: ScriptContext,
  name: string
): AgentStep[] {
  const favourite = byRole('button', name, { contains: true });
  const row = byRole('row', name, { contains: true });
  return [
    call(
      async (screen) => {
        if (screen.find(favourite)) {
          await screen.perform(click(favourite, { label: `open ${name}` }));
          return;
        }
        for (const step of openArea(context, 'documents')) {
          await screen.perform(step);
        }
        await screen.perform(click(row, { label: `open ${name}` }));
      },
      { label: `open ${name}` }
    ),
    waitFor({ idle: true, label: 'the document loads' }),
  ];
}

/**
 * Asks the assistant through the Ask button of the open document and sends
 * `prompt`; the document is attached as the source by the button itself.
 */
export function askAboutDocumentSteps(
  context: ScriptContext,
  prompt: string,
  narrate: { ask?: AgentStep; prompt?: AgentStep; send?: AgentStep } = {}
): AgentStep[] {
  const ask: TargetSpec = byRole('button', context.t('entityActions.askMacro'));
  const pick = (step?: AgentStep) => (step ? [step] : []);
  return [
    moveTo(ask, { label: 'point at Ask' }),
    ...pick(narrate.ask),
    click(ask, { label: 'ask about the document' }),
    waitFor({ target: COMPOSER, idle: true, label: 'the assistant composer' }),
    // The document is a chip in the composer already: the text follows it.
    type(` ${prompt}`, { target: COMPOSER, label: 'write the question' }),
    ...pick(narrate.prompt),
    ...pick(narrate.send),
    click(SEND, { label: 'send the question' }),
  ];
}

/** Waits until the streamed answer has its source line. */
export function awaitAnswerSteps(): AgentStep[] {
  return [
    waitFor({
      target: ANSWER_DONE,
      timeoutMs: ANSWER_MS,
      label: 'the answer streams in',
    }),
    assert({
      target: ANSWER_DONE,
      message: 'the assistant answered with its source',
    }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const name = minutesName(context);
  const prompt = context.text({
    de: 'Fasse das Protokoll in drei Sätzen zusammen.',
    en: 'Summarise the minutes in three sentences.',
  });

  return [
    scene('open', t('demo.agentAiSceneOpen'), [
      say(t('demo.agentAiIntro')),
      ...openDocumentSteps(context, name),
      say(t('demo.agentAiOpen', { name })),
    ]),
    scene('ask', t('demo.agentAiSceneAsk'), [
      ...openDocumentSteps(context, name),
      ...explainSteps(
        askAboutDocumentSteps(context, prompt, {
          ask: say(t('demo.agentAiAsk')),
          prompt: say(t('demo.agentAiPrompt')),
          send: say(t('demo.agentAiSend')),
        }),
        {
          'ask about the document': t('demo.agentCalloutAiAsk'),
          'send the question': t('demo.agentCalloutAiSend'),
        }
      ),
    ]),
    scene('answer', t('demo.agentAiSceneAnswer'), [
      say(t('demo.agentAiStreaming')),
      ...awaitAnswerSteps(),
      highlight(ANSWER_DONE),
      recap(t('demo.agentAiRecap', { name })),
      say(t('demo.agentAiDone')),
    ]),
  ];
}

export const AI_CHAPTER: AgentChapter = {
  id: 'ki-assistent',
  titleKey: 'demo.agentChapterAiTitle',
  summaryKey: 'demo.agentChapterAiSummary',
  touch: false,
  // Not the persona's name: "Kira, …" addresses the house AI under the Kira kits.
  names: ['ki*', 'assistent', 'assistant', 'ai'],
  build,
};
