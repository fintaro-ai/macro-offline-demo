/**
 * Chapter "Fintaro lernt: Termin buchen": Fintaro reads which meeting a
 * customer mail asks for and books it through the calendar's own dialog.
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
import { byRole } from '../core/target';
import { recap } from '../fx/steps';
import { personaPhrase } from '../persona/persona';
import { openArea } from './areas';
import {
  backToMailListSteps,
  bookMeetingSteps,
  personaOf,
} from './fintaro-steps';
import {
  findCompanyByKey,
  findCompanyThread,
  openThreadSteps,
} from './mail-steps';

const CUSTOMER = 'feldkirch';

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const persona = personaOf(context);
  const company = findCompanyByKey(context, CUSTOMER);
  const thread = company && findCompanyThread(context, company.id);
  if (!company || !thread) return [];

  const title = context.text({
    de: `Präsentation ${company.name}`,
    en: `Presentation ${company.name}`,
  });

  return [
    scene('read', t('demo.fintaroBookSceneRead'), [
      say(t('demo.fintaroBookMeet', { name: persona.name })),
      ...openArea(context, 'mail'),
      ...backToMailListSteps(context),
      ...openThreadSteps(context, thread),
      moveTo(byRole('heading', thread.subject, { contains: true })),
      say(t('demo.fintaroBookRead', { company: company.name })),
    ]),
    scene('book', t('demo.fintaroBookSceneBook'), [
      ...openArea(context, 'calendar'),
      say(
        `${personaPhrase(persona, 'myTurn', context.locale, t)} ${t('demo.fintaroBookDo', { title })}`
      ),
      ...bookMeetingSteps(context, { title }),
    ]),
    scene('check', t('demo.fintaroBookSceneCheck'), [
      navigate('/calendar'),
      recap(t('demo.fintaroBookRecap', { title })),
      say(
        `${t('demo.fintaroBookChecked')} ${personaPhrase(persona, 'done', context.locale, t)}`
      ),
    ]),
  ];
}

export const FINTARO_BOOKING_CHAPTER: AgentChapter = {
  id: 'fintaro-termin',
  titleKey: 'demo.fintaroChapterBookTitle',
  summaryKey: 'demo.fintaroChapterBookSummary',
  // The calendar's composer is driven as the desktop shows it, like the
  // calendar chapter.
  touch: false,
  names: ['termin buchen', 'buchen', 'book meeting', 'booking'],
  build,
};
