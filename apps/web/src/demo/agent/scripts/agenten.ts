/**
 * Chapter "Agenten": the Agents view, the session the sales assistant ran
 * on the pipeline with its tool steps, and a new request whose answer
 * streams in. The pattern for chapters that wait for a streamed result.
 */
import {
  type AgentChapter,
  type AgentScene,
  assert,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole, type TargetSpec } from '../core/target';
import { recap } from '../fx/steps';
import { openAgentsSteps, sendRequestSteps } from './agent-request-steps';
import { replayOf } from './replay';

/** The customer the new request is about; its name is the same in both worlds. */
const CUSTOMER = 'Hofmann Maschinenbau';

/** Numbers that take each plural form of the app's languages. */
const PLURAL_SAMPLES = [1, 2, 5];

/** "Used 1 tool" opens the tool steps of an answer, whatever the number. */
function toolStepsButton({ t }: ScriptContext): TargetSpec {
  const names = PLURAL_SAMPLES.map((count) =>
    t('agentChat.usedTools', { count }).replace(String(count), '\\d+')
  );
  return byRole('button', new RegExp(`^(?:${names.join('|')})$`), { nth: 0 });
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const toolSteps = toolStepsButton(context);
  const toolCalls = byRole('region', t('agentChat.toolCalls'), { nth: 0 });
  // The session the seeded sales assistant ran, as the demo world names it.
  const session = byRole(
    'button',
    context.text({ de: 'Vertriebspipeline DACH', en: 'DACH sales pipeline' })
  );
  const prompt = context.text({
    de: `Bereite mich auf das Gespräch mit ${CUSTOMER} vor.`,
    en: `Prepare me for the call with ${CUSTOMER}.`,
  });
  const answer = byRole('heading', new RegExp(CUSTOMER), { nth: 0 });
  // A replay points at the answer of the earlier run instead of asking again.
  const asked = replayOf((screen) => Boolean(screen.find(answer)));
  const openSession = [
    ...openAgentsSteps(context),
    click(session, { label: 'open the sales assistant session' }),
    waitFor({ route: /^\/agents\/.+/, idle: true }),
  ];

  return [
    scene('open', t('demo.agentAgentsSceneOpen'), [
      say(t('demo.agentAgentsIntro')),
      ...openAgentsSteps(context),
      moveTo(session),
      say(t('demo.agentAgentsList')),
    ]),
    scene('session', t('demo.agentAgentsSceneSession'), [
      ...openSession,
      say(t('demo.agentAgentsSession')),
      click(toolSteps, {
        label: 'show the tool steps',
        when: (screen) =>
          screen.find(toolSteps)?.getAttribute('aria-expanded') !== 'true',
      }),
      moveTo(toolCalls),
      say(t('demo.agentAgentsTools')),
    ]),
    scene('ask', t('demo.agentAgentsSceneAsk'), [
      ...openSession,
      asked.look,
      ...asked.first([
        say(t('demo.agentAgentsAsk', { customer: CUSTOMER })),
        ...sendRequestSteps(context, prompt, {
          send: say(t('demo.agentAgentsSend')),
        }),
        assert({
          target: answer,
          message: `the answer about ${CUSTOMER}`,
          timeoutMs: 20_000,
        }),
        recap(t('demo.agentAgentsRecap', { customer: CUSTOMER })),
      ]),
      ...asked.again([
        moveTo(answer, { label: 'point at the earlier answer' }),
        say(t('demo.agentAgentsAskAgain', { customer: CUSTOMER })),
        recap(t('demo.agentReplayRecap', { item: CUSTOMER })),
      ]),
      say(t('demo.agentAgentsDone')),
    ]),
  ];
}

export const AGENTS_CHAPTER: AgentChapter = {
  id: 'agenten',
  titleKey: 'demo.agentChapterAgentsTitle',
  summaryKey: 'demo.agentChapterAgentsSummary',
  touch: false,
  names: ['agenten', 'agents', 'vertriebsassistent*', 'sales assistant'],
  build,
};
