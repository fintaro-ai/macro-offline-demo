/**
 * Chapter "Kalender": a meeting with a customer's contact next week, created
 * through the event composer, and found again in the week grid.
 */
import { emailTables } from '../../handlers/email/model';
import type { DemoCompanyRow } from '../../seed/world';
import {
  type AgentChapter,
  type AgentScene,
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

/** `Dienstag, 8. Dezember` in the interface language. */
export function dayLabel(context: ScriptContext, day: Date): string {
  return new Intl.DateTimeFormat(context.locale, {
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
      say(t('demo.agentCalendarNew')),
      ...createEventSteps(context, draft, {
        title: say(t('demo.agentCalendarTitle')),
        when: say(t('demo.agentCalendarWhen', { day, time: '10:00' })),
        guest: say(t('demo.agentCalendarGuest', { name: contact.name })),
        create: say(t('demo.agentCalendarCreate')),
      }),
      say(t('demo.agentCalendarCreated')),
    ]),
    scene('show', t('demo.agentCalendarSceneShow'), [
      ...openArea(context, 'calendar'),
      say(t('demo.agentCalendarShow')),
      ...showEventSteps(context, draft),
      highlight(eventInGrid(draft.title)),
      recap(t('demo.agentCalendarRecap', { title: draft.title, day })),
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
