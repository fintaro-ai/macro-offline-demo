/**
 * Chapter "Kalender": a meeting with a customer's contact next week, created
 * through the event composer, and found again in the week grid.
 */
import { formatLocale } from '@app/lib/i18n';
import { eventsTable } from '../../handlers/calendar-contacts-crm/calendar/model';
import { parseIsoDate } from '../../handlers/calendar-contacts-crm/shared/time';
import { emailTables } from '../../handlers/email/model';
import type { DemoCompanyRow } from '../../seed/world';
import {
  type AgentChapter,
  type AgentScene,
  explainSteps,
  moveTo,
  type ScriptContext,
  say,
  scene,
} from '../core/script';
import { byData } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from './areas';
import {
  createEventSteps,
  type EventDraft,
  eventInGrid,
  isoDay,
  nextWeekDay,
  showEventSteps,
  showThisWeekSteps,
} from './calendar-steps';
import { findCompanyByKey } from './mail-steps';
import { replayOf } from './replay';

const CUSTOMER = 'donautal';
const TUESDAY = 2;

export type CompanyContact = { name: string; email: string };

/** Who wrote last from the company: the person to invite. */
export function companyContact(
  context: ScriptContext,
  company: DemoCompanyRow
): CompanyContact | undefined {
  const suffix = `@${company.domain}`;
  let newest: { at: string; contact: CompanyContact } | undefined;
  for (const message of emailTables(context.store).messages.list()) {
    const from = message.from;
    const at = message.internalDateTs;
    if (!from?.email.endsWith(suffix) || !at) continue;
    if (message.isDraft || message.inTrash || message.inJunk) continue;
    if (newest && newest.at >= at) continue;
    newest = { at, contact: { name: from.name ?? '', email: from.email } };
  }
  return newest?.contact;
}

/** Whether the calendar holds an event with this title on the draft's day. */
export function eventExists(
  context: ScriptContext,
  draft: Pick<EventDraft, 'title' | 'day'>
): boolean {
  const day = parseIsoDate(isoDay(draft.day));
  return eventsTable(context.store)
    .list()
    .some(
      (event) =>
        event.title === draft.title &&
        event.status !== 'cancelled' &&
        event.timing.startDay === day
    );
}

/** `Dienstag, 8. Dezember` in the interface language, for captions. */
export function dayLabel(_context: ScriptContext, day: Date): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(day);
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const company = findCompanyByKey(context, CUSTOMER);
  const contact = company && companyContact(context, company);
  if (!company || !contact) return [];

  const draft: EventDraft = {
    title: context.text({
      de: 'Angebotsbesprechung Donautal',
      en: 'Offer meeting Donautal',
    }),
    day: nextWeekDay(context.now(), TUESDAY),
    start: '10:00',
    end: '11:00',
    guest: contact.email,
  };
  const day = dayLabel(context, draft.day);
  // A replay shows the event of the earlier run instead of a second one.
  const replay = replayOf((screen) => eventExists(screen, draft));

  return [
    scene('open', t('demo.agentCalendarSceneOpen'), [
      say(t('demo.agentCalendarIntro')),
      ...openArea(context, 'calendar'),
      ...showThisWeekSteps(context),
      moveTo(byData('date', isoDay(context.now()))),
      say(t('demo.agentCalendarWeek')),
    ]),
    scene('create', t('demo.agentCalendarSceneCreate'), [
      ...openArea(context, 'calendar'),
      replay.look,
      ...replay.first([
        say(t('demo.agentCalendarNew')),
        ...explainSteps(
          createEventSteps(context, draft, {
            title: say(t('demo.agentCalendarTitle')),
            when: say(t('demo.agentCalendarWhen', { day, time: draft.start })),
            guest: say(t('demo.agentCalendarGuest', { name: contact.name })),
            create: say(t('demo.agentCalendarCreate')),
          }),
          {
            'write the title': t('demo.agentCalloutCalendarTitle'),
            'write the guest address': t('demo.agentCalloutCalendarGuest'),
            'create the event': t('demo.agentCalloutCalendarCreate'),
          }
        ),
        say(t('demo.agentCalendarCreated')),
      ]),
      ...replay.again([say(t('demo.agentCalendarAgain', { day }))]),
    ]),
    scene('show', t('demo.agentCalendarSceneShow'), [
      ...openArea(context, 'calendar'),
      say(t('demo.agentCalendarShow')),
      ...showEventSteps(context, draft),
      highlight(eventInGrid(draft.title)),
      ...replay.first([
        recap(t('demo.agentCalendarRecap', { title: draft.title, day })),
      ]),
      ...replay.again([
        recap(t('demo.agentReplayRecap', { item: draft.title })),
      ]),
      say(t('demo.agentCalendarDone')),
    ]),
  ];
}

export const CALENDAR_CHAPTER: AgentChapter = {
  id: 'kalender',
  titleKey: 'demo.agentChapterCalendarTitle',
  summaryKey: 'demo.agentChapterCalendarSummary',
  touch: false,
  names: ['kalender', 'calendar', 'termin*', 'event*'],
  build,
};
