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
import { byRole } from '../core/target';
import { recap } from '../fx/steps';
import { sendRequestSteps } from './agent-request-steps';
import { openArea } from './areas';

/** The customer the new request is about; its name is the same in both worlds. */
const CUSTOMER = 'Hofmann Maschinenbau';

/** "Used 1 tool" opens the tool steps of an answer; not translated in the app. */
const TOOL_STEPS = byRole('button', /^Used \d+ tools?$/, { nth: 0 });
const TOOL_CALLS = byRole('region', 'Tool calls', { nth: 0 });

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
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
  const openSession = [
    ...openArea(context, 'agents'),
    click(session, { label: 'open the sales assistant session' }),
    waitFor({ route: /^\/agents\/.+/, idle: true }),
  ];

  return [
    scene('open', t('demo.agentAgentsSceneOpen'), [
      say(t('demo.agentAgentsIntro')),
      ...openArea(context, 'agents'),
      moveTo(session),
      say(t('demo.agentAgentsList')),
    ]),
    scene('session', t('demo.agentAgentsSceneSession'), [
      ...openSession,
      say(t('demo.agentAgentsSession')),
      click(TOOL_STEPS, {
        label: 'show the tool steps',
        when: (screen) =>
          screen.find(TOOL_STEPS)?.getAttribute('aria-expanded') !== 'true',
      }),
      moveTo(TOOL_CALLS),
      say(t('demo.agentAgentsTools')),
    ]),
    scene('ask', t('demo.agentAgentsSceneAsk'), [
      ...openSession,
      say(t('demo.agentAgentsAsk', { customer: CUSTOMER })),
      ...sendRequestSteps(context, prompt, {
        send: say(t('demo.agentAgentsSend')),
      }),
      assert({
        target: answer,
        message: `the answer about ${CUSTOMER}`,
        timeoutMs: 20_000,
      }),
      // The transcript scrolls to the new answer by itself; an earlier run's
      // answer further up must not pull the cursor away from it.
      recap(t('demo.agentAgentsRecap', { customer: CUSTOMER })),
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
