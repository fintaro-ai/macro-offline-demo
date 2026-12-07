/**
 * Chapter "Fintaro lernt: Termin buchen": Fintaro reads which meeting a
 * customer mail asks for and books it through the calendar's own dialog.
 */
import { eventsTable } from '../../handlers/calendar-contacts-crm/calendar/model';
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
import { replayOf } from './replay';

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
  // A replay shows the meeting of the earlier run instead of a second one.
  const booked = replayOf((screen) =>
    eventsTable(screen.store)
      .list()
      .some((event) => event.title === title && event.status !== 'cancelled')
  );

  return [
    scene('read', t('demo.fintaroBookSceneRead'), [
      say(t('demo.fintaroBookMeet', { name: persona.name })),
      ...openArea(context, 'mail'),
      ...backToMailListSteps(context),
      ...openThreadSteps(context, thread),
      moveTo(byRole('heading', thread.subject, { contains: true })),
      say(t('demo.fintaroBookRead', { company: company.name })),
    ]),
    scene('book', t('demo.fintaroBookSceneBook', { name: persona.name }), [
      ...openArea(context, 'calendar'),
      booked.look,
      ...booked.first([
        say(
          `${personaPhrase(persona, 'myTurn', personaLocale(context), t)} ${t('demo.fintaroBookDo', { title })}`
        ),
        ...bookMeetingSteps(context, { title }),
      ]),
      ...booked.again([say(t('demo.fintaroBookAgain', { title }))]),
    ]),
    scene('check', t('demo.fintaroBookSceneCheck'), [
      navigate('/calendar'),
      ...booked.first([recap(t('demo.fintaroBookRecap', { title }))]),
      ...booked.again([recap(t('demo.agentReplayRecap', { item: title }))]),
      say(
        `${t('demo.fintaroBookChecked')} ${personaPhrase(persona, 'done', personaLocale(context), t)}`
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
