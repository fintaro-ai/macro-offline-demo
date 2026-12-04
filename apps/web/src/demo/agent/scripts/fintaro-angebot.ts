/**
 * Chapter "Fintaro lernt: Angebot schreiben": the agent introduces itself as
 * an AI intern, looks at an offer its human wrote for one customer, and
 * writes the offer for the next customer from its prepared building blocks,
 * as a reply in that customer's thread.
 */
import {
  type AgentChapter,
  type AgentScene,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
} from '../core/script';
import { byRole, byText } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { personaPhrase } from '../persona/persona';
import { openArea } from './areas';
import {
  backToMailListSteps,
  euro,
  offerParagraphs,
  personaOf,
  personaSay,
} from './fintaro-steps';
import {
  findCompanyByKey,
  findCompanyThread,
  openThreadSteps,
  replySteps,
  showSentSteps,
} from './mail-steps';

/** The customer whose offer the human wrote, and the one Fintaro writes for. */
const EXAMPLE = 'donautal';
const NEXT = 'feldkirch';

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const persona = personaOf(context);
  const next = findCompanyByKey(context, NEXT);
  const nextThread = next && findCompanyThread(context, next.id);
  if (!next || !nextThread) return [];
  const example = findCompanyByKey(context, EXAMPLE);
  const exampleThread = example && findCompanyThread(context, example.id);

  const paragraphs = offerParagraphs(context, nextThread.sender, next);
  const price = euro(context, next.pipelineValueEur ?? 0);

  const showScene = exampleThread
    ? [
        scene('show', t('demo.fintaroOfferSceneShow'), [
          navigate('/mail'),
          ...backToMailListSteps(context),
          say(t('demo.fintaroOfferShow', { company: example?.name ?? '' })),
          ...openThreadSteps(context, exampleThread),
          moveTo(byRole('heading', exampleThread.subject, { contains: true })),
          say(t('demo.fintaroOfferShown')),
        ]),
      ]
    : [];

  return [
    scene('meet', t('demo.fintaroOfferSceneMeet'), [
      personaSay(context, 'greeting'),
      ...openArea(context, 'mail'),
      ...backToMailListSteps(context),
      say(t('demo.fintaroOfferMeet', { name: persona.name })),
    ]),
    ...showScene,
    scene('write', t('demo.fintaroOfferSceneWrite'), [
      navigate('/mail'),
      ...backToMailListSteps(context),
      say(
        `${personaPhrase(persona, 'myTurn', context.locale, t)} ${t('demo.fintaroOfferWrite', { company: next.name })}`
      ),
      ...openThreadSteps(context, nextThread),
      say(t('demo.fintaroOfferBlocks')),
      ...replySteps(context, paragraphs, {
        send: say(t('demo.fintaroOfferSend')),
      }),
    ]),
    scene('check', t('demo.fintaroOfferSceneCheck'), [
      navigate(`/mail/${nextThread.id}`),
      ...showSentSteps(context, nextThread),
      highlight(
        byText(nextThread.subject, { within: byRole('grid'), contains: true })
      ),
      recap(t('demo.fintaroOfferRecap', { company: next.name, price })),
      say(
        `${t('demo.fintaroOfferChecked')} ${personaPhrase(persona, 'done', context.locale, t)}`
      ),
    ]),
  ];
}

export const FINTARO_OFFER_CHAPTER: AgentChapter = {
  id: 'fintaro-angebot',
  titleKey: 'demo.fintaroChapterOfferTitle',
  summaryKey: 'demo.fintaroChapterOfferSummary',
  // A phone writes a reply in a full-screen composer that hides the thread
  // and the dock; the mail steps this chapter shares are the desktop's.
  touch: false,
  names: ['fintaro*', 'angebot*', 'offer*', 'praktikant*', 'intern'],
  build,
};
