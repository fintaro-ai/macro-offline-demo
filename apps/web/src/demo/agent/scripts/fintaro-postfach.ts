/**
 * Chapter "Fintaro lernt: Postfach sortieren": the human puts one routine
 * mail away, Fintaro repeats it on the next one and leaves the customer mail
 * (the Signal) to its human. The inbox's own Done button does the work.
 */
import { EMAIL_TOUR } from '@app/features/email-view/tour';
import {
  type AgentChapter,
  type AgentScene,
  moveTo,
  navigate,
  personaLocale,
  type ScriptContext,
  say,
  scene,
} from '../core/script';
import { byRole, byTour } from '../core/target';
import { recap } from '../fx/steps';
import { personaPhrase } from '../persona/persona';
import { openArea } from './areas';
import {
  markDoneSteps,
  openMailThreadSteps,
  personaOf,
  routineThreads,
  showInboxSteps,
} from './fintaro-steps';

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const persona = personaOf(context);
  const [shown, repeated] = routineThreads(context, 2);

  const showScene = shown
    ? [
        scene('show', t('demo.fintaroMailSceneShow'), [
          navigate('/mail'),
          ...showInboxSteps(context),
          say(t('demo.fintaroMailShow', { subject: shown.subject })),
          ...openMailThreadSteps(context, shown),
          moveTo(byRole('heading', shown.subject, { contains: true })),
          ...markDoneSteps(shown),
          say(t('demo.fintaroMailShown')),
        ]),
      ]
    : [];

  const repeatScene = repeated
    ? [
        scene(
          'repeat',
          t('demo.fintaroMailSceneRepeat', { name: persona.name }),
          [
            navigate('/mail'),
            ...showInboxSteps(context),
            say(
              `${personaPhrase(persona, 'myTurn', personaLocale(context), t)} ${t('demo.fintaroMailRepeat', { subject: repeated.subject })}`
            ),
            ...openMailThreadSteps(context, repeated),
            moveTo(byRole('heading', repeated.subject, { contains: true })),
            ...markDoneSteps(repeated),
          ]
        ),
      ]
    : [];

  const count = [shown, repeated].filter(Boolean).length;

  return [
    scene('meet', t('demo.fintaroMailSceneMeet'), [
      say(t('demo.fintaroMailMeet', { name: persona.name })),
      ...openArea(context, 'mail'),
      ...showInboxSteps(context),
      moveTo(byTour(EMAIL_TOUR.signalNoise, EMAIL_TOUR.list)),
      say(t('demo.fintaroMailSignal', { tab: t('viewMenus.signal') })),
    ]),
    ...showScene,
    ...repeatScene,
    scene('check', t('demo.fintaroMailSceneCheck'), [
      navigate('/mail'),
      ...showInboxSteps(context),
      recap(t('demo.fintaroMailRecap', { count })),
      say(
        `${count > 0 ? t('demo.fintaroMailChecked') : t('demo.fintaroMailTidy')} ${personaPhrase(persona, 'done', personaLocale(context), t)}`
      ),
    ]),
  ];
}

export const FINTARO_MAIL_CHAPTER: AgentChapter = {
  id: 'fintaro-postfach',
  titleKey: 'demo.fintaroChapterMailTitle',
  summaryKey: 'demo.fintaroChapterMailSummary',
  touch: true,
  names: [
    'postfach*',
    'posteingang sortieren',
    'sortieren',
    'triage',
    'sort inbox',
  ],
  build,
};
